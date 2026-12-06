import os
import secrets
from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select, func, delete, or_
from . import models as m, schemas as s
from .db import get_db
from .security import context, digest, password_hash, password_matches
from .serialization import serialize

router = APIRouter(prefix='/api')


@router.post('/auth/login')
def login(data: s.Login, request: Request, response: Response, db=Depends(get_db)):
    raw_identifier = data.email.strip()
    norm_identifier = "".join(raw_identifier.split()).lower()
    key = digest(norm_identifier+'|'+(request.client.host if request.client else 'local'))
    recent = m.now()-timedelta(minutes=15)
    attempts = db.scalar(select(func.count()).select_from(m.LoginAttempt).where(m.LoginAttempt.key==key,m.LoginAttempt.created_at>recent))
    if attempts >= 10:
        raise HTTPException(429,'Too many sign-in attempts. Try again in 15 minutes.')
    user = db.scalar(
        select(m.User).where(
            or_(
                m.User.email == norm_identifier,
                m.User.phone == raw_identifier,
                func.replace(m.User.phone, ' ', '') == norm_identifier
            )
        )
    )
    if not user or not user.active or not password_matches(data.password,user.password_hash):
        # Retain failed attempt even though the request fails.
        db.add(m.LoginAttempt(key=key))
        db.commit()
        raise HTTPException(401,'Invalid email or password')
    db.execute(delete(m.LoginAttempt).where(m.LoginAttempt.key == key))
    raw = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(32)
    current_time = m.now()
    session = m.StaffSession(token_hash=digest(raw),csrf=csrf,user_id=user.id,expires_at=current_time+timedelta(hours=8),last_seen_at=current_time)
    db.add(session)
    db.add(m.AuditEvent(actor_id=user.id,action='sign_in',entity_type='users',entity_id=user.id))
    facilities = list(db.scalars(select(m.Facility).join(m.UserFacility).where(m.UserFacility.user_id==user.id,m.Facility.active==True)))
    facility_id = facilities[0].id if facilities else ''
    db.commit()
    default_secure = '1' if os.getenv('ENV', 'production').lower() not in ('dev', 'development', 'test') else '0'
    secure_cookie = os.getenv('EHR_SECURE_COOKIES', default_secure) == '1'
    response.set_cookie('ehr_session',raw,httponly=True,samesite='lax',secure=secure_cookie,max_age=28800,path='/')
    return {
        'user': serialize(user),
        'csrf': csrf,
        'facility_id': facility_id,
        'facilities': [serialize(x) for x in facilities]
    }


@router.post('/auth/request-otp')
def request_otp(data: s.RequestOtpInput, request: Request, db=Depends(get_db)):
    if os.getenv('ENV', 'production').lower() == 'production' and not os.getenv('OTP_GATEWAY_ENABLED'):
        raise HTTPException(503, 'OTP password reset is not configured for this environment.')
    raw = data.identifier.strip()
    norm = "".join(raw.split()).lower()
    key = digest('otp|' + norm + '|' + (request.client.host if request.client else 'local'))
    recent = m.now() - timedelta(minutes=15)
    attempts = db.scalar(select(func.count()).select_from(m.LoginAttempt).where(m.LoginAttempt.key == key, m.LoginAttempt.created_at > recent))
    if attempts >= 10:
        raise HTTPException(429, 'Too many OTP requests. Please try again later.')
    db.add(m.LoginAttempt(key=key))

    user = db.scalar(
        select(m.User).where(
            or_(
                m.User.email == norm,
                m.User.phone == raw,
                func.replace(m.User.phone, ' ', '') == norm
            )
        )
    )
    if not user:
        db.commit()
        return {
            'ok': True,
            'message': 'If an account matches that contact, a verification code has been sent.',
            'identifier': norm
        }

    otp_code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = m.now() + timedelta(minutes=5)

    db.execute(delete(m.OtpToken).where(m.OtpToken.identifier == norm))
    otp_row = m.OtpToken(
        identifier=norm,
        otp_hash=digest(otp_code),
        purpose='password_reset',
        expires_at=expires_at,
        attempts=0
    )
    db.add(otp_row)
    db.commit()

    return {
        'ok': True,
        'message': 'If an account matches that contact, a verification code has been sent.',
        'identifier': norm
    }


