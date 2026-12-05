"""Single-worker experiment service. Each locally calculated run survives browser disconnects."""
import asyncio
import json
import os
import secrets
import sqlite3
import uuid
from contextlib import asynccontextmanager, closing
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field

from services.engine_client import NODE, REPO


def database():
    path = Path(os.environ.get("MIRAYA_DB", Path.home()/".miraya"/"experiments.db"))
    path.parent.mkdir(parents=True,exist_ok=True)
    conn = sqlite3.connect(path, timeout=8)
    conn.row_factory = sqlite3.Row
    return conn


def write(sql, params=()):
    with closing(database()) as db, db:
        db.execute(sql,params)


def query(sql, params=()):
    with closing(database()) as db:
        return [dict(row) for row in db.execute(sql,params)]


class Experiment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    preset: Literal["pilgrims","tourists","students","gamers","families","small_business"] = "pilgrims"
    size: Literal[100,500,1000,5000,10000] = 100
    seed: int = Field(default=2026,ge=0,le=2147483647)


bearer = HTTPBearer(auto_error=False)


def role(auth: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if auth:
        for name in ("operator","viewer"):
            key = os.environ.get("MIRAYA_"+name.upper()+"_TOKEN")
            if key and secrets.compare_digest(auth.credentials.encode(),key.encode()):
                return name
    raise HTTPException(401,"Valid service credential required")


async def execute(job):
    proc = await asyncio.create_subprocess_exec(NODE,str(REPO/"services/engine/experiment.mjs"),
        cwd=REPO,stdin=asyncio.subprocess.PIPE,stdout=asyncio.subprocess.PIPE,stderr=asyncio.subprocess.DEVNULL,limit=16*1024*1024)
    try:
        proc.stdin.write(job["config"].encode())
        await proc.stdin.drain()
        proc.stdin.close()
        final = None
        async with asyncio.timeout(240):
            async for line in proc.stdout:
                event = json.loads(line)
                if "stage" in event:
                    write("UPDATE experiments SET stage=? WHERE id=?",(event["stage"],job["id"]))
                else:
                    final = event
            if await proc.wait() or not final or not final["record"]["synthetic"]:
                raise RuntimeError("Engine failed to produce a complete synthetic record")
        write("UPDATE experiments SET status='complete',result=? WHERE id=?",(json.dumps(final,ensure_ascii=False),job["id"]))
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()


async def worker():
    while True:
        jobs=query("SELECT id,config FROM experiments WHERE status='queued' ORDER BY rowid LIMIT 1")
        if not jobs:
            await asyncio.sleep(.25)
            continue
        job=jobs[0]
        write("UPDATE experiments SET status='running' WHERE id=?",(job["id"],))
        try:
            await execute(job)
        except Exception as exc:
            write("UPDATE experiments SET status='failed',error=? WHERE id=?",(type(exc).__name__,job["id"]))


@asynccontextmanager
async def lifespan(app):
    with closing(database()) as db, db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("""CREATE TABLE IF NOT EXISTS experiments(id TEXT PRIMARY KEY, config TEXT NOT NULL,
            status TEXT NOT NULL, stage TEXT, result TEXT, error TEXT, created INTEGER NOT NULL DEFAULT(unixepoch()))""")
        db.execute("PRAGMA user_version=1")
        db.execute("UPDATE experiments SET status='queued',stage=NULL WHERE status='running'")
    task=asyncio.create_task(worker())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task,return_exceptions=True)


app=FastAPI(title="MIRAYA Experiment Service",lifespan=lifespan)


@app.get("/health")
def health():
    return {"database":query("SELECT 1 AS ready")[0]["ready"],"engine":"MIRAYA Core"}


@app.post("/experiments",status_code=202)
def submit(config:Experiment, access=Depends(role)):
    if access!="operator":
        raise HTTPException(403,"Operator role required")
    key=uuid.uuid4().hex
    with closing(database()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT COUNT(*) FROM experiments WHERE status IN ('queued','running')").fetchone()[0]>=4 or db.execute("SELECT COUNT(*) FROM experiments WHERE created>unixepoch()-60").fetchone()[0]>=12:
            raise HTTPException(429,"Experiment budget reached")
        db.execute("INSERT INTO experiments(id,config,status) VALUES(?,?,'queued')",(key,config.model_dump_json()))
    return {"id":key,"status":"queued"}


@app.get("/experiments")
def history(access=Depends(role)):
    return query("SELECT id,status,stage,created,error FROM experiments ORDER BY rowid DESC LIMIT 100")


@app.get("/experiments/{key}")
def detail(key:str,access=Depends(role)):
    rows=query("SELECT * FROM experiments WHERE id=?",(key,))
    if not rows:
        raise HTTPException(404,"Experiment not found")
    row=rows[0]
    row["config"]=json.loads(row["config"])
    if row["result"]:
        row["result"]=json.loads(row["result"])
    return row

# Expose only browser assets alongside the API. Keep training files and state private.
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles


@app.get("/", include_in_schema=False)
def landing():
    return FileResponse(REPO / "index.html")


for directory in ("assets", "lab", "src", "demo"):
    if (REPO / directory).is_dir():
        app.mount("/" + directory, StaticFiles(directory=REPO / directory, html=True), name=directory)


@app.get("/data/{name}", include_in_schema=False)
def browser_data(name: str):
    if name not in {"catalog.js","presets.js","research-fixtures.js","scenarios.js","sources.js"}:
        raise HTTPException(404)
    return FileResponse(REPO / "data" / name, media_type="text/javascript")


@app.get("/data/knowledge/corpus.js", include_in_schema=False)
def browser_corpus():
    return FileResponse(REPO / "data/knowledge/corpus.js", media_type="text/javascript")
