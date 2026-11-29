import asyncio

from fastapi import APIRouter, HTTPException, Request

from backend.core.config import MAX_FILE
from backend.services.transcription import LANGUAGES, transcribe
from backend.utils.http import bounded_body

router = APIRouter()


@router.post("/api/narration/import")
async def import_source(request: Request, language: str = "English"):
    if language not in LANGUAGES:
        raise HTTPException(400, "Unsupported language")
    mime = request.headers.get("content-type", "").split(";")[0]
    if not mime.startswith(("image/", "audio/")) or mime == "image/svg+xml":
        raise HTTPException(415, "Choose a photo or audio file")
    body = await bounded_body(request, MAX_FILE)
    return await asyncio.to_thread(
        transcribe, body, mime, language, request.query_params.get("project")
    )
