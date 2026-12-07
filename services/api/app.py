"""Single-worker experiment service. Each locally calculated run survives browser disconnects."""
import asyncio
import json
import os
import secrets
import sqlite3
import uuid
import csv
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
        return db.execute(sql,params).rowcount


def query(sql, params=()):
    with closing(database()) as db:
        return [dict(row) for row in db.execute(sql,params)]


class Experiment(BaseModel):
    model_config = ConfigDict(extra="forbid")
    preset: Literal["pilgrims","tourists","students","gamers","families","small_business","saudi_general_consumers"] = "pilgrims"
    size: Literal[100,500,1000,5000,10000] = 100
    seed: int = Field(default=2026,ge=0,le=2147483647)


DEPARTMENTS = {
    "hajj_umrah": "Hajj & Umrah Services", "finance": "Finance", "accounting": "Accounting",
    "network": "Network", "product": "Product", "customer_experience": "Customer Experience",
    "compliance": "Legal & Compliance", "executive": "Executive Boardroom",
}
DATA_DESTINATIONS = {**DEPARTMENTS, "marketing": "Marketing & Commercial", "data_science": "Data Science & AI"}

class PassportCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    title: str = Field(min_length=4, max_length=120)
    customer_evidence: str = Field(min_length=10, max_length=4000)
    evidence_type: Literal["research_hypothesis", "customer_interview", "support_theme", "market_source"] = "research_hypothesis"
    scenario: Literal["hajj", "ramadan", "normal", "peak_congestion"] = "hajj"
    proposed_budget_halala: int = Field(default=0, ge=0, le=100_000_000_00)

class AssessmentInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["pending", "review", "support", "revise", "hold"]
    notes: str = Field(default="", max_length=2000)
    amount_halala: int = Field(default=0, ge=0, le=100_000_000_00)

class BudgetInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    total_halala: int = Field(gt=0, le=100_000_000_00)
    reserve_halala: int = Field(default=0, ge=0, le=100_000_000_00)
    allocation_halala: dict[str, int]

class DecisionInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    decision: Literal["approve_research_pilot", "revise", "hold"]
    rationale: str = Field(min_length=10, max_length=2000)

class OutcomePlanInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    owner_department: Literal["hajj_umrah", "finance", "product", "customer_experience"] = "hajj_umrah"
    cohort: str = Field(min_length=4, max_length=500)
    hypothesis: str = Field(min_length=10, max_length=2000)
    measures: list[str] = Field(min_length=1, max_length=8)
    success_threshold: str = Field(min_length=4, max_length=500)
    duration_days: int = Field(ge=1, le=365)
    status: Literal["draft", "ready_for_research", "completed", "cancelled"] = "draft"

class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)

class ChatInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    message: str = Field(min_length=1, max_length=2000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=24)


bearer = HTTPBearer(auto_error=False)


def role(auth: HTTPAuthorizationCredentials | None = Depends(bearer)):
    if auth:
        for owner, key in json.loads(os.environ.get("MIRAYA_OPERATOR_TOKENS", "{}")).items():
            if owner != "shared" and key and secrets.compare_digest(auth.credentials.encode(), key.encode()):
                return ("operator", owner)
        for name in ("operator","viewer"):
            key = os.environ.get("MIRAYA_"+name.upper()+"_TOKEN")
            if key and secrets.compare_digest(auth.credentials.encode(),key.encode()):
                return (name, "shared")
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
                    if not write("UPDATE experiments SET stage=? WHERE id=? AND status='running'",(event["stage"],job["id"])):
                        return
                else:
                    final = event
            if await proc.wait() or not final or not final["record"]["synthetic"]:
                raise RuntimeError("Engine failed to produce a complete synthetic record")
        write("UPDATE experiments SET status='complete',result=?,finished=unixepoch() WHERE id=? AND status='running'",(json.dumps(final,ensure_ascii=False),job["id"]))
    finally:
        if proc.returncode is None:
            proc.kill()
            await proc.wait()


async def worker():
    while True:
        write("UPDATE experiments SET status='cancelled',finished=unixepoch() WHERE status='cancel_requested'")
        jobs=query("SELECT id,config FROM experiments WHERE status IN ('queued','recovering') ORDER BY rowid LIMIT 1")
        if not jobs:
            await asyncio.sleep(.25)
            continue
        job=jobs[0]
        if not write("UPDATE experiments SET status='running',started=unixepoch() WHERE id=? AND status IN ('queued','recovering')",(job["id"],)):
            continue
        try:
            await execute(job)
        except Exception as exc:
            write("UPDATE experiments SET status='failed',error=?,finished=unixepoch() WHERE id=? AND status='running'",(type(exc).__name__,job["id"]))


