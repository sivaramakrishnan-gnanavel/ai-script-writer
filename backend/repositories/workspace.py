import json

from sqlmodel import Field, SQLModel

from backend.core.config import directory
from backend.core.database import transaction
from backend.core.identity import member


class WorkspaceRow(SQLModel, table=True):
    __tablename__ = "workspace"
    id: int = Field(primary_key=True)
    revision: int
    data: str


class Asset(SQLModel, table=True):
    __tablename__ = "assets"
    id: str = Field(primary_key=True)
    mime: str
    body: bytes


def workspace_session(write=False):
    account = member.get()
    path = directory() / (
        "studio.sqlite3" if account == "local" else f"account-{account}.sqlite3"
    )
    return transaction(path, (WorkspaceRow.__table__, Asset.__table__), write=write)


def put_asset(file_id, mime, body):
    with workspace_session() as session:
        session.merge(Asset(id=file_id, mime=mime, body=body))


def read_asset(file_id):
    with workspace_session() as session:
        row = session.get(Asset, file_id)
        return (row.mime, row.body) if row else None


def delete_asset(file_id):
    """Delete an original only after no committed project refers to it.

    The workspace and asset tables share one account database. The write lock
    makes the reference check and deletion atomic with respect to workspace saves.
    """
    with workspace_session(write=True) as session:
        workspace = session.get(WorkspaceRow, 1)
        if workspace:
            try:
                movies = json.loads(workspace.data)
            except (TypeError, ValueError):
                # Keep the original if metadata cannot be inspected safely.
                return False
            if not isinstance(movies, list):
                return False
            if any(
                isinstance(movie, dict)
                and any(
                    isinstance(source, dict) and source.get("id") == file_id
                    for source in (
                        movie.get("sources", [])
                        if isinstance(movie.get("sources", []), list)
                        else []
                    )
                )
                for movie in movies
            ):
                return False
        row = session.get(Asset, file_id)
        if row:
            session.delete(row)
        return True
