"""Focused API tests for the persisted enterprise decision workflow."""
import json
import os
import tempfile
import unittest
import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from services.api import app as api


class EnterpriseWorkflowTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.db=Path(self.tmp.name)/"workflow.sqlite"
        os.environ["MIRAYA_DB"]=str(self.db)
        os.environ["MIRAYA_OPERATOR_TOKEN"]="test-operator"
        self.client=TestClient(api.app)
        self.client.__enter__()
        self.headers={"Authorization":"Bearer test-operator"}
        self.experiment=uuid.uuid4().hex
        with api.database() as db:
            db.execute("INSERT INTO experiments(id,config,status,result,owner) VALUES(?,?,?,?,?)",(self.experiment,json.dumps({"preset":"pilgrims"}),"complete",json.dumps({"record":{"synthetic":True,"report":"Synthetic simulation evidence"}}),"shared"))

    def tearDown(self):
        self.client.__exit__(None,None,None)
        for key in ("MIRAYA_DB","MIRAYA_OPERATOR_TOKEN"):
            os.environ.pop(key,None)
        self.tmp.cleanup()

    def create(self):
        response=self.client.post(f"/opportunities/from-experiment/{self.experiment}",headers=self.headers,json={"title":"Pilgrim connectivity pilot","customer_evidence":"Synthetic hypothesis to validate with customer interviews.","scenario":"hajj"})
        self.assertEqual(response.status_code,201,response.text)
        return response.json()

    def test_requires_completed_owned_synthetic_simulation(self):
        response=self.client.post("/opportunities/from-experiment/unknown",headers=self.headers,json={"title":"A valid title","customer_evidence":"This is sufficiently long evidence."})
        self.assertEqual(response.status_code,404)
        p=self.create()
        self.assertEqual(p["experiment_id"],self.experiment)
        self.assertTrue(p["simulation"]["record"]["synthetic"])
        self.assertEqual(len(p["assessments"]),8)

    def test_budget_reconciles_and_decision_is_gated_and_persistent(self):
        p=self.create(); key=p["id"]
        decision={"decision":"approve_research_pilot","rationale":"Authorize only a controlled customer research pilot."}
        self.assertEqual(self.client.post(f"/opportunities/{key}/decision",headers=self.headers,json=decision).status_code,409)
        bad={"total_halala":10000,"reserve_halala":1000,"allocation_halala":{"finance":8000}}
        self.assertEqual(self.client.put(f"/opportunities/{key}/budget",headers=self.headers,json=bad).status_code,422)
        good={"total_halala":10000,"reserve_halala":1000,"allocation_halala":{"finance":9000}}
        self.assertEqual(self.client.put(f"/opportunities/{key}/budget",headers=self.headers,json=good).status_code,200)
        for dept in ("hajj_umrah","finance","accounting","network","product"):
            r=self.client.put(f"/opportunities/{key}/assessments/{dept}",headers=self.headers,json={"status":"support","notes":"Supports controlled research pilot.","amount_halala":0})
            self.assertEqual(r.status_code,200,r.text)
        final=self.client.post(f"/opportunities/{key}/decision",headers=self.headers,json=decision)
        self.assertEqual(final.status_code,200,final.text)
        self.assertEqual(final.json()["status"],"approve_research_pilot")
        self.assertTrue(any(x["action"]=="executive_decision" for x in final.json()["audit"]))
        self.assertEqual(self.client.get(f"/opportunities/{key}",headers=self.headers).json()["budget"]["total_halala"],10000)

    def test_strict_payload_schema_and_viewer_cannot_mutate(self):
        bad=self.client.post(f"/opportunities/from-experiment/{self.experiment}",headers=self.headers,json={"title":"A valid title","customer_evidence":"Sufficiently long evidence.","freeform_action":"delete"})
        self.assertEqual(bad.status_code,422)
        os.environ["MIRAYA_VIEWER_TOKEN"]="test-viewer"
        viewer={"Authorization":"Bearer test-viewer"}
        self.assertEqual(self.client.post(f"/opportunities/from-experiment/{self.experiment}",headers=viewer,json={"title":"A valid title","customer_evidence":"Sufficiently long evidence."}).status_code,403)

    def test_saudi_dataset_catalog_rows_and_persistent_routing(self):
        catalog=self.client.get("/saudi-data/catalog",headers=self.headers)
        self.assertEqual(catalog.status_code,200)
        self.assertEqual(catalog.json()["acquisition_status"]["normalized_tables"],10)
        self.assertEqual(catalog.json()["acquisition_status"]["distinct_official_source_products"],8)
        routes=self.client.get("/saudi-data/routes")
        self.assertEqual(routes.status_code,200)
        self.assertTrue(any(x["department"]=="marketing" for x in routes.json()["routes"]))
        self.assertTrue(any(x["department"]=="data_science" for x in routes.json()["routes"]))
        self.assertEqual(self.client.get("/saudi-data/DS03").status_code,401)
        rows=self.client.get("/saudi-data/DS03",headers=self.headers)
        self.assertEqual(rows.status_code,200)
        self.assertEqual(len(rows.json()["rows"]),17)
        self.assertTrue(rows.json()["read_only"])
        self.assertEqual(self.client.get("/saudi-data/unknown",headers=self.headers).status_code,404)

    def test_outcome_plan_requires_decision_and_persists_measures(self):
        p=self.create(); key=p["id"]
        payload={"owner_department":"hajj_umrah","cohort":"Consenting research participants","hypothesis":"Multilingual onboarding may improve comprehension.","measures":["activation","comprehension"],"success_threshold":"Pre-register with study owner","duration_days":30,"status":"draft"}
        self.assertEqual(self.client.put(f"/opportunities/{key}/outcome-plan",headers=self.headers,json=payload).status_code,409)
        self.client.post(f"/opportunities/{key}/decision",headers=self.headers,json={"decision":"hold","rationale":"Synthetic evidence only; awaiting customer validation."})
        response=self.client.put(f"/opportunities/{key}/outcome-plan",headers=self.headers,json=payload)
        self.assertEqual(response.status_code,200,response.text)
        self.assertEqual(response.json()["outcome_plan"]["measures"],["activation","comprehension"])
        payload["status"]="ready_for_research"
        self.assertEqual(self.client.put(f"/opportunities/{key}/outcome-plan",headers=self.headers,json=payload).status_code,409)


if __name__=="__main__": unittest.main()