@asynccontextmanager
async def lifespan(app):
    with closing(database()) as db, db:
        db.execute("PRAGMA journal_mode=WAL")
        db.execute("""CREATE TABLE IF NOT EXISTS experiments(id TEXT PRIMARY KEY, config TEXT NOT NULL,
            status TEXT NOT NULL, stage TEXT, result TEXT, error TEXT, created INTEGER NOT NULL DEFAULT(unixepoch()))""")
        db.execute("BEGIN IMMEDIATE")
        columns = {column[1] for column in db.execute("PRAGMA table_info(experiments)")}
        for name, definition in (("owner", "TEXT NOT NULL DEFAULT 'shared'"), ("started", "INTEGER"), ("finished", "INTEGER"), ("cancel_requested_at", "INTEGER")):
            if name not in columns:
                db.execute(f"ALTER TABLE experiments ADD COLUMN {name} {definition}")
        db.execute("PRAGMA user_version=2")
        db.executescript("""
            CREATE TABLE IF NOT EXISTS opportunities(id TEXT PRIMARY KEY, owner TEXT NOT NULL, experiment_id TEXT NOT NULL UNIQUE, title TEXT NOT NULL, customer_evidence TEXT NOT NULL, evidence_type TEXT NOT NULL DEFAULT 'research_hypothesis', scenario TEXT NOT NULL, synthetic INTEGER NOT NULL DEFAULT 1, status TEXT NOT NULL DEFAULT 'assessment', proposed_budget_halala INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL DEFAULT(unixepoch()), FOREIGN KEY(experiment_id) REFERENCES experiments(id));
            CREATE TABLE IF NOT EXISTS opportunity_assessments(opportunity_id TEXT NOT NULL, department TEXT NOT NULL, status TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', amount_halala INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL DEFAULT(unixepoch()), PRIMARY KEY(opportunity_id,department), FOREIGN KEY(opportunity_id) REFERENCES opportunities(id));
            CREATE TABLE IF NOT EXISTS opportunity_budgets(opportunity_id TEXT PRIMARY KEY, total_halala INTEGER NOT NULL, reserve_halala INTEGER NOT NULL, allocation_json TEXT NOT NULL, updated INTEGER NOT NULL DEFAULT(unixepoch()), FOREIGN KEY(opportunity_id) REFERENCES opportunities(id));
            CREATE TABLE IF NOT EXISTS opportunity_decisions(id TEXT PRIMARY KEY, opportunity_id TEXT NOT NULL, actor TEXT NOT NULL, decision TEXT NOT NULL, rationale TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()), FOREIGN KEY(opportunity_id) REFERENCES opportunities(id));
            CREATE TABLE IF NOT EXISTS ai_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, event_type TEXT NOT NULL, tool_name TEXT, valid INTEGER, created INTEGER NOT NULL DEFAULT(unixepoch()));
            CREATE TABLE IF NOT EXISTS opportunity_audit(id INTEGER PRIMARY KEY AUTOINCREMENT, opportunity_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail_json TEXT NOT NULL, created INTEGER NOT NULL DEFAULT(unixepoch()));
            CREATE TABLE IF NOT EXISTS customer_outcome_plans(opportunity_id TEXT PRIMARY KEY, owner_department TEXT NOT NULL, cohort TEXT NOT NULL, hypothesis TEXT NOT NULL, measures_json TEXT NOT NULL, success_threshold TEXT NOT NULL, duration_days INTEGER NOT NULL, status TEXT NOT NULL, updated INTEGER NOT NULL DEFAULT(unixepoch()), FOREIGN KEY(opportunity_id) REFERENCES opportunities(id));
            CREATE TABLE IF NOT EXISTS dataset_intelligence_routes(dataset_id TEXT NOT NULL, department TEXT NOT NULL, source_url TEXT NOT NULL, title TEXT NOT NULL, payload_json TEXT NOT NULL, routed_at INTEGER NOT NULL DEFAULT(unixepoch()), PRIMARY KEY(dataset_id,department));
        """)
        opp_cols={column[1] for column in db.execute("PRAGMA table_info(opportunities)")}
        if "evidence_type" not in opp_cols: db.execute("ALTER TABLE opportunities ADD COLUMN evidence_type TEXT NOT NULL DEFAULT 'research_hypothesis'")
        db.execute("UPDATE experiments SET status='recovering',stage=NULL WHERE status='running'")
        manifest_path = REPO / "data/saudi-open-data/manifests/dataset_manifest.json"
        if manifest_path.exists():
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            db.execute("DELETE FROM dataset_intelligence_routes")
            for dataset in manifest.get("datasets", []):
                for department in dataset.get("assigned_departments", []):
                    if department not in DATA_DESTINATIONS: continue
                    payload = {"dataset_id":dataset["id"],"normalized_file":dataset["normalized_file"],"reporting_period":dataset.get("reporting_period"),
                               "geographic_coverage":dataset.get("geographic_coverage"),"limitations":dataset.get("limitations"),"evidence_class":"OFFICIAL_STATISTICAL_EXTRACT"}
                    db.execute("INSERT INTO dataset_intelligence_routes(dataset_id,department,source_url,title,payload_json) VALUES(?,?,?,?,?)",
                               (dataset["id"],department,dataset["source_url"],dataset["title"],json.dumps(payload,ensure_ascii=False)))
    task=asyncio.create_task(worker())
    try:
        yield
    finally:
        task.cancel()
        await asyncio.gather(task,return_exceptions=True)


