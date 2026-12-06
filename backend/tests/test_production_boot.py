"""Isolated production-mode boot and security invariants test."""
import os
import secrets
import subprocess
import sys
import tempfile
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[1]


def test_production_boot_invariants():
    with tempfile.TemporaryDirectory(prefix="ehr-prod-boot-") as tmpdir:
        env = os.environ.copy()
        env["ENV"] = "production"
        env["SECRET_KEY"] = secrets.token_urlsafe(32)
        env["EHR_DATA_DIR"] = tmpdir
        env["EHR_SECURE_COOKIES"] = "0"
        env["PYTHONPATH"] = str(BACKEND_DIR)
        env.pop("DATABASE_URL", None)

        # 1. Run Alembic migrations and create the single initial admin
        alembic_cmd = [sys.executable, "-m", "alembic", "upgrade", "head"]
        res_mig = subprocess.run(alembic_cmd, cwd=BACKEND_DIR, env=env, capture_output=True, text=True)
        assert res_mig.returncode == 0, f"Alembic failed: {res_mig.stderr}\n{res_mig.stdout}"

        admin_cmd = [
            sys.executable,
            "-m",
            "scripts.create_admin",
            "--email",
            "prod.admin@clinic.local",
            "--name",
            "Production Admin",
            "--password",
            "ProdStrongPassword2026!",
        ]
        res_adm = subprocess.run(admin_cmd, cwd=BACKEND_DIR, env=env, capture_output=True, text=True)
        assert res_adm.returncode == 0, f"create_admin failed: {res_adm.stderr}\n{res_adm.stdout}"

        # 2. Boot FastAPI in production mode and verify all invariants
        script = """
from datetime import date
from uuid import uuid4
from fastapi.testclient import TestClient
from sqlalchemy import select
from app.main import app
from app.db import SessionLocal
from app import models as m
from app.phr_service import hash_password_bcrypt

with SessionLocal() as db:
    users = db.scalars(select(m.User)).all()
    assert len(users) == 1, f"Expected 1 user, found {[u.email for u in users]}"
    assert users[0].email == "prod.admin@clinic.local"
    assert db.scalar(select(m.Patient)) is None, "No demo patients may exist in production"
    assert db.scalar(select(m.PatientPhrAccount)) is None, "No demo PHR accounts may exist in production"

with TestClient(app) as client:
    # 2a. Docs disabled and /api/health reports production
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json()["mode"] == "production"

    # 2b. Doctor cannot deactivate admin (403)
    adm_login = client.post("/api/auth/login", json={"email": "prod.admin@clinic.local", "password": "ProdStrongPassword2026!"})
    assert adm_login.status_code == 200, adm_login.text
    adm_data = adm_login.json()
    adm_headers = {"X-CSRF-Token": adm_data["csrf"], "X-Facility-ID": adm_data["facility_id"]}

    doc_create = client.post("/api/admin/users", json={
        "name": "Prod Doctor",
        "email": "prod.doctor@clinic.local",
        "role": "doctor",
        "password": "DoctorStrongPassword2026!",
        "facility_ids": [adm_data["facility_id"]],
    }, headers=adm_headers)
    assert doc_create.status_code == 200, doc_create.text

    doc_client = TestClient(app)
    doc_login = doc_client.post("/api/auth/login", json={"email": "prod.doctor@clinic.local", "password": "DoctorStrongPassword2026!"})
    assert doc_login.status_code == 200, doc_login.text
    doc_headers = {"X-CSRF-Token": doc_login.json()["csrf"], "X-Facility-ID": doc_login.json()["facility_id"]}

    deact = doc_client.post(f"/api/admin/users/{adm_data['user']['id']}/deactivate", headers=doc_headers)
    assert deact.status_code == 403, f"Expected 403, got {deact.status_code}: {deact.text}"

    # 2c. Whitespace variants of phone number share the same PHR login throttle bucket and hit 429
    with SessionLocal() as db:
        fac = db.scalar(select(m.Facility))
        pat = m.Patient(
            id=str(uuid4()),
            mrn="HYH-PROD-001",
            first_name="Prod",
            last_name="Patient",
            dob=date(1982, 3, 15),
            sex="Male",
            phone="+91 98400 55555",
            email="prod.patient@clinic.local",
            primary_facility_id=fac.id,
            active=True,
        )
        db.add(pat)
        db.flush()
        db.add(m.PatientFacility(patient_id=pat.id, facility_id=fac.id))
        db.add(m.PatientPhrAccount(
            id=str(uuid4()),
            patient_id=pat.id,
            phone_or_email="prod.patient@clinic.local",
            password_hash=hash_password_bcrypt("CorrectPatientPass2026!"),
            is_active=True,
        ))
        db.commit()

    variants = [
        "+91 98400 55555",
        "+919840055555",
        "  +91  98400  55555 ",
        "+91\t98400\t55555",
        "+91 9840055555",
    ]
    for v in variants:
        r = client.post("/api/phr/auth/login", json={"identifier": v, "password": "WrongPassword!"})
        assert r.status_code == 401, f"Expected 401 for {v!r}, got {r.status_code}"

    r_locked = client.post("/api/phr/auth/login", json={"identifier": "+919840055555", "password": "WrongPassword!"})
    assert r_locked.status_code == 429, f"Expected 429 after 5 whitespace-variant failures, got {r_locked.status_code}"
"""
        res_app = subprocess.run([sys.executable, "-c", script], cwd=BACKEND_DIR, env=env, capture_output=True, text=True)
        assert res_app.returncode == 0, f"Production boot checks failed:\nSTDOUT:\n{res_app.stdout}\nSTDERR:\n{res_app.stderr}"
