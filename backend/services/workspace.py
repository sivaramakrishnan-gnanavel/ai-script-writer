import json
import re

from fastapi import HTTPException

from backend.repositories.ledger import ledger
from backend.repositories.workspace import WorkspaceRow, workspace_session
from backend.schemas import Workspace
from backend.services import billing


def workspace():
    account = billing.member.get()
    with workspace_session() as session:
        row = session.get(WorkspaceRow, 1)
        return {
            "account": account,
            "revision": row.revision if row else 0,
            "movies": json.loads(row.data)
            if row
            else (None if account == "local" else []),
        }


def validate_project(movie):
    if not isinstance(movie.get("title"), str):
        raise HTTPException(422, "Each project needs a title")
    turns = movie.get("turns")
    if not isinstance(turns, list) or not all(
        isinstance(turn, dict) and isinstance(turn.get("text"), str) for turn in turns
    ):
        raise HTTPException(422, "Narration turns must contain text")
    for field in ("versions", "reports", "comments", "chat", "sources", "bucket"):
        values = movie.get(field, [])
        if not isinstance(values, list) or not all(isinstance(v, dict) for v in values):
            raise HTTPException(422, f"Invalid project {field}")
    for field in ("done", "docs", "drafts", "notes", "locations"):
        if not isinstance(movie.get(field, {}), dict):
            raise HTTPException(422, f"Invalid project {field}")
    for field in ("docs", "locations"):
        if not all(isinstance(value, str) for value in movie.get(field, {}).values()):
            raise HTTPException(422, f"Project {field} values must be text")
    for report in movie.get("reports", []):
        blocks = report.get("draft", [])
        if (
            not isinstance(report.get("html", ""), str)
            or not isinstance(blocks, list)
            or not all(
                isinstance(block, dict) and isinstance(block.get("text"), str)
                for block in blocks
            )
        ):
            raise HTTPException(422, "Invalid report content")
    for field in ("kind", "language", "type"):
        if field in movie and not isinstance(movie[field], str):
            raise HTTPException(422, f"Invalid project {field}")
    for field, keys in (
        ("sources", ("id", "name", "type", "text")),
        ("bucket", ("t",)),
        ("chat", ("t",)),
    ):
        if any(
            not all(isinstance(item.get(key), str) for key in keys)
            for item in movie.get(field, [])
        ):
            raise HTTPException(422, f"Invalid project {field} entry")
    if type(movie.get("step", 1)) is not int or not 1 <= movie.get("step", 1) <= 4:
        raise HTTPException(422, "Invalid project step")
    if type(movie.get("archived", False)) is not bool:
        raise HTTPException(422, "Invalid project archive status")


def save(payload: Workspace):
    ids = [m.get("id") for m in payload.movies]
    if any(
        not isinstance(i, str) or not re.fullmatch(r"[\w-]{1,100}", i) for i in ids
    ) or len(set(ids)) != len(ids):
        raise HTTPException(422, "Projects must have unique IDs")
    for movie in payload.movies:
        validate_project(movie)
    with workspace_session(write=True) as session:
        row = session.get(WorkspaceRow, 1)
        revision = row.revision if row else 0
        if payload.revision != revision:
            raise HTTPException(
                409,
                "This workspace changed in another tab. Compare your edits with the server copy.",
            )
        with ledger() as repo:
            plan, _, _ = billing.subscription(repo)
        existing = (
            {m["id"] for m in json.loads(row.data) if not m.get("archived")}
            if row
            else set()
        )
        counted = {m["id"] for m in payload.movies if not m.get("archived")}
        if billing.member.get() == "local":
            counted -= {"m1", "m2", "m3", "sample-last-platform", "sample-morning-filter"}
        if counted - existing and len(counted) > billing.PLANS[plan]["projects"]:
            raise HTTPException(403, "Project limit reached. Open Plans & usage.")
        revision += 1
        session.merge(
            WorkspaceRow(
                id=1,
                revision=revision,
                data=json.dumps(payload.movies, ensure_ascii=False),
            )
        )
    return {"revision": revision}