app=FastAPI(title="MIRAYA Experiment Service",lifespan=lifespan)
_assistant = None

@app.get("/saudi-data/catalog")
def saudi_data_catalog(access=Depends(role)):
    """Official manifest plus persistent, explainable department route counts."""
    path=REPO/"data/saudi-open-data/manifests/dataset_manifest.json"
    if not path.exists(): return {"datasets":[],"status":"unavailable"}
    manifest=json.loads(path.read_text(encoding="utf-8"))
    routes=query("SELECT dataset_id,department,source_url,title,routed_at,payload_json FROM dataset_intelligence_routes ORDER BY dataset_id,department")
    for r in routes:
        r["department_name"]=DATA_DESTINATIONS.get(r["department"],r["department"])
        r["metadata"]=json.loads(r.pop("payload_json"))
    return {"datasets":manifest.get("datasets",[]),"acquisition_status":manifest.get("acquisition_status"),"routes":routes}

@app.get("/saudi-data/routes")
def saudi_data_routes():
    routes=query("SELECT dataset_id,department,source_url,title,routed_at,payload_json FROM dataset_intelligence_routes ORDER BY dataset_id,department")
    for item in routes:
        item["department_name"]=DATA_DESTINATIONS.get(item["department"],item["department"])
        item["metadata"]=json.loads(item.pop("payload_json"))
    return {"routes":routes,"destinations":DATA_DESTINATIONS}

@app.get("/saudi-data/{dataset_id}")
def saudi_data_rows(dataset_id:str,access=Depends(role)):
    """Read-only, schema-selected CSV rows from the official-data registry."""
    path=REPO/"data/saudi-open-data/manifests/dataset_manifest.json"
    if not path.exists(): raise HTTPException(404,"Saudi dataset registry unavailable")
    manifest=json.loads(path.read_text(encoding="utf-8"))
    dataset=next((d for d in manifest.get("datasets",[]) if d.get("id")==dataset_id),None)
    if dataset is None: raise HTTPException(404,"Saudi dataset not found")
    file_name=dataset.get("normalized_file","")
    if Path(file_name).name!=file_name or not file_name.endswith(".csv"): raise HTTPException(500,"Invalid dataset registry entry")
    csv_path=REPO/"data/saudi-open-data/processed"/file_name
    with csv_path.open(encoding="utf-8-sig",newline="") as f: rows=list(csv.DictReader(f))
    return {"dataset":dataset,"rows":rows,"read_only":True,"evidence_class":"OFFICIAL_STATISTICAL_EXTRACT"}

