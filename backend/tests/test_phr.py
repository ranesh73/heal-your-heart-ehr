import os
import hashlib
from datetime import timedelta, date
from uuid import uuid4
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, delete

from app.main import app
from app.db import SessionLocal
from app import models as m
from app.security import digest
from app.phr_service import ensure_phr_seed_data, extract_6digit_patient_id

client = TestClient(app)


def get_staff_auth():
    db = SessionLocal()
    try:
        doctor = db.scalar(select(m.User).where(m.User.role == "doctor"))
        facility = db.scalar(select(m.Facility))
        if not doctor:
            doctor = m.User(
                id=str(uuid4()),
                email="dr.prem@healyourheart.in",
                name="Dr. Prem Sekar",
                role="doctor",
                active=True,
                password_hash="test",
            )
            db.add(doctor)
            db.commit()
        if facility and not db.get(m.UserFacility, (doctor.id, facility.id)):
            db.add(m.UserFacility(user_id=doctor.id, facility_id=facility.id))
            db.commit()

        raw_token = "staff-test-token-" + str(uuid4())
        csrf_token = "csrf-" + str(uuid4())
        session = m.StaffSession(
            token_hash=digest(raw_token),
            csrf=csrf_token,
            user_id=doctor.id,
            expires_at=m.now() + timedelta(hours=8),
        )
        db.add(session)
        db.commit()
        return {
            "Authorization": f"Bearer {raw_token}",
            "X-CSRF-Token": csrf_token,
            "X-Facility-ID": facility.id if facility else "",
        }
    finally:
        db.close()


@pytest.fixture(autouse=True)
def seed_phr():
    db = SessionLocal()
    try:
        ensure_phr_seed_data(db)
    finally:
        db.close()


def test_phr_public_config():
    resp = client.get("/api/phr/public-config")
    assert resp.status_code == 200
    data = resp.json()
    assert "brand_name" in data
    assert "Heal Your Heart" in data["brand_name"]
    assert "facilities" in data
    assert len(data["facilities"]) >= 6


def test_phr_unlock_and_dashboard():
    # 1. Unauthenticated PIN unlock must be rejected
    unauth_resp = client.post("/api/phr/auth/unlock", json={"pin": "1234"})
    assert unauth_resp.status_code == 401

    # 2. Authenticate via password login, then verify PIN unlock for active session
    headers = get_phr_headers()
    bad_pin = client.post("/api/phr/auth/unlock", json={"pin": "1234"}, headers=headers)
    assert bad_pin.status_code == 401

    resp = client.post("/api/phr/auth/unlock", json={"pin": "4321"}, headers=headers)
    assert resp.status_code == 200
    auth_data = resp.json()
    assert auth_data["authenticated"] is True

    # 3. Get me
    me_resp = client.get("/api/phr/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert "patient" in me_resp.json()

    # 4. Get Dashboard
    dash_resp = client.get("/api/phr/dashboard", headers=headers)
    assert dash_resp.status_code == 200
    dash_data = dash_resp.json()
    assert "vitals" in dash_data
    assert "upcoming_appointments" in dash_data


def get_phr_headers():
    from app.phr_service import hash_password_bcrypt
    db = SessionLocal()
    try:
        facility = db.scalar(select(m.Facility))
        pat = db.scalar(select(m.Patient).where(m.Patient.email == "phr.test.patient@example.com"))
        if not pat:
            pat = m.Patient(
                id=str(uuid4()),
                mrn="HYN-MR-990001",
                first_name="Anand",
                last_name="Portal",
                dob=date(1975, 5, 10),
                sex="Male",
                primary_facility_id=facility.id if facility else "fac-1",
                email="phr.test.patient@example.com",
                phone="+91 98400 11122",
                active=True,
            )
            db.add(pat)
            db.flush()
            if facility:
                db.add(m.PatientFacility(patient_id=pat.id, facility_id=facility.id))
        acc = db.scalar(select(m.PatientPhrAccount).where(m.PatientPhrAccount.patient_id == pat.id))
        pw_hash = hash_password_bcrypt("TestPhrPass2026!")
        pin_hash = hashlib.sha256(b"4321").hexdigest()
        if not acc:
            acc = m.PatientPhrAccount(
                id=str(uuid4()),
                patient_id=pat.id,
                phone_or_email="phr.test.patient@example.com",
                password_hash=pw_hash,
                pin_hash=pin_hash,
                is_active=True,
                must_change_password=False,
            )
            db.add(acc)
        else:
            acc.password_hash = pw_hash
            acc.pin_hash = pin_hash
            acc.is_active = True
        db.commit()
    finally:
        db.close()

    resp = client.post("/api/phr/auth/login", json={
        "identifier": "phr.test.patient@example.com",
        "password": "TestPhrPass2026!",
    })
    assert resp.status_code == 200, resp.text
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}", "X-PHR-Token": token}


