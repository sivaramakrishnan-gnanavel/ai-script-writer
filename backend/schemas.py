from typing import Any, Literal

from pydantic import BaseModel, Field


class Workspace(BaseModel):
    revision: int = Field(ge=0)
    movies: list[dict[str, Any]]


class AIInput(BaseModel):
    request_id: str | None = Field(default=None, min_length=1, max_length=100)
    project: str | None = Field(default=None, max_length=100)
    action: Literal[
        "improve",
        "shorten",
        "fix",
        "recommend",
        "chat",
        "complete",
        "generate",
        "translate",
        "insights",
    ]
    text: str = Field(default="", max_length=200000)
    context: Any = None
    language: str = Field(default="English", max_length=80)
    format: str = Field(default="Screenplay", max_length=80)


class Login(BaseModel):
    code: str
