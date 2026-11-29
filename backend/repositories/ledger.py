from contextlib import contextmanager

from sqlalchemy import func, literal_column, update
from sqlmodel import Field, SQLModel, col, select

from backend.core.config import directory
from backend.core.database import transaction


class Account(SQLModel, table=True):
    __tablename__ = "accounts"
    id: str = Field(primary_key=True)
    invite: str | None = Field(default=None, unique=True)
    plan: str = "trial"
    start: int = 0
    end: int = 0


class LoginSession(SQLModel, table=True):
    __tablename__ = "sessions"
    token: str = Field(primary_key=True)
    account: str
    expires: int


class Usage(SQLModel, table=True):
    __tablename__ = "usage"
    id: int | None = Field(default=None, primary_key=True)
    account: str
    period: int
    action: str
    metric: str
    units: int
    status: str
    at: int
    tokens: str | None = None
    project: str | None = None


class Subscription(SQLModel, table=True):
    __tablename__ = "subscriptions"
    id: str = Field(primary_key=True)
    account: str
    plan: str
    url: str


class Payment(SQLModel, table=True):
    __tablename__ = "payments"
    id: str = Field(primary_key=True)
    subscription: str
    amount: int
    at: int


class TranslationResult(SQLModel, table=True):
    __tablename__ = "translation_results"
    account: str = Field(primary_key=True)
    request_id: str = Field(primary_key=True)
    fingerprint: str
    started: int
    response: str | None = None


class UnmatchedPayment(SQLModel, table=True):
    __tablename__ = "unmatched_payments"
    id: str = Field(primary_key=True)
    subscription: str = Field(index=True)
    amount: int
    at: int
    start: int
    end: int
    plan_id: str | None = None


TABLES = tuple(
    model.__table__
    for model in (
        Account,
        LoginSession,
        Usage,
        Subscription,
        Payment,
        TranslationResult,
        UnmatchedPayment,
    )
)


class LedgerRepository:
    def __init__(self, session):
        self.session = session

    def account(self, account_id: str):
        return self.session.get(Account, account_id)

    def add_account(self, account_id: str, invite: str):
        self.session.add(Account(id=account_id, invite=invite))

    def login_session(self, token: str):
        return self.session.get(LoginSession, token)

    def add_session(self, token: str, account: str, expires: int):
        self.session.add(LoginSession(token=token, account=account, expires=expires))

    def revoke_session(self, token: str):
        row = self.login_session(token)
        if row:
            self.session.delete(row)

    def finish_usage(self, usage_id: int, status: str):
        self.session.get(Usage, usage_id).status = status

    def set_usage_tokens(self, usage_id: int, tokens: str):
        self.session.get(Usage, usage_id).tokens = tokens

    def subscription(self, subscription_id: str):
        return self.session.get(Subscription, subscription_id)

    def add_subscription(self, id: str, account: str, plan: str, url: str):
        self.session.add(Subscription(id=id, account=account, plan=plan, url=url))
        self.session.flush()

    def payment(self, payment_id: str):
        return self.session.get(Payment, payment_id)

    def unmatched_payment(self, payment_id: str):
        return self.session.get(UnmatchedPayment, payment_id)

    def add_unmatched_payment(self, payment: UnmatchedPayment):
        self.session.add(payment)

    def unmatched_payments(self, subscription_id=None):
        query = select(UnmatchedPayment).order_by(UnmatchedPayment.end)
        if subscription_id is not None:
            query = query.where(UnmatchedPayment.subscription == subscription_id)
        return self.session.exec(query).all()

    def remove_unmatched_payment(self, payment: UnmatchedPayment):
        self.session.delete(payment)

    def add_payment(self, id: str, subscription: str, amount: int, at: int):
        self.session.add(
            Payment(id=id, subscription=subscription, amount=amount, at=at)
        )

    def account_by_invite(self, digest):
        return self.session.exec(
            select(Account).where(Account.invite == digest)
        ).first()

    def usage_counts(self, account, period):
        query = (
            select(Usage.metric, func.sum(Usage.units))
            .where(
                Usage.account == account,
                Usage.period == period,
                col(Usage.status).in_(("pending", "done")),
            )
            .group_by(Usage.metric)
        )
        return dict(self.session.exec(query).all())

    def expire_reservations(self, account, before):
        self.session.execute(
            update(Usage)
            .where(
                Usage.account == account, Usage.status == "pending", Usage.at < before
            )
            .values(status="interrupted")
        )

    def reserve(self, usage):
        self.session.add(usage)
        self.session.flush()
        return usage.id

    def latest_subscription(self, account):
        return self.session.exec(
            select(Subscription)
            .where(Subscription.account == account)
            .order_by(literal_column("rowid").desc())
        ).first()

    def report_totals(self, since):
        receipts = self.session.exec(
            select(func.coalesce(func.sum(Payment.amount), 0)).where(
                Payment.at >= since
            )
        ).one()
        tokens = self.session.exec(select(Usage.tokens).where(Usage.at >= since)).all()
        return receipts / 100, tokens


@contextmanager
def ledger(write=False):
    with transaction(directory() / "billing.sqlite3", TABLES, write=write) as session:
        yield LedgerRepository(session)
