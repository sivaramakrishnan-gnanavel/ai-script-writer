import hmac
import json
import os
import time
from contextlib import contextmanager
from contextvars import ContextVar

from fastapi import HTTPException

from backend.core.identity import member
from backend.core.plans import PLANS
from backend.providers import razorpay
from backend.repositories.ledger import UnmatchedPayment, Usage, ledger

event = ContextVar("usage_event", default=None)
PAID_PLANS = ("creator", "pro")
ENDED_SUBSCRIPTIONS = {"cancelled", "completed", "expired"}


def subscription(repo):
    account = repo.account(member.get())
    return (
        (account.plan, account.start, account.end)
        if account and account.end > time.time()
        else ("trial", 0, 0)
    )


def summary():
    with ledger() as repo:
        plan, start, end = subscription(repo)
        return {
            "account": member.get(),
            "plan": plan,
            "plans": PLANS,
            "usage": repo.usage_counts(member.get(), start),
            "renews": end,
            "checkout": {plan: bool(razorpay.configured(plan)) for plan in PAID_PLANS},
        }


@contextmanager
def charge(action, metric, units, project=None, complete=None):
    local_writing_with_own_key = (
        member.get() == "local"
        and os.getenv("MOVIELABS_PILOT") != "1"
        and metric in ("edits", "pages")
        and os.getenv("AI_PROVIDER", "openai") in ("google", "openai")
        and bool(os.getenv("OPENAI_API_KEY", "").strip())
    )
    with ledger(write=True) as repo:
        repo.expire_reservations(member.get(), time.time() - 900)
        plan, start, _ = subscription(repo)
        used = repo.usage_counts(member.get(), start)
        if (
            not local_writing_with_own_key
            and used.get(metric, 0) + units > PLANS[plan][metric]
        ) or (
            plan == "trial"
            and (
                (metric == "minutes" and used.get("photos"))
                or (metric == "photos" and used.get("minutes"))
            )
        ):
            raise HTTPException(
                403,
                "Your studio plan allowance is exhausted. Check Pricing for plan options.",
            )
        ident = repo.reserve(
            Usage(
                account=member.get(),
                period=start,
                action=action,
                metric=metric,
                units=units,
                status="pending",
                at=int(time.time()),
                project=project,
            )
        )
    ctx = event.set(ident)
    status = "failed"
    try:
        yield
        status = "done"
    finally:
        event.reset(ctx)
        try:
            with ledger(write=True) as repo:
                repo.finish_usage(ident, status)
                if status == "done" and complete is not None:
                    complete(repo)
        except Exception:
            # A failed completion must not leave a charged result that cannot
            # be recovered. The completion transaction has rolled back.
            with ledger(write=True) as repo:
                repo.finish_usage(ident, "failed")
            raise


def tokens(metadata):
    if event.get():
        with ledger() as repo:
            repo.set_usage_tokens(event.get(), json.dumps(metadata))


def checkout(plan: str):
    if plan not in PAID_PLANS:
        raise HTTPException(400, "Unknown paid plan.")
    if not razorpay.configured(plan):
        raise HTTPException(503, "Checkout is awaiting merchant configuration.")
    account_id = member.get()
    while True:
        with ledger() as repo:
            if subscription(repo)[0] != "trial":
                raise HTTPException(409, "You already have an active subscription.")
            old = repo.latest_subscription(account_id)
        details = razorpay.fetch_subscription(old.id) if old else None
        with ledger(write=True) as repo:
            if subscription(repo)[0] != "trial":
                raise HTTPException(409, "You already have an active subscription.")
            latest = repo.latest_subscription(account_id)
            if (latest.id if latest else None) != (old.id if old else None):
                continue
            if details and details["status"] not in ENDED_SUBSCRIPTIONS:
                if details["status"] == "created":
                    if latest.plan == plan:
                        return {"url": details.get("short_url") or latest.url}
                    raise HTTPException(
                        409,
                        "A checkout for another plan is still open. "
                        "Wait for it to expire or contact the pilot administrator.",
                    )
                raise HTTPException(
                    409,
                    "A subscription is still open in Razorpay. "
                    "Contact the pilot administrator before subscribing again.",
                )
            subscription_id, url = razorpay.create_subscription(plan)
            repo.add_subscription(
                id=subscription_id, account=account_id, plan=plan, url=url
            )
            _reconcile(repo, subscription_id)
            return {"url": url}


def process_webhook(raw, signature):
    secret = os.getenv("RAZORPAY_WEBHOOK_SECRET")
    if not secret or not hmac.compare_digest(
        hmac.new(secret.encode(), raw, "sha256").hexdigest().encode(),
        signature.encode(),
    ):
        raise HTTPException(403, "Invalid signature.")
    try:
        data = json.loads(raw)
        if data["event"] == "subscription.charged":
            apply_payment(
                data["payload"]["subscription"]["entity"],
                data["payload"]["payment"]["entity"],
            )
    except (ValueError, KeyError, TypeError) as exc:
        raise HTTPException(422, "Invalid payment event.") from exc
    return {"received": True}


