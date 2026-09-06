"""Offline retrieval benchmark. It intentionally never calls Gemini."""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parents[1]))
from rag_query import retrieve_hybrid

def main(path="benchmark.json"):
    suite = json.loads(Path(path).read_text())
    scored = []
    for case in suite["cases"]:
        # In CI/demo setup replace demo IDs with collections created by seed_demo.py.
        try:
            rows = retrieve_hybrid(case["question"], [{"document_id": case["documentId"], "collection_name": f"doc_{case['documentId']}", "document_name": case["documentId"]}])
        except ValueError:
            continue
        pages = {row["page"] for row in rows}; expected = set(case["expectedPages"])
        scored.append({"id": case["id"], "recallAtK": 1.0 if not expected or expected & pages else 0.0, "mrr": next((1/(i+1) for i, row in enumerate(rows) if row["page"] in expected), 0.0)})
    if not scored: raise SystemExit("No benchmark collections found. Ingest the safe demo PDFs first.")
    print(json.dumps({"cases": len(scored), "recallAtK": round(sum(x["recallAtK"] for x in scored)/len(scored), 3), "mrr": round(sum(x["mrr"] for x in scored)/len(scored), 3), "results": scored}, indent=2))

if __name__ == "__main__": main(sys.argv[1] if len(sys.argv) > 1 else "benchmark.json")
