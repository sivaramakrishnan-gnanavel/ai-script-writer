from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends

from backend.providers import llm
from backend.schemas import AIInput
from backend.services.writing import cached_translation, run_ai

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
