import math
import subprocess
import tempfile
from pathlib import Path

from fastapi import HTTPException


def minutes(body):
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "recording"
        source.write_bytes(body)
        try:
            result = subprocess.run(
                [
                    "ffprobe",
                    "-v",
                    "error",
                    "-show_entries",
                    "format=duration",
                    "-of",
                    "default=nw=1:nk=1",
                    str(source),
                ],
                check=True,
                capture_output=True,
                text=True,
                timeout=15,
            )
            return max(1, math.ceil(float(result.stdout) / 60))
        except (OSError, ValueError, OverflowError, subprocess.SubprocessError) as exc:
            raise HTTPException(
                422,
                "Could not measure recording duration. Check the recording and ffprobe installation.",
            ) from exc
