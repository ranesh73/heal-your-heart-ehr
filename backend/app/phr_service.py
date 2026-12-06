"""
PHR (Patient Health Record) Service & Seed Data.
Manages PHR settings, patient accounts, sessions, and clinical data aggregation for Heal Your Heart PHR.
"""
import hashlib
import json
import logging
import re
from datetime import datetime, date, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import uuid4

try:
    import bcrypt
except ImportError:
    bcrypt = None
from sqlalchemy import select, desc, or_, and_, delete
from sqlalchemy.orm import Session

from . import models as m
from .db import DATA_DIR

logger = logging.getLogger("ehr.phr")

DEFAULT_MODULES = {
    "clinical_summary": True,
    "visit_summary": True,
    "appointments": True,
    "billing": True,
    "questionnaire": True,
    "announcements": True,
    "messages": True,
}

DEFAULT_MESSAGING_PREFS = {
    "patient_category": "All Patients",
    "allow_patient_messages": True,
    "restrict_message_count": False,
    "max_chars": 500,
    "allow_share_documents": True,
    "allow_to": "both",  # 'groups', 'members', 'both'
    "recipients": "all",  # 'all', 'care_team'
    "excluded_member_ids": [
        "Vanitha M",
        "Rabini M",
        "Susan Sekar",
        "Jamuna M",
        "Sarala D",
        "Vijayalakshmi K",
        "Dr. Elakkiya M",
    ],
}

DEFAULT_SHARED_CLINICAL_SECTIONS = {
    "smoking_status": True,
    "procedures": True,
    "diagnoses": True,
    "medications": True,
    "allergies": True,
    "vitals": True,
    "growth_chart": False,
    "vaccines": True,
    "implanted_devices": True,
    "goals": True,
    "health_concerns": True,
    "care_team": True,
}

DEFAULT_REFILL_PREFS = {
    "allow_rx_refill": True,
    "allow_supplement_refill": True,
    "notify_provider": True,
    "notify_other_member_ids": ["Dr. Prem Sekar", "Dr. Ramasamy S"],
}

DEFAULT_PRACTICE_PREFS = {
    "in_house_care_team_only_booking": False,
    "shared_data_notification_members_by_facility": {
        "HUH001": ["Dr. Prem Sekar", "Sarala D"],
        "HUH002": ["Dr. Ramasamy S", "Nathiya"],
        "HUH003": ["Dr. Prem Sekar"],
        "004": ["Dr. Prem Sekar"],
        "005": ["Dr. Ramasamy S"],
    },
}

DEFAULT_CUSTOM_APP_MENU = {
    "app_name": "Heal Your Heart PHR",
    "sub_tabs": ["MAIN MENU", "MAPS", "ABOUT", "LOGIN", "APP DETAILS"],
    "menu_items": {
        "appointments": True,
        "messages": True,
        "document": True,
        "questionnaire": True,
        "medications": True,
        "lab_results": True,
        "billing": True,
        "visit_summary": True,
        "announcements": True,
        "useful_info": True,
        "about": True,
    },
}

