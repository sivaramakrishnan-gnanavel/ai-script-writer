from fastapi import APIRouter, HTTPException, Request
from starlette.concurrency import run_in_threadpool

from backend.schemas import Workspace
from backend.services.workspace import save, workspace
from backend.utils.http import bounded_body

router = APIRouter()
router.add_api_route("/api/workspace", workspace, methods=["GET"])


@router.put("/api/workspace")
async def save_workspace(request: Request):
    try:
        payload = Workspace.model_validate_json(
            await bounded_body(request, 20 * 1024 * 1024)
        )
    except (ValueError, TypeError) as exc:
        raise HTTPException(422, "Invalid workspace") from exc
    return await run_in_threadpool(save, payload)
