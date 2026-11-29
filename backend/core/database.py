"""Bounded engine cache and short-lived transactional sessions for SQLite files."""

from contextlib import contextmanager
from functools import lru_cache
from threading import Lock

from sqlalchemy import text
from sqlalchemy.engine import URL
from sqlalchemy.pool import NullPool
from sqlmodel import Session, SQLModel, create_engine

_init_lock = Lock()


@lru_cache(maxsize=128)
def _engine(path, tables):
    path.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        URL.create("sqlite", database=str(path)),
        connect_args={"timeout": 15, "check_same_thread": False},
        poolclass=NullPool,
    )
    with engine.begin() as connection:
        connection.exec_driver_sql("PRAGMA journal_mode=WAL")
        connection.exec_driver_sql("BEGIN IMMEDIATE")
        SQLModel.metadata.create_all(connection, tables=tables)
        if any(t.name == "accounts" for t in tables):
            connection.exec_driver_sql(
                "INSERT OR IGNORE INTO accounts(id,plan,start,end) VALUES ('local','trial',0,0)"
            )
    return engine


def engine_for(path, tables):
    with _init_lock:
        return _engine(path, tables)


@contextmanager
def transaction(path, tables, *, write=False):
    with (
        Session(engine_for(path, tables), expire_on_commit=False) as session,
        session.begin(),
    ):
        if write:
            session.execute(text("BEGIN IMMEDIATE"))
        yield session
