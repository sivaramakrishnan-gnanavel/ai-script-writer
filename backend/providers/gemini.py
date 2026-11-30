"""Server-side Google Gemini Developer API integration."""

import base64
import json
import os
from urllib.error import HTTPError, URLError
from urllib.parse import quote
from urllib.request import Request, urlopen

from fastapi import HTTPException

from backend.services import billing


def api_key():
    return os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY")


def generate(system, prompt, media=None):
    key = api_key()
    if not key:
        raise HTTPException(
            503, "Set GEMINI_API_KEY in backend/.env and restart Movie Labs."
        )
    model = os.getenv("GEMINI_MODEL") or "gemini-3.1-flash-lite"
    parts = [{"text": prompt}]
    if media:
        mime, body = media
        parts.append(
            {
                "inlineData": {
                    "mimeType": mime,
                    "data": base64.b64encode(body).decode("ascii"),
                }
            }
        )
    payload = {
        "systemInstruction": {"parts": [{"text": system}]},
        "contents": [{"role": "user", "parts": parts}],
        "generationConfig": {"responseMimeType": "application/json"},
    }
    # Retry only a definitive upstream unavailability response. Timeouts can
    # follow a completed generation and must not silently trigger a second call.
    fallback = os.getenv(
        "GEMINI_FALLBACK_MODEL",
        "gemini-flash-lite-latest" if model == "gemini-3.1-flash-lite" else "",
    )
    models = [model] + ([fallback] if fallback and fallback != model else [])
    try:
        for index, candidate_model in enumerate(models):
            request = Request(
                "https://generativelanguage.googleapis.com/v1beta/models/"
                + quote(candidate_model, safe="")
                + ":generateContent",
                data=json.dumps(payload).encode(),
                headers={"Content-Type": "application/json", "x-goog-api-key": key},
            )
            try:
                with urlopen(request, timeout=90) as response:
                    data = json.load(response)
                break
            except HTTPError as exc:
                if exc.code != 503 or index == len(models) - 1:
                    raise
                exc.close()
        billing.tokens(data.get("usageMetadata", {}))
        candidate = data["candidates"][0]["content"]["parts"]
        result = json.loads(
            "".join(p.get("text", "") for p in candidate if not p.get("thought"))
        )
        if not isinstance(result, dict):
            raise TypeError("Expected JSON object")
        return result
    except HTTPError as exc:
        exc.close()
        if exc.code in (500, 502, 503):
            raise HTTPException(
                503, "Google's writing model is temporarily busy. Please retry shortly."
            ) from exc
        if exc.code == 429:
            raise HTTPException(
                429, "Google quota reached. Retry later or check your AI Studio quota."
            ) from exc
        if exc.code in (401, 403):
            raise HTTPException(
                502, "Google rejected the backend API credentials."
            ) from exc
        raise HTTPException(
            502,
            f"Google rejected the request (HTTP {exc.code}). Check the model and input format.",
        ) from exc
    except (OSError, URLError, ValueError, KeyError, IndexError, TypeError) as exc:
        raise HTTPException(
            502, "Gemini was unavailable or returned an incomplete answer."
        ) from exc
