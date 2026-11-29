import base64
import json
import os
import time
from urllib.parse import quote
from urllib.request import Request as URLRequest
from urllib.request import urlopen

from fastapi import HTTPException


def configured(plan):
    return all(
        os.getenv(k)
        for k in (
            "RAZORPAY_KEY_ID",
            "RAZORPAY_KEY_SECRET",
            "RAZORPAY_WEBHOOK_SECRET",
            "RAZORPAY_PLAN_" + plan.upper(),
        )
    )


def subscription_request(path="", payload=None):
    auth = base64.b64encode(
        (
            os.environ["RAZORPAY_KEY_ID"] + ":" + os.environ["RAZORPAY_KEY_SECRET"]
        ).encode()
    ).decode()
    req = URLRequest(
        "https://api.razorpay.com/v1/subscriptions" + path,
        data=json.dumps(payload).encode() if payload is not None else None,
        headers={
            "Authorization": "Basic " + auth,
            "Content-Type": "application/json",
        },
    )
    try:
        with urlopen(req, timeout=12) as res:
            data = json.load(res)
        if not isinstance(data, dict):
            raise TypeError("Expected a subscription object")
        return data
    except (OSError, TypeError, ValueError) as exc:
        raise HTTPException(502, "Razorpay subscription is unavailable.") from exc


def create_subscription(plan):
    data = subscription_request(
        payload={
            "plan_id": os.environ["RAZORPAY_PLAN_" + plan.upper()],
            "total_count": 12,
            "quantity": 1,
            "expire_by": int(time.time()) + 86400,
        }
    )
    subscription_id, url = data.get("id"), data.get("short_url")
    if (
        not isinstance(subscription_id, str)
        or not subscription_id
        or not (isinstance(url, str) and url.startswith("https://"))
    ):
        raise HTTPException(502, "Razorpay did not return a checkout link.")
    return subscription_id, url


def fetch_subscription(subscription_id):
    data = subscription_request("/" + quote(subscription_id, safe=""))
    if data.get("id") != subscription_id or not isinstance(data.get("status"), str):
        raise HTTPException(502, "Razorpay returned invalid subscription details.")
    return data
