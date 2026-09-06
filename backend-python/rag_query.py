import os
import re
import time
import chromadb
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer
from llm_provider import LLMUnavailableError, generate_grounded_answer
from prompts import RAG_SYSTEM_PROMPT

embedding_model = SentenceTransformer(os.getenv("EMBEDDING_MODEL", "all-MiniLM-L6-v2"))
chroma_client = chromadb.PersistentClient(path=os.getenv("CHROMA_PERSIST_DIR", "./chroma_db"))
TOP_K = int(os.getenv("RAG_TOP_K", "8"))
MIN_CONFIDENCE = float(os.getenv("RAG_MIN_CONFIDENCE", "0.28"))

def _tokens(text): return re.findall(r"[a-z0-9]+", text.lower())

def _collection_candidates(collection_name, question, document_id="", document_name=""):
    try: collection = chroma_client.get_collection(name=collection_name)
    except Exception as exc: raise ValueError(f"Document collection '{collection_name}' not found. Please re-ingest the document.") from exc
    vector = embedding_model.encode([question]).tolist()[0]
    semantic = collection.query(query_embeddings=[vector], n_results=TOP_K, include=["documents", "metadatas", "distances"])
    rows = collection.get(include=["documents", "metadatas"])
    docs, metas, ids = rows.get("documents", []), rows.get("metadatas", []), rows.get("ids", [])
    if not docs: return []
    semantic_rank = {cid: (rank, max(0., 1.-float(distance))) for rank, (cid, distance) in enumerate(zip(semantic.get("ids", [[]])[0], semantic.get("distances", [[]])[0]), 1)}
    lexical_scores = BM25Okapi([_tokens(text) for text in docs]).get_scores(_tokens(question))
    lexical_rank = {ids[idx]: rank for rank, idx in enumerate(sorted(range(len(docs)), key=lambda i: lexical_scores[i], reverse=True), 1)}
    candidates = []
    for i, cid in enumerate(ids):
        sem_rank, semantic_score = semantic_rank.get(cid, (TOP_K * 3, 0.))
        lex_rank = lexical_rank.get(cid, len(ids))
        candidates.append({"chunkId": cid, "text": docs[i], "page": metas[i].get("page", 1), "documentId": document_id or metas[i].get("document_id", ""), "documentName": document_name, "semanticScore": round(semantic_score, 4), "score": 1/(60+sem_rank)+1/(60+lex_rank)})
    return sorted(candidates, key=lambda row: row["score"], reverse=True)[:TOP_K]

def retrieve_hybrid(question, documents):
    seen, candidates = set(), []
    for document in documents:
        for item in _collection_candidates(**document, question=question):
            fingerprint = re.sub(r"\s+", " ", item["text"].strip().lower())
            if fingerprint not in seen: seen.add(fingerprint); candidates.append(item)
    return sorted(candidates, key=lambda row: row["score"], reverse=True)[:TOP_K]

def query_rag(question, documents, chat_history=None):
    started = time.perf_counter(); candidates = retrieve_hybrid(question, documents)
    confidence = round(min(1., max(0., (candidates[0]["semanticScore"] if candidates else 0.)*.8 + min(len({x["page"] for x in candidates})/3, 1)*.2)), 2)
    metrics = lambda: {"candidateCount": len(candidates), "latencyMs": round((time.perf_counter()-started)*1000)}
    if not candidates or confidence < MIN_CONFIDENCE:
        return {"answer": "I couldn't find that in the selected documents.", "grounded": False, "confidence": confidence, "citations": [], "retrievalMetrics": metrics()}
    context = "\n\n".join(f"[chunk_id={x['chunkId']} | {x['documentName'] or 'Document'} | page={x['page']}]\n{x['text']}" for x in candidates)
    history = "\n".join(f"{x.get('role','user').title()}: {x.get('content','')}" for x in (chat_history or [])[-6:]) or "None"
    generated = generate_grounded_answer(RAG_SYSTEM_PROMPT.format(context=context, chat_history=history, question=question), [x["chunkId"] for x in candidates])
    by_id = {x["chunkId"]: x for x in candidates}; cited = [by_id[x] for x in generated["citation_chunk_ids"] if x in by_id]
    if not generated["answerable"] or not cited:
        return {"answer": "I couldn't find that in the selected documents.", "grounded": False, "confidence": confidence, "citations": [], "retrievalMetrics": metrics()}
    citations = [{"documentId": x["documentId"], "documentName": x["documentName"], "page": x["page"], "chunkId": x["chunkId"], "excerpt": x["text"][:500], "score": round(x["semanticScore"], 2)} for x in cited]
    return {"answer": generated["answer"], "grounded": True, "confidence": confidence, "citations": citations, "retrievalMetrics": metrics()}
