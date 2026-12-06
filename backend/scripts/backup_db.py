"""Online SQLite backup script (WAL-safe) with 30-day retention pruning."""
import os
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.getenv("EHR_DATA_DIR", BASE_DIR / "data")).resolve()
DB_PATH = DATA_DIR / "ehr.db"
BACKUP_DIR = BASE_DIR / "backups"
RETENTION_DAYS = 30


def run_backup(db_path: Path = DB_PATH, backup_dir: Path = BACKUP_DIR, retention_days: int = RETENTION_DAYS) -> Path:
    if not db_path.exists():
        raise FileNotFoundError(f"Database file not found: {db_path}")

    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    dest_path = backup_dir / f"ehr-{stamp}.db"

    src_conn = sqlite3.connect(str(db_path), timeout=30.0)
    dst_conn = sqlite3.connect(str(dest_path))
    try:
        with dst_conn:
            src_conn.backup(dst_conn)
    finally:
        dst_conn.close()
        src_conn.close()

    cutoff = time.time() - (retention_days * 86400)
    for item in backup_dir.glob("ehr-*.db"):
        if item.is_file() and item.stat().st_mtime < cutoff:
            item.unlink(missing_ok=True)

    return dest_path


if __name__ == "__main__":
    out = run_backup()
    print(f"Backup created: {out}")
