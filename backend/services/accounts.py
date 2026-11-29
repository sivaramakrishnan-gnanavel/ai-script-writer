import hashlib
import os
import secrets
import time

from fastapi import HTTPException

from backend.repositories.ledger import ledger

SESSION_SECONDS = 30 * 86400


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def invite():
    key = secrets.token_urlsafe(32)
    with ledger() as repo:
        repo.add_account(secrets.token_hex(12), digest(key))
    return key


def identity(token):
    if token:
        with ledger() as repo:
            row = repo.login_session(digest(token))
            if row and row.expires > time.time():
                return row.account
    return None if os.getenv("MOVIELABS_PILOT") == "1" else "local"


def login(code):
    with ledger() as repo:
        account = repo.account_by_invite(digest(code.strip()))
        if account is None:
            raise HTTPException(401, "Invalid pilot access code.")
        token = secrets.token_urlsafe(32)
        repo.add_session(
            token=digest(token),
            account=account.id,
            expires=int(time.time()) + SESSION_SECONDS,
        )
    return token


def logout(token):
    with ledger() as repo:
        repo.revoke_session(digest(token))
