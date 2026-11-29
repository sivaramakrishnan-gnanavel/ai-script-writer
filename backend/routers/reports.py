from fastapi import APIRouter

from backend.services.reports import export

router = APIRouter()
router.add_api_route(
    "/api/projects/{project_id}/reports/{index}/export", export, methods=["GET"]
)
