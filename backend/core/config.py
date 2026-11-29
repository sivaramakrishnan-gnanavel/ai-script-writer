import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def directory():
    return Path(os.getenv("MOVIELABS_DATA_DIR", ROOT / "backend/data"))


MAX_FILE = 25 * 1024 * 1024


def allowed_origins():
    return os.environ.get(
        "MOVIELABS_ORIGINS", "http://127.0.0.1:5181,http://localhost:5181"
    ).split(",")


def load_environment():
    env = ROOT / "backend/.env"
    if env.exists():
        for line in env.read_text().splitlines():
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            key, separator, value = line.partition("=")
            if separator:
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))