def test_phr_appointment_request():
    headers = get_phr_headers()
    payload = {
        "facility_name": "Heal Your Heart Neelankarai - HUH001",
        "provider_name": "Dr. Prem Sekar",
        "preferred_date": "2026-11-25",
        "preferred_time_slot": "Morning (09:00 AM - 12:00 PM)",
        "reason": "Cardiology EECP Consultation",
    }
    resp = client.post("/api/phr/appointments/request", json=payload, headers=headers)
    assert resp.status_code == 200
    res = resp.json()
    assert res["status"] == "pending"


def test_phr_messaging():
    headers = get_phr_headers()
    payload = {
        "body": "Hello Doctor, what is the ideal schedule for my remaining EECP sessions?",
        "recipient_role": "Doctor",
    }
    resp = client.post("/api/phr/messages", json=payload, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "sent"

    get_resp = client.get("/api/phr/messages", headers=headers)
    assert get_resp.status_code == 200
    msgs = get_resp.json()["messages"]
    assert any("EECP sessions" in m["body"] for m in msgs)


def test_phr_refill_request():
    headers = get_phr_headers()
    payload = {
        "medication_name": "Tab. Atorvastatin 20mg",
        "preferred_facility": "Heal Your Heart Neelankarai - HUH001",
        "delivery_notes": "Courier to home address",
    }
    resp = client.post("/api/phr/refills/request", json=payload, headers=headers)
    assert resp.status_code == 200
    assert resp.json()["status"] == "requested"


def test_phr_useful_info_and_announcements():
    resp_info = client.get("/api/phr/useful-info")
    assert resp_info.status_code == 200
    assert len(resp_info.json()["items"]) >= 1

    resp_ann = client.get("/api/phr/announcements")
    assert resp_ann.status_code == 200
    assert len(resp_ann.json()["announcements"]) >= 1


def test_phr_access_1click_activation_workflow():
    staff_headers = get_staff_auth()

    # 1. Create a fresh test patient
    db = SessionLocal()
    try:
        facility = db.scalar(select(m.Facility))
        test_patient = db.scalar(select(m.Patient).where(m.Patient.mrn == "HYN-MR-000555"))
        if not test_patient:
            test_patient = m.Patient(
                id=str(uuid4()),
                mrn="HYN-MR-000555",
                first_name="Isaac",
                last_name="Newton",
                dob=date(1980, 1, 1),
                sex="Male",
                primary_facility_id=facility.id if facility else "fac-1",
                email="isaac.newton@demo.local",
                phone="+91 98401 99999",
                active=True,
            )
            db.add(test_patient)
            if facility:
                db.add(m.PatientFacility(patient_id=test_patient.id, facility_id=facility.id))
            db.commit()
        else:
            test_patient.email = "isaac.newton@demo.local"
            db.execute(delete(m.PatientPhrSession).where(m.PatientPhrSession.patient_id == test_patient.id))
            db.execute(delete(m.PatientPhrAccount).where(m.PatientPhrAccount.patient_id == test_patient.id))
            db.commit()
        patient_id = test_patient.id
    finally:
        db.close()

    # 2. Check PHR access status before enabling
    status_resp = client.get(f"/api/patients/{patient_id}/phr-access", headers=staff_headers)
    assert status_resp.status_code == 200
    status_data = status_resp.json()
    assert status_data["enabled"] is False
    assert "patient_id_6digit" not in status_data
    assert status_data["login_url"] == "/phr/login"

    # 3. 1-Click Enable PHR Access (issues high-entropy temporary password)
    enable_resp = client.post(f"/api/patients/{patient_id}/phr-access/enable", headers=staff_headers)
    assert enable_resp.status_code == 200
    enable_data = enable_resp.json()
    assert enable_data["enabled"] is True
    temp_password = enable_data["temporary_password"]
    assert len(temp_password) >= 12
    assert temp_password != "000555"
    assert enable_data["must_change_password"] is True
    assert enable_data["email"] == "isaac.newton@demo.local"

    # Predictable MRN digits must be rejected
    mrn_login = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": "000555",
    })
    assert mrn_login.status_code == 401

    # 4. Verify patient can log in at /api/phr/auth/login using temporary password
    login_resp = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": temp_password,
    })
    assert login_resp.status_code == 200
    patient_auth = login_resp.json()
    assert "token" in patient_auth
    assert patient_auth["patient"]["first_name"] == "Isaac"
    assert patient_auth["patient"]["must_change_password"] is True
    patient_token = patient_auth["token"]

    patient_headers = {
        "Authorization": f"Bearer {patient_token}",
        "X-PHR-Token": patient_token,
    }

    # 5. Change Password
    chg_resp = client.post("/api/phr/auth/change-password", json={
        "current_password": temp_password,
        "new_password": "NewSecretPassword2026!",
    }, headers=patient_headers)
    assert chg_resp.status_code == 200
    assert chg_resp.json()["status"] == "ok"

    # 6. Verify old password fails and new password succeeds
    fail_login = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": temp_password,
    })
    assert fail_login.status_code == 401

    succ_login = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": "NewSecretPassword2026!",
    })
    assert succ_login.status_code == 200
    assert succ_login.json()["is_default_password"] is False

    # 7. Reset password from EHR (issues a new high-entropy temporary password)
    reset_resp = client.post(f"/api/patients/{patient_id}/phr-access/reset-password", headers=staff_headers)
    assert reset_resp.status_code == 200
    reset_temp = reset_resp.json()["temporary_password"]
    assert len(reset_temp) >= 12
    assert reset_temp != "000555"

    # Verify new temporary password works after reset
    reset_login = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": reset_temp,
    })
    assert reset_login.status_code == 200
    assert reset_login.json()["patient"]["must_change_password"] is True

    # 8. Revoke PHR access from EHR
    disable_resp = client.post(f"/api/patients/{patient_id}/phr-access/disable", headers=staff_headers)
    assert disable_resp.status_code == 200
    assert disable_resp.json()["enabled"] is False

    # 9. Verify revoked account receives 403 Forbidden
    blocked_login = client.post("/api/phr/auth/login", json={
        "identifier": "isaac.newton@demo.local",
        "password": reset_temp,
    })
    assert blocked_login.status_code == 403
    assert "disabled or has been revoked" in blocked_login.json()["detail"]


