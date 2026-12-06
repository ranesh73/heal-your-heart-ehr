"""Online SQLite backup script (WAL-safe) with integrity verification, asset archiving, and 30-day retention pruning."""
import os
import sqlite3
import tarfile
import time
from datetime import datetime, timezone
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[1]
DATA_DIR = Path(os.getenv("EHR_DATA_DIR", BASE_DIR / "data")).resolve()
DB_PATH = DATA_DIR / "ehr.db"
BACKUP_DIR = Path(os.getenv("BACKUP_DIR", BASE_DIR / "backups")).resolve()
RETENTION_DAYS = 30


def _restrict_permissions(path: Path) -> None:
    try:
        os.chmod(path, 0o600)
    except OSError:
        pass


def run_backup(
    db_path: Path = DB_PATH,
    backup_dir: Path = BACKUP_DIR,
    retention_days: int = RETENTION_DAYS,
    data_dir: Path = DATA_DIR,
) -> Path:
    if not db_path.exists():
        raise FileNotFoundError(f"Database file not found: {db_path}")

    backup_dir.mkdir(parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S")
    tmp_db_path = backup_dir / f"ehr-{stamp}.db.tmp"
    dest_path = backup_dir / f"ehr-{stamp}.db"

    src_conn = sqlite3.connect(str(db_path), timeout=30.0)
    dst_conn = sqlite3.connect(str(tmp_db_path))
    try:
        with dst_conn:
            src_conn.backup(dst_conn)
        integrity_row = dst_conn.execute("PRAGMA integrity_check").fetchone()
        if not integrity_row or str(integrity_row[0]).lower() != "ok":
            raise RuntimeError(f"SQLite integrity_check failed for backup: {integrity_row}")
    except Exception:
        dst_conn.close()
        src_conn.close()
        tmp_db_path.unlink(missing_ok=True)
        raise
    else:
        dst_conn.close()
        src_conn.close()

    _restrict_permissions(tmp_db_path)
    os.replace(tmp_db_path, dest_path)
    _restrict_permissions(dest_path)

    # Archive clinical documents, patient photos, and settings alongside the DB
    asset_targets = [
        ("documents", data_dir / "documents"),
        ("patient_photos", data_dir / "patient_photos"),
        ("settings_store.json", data_dir / "settings_store.json"),
    ]
    existing_assets = [(arcname, p) for arcname, p in asset_targets if p.exists()]
    if existing_assets:
        tmp_tar = backup_dir / f"ehr-assets-{stamp}.tar.gz.tmp"
        dest_tar = backup_dir / f"ehr-assets-{stamp}.tar.gz"
        try:
            with tarfile.open(tmp_tar, "w:gz") as tar:
                for arcname, p in existing_assets:
                    tar.add(p, arcname=arcname)
            _restrict_permissions(tmp_tar)
            os.replace(tmp_tar, dest_tar)
            _restrict_permissions(dest_tar)
        except Exception:
            tmp_tar.unlink(missing_ok=True)
            raise

    cutoff = time.time() - (retention_days * 86400)
    for pattern in ("ehr-*.db", "ehr-assets-*.tar.gz"):
        for item in backup_dir.glob(pattern):
            if item.is_file() and item.stat().st_mtime < cutoff:
                item.unlink(missing_ok=True)

    return dest_path


if __name__ == "__main__":
    out = run_backup()
    print(f"Backup created: {out}")
