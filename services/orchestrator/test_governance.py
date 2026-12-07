import unittest

from services.orchestrator.agent import Orchestrator
from services.knowledge.rag import KnowledgeBase


class GovernanceTests(unittest.TestCase):
    def test_ungrounded_numbers_withhold_the_entire_answer(self):
        answer, report = Orchestrator.govern("Market size is 1338 customers in 2023.", ["Retrieved: source SA-01 says the market is under study."], False, "Summarize the source")
        self.assertEqual(answer, "I withheld the response because some numbers could not be verified against tool results. Please narrow the request or inspect the retrieved source directly.")
        self.assertEqual(report["ungrounded_numbers"], ["1338", "2023"])
        self.assertTrue(report["response_withheld"])

    def test_grounded_numbers_and_synthetic_hold_are_preserved(self):
        answer, report = Orchestrator.govern("The illustrative scenario modeled 100 customers.", ["Simulated 100 synthetic customers."], True, "Analyze this run")
        self.assertTrue(report["grounded"])
        self.assertTrue(report["hold_enforced"])
        self.assertIn("HOLD FOR CUSTOMER VALIDATION", answer)

    def test_official_source_search_excludes_internal_docs_and_honors_source_id(self):
        kb=KnowledgeBase()
        rows=kb.search("official source Saudi telecom",5)
        self.assertTrue(rows)
        self.assertTrue(all(row["collection"]=="official" for row in rows))
        exact=kb.search("official source SRC-CST Saudi telecom",5)
        self.assertTrue(exact)
        self.assertTrue(all(row["id"].startswith("SRC-CST-") for row in exact))

    def test_official_answer_is_withheld_when_no_source_was_retrieved(self):
        class Runtime:
            def generate(self,*args,**kwargs):
                return {"text":"Market size is 1338 in 2023.","new_tokens":5,"ttft_s":0,"tokens_per_s":1,"seconds":1}
        class Bridge:
            def validate_args(self,*args): return []
        class Knowledge:
            def search(self,*args,**kwargs): return []
        result=Orchestrator(Runtime(),Bridge(),Knowledge(),"test").run("Find an official source about the Saudi telecom market.")
        self.assertIn("could not retrieve a matching official source",result["answer"])
        self.assertIn("source_answer_withheld",[event["type"] for event in result["events"]])

    def test_saudi_statistical_retrieval_keeps_source_period_denominator_and_value(self):
        kb=KnowledgeBase()
        hits=kb.search("CST Hajj mobile data consumption per user",5)
        row=next((x for x in hits if x.get("dataset_id")=="DS06"),None)
        self.assertIsNotNone(row)
        self.assertIn("1259",row["text"])
        self.assertIn("2025 / 1446H",row["text"])
        self.assertIn("Users during Hajj season",row["text"])
        self.assertTrue(row["url"].startswith("https://www.cst.gov.sa/"))
        self.assertEqual(row["evidence_class"],"OFFICIAL_STATISTICAL_EXTRACT")


if __name__ == "__main__":
    unittest.main()
