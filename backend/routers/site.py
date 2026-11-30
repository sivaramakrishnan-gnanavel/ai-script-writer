import os

from fastapi import APIRouter, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import text

from backend.core.config import ROOT
from backend.providers import gemini
from backend.repositories.workspace import workspace_session

router = APIRouter()


@router.get("/api/health")
def health():
    with workspace_session() as db:
        db.execute(text("SELECT 1"))
    provider = os.getenv("AI_PROVIDER", "google")
    if provider == "google":
        configured = bool(gemini.api_key() or os.getenv("OPENAI_API_KEY", "").strip())
        missing = "Set GEMINI_API_KEY or OPENAI_API_KEY in backend/.env and restart the app."
    elif provider == "openai":
        configured = bool(os.getenv("OPENAI_API_KEY", "").strip())
        missing = "OpenAI API key not added. Set OPENAI_API_KEY in backend/.env and restart the app."
    else:
        configured = bool(os.getenv("AI_MODEL") and os.getenv("AI_BASE_URL"))
        missing = "AI provider not configured. Set AI_MODEL and AI_BASE_URL in backend/.env."

    return {
        "status": "ok",
        "aiConfigured": configured,
        "aiSetupMessage": None if configured else missing,
        "provider": provider,
        "storage": "sqlite",
    }


@router.get("/{path:path}")
def frontend(path: str):
    if path.startswith("api/"):
        raise HTTPException(404, "API route not found")
    directory = (ROOT / "frontend/dist").resolve()
    target = (directory / path).resolve()
    if not target.is_relative_to(directory):
        raise HTTPException(404)
    if not target.is_file():
        target = directory / "index.html"
    if not target.exists():
        raise HTTPException(503, "Build the frontend with yarn build first")
    return FileResponse(target)