FACILITIES_CONFIG = [
    {
        "id": "HUH001",
        "name": "Heal Your Heart Neelankarai - HUH001",
        "code": "HUH001",
        "address": "No. 14, East Coast Road, Neelankarai, Chennai 600115",
        "phone": "+91 98401 23456",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=HUH001" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
    {
        "id": "HUH002",
        "name": "Heal Your Heart Royapettah - HUH002",
        "code": "HUH002",
        "address": "New No. 12, Westcott Road, Royapettah, Chennai 600014",
        "phone": "+91 98402 34567",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=HUH002" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
    {
        "id": "4R",
        "name": "4R Health & Wellness",
        "code": "4R",
        "address": "Adyar, Chennai 600020",
        "phone": "+91 98403 45678",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=4R" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
    {
        "id": "HUH003",
        "name": "Heal Your Heart - Manapakkam - HUH003",
        "code": "HUH003",
        "address": "Mount Poonamallee Road, Manapakkam, Chennai 600125",
        "phone": "+91 98404 56789",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=HUH003" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
    {
        "id": "005",
        "name": "Heal Your Heart-Madurai - 005",
        "code": "005",
        "address": "KK Nagar, Madurai 625020",
        "phone": "+91 98405 67890",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=005" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
    {
        "id": "004",
        "name": "Heal Your Heart-Tirunelveli - 004",
        "code": "004",
        "address": "South Bypass Road, Tirunelveli 627005",
        "phone": "+91 98406 78901",
        "embed_code": '<a href="https://ehr.healyourheart.in/phr/login?facility_id=004" target="_blank" class="hyh-portal-btn">Patient Portal</a>',
    },
]


def hash_password_bcrypt(password: str) -> str:
    """
    Hashes a password string using bcrypt with salt.
    """
    if bcrypt is None:
        raise RuntimeError("bcrypt package is required for password hashing")
    pw_bytes = password.encode("utf-8")
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(pw_bytes, salt).decode("utf-8")


def verify_password_bcrypt(password: str, hashed: str) -> bool:
    """
    Verifies a plain text password against a bcrypt hash ($2b$ or $2a$).
    """
    if not hashed or not password or bcrypt is None:
        return False
    if not (hashed.startswith("$2b$") or hashed.startswith("$2a$")):
        return False
    try:
        return bcrypt.checkpw(password.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def hash_pin_or_password(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def get_or_create_phr_settings(db: Session) -> m.PhrSetting:
    setting = db.scalar(select(m.PhrSetting).limit(1))
    if not setting:
        setting = m.PhrSetting(
            id=1,
            modules_json=json.dumps(DEFAULT_MODULES),
            messaging_prefs_json=json.dumps(DEFAULT_MESSAGING_PREFS),
            shared_clinical_sections_json=json.dumps(DEFAULT_SHARED_CLINICAL_SECTIONS),
            refill_prefs_json=json.dumps(DEFAULT_REFILL_PREFS),
            practice_prefs_json=json.dumps(DEFAULT_PRACTICE_PREFS),
            custom_app_menu_json=json.dumps(DEFAULT_CUSTOM_APP_MENU),
            updated_at=m.now(),
        )
        db.add(setting)
        db.commit()
    return setting


def ensure_phr_seed_data(db: Session):
    """
    Seeds default PHR settings, useful info, announcements, and demo patient Hariharan S.
    """
    try:
        # 1. Settings
        get_or_create_phr_settings(db)

        # 2. Useful Info
        existing_info = db.scalars(select(m.PhrUsefulInfo)).all()
        if not existing_info:
            seed_infos = [
                ("Heal Your Heart 24/7 Cardiac Helpline", "Contact", "+91 98401 23456 / 044-24491122", 1),
                ("Emergency & Ambulance Service (Chennai)", "Contact", "108 / +91 98402 34567", 2),
                (
                    "EECP Treatment Protocol & Pre-Therapy Guidelines",
                    "Policy",
                    "Patients must avoid heavy meals 2 hours before EECP. Wear comfortable cotton stretch pants. Maintain adequate hydration before every counterpulsation session.",
                    3,
                ),
                (
                    "EECP Clinical Evidence & Research Papers (ACC/AHA)",
                    "Link",
                    "https://healyourheart.in/eecp-research",
                    4,
                ),
                (
                    "Patient Portal Privacy & Medical Records Policy",
                    "Policy",
                    "All diagnostic reports, ECGs, and Echo records in Heal Your Heart PHR are protected by role-based access controls and encrypted transport.",
                    5,
                ),
            ]
            for title, cat, content, order in seed_infos:
                db.add(
                    m.PhrUsefulInfo(
                        id=str(uuid4()),
                        title=title,
                        category=cat,
                        content_or_url=content,
                        display_order=order,
                        is_active=True,
                        created_at=m.now(),
                    )
                )
            db.commit()

        # 3. Announcements
        existing_announcements = db.scalars(select(m.PhrAnnouncement)).all()
        if not existing_announcements:
            seed_announcements = [
                (
                    "Important Health Update from Heal Your Heart: Monsoon Cardiac Wellness Check",
                    "Dear Patients, seasonal temperature drops can cause peripheral vasoconstriction and elevated blood pressure. Please monitor your morning BP and attend your scheduled EECP sessions regularly.",
                    m.now(),
                ),
                (
                    "New High-Precision Digital SphygmoCor & Echo Available at Neelankarai",
                    "Advanced central aortic systolic pressure and non-invasive arterial stiffness diagnostics are now active at our flagship center.",
                    m.now() - timedelta(days=1),
                ),
                (
                    "Online Rx Refills and Document Sharing Now Live on Heal Your Heart PHR",
                    "You can now request prescription refills and upload your external cardiac hospital reports directly from your mobile phone.",
                    m.now() - timedelta(days=3),
                ),
            ]
            for title, body, pub_at in seed_announcements:
                db.add(
                    m.PhrAnnouncement(
                        id=str(uuid4()),
                        title=title,
                        body=body,
                        published_at=pub_at,
                        created_at=m.now(),
                    )
                )
            db.commit()

        # Demo Hariharan S patient/PIN seeding removed for security.

        db.commit()
        logger.info("PHR seed data verified and loaded successfully.")
    except Exception as e:
        logger.warning(f"Error ensuring PHR seed data: {e}")
        db.rollback()
