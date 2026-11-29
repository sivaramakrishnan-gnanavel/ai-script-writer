from fastapi import APIRouter, Request, Response
from starlette.concurrency import run_in_threadpool

from backend.core.plans import PLANS
from backend.schemas import Login
from backend.services import accounts, billing
from backend.utils.http import bounded_body

router = APIRouter(prefix="/api/billing")


@router.post("/login")
def login(data: Login, request: Request, response: Response):
    token = accounts.login(data.code)
    response.set_cookie(
        "studio_session",
        token,
        httponly=True,
        samesite="strict",
        secure=request.url.scheme == "https",
        max_age=accounts.SESSION_SECONDS,
    )
    return {"signedIn": True}


@router.post("/logout")
def logout(request: Request, response: Response):
    accounts.logout(request.cookies.get("studio_session", ""))
    response.delete_cookie("studio_session")
    return {"signedIn": False}


@router.get("/plans")
def plans():
    return {"plans": PLANS}


router.add_api_route("", billing.summary, methods=["GET"])
router.add_api_route("/checkout/{plan}", billing.checkout, methods=["POST"])


@router.post("/webhook")
async def webhook(request: Request):
    body = await bounded_body(request, 1024 * 1024)
    return await run_in_threadpool(
        billing.process_webhook, body, request.headers.get("x-razorpay-signature", "")
    )
