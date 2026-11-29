import re

from fastapi import APIRouter, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

from backend.core.config import MAX_FILE
from backend.repositories.workspace import delete_asset, put_asset, read_asset
from backend.utils.http import bounded_body

router = APIRouter()


def asset_id(value):
    if not re.fullmatch(r"[\w-]{1,100}", value):
        raise HTTPException(400, "Invalid asset ID")
    return value


@router.put("/api/files/{file_id}")
async def upload(file_id: str, request: Request):
    asset_id(file_id)
    mime = request.headers.get("content-type", "").split(";")[0]
    if not mime.startswith(("image/", "audio/")) or mime == "image/svg+xml":
        raise HTTPException(415, "Choose a raster photo or audio recording")
    body = await bounded_body(request, MAX_FILE)
    if not body:
        raise HTTPException(422, "The file is empty")
    await run_in_threadpool(put_asset, file_id, mime, body)
    return {"id": file_id, "size": len(body)}


@router.get("/api/files/{file_id}")
def get_file(file_id: str):
    row = read_asset(asset_id(file_id))
    if not row:
        raise HTTPException(404, "Original file not found")
    return Response(
        row[1], media_type=row[0], headers={"Cache-Control": "private, max-age=3600"}
    )


@router.delete("/api/files/{file_id}")
def delete_file(file_id: str):
    return {"deleted": delete_asset(asset_id(file_id))}