def test_phr_settings_admin_crud():
    staff_headers = get_staff_auth()

    # 1. Update Preferences
    pref_payload = {
        "modules": {
            "clinical_summary": True,
            "visit_summary": True,
            "appointments": True,
            "billing": True,
            "questionnaire": True,
            "announcements": True,
            "messages": True,
        },
        "messaging_prefs": {
            "patient_category": "All Patients",
            "allow_patient_messages": True,
            "restrict_message_count": False,
            "max_chars": 500,
            "allow_share_documents": True,
        },
    }
    resp1 = client.put("/api/settings/phr/preferences", json=pref_payload, headers=staff_headers)
    assert resp1.status_code == 200

    # 2. Update Share Clinical Data
    resp2 = client.put("/api/settings/phr/share-clinical-data", json={
        "shared_clinical_sections": {
            "smoking_status": True,
            "procedures": True,
            "diagnoses": True,
            "medications": True,
            "allergies": True,
            "vitals": True,
            "growth_chart": True,
            "vaccines": True,
            "implanted_devices": True,
            "goals": True,
            "health_concerns": True,
            "care_team": False,
        }
    }, headers=staff_headers)
    assert resp2.status_code == 200

    # 3. Update Custom App
    resp3 = client.put("/api/settings/phr/custom-app", json={
        "menu_items": {"appointments": True, "messages": True, "billing": True},
        "app_name": "Heal Your Heart PHR",
    }, headers=staff_headers)
    assert resp3.status_code == 200

    # 4. Fetch all settings
    get_resp = client.get("/api/settings/phr", headers=staff_headers)
    assert get_resp.status_code == 200
    data = get_resp.json()
    assert "modules" in data
    assert "shared_clinical_sections" in data
    assert "facilities" in data
    assert len(data["facilities"]) >= 6