@router.post('/auth/verify-otp-reset')
def verify_otp_reset(data: s.VerifyOtpResetInput, request: Request, db=Depends(get_db)):
    if os.getenv('ENV', 'production').lower() == 'production' and not os.getenv('OTP_GATEWAY_ENABLED'):
        raise HTTPException(503, 'OTP password reset is not configured for this environment.')
    raw = data.identifier.strip()
    norm = "".join(raw.split()).lower()
    verify_key = digest('otp_verify|' + norm + '|' + (request.client.host if request.client else 'local'))
    recent = m.now() - timedelta(minutes=15)
    verify_attempts = db.scalar(select(func.count()).select_from(m.LoginAttempt).where(m.LoginAttempt.key == verify_key, m.LoginAttempt.created_at > recent))
    if verify_attempts >= 10:
        raise HTTPException(429, 'Too many OTP verification attempts. Please try again later.')
    token_row = db.scalar(
        select(m.OtpToken)
        .where(m.OtpToken.identifier == norm, m.OtpToken.purpose == 'password_reset')
        .order_by(m.OtpToken.created_at.desc())
    )
    if not token_row:
        db.add(m.LoginAttempt(key=verify_key))
        db.commit()
        raise HTTPException(400, 'Invalid or expired OTP session. Please request a new code.')
    if token_row.expires_at < m.now():
        db.delete(token_row)
        db.commit()
        raise HTTPException(400, 'OTP code has expired. Please request a new one.')
    if token_row.attempts >= 5:
        db.delete(token_row)
        db.commit()
        raise HTTPException(429, 'Too many invalid attempts. Request a new OTP.')

    if token_row.otp_hash != digest(data.otp.strip()):
        token_row.attempts += 1
        db.add(m.LoginAttempt(key=verify_key))
        db.commit()
        raise HTTPException(400, 'Incorrect verification code. Please check and try again.')

    user = db.scalar(
        select(m.User).where(
            or_(
                m.User.email == norm,
                m.User.phone == raw,
                func.replace(m.User.phone, ' ', '') == norm
            )
        )
    )
    if not user:
        raise HTTPException(400, 'Invalid or expired OTP session. Please request a new code.')

    user.password_hash = password_hash(data.new_password)
    user.version += 1
    db.delete(token_row)
    db.execute(delete(m.StaffSession).where(m.StaffSession.user_id == user.id))
    db.add(m.AuditEvent(actor_id=user.id, action='password_reset_otp', entity_type='users', entity_id=user.id))
    db.commit()

    return {'ok': True, 'message': 'Password has been updated successfully. You can now sign in.'}


@router.post('/auth/signup-request')
def signup_request(data: s.SignupRequestInput, db=Depends(get_db)):
    req = m.SignupRequest(
        first_name=data.first_name,
        last_name=data.last_name,
        email=data.email.strip().lower(),
        phone=data.phone.strip(),
        practice_name=data.practice_name.strip(),
        specialty=data.specialty.strip(),
        status='pending_approval',
        notes=data.notes
    )
    db.add(req)
    db.commit()
    return {
        'ok': True,
        'message': 'Registration request submitted. A practice administrator will verify and approve your account.'
    }


@router.get('/auth/me')
def me(c=Depends(context)):
    if c.user.role in {'admin', 'doctor'}:
        facs = list(c.db.scalars(select(m.Facility).where(m.Facility.active == True).order_by(m.Facility.name)))
    else:
        facs = list(c.db.scalars(select(m.Facility).where(m.Facility.id.in_(c.facility_ids), m.Facility.active == True)))
    return {
        'user': serialize(c.user),
        'csrf': c.session.csrf,
        'facility_id': c.facility_id,
        'facilities': [serialize(x) for x in facs]
    }


@router.post('/auth/logout')
def logout(response: Response,c=Depends(context)):
    c.db.delete(c.session)
    c.db.commit()
    response.delete_cookie('ehr_session',path='/')
    return {'ok':True}


@router.get('/metadata')
def metadata(c=Depends(context)):
    return {'record_fields':s.RECORD_FIELDS,'daily_fields':s.DAILY_FIELDS,
        'timezone':'Asia/Kolkata','currency':'INR','development':True,
        'integrations':{'payments':False,'prescribing':False,'external_messages':False}}


@router.get('/staff')
def staff(c=Depends(context)):
    return [serialize(x) for x in c.db.scalars(select(m.User).join(m.UserFacility).where(m.UserFacility.facility_id==c.facility_id,m.User.active==True))]


@router.get('/resources')
def resources(c=Depends(context)):
    return [serialize(x) for x in c.db.scalars(select(m.Resource).where(m.Resource.facility_id==c.facility_id,m.Resource.active==True).order_by(m.Resource.name))]


@router.post('/admin/users')
def create_user(data:s.StaffInput,c=Depends(context)):
    c.allow({'admin', 'doctor'})
    if c.user.role != 'admin' and data.role == 'admin':
        raise HTTPException(403,'Only administrators can create administrator accounts')
    target_fids = data.facility_ids or [c.facility_id]
    if c.user.role != 'admin':
        if any(f not in c.facility_ids for f in target_fids):
            raise HTTPException(403,'Cannot grant access to an unauthorized branch')
    if c.db.scalar(select(m.User).where(m.User.email==data.email.lower())):
        raise HTTPException(409,f'Email {data.email} already exists')
    row=m.User(
        email=data.email.lower(),
        name=data.name,
        role=data.role,
        phone=data.phone or None,
        title=data.title or None,
        password_hash=password_hash(data.password)
    )
    c.db.add(row); c.db.flush()
    for fid in set(target_fids): c.db.add(m.UserFacility(user_id=row.id,facility_id=fid))
    c.audit('create_staff',row)
    return serialize(row)


@router.put('/admin/users/{identifier}')
def update_user(identifier: str, data: s.StaffUpdate, c=Depends(context)):
    c.allow({'admin'})
    user = c.staff(identifier)
    d = data.model_dump(exclude_unset=True)
    if 'name' in d and d['name']:
        user.name = d['name']
    if 'role' in d and d['role']:
        user.role = d['role']
    if 'phone' in d:
        user.phone = d['phone']
    if 'title' in d:
        user.title = d['title']
    if 'active' in d and d['active'] is not None:
        user.active = d['active']
    if 'facility_ids' in d and d['facility_ids'] is not None:
        c.db.execute(delete(m.UserFacility).where(m.UserFacility.user_id == user.id))
        for fid in set(d['facility_ids']):
            c.db.add(m.UserFacility(user_id=user.id, facility_id=fid))
    user.version += 1
    c.audit('update_staff', user)
    return serialize(user)


@router.post('/admin/users/{identifier}/toggle-status')
def toggle_user_status(identifier: str, c=Depends(context)):
    c.allow({'admin'})
    user = c.staff(identifier)
    if user.id == c.user.id:
        raise HTTPException(409, 'Cannot change status of your own account')
    user.active = not user.active
    user.version += 1
    if not user.active:
        c.db.execute(delete(m.StaffSession).where(m.StaffSession.user_id == user.id))
    c.audit('toggle_staff_status', user)
    return serialize(user)


@router.delete('/admin/users/{identifier}')
def delete_user(identifier: str, c=Depends(context)):
    c.allow({'admin'})
    user = c.staff(identifier)
    if user.id == c.user.id:
        raise HTTPException(409, 'Cannot delete your own account')
    user.active = False
    user.version += 1
    c.db.execute(delete(m.StaffSession).where(m.StaffSession.user_id == user.id))
    c.audit('delete_staff_soft', user)
    return {'ok': True, 'id': user.id, 'active': False}


@router.post('/admin/users/{identifier}/deactivate')
def deactivate_user(identifier:str,c=Depends(context)):
    c.allow({'admin', 'doctor'})
    row=c.staff(identifier)
    if row.id==c.user.id: raise HTTPException(409,'Cannot deactivate your own account')
    if c.user.role != 'admin' and row.role == 'admin':
        raise HTTPException(403,'Only administrators can deactivate administrator accounts')
    fids=list(c.db.scalars(select(m.UserFacility.facility_id).where(m.UserFacility.user_id==row.id)))
    if c.user.role != 'admin' and not set(fids).issubset(c.facility_ids):
        raise HTTPException(403,'Staff has access outside your scope')
    row.active=False; row.version+=1
    c.db.execute(delete(m.StaffSession).where(m.StaffSession.user_id==row.id))
    c.audit('deactivate_staff',row)
    return serialize(row)


@router.get('/facilities')
def list_facilities(c=Depends(context)):
    return [serialize(x) for x in c.db.scalars(select(m.Facility).order_by(m.Facility.active.desc(), m.Facility.name))]


@router.post('/admin/facilities')
def facility(data:s.FacilityInput,c=Depends(context)):
    c.allow({'admin', 'doctor'})
    d = data.model_dump()
    # Filter out extra schema fields that are not in m.Facility table
    facility_fields = {'code', 'name', 'address', 'phone', 'mobile', 'active'}
    clean_d = {k: v for k, v in d.items() if k in facility_fields}
    row=m.Facility(**clean_d); c.db.add(row); c.db.flush()
    c.db.add(m.UserFacility(user_id=c.user.id,facility_id=row.id))
    c.audit('create_facility',row)
    return serialize(row)


@router.put('/admin/facilities/{identifier}')
def update_facility(identifier:str, data:s.FacilityInput, c=Depends(context)):
    c.allow({'admin', 'doctor'})
    if c.user.role != 'admin' and identifier not in c.facility_ids:
        raise HTTPException(403, 'Cannot modify an unauthorized branch')
    row = c.db.get(m.Facility, identifier)
    if not row: raise HTTPException(404, 'Facility not found')
    d = data.model_dump()
    row.name = d['name']
    row.code = d['code']
    if 'active' in d and d['active'] is not None:
        row.active = d['active']
    if d.get('address') is not None:
        row.address = d['address']
    if 'phone' in d and d['phone'] is not None:
        row.phone = d['phone']
    if 'mobile' in d and d['mobile'] is not None:
        row.mobile = d['mobile']
    row.version += 1
    c.audit('update_facility', row)
    return serialize(row)


@router.post('/admin/facilities/{identifier}/status')
def toggle_facility_status(identifier:str, c=Depends(context)):
    c.allow({'admin', 'doctor'})
    if c.user.role != 'admin' and identifier not in c.facility_ids:
        raise HTTPException(403, 'Cannot modify an unauthorized branch')
    row = c.db.get(m.Facility, identifier)
    if not row: raise HTTPException(404, 'Facility not found')
    row.active = not row.active
    row.version += 1
    c.audit('toggle_facility_status', row)
    return serialize(row)


@router.get('/facilities/{identifier}/members')
def facility_members(identifier:str, c=Depends(context)):
    if c.user.role != 'admin' and identifier not in c.facility_ids:
        raise HTTPException(403, 'Cannot view members for an unauthorized branch')
    all_users = list(c.db.scalars(select(m.User).order_by(m.User.name)))
    mapped_uids = set(c.db.scalars(select(m.UserFacility.user_id).where(m.UserFacility.facility_id==identifier)))
    return [
        {**serialize(u), 'mapped': u.id in mapped_uids}
        for u in all_users
    ]


@router.post('/admin/facilities/{identifier}/members')
def update_facility_members(identifier:str, data:dict, c=Depends(context)):
    c.allow({'admin', 'doctor'})
    if c.user.role != 'admin' and identifier not in c.facility_ids:
        raise HTTPException(403,'Cannot modify members for an unauthorized branch')
    user_ids = set(data.get('user_ids', []))
    if user_ids:
        existing_uids = set(c.db.scalars(select(m.User.id).where(m.User.id.in_(user_ids))))
        if existing_uids != user_ids:
            raise HTTPException(400, 'One or more user IDs do not exist')
    # Remove existing associations for this facility
    c.db.execute(delete(m.UserFacility).where(m.UserFacility.facility_id==identifier))
    # Add new associations
    for uid in user_ids:
        c.db.add(m.UserFacility(user_id=uid, facility_id=identifier))
    c.db.commit()
    return {'ok': True, 'count': len(user_ids)}


@router.get('/facility-resources')
def list_facility_resources(c=Depends(context)):
    stmt = (
        select(m.Resource, m.Facility.name.label('facility_name'), m.Facility.code.label('facility_code'))
        .join(m.Facility, m.Resource.facility_id == m.Facility.id)
        .order_by(m.Resource.name, m.Facility.name)
    )
    results = []
    for res, fac_name, fac_code in c.db.execute(stmt):
        s = serialize(res)
        s['facility_name'] = fac_name
        s['facility_code'] = fac_code
        results.append(s)
    return results


@router.post('/admin/facility-resources')
def add_facility_resource(data:dict, c=Depends(context)):
    c.allow({'admin', 'doctor'})
    fid = data.get('facility_id') or c.facility_id
    if c.user.role != 'admin' and fid not in c.facility_ids:
        raise HTTPException(403, 'Cannot add resources to an unauthorized branch')
    row = m.Resource(
        facility_id=fid,
        name=data['name'],
        kind=data.get('kind', 'EECP Room'),
        active=True
    )
    c.db.add(row)
    c.audit('create_facility_resource', row)
    return serialize(row)


@router.post('/admin/resources')
def resource(data:s.ResourceInput,c=Depends(context)):
    c.allow({'admin', 'doctor'})
    row=m.Resource(**data.model_dump(),facility_id=c.facility_id); c.db.add(row); c.audit('create_resource',row)
    return serialize(row)


@router.get('/availability')
def availability(c=Depends(context)):
    return [serialize(x) for x in c.db.scalars(select(m.Availability).where(m.Availability.facility_id==c.facility_id))]