def assistant_service():
    """Load MIM-1 on demand; the pre-existing deterministic application remains available on failure."""
    global _assistant
    if _assistant is not None: return _assistant
    from services.inference.runtime import RUNTIME
    from services.orchestrator.agent import Orchestrator
    from services.engine_client import EngineBridge
    from services.knowledge.rag import KnowledgeBase
    RUNTIME.load()
    if RUNTIME.model is None:
        raise HTTPException(503,"Local MIM-1 is unavailable; the deterministic Decision Lab remains available")
    bridge=EngineBridge()
    _assistant=Orchestrator(RUNTIME,bridge,KnowledgeBase(),bridge.system_prompt(),audit=lambda e: write("INSERT INTO ai_audit(event_type,tool_name,valid,created) VALUES(?,?,?,unixepoch())",(e.get("type"),e.get("tool"),None if e.get("valid") is None else int(e["valid"]))))
    return _assistant

@app.get("/ai/status")
def ai_status(access=Depends(role)):
    from services.inference.runtime import RUNTIME, active_adapter
    adapter, version=active_adapter()
    return {**RUNTIME.health(),"configured_model":version,"adapter_configured":bool(adapter),"training":"frozen"}

@app.post("/ai/chat")
def ai_chat(body:ChatInput,access=Depends(role)):
    from services.inference.runtime import RUNTIME
    agent=assistant_service()
    history=[m.model_dump() for m in body.history]
    result=agent.run(body.message,history=history,session=access[1],lang_hint="ar" if any("\u0600"<=c<="\u06ff" for c in body.message) else "en")
    write("INSERT INTO ai_audit(event_type,tool_name,valid,created) VALUES('chat_complete',NULL,1,unixepoch())")
    result["model"]={"id":RUNTIME.info.get("model_version"),"synthetic_results_are_not_customer_validation":True}
    return result

def passport_detail(key: str, owner: str):
    rows=query("SELECT * FROM opportunities WHERE id=? AND owner=?",(key,owner))
    if not rows: raise HTTPException(404,"Opportunity passport not found")
    row=rows[0]
    row["assessments"]=query("SELECT department,status,notes,amount_halala,updated FROM opportunity_assessments WHERE opportunity_id=? ORDER BY department",(key,))
    budgets=query("SELECT * FROM opportunity_budgets WHERE opportunity_id=?",(key,))
    if budgets:
        row["budget"]=budgets[0]; row["budget"]["allocation_halala"]=json.loads(row["budget"].pop("allocation_json"))
    else: row["budget"]=None
    row["decisions"]=query("SELECT decision,rationale,actor,created FROM opportunity_decisions WHERE opportunity_id=? ORDER BY created",(key,))
    plans=query("SELECT * FROM customer_outcome_plans WHERE opportunity_id=?",(key,))
    row["outcome_plan"]={**plans[0],"measures":json.loads(plans[0].pop("measures_json"))} if plans else None
    row["audit"]=query("SELECT actor,action,detail_json,created FROM opportunity_audit WHERE opportunity_id=? ORDER BY created",(key,))
    run=query("SELECT result FROM experiments WHERE id=? AND owner=?",(row["experiment_id"],owner))
    row["simulation"]=json.loads(run[0]["result"]) if run and run[0]["result"] else None
    return row

