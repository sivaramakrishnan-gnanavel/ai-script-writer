import json
import os
from collections.abc import Callable
from functools import partial
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from backend.providers import llm
from backend.schemas import AIInput
from backend.services import billing
from backend.services.writing import cached_translation, generate_response, run_ai

router = APIRouter()


def writing_provider() -> Callable[[str], dict]:
    return llm.llm


router.add_api_route(
    "/api/ai/translations/{request_id}", cached_translation, methods=["GET"]
)


@router.post("/api/ai")
def ai(
    data: AIInput, generate: Annotated[Callable[[str], dict], Depends(writing_provider)]
):
    return run_ai(data, generate)


@router.post("/api/ai/chat/stream")
async def chat_stream(data: AIInput):
    if data.action != "chat":
        raise HTTPException(422, "Expected a chat request.")

    def event(kind, **fields):
        return json.dumps({"type": kind, **fields}, ensure_ascii=False) + "\n"

    async def events():
        try:
            with billing.charge("chat", "edits", 1, data.project):
                yield event("status", message="Reading your question and draft")
                key = os.getenv("OPENAI_API_KEY", "").strip()
                provider = os.getenv("AI_PROVIDER", "openai")
                sent = False
                if provider == "openai" and key:
                    try:
                        async for text in llm.openai_chat_chunks(
                            "Answer the writing question. Use concise paragraphs or plain-text lists.\nInput: "
                            + data.model_dump_json(),
                            key,
                        ):
                            sent = True
                            yield event("delta", text=text)
                    except HTTPException:
                        if sent or not llm.gemini.api_key():
                            raise
                        yield event("status", message="Trying the backup provider")
                        generate = partial(llm.gemini.generate, llm.SYSTEM)
                    else:
                        generate = None
                else:
                    generate = llm.llm

                if generate is not None:
                    reply = await run_in_threadpool(generate_response, data, generate)
                    yield event("delta", text=reply["text"])
            yield event("done")
        except HTTPException as exc:
            yield event("error", status=exc.status_code, message=str(exc.detail))

    return StreamingResponse(
        events(),
        media_type="application/x-ndjson",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )
