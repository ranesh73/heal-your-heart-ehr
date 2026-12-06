"""Create an initial administrator user for production deployments."""
import argparse
import getpass
import sys
from uuid import uuid4
from sqlalchemy import select

from app.db import SessionLocal, lock_writes
from app import models as m
from app.security import password_hash


def create_admin(email: str, name: str, password: str, facility_name: str = "Heal Your Heart - Main Branch") -> None:
    if len(password) < 12:
        raise ValueError("Administrator password must be at least 12 characters long.")

    norm_email = email.strip().lower()
    with SessionLocal() as db:
        lock_writes(db)
        existing = db.scalar(select(m.User).where(m.User.email == norm_email))
        if existing:
            raise ValueError(f"User with email {norm_email} already exists.")

        facility = db.scalar(select(m.Facility).where(m.Facility.active == True))
        if not facility:
            facility = m.Facility(
                id=str(uuid4()),
                code="HYH-MAIN",
                name=facility_name,
                active=True,
            )
            db.add(facility)
            db.flush()

        user = m.User(
            id=str(uuid4()),
            email=norm_email,
            name=name.strip(),
            role="admin",
            password_hash=password_hash(password),
            active=True,
        )
        db.add(user)
        db.flush()
        db.add(m.UserFacility(user_id=user.id, facility_id=facility.id))
        db.commit()
        print(f"Created admin user {norm_email} for facility {facility.name} ({facility.id}).")


def main() -> int:
    parser = argparse.ArgumentParser(description="Create an initial Heal Your Heart EHR admin account.")
    parser.add_argument("--email", required=True, help="Administrator email address")
    parser.add_argument("--name", required=True, help="Administrator full name")
    parser.add_argument("--password", help="Administrator password (prompted if omitted)")
    parser.add_argument("--facility", default="Heal Your Heart - Main Branch", help="Default facility name if none exists")
    args = parser.parse_args()

    password = args.password or getpass.getpass("Admin password (min 12 chars): ")
    try:
        create_admin(args.email, args.name, password, args.facility)
    except ValueError as exc:
        print(f"Error: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
