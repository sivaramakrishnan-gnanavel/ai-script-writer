import base64
import os
import subprocess
import sys
import tempfile
from pathlib import Path

from fastapi import HTTPException

from backend.core.config import ROOT
from backend.providers import gemini
from backend.providers.llm import SYSTEM, llm
from backend.services import billing
from backend.utils.media import minutes

LANGUAGES = {
    "English": ("eng", "en"),
    "தமிழ்": ("tam", "ta"),
    "हिन्दी": ("hin", "hi"),
    "తెలుగు": ("tel", "te"),
    "മലയാളം": ("mal", "ml"),
    "Français": ("fra", "fr"),
    "Español": ("spa", "es"),
}


def convert(body, mime, language):
    provider = os.getenv("AI_TRANSCRIPTION_PROVIDER") or os.getenv("AI_PROVIDER", "openai")
    if provider == "google":
        prompt = (
            f"Transcribe this source in its original language. Expected language: {language}. "
            'Preserve paragraphs and names, mark unclear words [unclear], and return {"text":"..."}.'
        )
        result = gemini.generate(SYSTEM, prompt, (mime, body))
        if not isinstance(result.get("text"), str) or not result["text"].strip():
            raise HTTPException(422, "No readable or audible text found.")
        return {"text": result["text"], "engine": "gemini", "reviewRequired": True}

    if (
        mime.startswith("image/")
        and os.environ.get("AI_VISION", "false").lower() == "true"
    ):
        result = llm(
            'Transcribe this page exactly in its original language. Preserve paragraphs. Mark illegible words [unclear]. Do not invent words. Return {"text":"transcription"}.',
            "data:" + mime + ";base64," + base64.b64encode(body).decode(),
        )
        if not isinstance(result.get("text"), str):
            raise HTTPException(502, "Invalid transcription")
        return {"text": result["text"], "engine": "vision", "reviewRequired": True}
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / "source"
        path.write_bytes(body)
        audio = mime.startswith("audio/")
        command = (
            [
                os.environ.get("WHISPER_PYTHON", sys.executable),
                str(ROOT / "backend/workers/whisper.py"),
                str(path),
                LANGUAGES[language][1],
            ]
            if audio
            else ["tesseract", str(path), "stdout", "-l", LANGUAGES[language][0]]
        )
        try:
            result = subprocess.run(
                command, capture_output=True, text=True, timeout=180, check=True
            )
        except (OSError, subprocess.SubprocessError) as exc:
            raise HTTPException(
                422,
                "Conversion failed. Check the audio model or OCR language pack, or correct the text manually.",
            ) from exc
    if not result.stdout.strip():
        raise HTTPException(422, "No readable text found. Try a clearer source.")
    return {
        "text": result.stdout.strip(),
        "engine": "whisper" if audio else "tesseract",
        "reviewRequired": True,
    }


def transcribe(body, mime, language, project):
    metric = "minutes" if mime.startswith("audio/") else "photos"
    units = minutes(body) if metric == "minutes" else 1
    with billing.charge("transcription", metric, units, project):
        return convert(body, mime, language)