@app.post("/opportunities/from-experiment/{experiment_id}",status_code=201)
def create_opportunity(experiment_id:str, body:PassportCreate, access=Depends(role)):
    if access[0]!="operator": raise HTTPException(403,"Operator role required")
    run=query("SELECT status,result FROM experiments WHERE id=? AND owner=?",(experiment_id,access[1]))
    if not run: raise HTTPException(404,"Experiment not found")
    if run[0]["status"]!="complete" or not run[0]["result"]: raise HTTPException(409,"Complete simulation required")
    existing=query("SELECT id FROM opportunities WHERE experiment_id=? AND owner=?",(experiment_id,access[1]))
    if existing: return passport_detail(existing[0]["id"],access[1])
    key=uuid.uuid4().hex
    with closing(database()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("INSERT INTO opportunities(id,owner,experiment_id,title,customer_evidence,evidence_type,scenario,proposed_budget_halala) VALUES(?,?,?,?,?,?,?,?)",(key,access[1],experiment_id,body.title,body.customer_evidence,body.evidence_type,body.scenario,body.proposed_budget_halala))
        db.executemany("INSERT INTO opportunity_assessments(opportunity_id,department,status) VALUES(?,?,'pending')",[(key,d) for d in DEPARTMENTS])
        db.execute("INSERT INTO opportunity_audit(opportunity_id,actor,action,detail_json) VALUES(?,?,?,?)",(key,access[1],"passport_created",json.dumps({"experiment_id":experiment_id,"scenario":body.scenario,"evidence_type":body.evidence_type,"synthetic":True})))
    return passport_detail(key,access[1])

@app.put("/opportunities/{key}/outcome-plan")
def set_outcome_plan(key:str, body:OutcomePlanInput, access=Depends(role)):
    if access[0]!="operator": raise HTTPException(403,"Operator role required")
    if not query("SELECT id FROM opportunities WHERE id=? AND owner=?",(key,access[1])): raise HTTPException(404,"Opportunity passport not found")
    latest=query("SELECT decision FROM opportunity_decisions WHERE opportunity_id=? ORDER BY created DESC LIMIT 1",(key,))
    if not latest: raise HTTPException(409,"Record an executive decision before creating the customer outcome plan")
    if latest[0]["decision"]=="hold" and body.status!="draft": raise HTTPException(409,"A held opportunity can only retain a draft outcome plan")
    with closing(database()) as db, db:
        db.execute("INSERT INTO customer_outcome_plans(opportunity_id,owner_department,cohort,hypothesis,measures_json,success_threshold,duration_days,status,updated) VALUES(?,?,?,?,?,?,?,?,unixepoch()) ON CONFLICT(opportunity_id) DO UPDATE SET owner_department=excluded.owner_department,cohort=excluded.cohort,hypothesis=excluded.hypothesis,measures_json=excluded.measures_json,success_threshold=excluded.success_threshold,duration_days=excluded.duration_days,status=excluded.status,updated=unixepoch()",(key,body.owner_department,body.cohort,body.hypothesis,json.dumps(body.measures,ensure_ascii=False),body.success_threshold,body.duration_days,body.status))
        db.execute("INSERT INTO opportunity_audit(opportunity_id,actor,action,detail_json) VALUES(?,?,?,?)",(key,access[1],"customer_outcome_plan_saved",json.dumps(body.model_dump(),ensure_ascii=False)))
    return passport_detail(key,access[1])

@app.get("/opportunities")
def list_opportunities(access=Depends(role)):
    return query("SELECT id,experiment_id,title,scenario,status,proposed_budget_halala,created FROM opportunities WHERE owner=? ORDER BY created DESC",(access[1],))

@app.get("/opportunities/{key}")
def get_opportunity(key:str,access=Depends(role)):
    return passport_detail(key,access[1])

@app.put("/opportunities/{key}/assessments/{department}")
def assess_opportunity(key:str, department:str, body:AssessmentInput, access=Depends(role)):
    if access[0]!="operator": raise HTTPException(403,"Operator role required")
    if department not in DEPARTMENTS: raise HTTPException(404,"Department not found")
    if not query("SELECT id FROM opportunities WHERE id=? AND owner=?",(key,access[1])): raise HTTPException(404,"Opportunity passport not found")
    write("UPDATE opportunity_assessments SET status=?,notes=?,amount_halala=?,updated=unixepoch() WHERE opportunity_id=? AND department=?",(body.status,body.notes,body.amount_halala,key,department))
    write("INSERT INTO opportunity_audit(opportunity_id,actor,action,detail_json) VALUES(?,?,?,?)",(key,access[1],"department_assessed",json.dumps({"department":department,"status":body.status,"amount_halala":body.amount_halala})))
    return passport_detail(key,access[1])

@app.put("/opportunities/{key}/budget")
def set_budget(key:str, body:BudgetInput, access=Depends(role)):
    if access[0]!="operator": raise HTTPException(403,"Operator role required")
    if not query("SELECT id FROM opportunities WHERE id=? AND owner=?",(key,access[1])): raise HTTPException(404,"Opportunity passport not found")
    if set(body.allocation_halala)-set(DEPARTMENTS): raise HTTPException(422,"Unknown department in allocation")
    if any(type(v) is not int or v<0 for v in body.allocation_halala.values()): raise HTTPException(422,"Allocations must be nonnegative integer halalas")
    if sum(body.allocation_halala.values())+body.reserve_halala!=body.total_halala: raise HTTPException(422,"Department allocations plus reserve must equal the total budget")
    with closing(database()) as db, db:
        db.execute("INSERT INTO opportunity_budgets(opportunity_id,total_halala,reserve_halala,allocation_json,updated) VALUES(?,?,?,?,unixepoch()) ON CONFLICT(opportunity_id) DO UPDATE SET total_halala=excluded.total_halala,reserve_halala=excluded.reserve_halala,allocation_json=excluded.allocation_json,updated=unixepoch()",(key,body.total_halala,body.reserve_halala,json.dumps(body.allocation_halala)))
        db.execute("INSERT INTO opportunity_audit(opportunity_id,actor,action,detail_json) VALUES(?,?,?,?)",(key,access[1],"budget_reconciled",json.dumps({"total_halala":body.total_halala,"reserve_halala":body.reserve_halala,"allocation_halala":body.allocation_halala})))
    return passport_detail(key,access[1])

@app.post("/opportunities/{key}/decision")
def decide_opportunity(key:str, body:DecisionInput, access=Depends(role)):
    if access[0]!="operator": raise HTTPException(403,"Operator role required")
    if not query("SELECT id FROM opportunities WHERE id=? AND owner=?",(key,access[1])): raise HTTPException(404,"Opportunity passport not found")
    if body.decision=="approve_research_pilot":
        assessments=query("SELECT department,status FROM opportunity_assessments WHERE opportunity_id=?",(key,))
        required={"hajj_umrah","finance","accounting","network","product"}
        statuses={x["department"]:x["status"] for x in assessments}
        if not required.issubset(statuses) or any(statuses[d] != "support" for d in required): raise HTTPException(409,"Hajj, Finance, Accounting, Network and Product must each explicitly support the controlled research pilot")
        if not query("SELECT opportunity_id FROM opportunity_budgets WHERE opportunity_id=?",(key,)): raise HTTPException(409,"A reconciled dedicated budget is required")
        if any(statuses[d]=="hold" for d in required): raise HTTPException(409,"A required department has placed this opportunity on hold")
    with closing(database()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("INSERT INTO opportunity_decisions(id,opportunity_id,actor,decision,rationale) VALUES(?,?,?,?,?)",(uuid.uuid4().hex,key,access[1],body.decision,body.rationale))
        db.execute("UPDATE opportunities SET status=? WHERE id=?",(body.decision,key))
        db.execute("INSERT INTO opportunity_audit(opportunity_id,actor,action,detail_json) VALUES(?,?,?,?)",(key,access[1],"executive_decision",json.dumps({"decision":body.decision,"rationale":body.rationale})))
    return passport_detail(key,access[1])


@app.get("/health")
def health():
    return {"database":query("SELECT 1 AS ready")[0]["ready"],"engine":"MIRAYA Core"}


@app.post("/experiments",status_code=202)
def submit(config:Experiment, access=Depends(role)):
    if access[0]!="operator":
        raise HTTPException(403,"Operator role required")
    key=uuid.uuid4().hex
    with closing(database()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        if db.execute("SELECT COUNT(*) FROM experiments WHERE status IN ('queued','running','recovering','cancel_requested')").fetchone()[0]>=4 or db.execute("SELECT COUNT(*) FROM experiments WHERE created>unixepoch()-60").fetchone()[0]>=12:
            raise HTTPException(429,"Experiment budget reached")
        db.execute("INSERT INTO experiments(id,config,owner,status) VALUES(?,?,?,'queued')",(key,config.model_dump_json(),access[1]))
    return {"id":key,"status":"queued"}


@app.get("/experiments")
def history(access=Depends(role)):
    return query("SELECT id,status,stage,created,error FROM experiments WHERE owner=? ORDER BY rowid DESC LIMIT 100",(access[1],))


@app.get("/experiments/{key}")
def detail(key:str,access=Depends(role)):
    rows=query("SELECT * FROM experiments WHERE id=? AND owner=?",(key,access[1]))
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


for directory in ("assets", "lab", "src", "demo", "data/saudi-open-data"):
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


@app.post("/experiments/{key}/cancel")
def cancel(key: str, access=Depends(role)):
    if access[0] != "operator":
        raise HTTPException(403, "Operator role required")
    write("""UPDATE experiments
             SET status=CASE WHEN status='running' THEN 'cancel_requested' ELSE 'cancelled' END,
                 cancel_requested_at=unixepoch(),
                 finished=CASE WHEN status='running' THEN NULL ELSE unixepoch() END
             WHERE id=? AND owner=? AND status IN ('queued','recovering','running')""", (key, access[1]))
    rows = query("SELECT status FROM experiments WHERE id=? AND owner=?", (key, access[1]))
    if not rows:
        raise HTTPException(404, "Experiment not found")
    return rows[0]
