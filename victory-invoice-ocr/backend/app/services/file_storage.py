import os
import time
import uuid

STORAGE_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "storage")
os.makedirs(STORAGE_DIR, exist_ok=True)


def save_temp(file_bytes: bytes, suffix: str) -> str:
    path = os.path.join(STORAGE_DIR, f"{uuid.uuid4()}{suffix}")
    with open(path, "wb") as f:
        f.write(file_bytes)
    return path


def delete_file(path: str | None) -> None:
    if not path:
        return
    try:
        if os.path.exists(path):
            os.remove(path)
    except OSError:
        pass


def purge_expired_files(expiry_hours: float) -> int:
    cutoff = time.time() - expiry_hours * 3600
    removed = 0
    for name in os.listdir(STORAGE_DIR):
        path = os.path.join(STORAGE_DIR, name)
        try:
            if os.path.isfile(path) and os.path.getmtime(path) < cutoff:
                os.remove(path)
                removed += 1
        except OSError:
            pass
    return removed