def test_patient_registration_with_photo_and_phr_conditional_email():
    staff_headers = get_staff_auth()
    facility_id = staff_headers["X-Facility-ID"]

    # 1. Test registering a patient with "not_required" PHR invitation and blank email
    rand_suffix = str(uuid4())[:8]
    p1_payload = {
        "first_name": "Ramesh",
        "last_name": f"Kumar-{rand_suffix}",
        "dob": "1980-05-15",
        "sex": "Male",
        "facility_ids": [facility_id],
        "phone": "+91 9840123456",
        "email": "",
        "send_phr_invitation": "not_required",
    }
    resp1 = client.post("/api/patients", json=p1_payload, headers=staff_headers)
    assert resp1.status_code == 200, resp1.text
    pat1 = resp1.json()
    assert pat1["first_name"] == "Ramesh"
    assert pat1["email"] == ""
    pat1_id = pat1["id"]

    # 2. Test registering a patient with "patient" PHR invitation and photo_data
    # 1x1 transparent JPEG in base64
    tiny_jpeg_b64 = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA="
    p2_email = f"patient.{rand_suffix}@example.com"
    p2_payload = {
        "first_name": "Priya",
        "last_name": f"Sundaram-{rand_suffix}",
        "dob": "1985-08-20",
        "sex": "Female",
        "facility_ids": [facility_id],
        "phone": "+971 501234567",
        "email": p2_email,
        "send_phr_invitation": "patient",
        "photo_data": tiny_jpeg_b64,
    }
    resp2 = client.post("/api/patients", json=p2_payload, headers=staff_headers)
    assert resp2.status_code == 200, resp2.text
    pat2 = resp2.json()
    assert pat2["photo_url"] is not None
    assert f"/api/patients/{pat2['id']}/photo" in pat2["photo_url"]
    pat2_id = pat2["id"]

    # 3. Verify photo retrieval endpoint
    photo_resp = client.get(f"/api/patients/{pat2_id}/photo", headers=staff_headers)
    assert photo_resp.status_code == 200
    assert "image/jpeg" in photo_resp.headers.get("content-type", "")

    # 4. Verify PHR access was auto-created with high-entropy temp credentials (predictable MRN rejected)
    from app.phr_service import extract_6digit_patient_id
    six_digit_id = extract_6digit_patient_id(pat2.get("mrn") or pat2_id)
    bad_login = client.post("/api/phr/auth/login", json={
        "identifier": p2_email,
        "password": six_digit_id,
    })
    assert bad_login.status_code == 401

    reset_resp = client.post(f"/api/patients/{pat2_id}/phr-access/reset-password", headers=staff_headers)
    assert reset_resp.status_code == 200
    login_resp = client.post("/api/phr/auth/login", json={
        "identifier": p2_email,
        "password": reset_resp.json()["temporary_password"],
    })
    assert login_resp.status_code == 200
    token_data = login_resp.json()
    assert "token" in token_data
    assert token_data["patient"]["first_name"] == "Priya"

    # 5. Test photo upload route directly
    upload_resp = client.post(
        f"/api/patients/{pat1_id}/photo",
        json={"photo_data": tiny_jpeg_b64},
        headers=staff_headers,
    )
    assert upload_resp.status_code == 200
    assert upload_resp.json()["status"] == "ok"

