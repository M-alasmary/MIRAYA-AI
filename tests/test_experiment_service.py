import json
import os
import secrets
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from services.api.app import app, write


class ExperimentServiceTest(unittest.TestCase):
    def test_access_execution_replay_and_persistence(self):
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ,{
            "MIRAYA_DB":str(Path(directory)/"test.sqlite"),"MIRAYA_OPERATOR_TOKEN":secrets.token_hex(),
            "MIRAYA_VIEWER_TOKEN":secrets.token_hex()}):
            op={"Authorization":"Bearer "+os.environ["MIRAYA_OPERATOR_TOKEN"]}
            reader={"Authorization":"Bearer "+os.environ["MIRAYA_VIEWER_TOKEN"]}
            with TestClient(app) as c:
                self.assertEqual(c.get("/").status_code,200)
                self.assertIn("Run experiment", c.get("/lab/experiments.html").text)
                self.assertEqual(c.get("/lab/experiments.js").status_code,200)
                self.assertEqual(c.get("/data/catalog.js").status_code,200)
                self.assertEqual(c.get("/data/benchmarks/miraya-bench-v1.jsonl").status_code,404)
                self.assertEqual(c.get("/experiments").status_code,401)
                self.assertEqual(c.post("/experiments",headers=reader,json={}).status_code,403)
                self.assertEqual(c.post("/experiments",headers=op,json={"size":999999999}).status_code,422)
                self.assertEqual(c.post("/experiments",headers=op,json={"approvedEvidence":True}).status_code,422)
                ids=[c.post("/experiments",headers=op,json={}).json()["id"] for _ in range(2)]
                for _ in range(150):
                    last=c.get("/experiments/"+ids[-1],headers=reader).json()
                    if last["status"] in ("complete","failed"):
                        break
                    time.sleep(.1)
                self.assertEqual(last["status"],"complete",last.get("error"))
            with TestClient(app) as c:
                records=[c.get("/experiments/"+i,headers=reader).json()["result"]["record"] for i in ids]
                self.assertTrue(records[0]["synthetic"])
                self.assertEqual(records[0]["coreResultsHash"],records[1]["coreResultsHash"])
                self.assertEqual(len(c.get("/experiments",headers=reader).json()),2)


    def test_named_owner_cancellation_and_restart_recovery(self):
        tokens = {name: secrets.token_hex() for name in ("alice", "bob")}
        def headers(name):
            return {"Authorization": "Bearer " + tokens[name]}
        with tempfile.TemporaryDirectory() as directory, patch.dict(os.environ, {
            "MIRAYA_DB": str(Path(directory)/"test.sqlite"),
            "MIRAYA_OPERATOR_TOKENS": json.dumps(tokens)
        }):
            with TestClient(app) as c:
                identifier = c.post("/experiments", headers=headers("alice"), json={"size":10000}).json()["id"]
                self.assertEqual(c.get("/experiments/"+identifier, headers=headers("bob")).status_code,404)
                self.assertEqual(c.post("/experiments/"+identifier+"/cancel", headers=headers("bob")).status_code,404)
                path = "/experiments/"+identifier+"/cancel"
                for _ in range(2):
                    self.assertIn(c.post(path, headers=headers("alice")).json()["status"], ("cancelled","cancel_requested"))
            write("INSERT INTO experiments(id,config,owner,status) VALUES(?,?,?,'running')", ("interrupted","{}", "alice"))
            with TestClient(app) as c:
                for _ in range(100):
                    result = c.get("/experiments/interrupted",headers=headers("alice")).json()
                    if result["status"] == "complete":
                        break
                    time.sleep(.1)
                self.assertEqual(result["status"],"complete")
                canceled = c.get("/experiments/"+identifier,headers=headers("alice")).json()
                self.assertEqual(canceled["status"],"cancelled")
                self.assertIsNone(canceled["result"])

if __name__=="__main__":
    unittest.main()

