"""Small, testable adapter around the answer-model provider."""
import json
import os
from typing import Any


class LLMUnavailableError(RuntimeError):
    pass


ANSWER_SCHEMA: dict[str, Any] = {
    "type": "OBJECT",
    "properties": {
        "answer": {"type": "STRING"},
        "answerable": {"type": "BOOLEAN"},
        "citation_chunk_ids": {"type": "ARRAY", "items": {"type": "STRING"}},
    },
    "required": ["answer", "answerable", "citation_chunk_ids"],
}


def generate_grounded_answer(prompt: str, fallback_chunk_ids: list[str]) -> dict:
    """Return validated structured data; callers never parse prose citations."""
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key or api_key.startswith("your_"):
        raise LLMUnavailableError("Gemini is not configured. Set GEMINI_API_KEY to enable answer generation.")
    try:
        from google import genai
        from google.genai import types
        client = genai.Client(api_key=api_key)
        response = client.models.generate_content(
            model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash"),
            contents=prompt,
            config=types.GenerateContentConfig(response_mime_type="application/json", response_schema=ANSWER_SCHEMA, temperature=0.1),
        )
        payload = json.loads(response.text)
    except Exception as exc:
        raise LLMUnavailableError("Gemini could not generate a structured answer. Please retry.") from exc
    answer = str(payload.get("answer", "")).strip()
    return {"answer": answer or "I couldn't find that in the selected documents.", "answerable": bool(payload.get("answerable", False)), "citation_chunk_ids": [str(item) for item in payload.get("citation_chunk_ids", [])] or fallback_chunk_ids[:1]}