@router.post('/admin/availability')
def create_availability(data:s.AvailabilityInput,c=Depends(context)):
    c.allow({'admin', 'doctor'}); c.staff(data.user_id,{'doctor','therapist'})
    if data.start_minute>=data.end_minute: raise HTTPException(422,'End must follow start')
    row=m.Availability(**data.model_dump(),facility_id=c.facility_id); c.db.add(row); c.audit('create_availability',row)
    return serialize(row)


@router.delete('/admin/availability/{identifier}')
def remove_availability(identifier:str,c=Depends(context)):
    c.allow({'admin', 'doctor'}); row=c.record(m.Availability,identifier); c.audit('remove_availability',row); c.db.delete(row)
    return {'ok':True}


@router.get('/catalogs')
def catalogs(kind:str|None=None,q:str|None=None,c=Depends(context)):
    query=select(m.Catalog).where(m.Catalog.facility_id==c.facility_id,m.Catalog.active==True)
    if kind: query=query.where(m.Catalog.kind==kind)
    if q and q.strip(): query=query.where(m.Catalog.name.ilike(f'%{q.strip()}%'))
    items = [serialize(x) for x in c.db.scalars(query.order_by(m.Catalog.name))]
    existing_names = {x['name'].strip().lower() for x in items}

    # Enrich medication queries with master medicine catalogue
    if kind in (None, 'medication'):
        term = q.strip() if q else ''
        med_stmt = select(m.MedicineCatalog).where(m.MedicineCatalog.is_active == True)
        if term:
            norm = term.lower()
            med_stmt = med_stmt.where(
                or_(
                    m.MedicineCatalog.product_name.ilike(f'%{term}%'),
                    m.MedicineCatalog.trade_name.ilike(f'%{term}%'),
                    m.MedicineCatalog.normalized_name.ilike(f'%{norm}%'),
                    m.MedicineCatalog.normalized_trade.ilike(f'%{norm}%')
                )
            )
        for med in c.db.scalars(med_stmt.order_by(m.MedicineCatalog.product_name).limit(100)).all():
            m_norm = med.product_name.strip().lower()
            if m_norm not in existing_names:
                existing_names.add(m_norm)
                items.append({
                    'id': med.id,
                    'facility_id': c.facility_id,
                    'kind': 'medication',
                    'name': med.product_name,
                    'code': '',
                    'instructions': f"Trade: {med.trade_name}" if med.trade_name and med.trade_name.lower() != m_norm else '',
                    'notes': med.trade_name or '',
                    'active': True
                })

    # Enrich injection queries with central injection catalogue
    if kind in (None, 'injection'):
        term = q.strip() if q else ''
        inj_stmt = select(m.InjectionCatalog).where(m.InjectionCatalog.is_active == True)
        if term:
            norm = term.lower()
            inj_stmt = inj_stmt.where(
                or_(
                    m.InjectionCatalog.name.ilike(f'%{term}%'),
                    m.InjectionCatalog.normalized_name.ilike(f'%{norm}%'),
                    m.InjectionCatalog.original_source_name.ilike(f'%{term}%')
                )
            )
        for inj in c.db.scalars(inj_stmt.order_by(m.InjectionCatalog.name).limit(100)).all():
            i_norm = inj.name.strip().lower()
            if i_norm not in existing_names:
                existing_names.add(i_norm)
                items.append({
                    'id': inj.id,
                    'facility_id': c.facility_id,
                    'kind': 'injection',
                    'name': inj.name,
                    'code': '',
                    'instructions': 'Central injection catalogue',
                    'notes': inj.original_source_name or '',
                    'active': True
                })

    return items


@router.post('/admin/catalogs')
def catalog(data:s.CatalogInput,c=Depends(context)):
    c.allow({'admin'})
    row=m.Catalog(**data.model_dump(),facility_id=c.facility_id); c.db.add(row); c.audit('create_catalog',row)
    return serialize(row)


@router.put('/admin/catalogs/{identifier}')
def edit_catalog(identifier:str,data:s.CatalogInput,version:int,c=Depends(context)):
    from .security import check_version
    c.allow({'admin'}); row=c.record(m.Catalog,identifier); check_version(row,version)
    for k,v in data.model_dump().items(): setattr(row,k,v)
    row.version+=1; c.audit('edit_catalog',row)
    return serialize(row)


@router.get('/admin/audit')
def audit(c=Depends(context)):
    c.allow({'admin'})
    return [serialize(x) for x in c.db.scalars(select(m.AuditEvent).where(m.AuditEvent.facility_id.in_(c.facility_ids)).order_by(m.AuditEvent.created_at.desc()).limit(500))]
