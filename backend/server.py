"""Launch MovieLabs with the project environment."""

import os

import uvicorn

from backend.core.config import ROOT, load_environment


def main():
    load_environment()
    uvicorn.run(
        "backend.main:app",
        host=os.getenv("HOST", "127.0.0.1"),
        port=int(os.getenv("PORT", "8000")),
        app_dir=str(ROOT),
    )


if __name__ == "__main__":
    main()