def apply_payment(sub, payment):
    if not isinstance(sub, dict) or not isinstance(payment, dict):
        raise HTTPException(422, "Invalid payment event.")
    subscription_id, payment_id = sub["id"], payment["id"]
    start, end = sub["current_start"], sub["current_end"]
    plan_id = sub.get("plan_id")
    amount, paid_at = payment["amount"], payment["created_at"]
    if (
        not all(
            isinstance(value, str) and 0 < len(value) <= 255
            for value in (subscription_id, payment_id)
        )
        or (
            plan_id is not None and (not isinstance(plan_id, str) or len(plan_id) > 255)
        )
        or not all(
            type(value) is int and 0 < value < 2**63
            for value in (start, end, amount, paid_at)
        )
        or end <= start
        or payment["currency"] != "INR"
        or payment["status"] != "captured"
    ):
        raise HTTPException(422, "Invalid captured payment.")
    charge = UnmatchedPayment(
        id=payment_id,
        subscription=subscription_id,
        amount=amount,
        at=paid_at,
        start=start,
        end=end,
        plan_id=plan_id,
    )
    with ledger(write=True) as repo:
        if repo.payment(charge.id):
            return
        pending = repo.unmatched_payment(charge.id)
        if pending and pending.model_dump() != charge.model_dump():
            raise HTTPException(422, "Payment differs from the stored webhook.")
        record = repo.subscription(charge.subscription)
        if record is None:
            if not pending:
                repo.add_unmatched_payment(charge)
            return
        if not _record_payment(repo, record, charge):
            raise HTTPException(422, "Payment does not match the subscription.")
        if pending:
            repo.remove_unmatched_payment(pending)


def _matches_plan(plan, charge):
    expected_plan_id = os.getenv("RAZORPAY_PLAN_" + plan.upper())
    return (
        plan in PAID_PLANS
        and charge.amount == 100 * PLANS[plan]["price"]
        and (
            not expected_plan_id
            or not charge.plan_id
            or charge.plan_id == expected_plan_id
        )
    )


def _record_payment(repo, record, charge):
    if not _matches_plan(record.plan, charge):
        return False
    account = repo.account(record.account)
    if account is None:
        return False
    if repo.payment(charge.id):
        return True
    repo.add_payment(
        id=charge.id, subscription=record.id, amount=charge.amount, at=charge.at
    )
    if account.end < charge.end:
        account.plan, account.start, account.end = record.plan, charge.start, charge.end
    return True


def _reconcile(repo, subscription_id=None):
    applied = 0
    outstanding = []
    for charge in repo.unmatched_payments(subscription_id):
        record = repo.subscription(charge.subscription)
        if record and _record_payment(repo, record, charge):
            repo.remove_unmatched_payment(charge)
            applied += 1
        else:
            outstanding.append(
                {
                    "payment": charge.id,
                    "subscription": charge.subscription,
                    "reason": "payment mismatch"
                    if record
                    else "subscription not linked",
                }
            )
    return {"applied": applied, "outstanding": outstanding}


def reconcile_payments(subscription_id=None, account_id=None, plan=None):
    details = None
    if account_id:
        if not subscription_id:
            raise HTTPException(400, "Supply the Razorpay subscription ID to link.")
        if plan not in PAID_PLANS or not razorpay.configured(plan):
            raise HTTPException(
                503, "Configure the Razorpay plan before linking a payment."
            )
        details = razorpay.fetch_subscription(subscription_id)
        if details.get("plan_id") != os.environ["RAZORPAY_PLAN_" + plan.upper()]:
            raise HTTPException(
                422, "Razorpay subscription does not match the selected plan."
            )
    with ledger(write=True) as repo:
        if details is not None:
            record = repo.subscription(subscription_id)
            if not repo.account(account_id):
                raise HTTPException(404, "Unknown Movie Labs account.")
            if record and (record.account != account_id or record.plan != plan):
                raise HTTPException(
                    409,
                    "Subscription is already linked to a different account or plan.",
                )
            if record is None:
                if not any(
                    _matches_plan(plan, charge)
                    for charge in repo.unmatched_payments(subscription_id)
                ):
                    raise HTTPException(
                        422,
                        "No verified unmatched payment matches the subscription plan.",
                    )
                repo.add_subscription(
                    id=subscription_id,
                    account=account_id,
                    plan=plan,
                    url=details.get("short_url") or "",
                )
        return _reconcile(repo, subscription_id)
