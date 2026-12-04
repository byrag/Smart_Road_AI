import io, os, time, uuid, math, json
from pathlib import Path
from typing import Literal
import httpx
from PIL import Image, ImageOps
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Query
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from db import connect, POSTGIS
from auth import Credentials, Registration, email_key, hash_password, check_password, token, current_user, allow, ROLES
router=APIRouter(prefix='/api')
manager=allow('Authority','Admin')
UPLOAD_DIR=Path(__file__).parent/'uploads'
@router.post('/auth/register',status_code=201)
def register(r:Registration):
    if r.role not in ('Driver','Citizen'): raise HTTPException(403,'Only Driver and Citizen can self-register.')
    email=email_key(r.email)
    try:
        with connect() as c:
            u=c.execute('INSERT INTO users(email,password_hash,role,created) VALUES(?,?,?,?) RETURNING id,email,role',(email,hash_password(r.password),r.role,time.time())).fetchone()
    except IntegrityError: raise HTTPException(409,'Email already registered.')
    return {'access_token':token(u),'user':dict(u)}
@router.post('/auth/login')
def login(r: Credentials):

    with connect() as c:
        u = c.execute(
            'SELECT * FROM users WHERE email=?',
            (email_key(r.email),)
        ).fetchone()

    if not u or not check_password(r.password, u['password_hash']):
        raise HTTPException(401, 'Invalid email or password.')

    if not u['is_active']:
        raise HTTPException(
            403,
            'Your account has been banned. You cannot log in.'
        )

    return {
        'access_token': token(u),
        'user': {
            'id': u['id'],
            'email': u['email'],
            'role': u['role']
        }
    }
@router.get('/auth/me')
def me(u=Depends(current_user)): return u
class RoleIn(BaseModel): role:Literal['Driver','Citizen','Authority','Admin']
@router.get('/users')
def get_users(u=Depends(allow('Admin'))):

    with connect() as c:
        users = c.execute(
            """
            SELECT id, email, role, is_active,
                   deleted_at, deleted_by_email
            FROM users
            ORDER BY id
            """
        ).fetchall()

    return [dict(user) for user in users]
# =====================================================
# ADMIN: DELETE / BAN USER
# =====================================================

@router.delete('/users/{uid}')
def delete_user(uid: int, u=Depends(allow('Admin'))):

    # Admin cannot delete their own account
    if uid == u['id']:
        raise HTTPException(
            400,
            'You cannot delete your own Admin account.'
        )

    with connect() as c:

        # Check whether the target user exists
        target = c.execute(
            'SELECT id, email, role, is_active FROM users WHERE id=?',
            (uid,)
        ).fetchone()

        if not target:
            raise HTTPException(404, 'User not found.')

        # Prevent removal of the last active Admin
        if target['role'] == 'Admin' and target['is_active']:
            admin_count = c.execute(
                """
                SELECT COUNT(*) AS total
                FROM users
                WHERE role='Admin' AND is_active=TRUE
                """
            ).fetchone()['total']

            if admin_count <= 1:
                raise HTTPException(
                    400,
                    'Cannot delete the last active Admin account.'
                )

        # Disable the account
        c.execute(
            """
            UPDATE users
            SET is_active=FALSE,
                deleted_at=?,
                deleted_by_email=?
            WHERE id=?
            """,
            (time.time(), u['email'], uid)
        )

    return {
        'message': 'User successfully banned.',
        'user_id': uid,
        'email': target['email'],
        'is_active': False,
        'deleted_by': u['email']
    }
def set_role(uid:int,r:RoleIn,u=Depends(allow('Admin'))):
    if uid==u['id']: raise HTTPException(400,'Cannot change your own role.')
    with connect() as c:
        if not c.execute('UPDATE users SET role=? WHERE id=?',(r.role,uid)).rowcount: raise HTTPException(404,'Unknown user.')
    return {'id':uid,'role':r.role}

def save_photo(file):
    raw=file.file.read(12*1024*1024+1)
    if len(raw)>12*1024*1024: raise HTTPException(413,'Image exceeds 12 MB.')
    try:
        with Image.open(io.BytesIO(raw)) as im:
            if im.width*im.height>25_000_000: raise ValueError()
            im=ImageOps.exif_transpose(im).convert('RGB')
            name=uuid.uuid4().hex+'.jpg'; im.save(UPLOAD_DIR/name,'JPEG',quality=85)
            return name
    except Exception: raise HTTPException(400,'Invalid or oversized image.')

@router.post('/citizen/report',status_code=201)
def citizen_report(file:UploadFile=File(...),lat:float=Form(...,ge=-90,le=90),lon:float=Form(...,ge=-180,le=180),type:str=Form('Pothole'),severity:Literal['Low','Medium','High']=Form('Medium'),note:str=Form('',max_length=2000),accuracy:float|None=Form(None,ge=0),address:str|None=Form(None,max_length=500),u=Depends(allow('Citizen','Admin'))):
    from main import DamageIn, add_damage
    if type not in ('Pothole','Longitudinal Crack','Transverse Crack','Alligator Crack','Other'): raise HTTPException(422,'Unsupported damage type.')
    photo=save_photo(file)
    try:
        with connect() as c:
            id_,result=add_damage(DamageIn(type=type,lat=lat,lon=lon,severity=severity,source='Community',image=photo,accuracy=accuracy,address=address),c)
            report=c.execute('INSERT INTO reports(damage_id,reporter,note,created,user_id,image) VALUES(?,?,?,?,?,?) RETURNING id',(id_,u['email'],note,time.time(),u['id'],photo)).fetchone()
    except Exception:
        (UPLOAD_DIR/photo).unlink(missing_ok=True); raise
    return {'id':report['id'],'damage_id':id_,'result':result}
@router.get('/citizen/reports')
def my_reports(u=Depends(allow('Citizen','Admin'))):
    with connect() as c: return [dict(r) for r in c.execute('SELECT reports.*,damage.type,damage.lat,damage.lon,damage.severity,damage.status FROM reports JOIN damage ON damage.id=reports.damage_id WHERE reports.user_id=? ORDER BY reports.created DESC',(u['id'],))]

class Assignment(BaseModel): team:str=Field(min_length=1,max_length=150); note:str=Field(default='',max_length=2000)
@router.get('/repairs')
def repair_list(u=Depends(manager)):
    with connect() as c: return [dict(r) for r in c.execute('SELECT * FROM repairs ORDER BY updated DESC')]
def damage_row(c,id):
    c.execute('BEGIN IMMEDIATE')
    d=c.execute('SELECT * FROM damage WHERE id=?',(id,)).fetchone()
    if not d: raise HTTPException(404,'Damage not found.')
    return d
@router.post('/repairs/{id}/reconcile-legacy')
def reconcile_legacy(id:int,u=Depends(allow('Admin'))):
    with connect() as c:
        d=damage_row(c,id)
        if d['status'] not in ('Assigned','In Progress','Awaiting Verification') or c.execute('SELECT id FROM repairs WHERE damage_id=?',(id,)).fetchone(): raise HTTPException(409,'Not an unreconciled legacy repair.')
        c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('Verified',time.time(),id))
    return {'status':'Verified'}

@router.post('/repairs/{id}/verify-complaint')
def verify_complaint(id:int,u=Depends(manager)):
    with connect() as c:
        d=damage_row(c,id)
        if d['status']!='Reported': raise HTTPException(409,'Only reported damage can be verified.')
        c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('Verified',time.time(),id))
    return {'status':'Verified'}
@router.post('/repairs/{id}/assign')
def assign(id:int,a:Assignment,u=Depends(manager)):
    if not a.team.strip(): raise HTTPException(422,'Repair team is required.')
    with connect() as c:
        d=damage_row(c,id)
        if d['status']!='Verified': raise HTTPException(409,'Verify complaint before assignment.')
        now=time.time()
        c.execute('INSERT INTO repairs(damage_id,team,note,assigned_at,updated) VALUES(?,?,?,?,?)',(id,a.team.strip(),a.note,now,now))
        c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('Assigned',now,id))
    return {'status':'Assigned'}
@router.post('/repairs/{id}/evidence')
def evidence(id:int,stage:Literal['before','after']=Form(...),file:UploadFile=File(...),u=Depends(manager)):
    with connect() as c:
        d=damage_row(c,id)
        repair=c.execute('SELECT * FROM repairs WHERE damage_id=?',(id,)).fetchone()
        if not repair or d['status']!=('Assigned' if stage=='before' else 'In Progress'): raise HTTPException(409,'Evidence is not allowed at this stage.')
        name=save_photo(file); now=time.time()
        c.execute(f'UPDATE repairs SET {stage}_image=?,updated=? WHERE damage_id=?',(name,now,id))
        c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('In Progress' if stage=='before' else 'Awaiting Verification',now,id))
    return {'status':'In Progress' if stage=='before' else 'Awaiting Verification'}
@router.post('/repairs/{id}/verify-repair')
def verify_repair(id:int,u=Depends(manager)):
    with connect() as c:
        d=damage_row(c,id); r=c.execute('SELECT * FROM repairs WHERE damage_id=?',(id,)).fetchone()
        if d['status']!='Awaiting Verification' or not r or not r['before_image'] or not r['after_image']: raise HTTPException(409,'Both repair images are required.')
        now=time.time(); c.execute('UPDATE repairs SET verified_by=?,verified_at=?,updated=? WHERE damage_id=?',(u['id'],now,now,id)); c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('Fixed',now,id))
    return {'status':'Fixed'}
@router.post('/repairs/{id}/request-rework')
def rework(id:int,u=Depends(manager)):
    with connect() as c:
        d=damage_row(c,id)
        if d['status']!='Awaiting Verification': raise HTTPException(409,'No repair awaiting review.')
        now=time.time(); c.execute('UPDATE repairs SET after_image=NULL,updated=? WHERE damage_id=?',(now,id)); c.execute('UPDATE damage SET status=?,updated=? WHERE id=?',('In Progress',now,id))
    return {'status':'In Progress'}

ACTIVE="status!='Fixed' AND source!='Demo'"
@router.get('/heatmap')
def heatmap(u=Depends(manager)):
    # Group active non-demo records into ~0.002 degree cells, weighted by severity.
    weight="CASE severity WHEN 'High' THEN 3 WHEN 'Medium' THEN 2 ELSE 1 END"
    with connect() as c:
        if POSTGIS:
            q=f'SELECT ST_Y(cell) AS lat, ST_X(cell) AS lon, count(*) AS count, sum(w) AS weight FROM (SELECT ST_SnapToGrid(geog::geometry,0.002) AS cell,{weight} AS w FROM damage WHERE {ACTIVE}) t GROUP BY cell'
        else: q=f'SELECT round(lat,3) AS lat,round(lon,3) AS lon,count(*) AS count,sum({weight}) AS weight FROM damage WHERE {ACTIVE} GROUP BY round(lat,3),round(lon,3)'
        return [dict(r) for r in c.execute(q)]

@router.get('/weather')
def weather(lat:float=Query(ge=-90,le=90),lon:float=Query(ge=-180,le=180),u=Depends(current_user)):
    try:
        r=httpx.get('https://api.open-meteo.com/v1/forecast',params={'latitude':lat,'longitude':lon,'current':'temperature_2m,precipitation,rain,weather_code,wind_speed_10m','timezone':'auto'},timeout=12);r.raise_for_status(); j=r.json()
        return {'current':j['current'],'units':j['current_units'],'timezone':j['timezone'],'source':'Open-Meteo'}
    except (httpx.HTTPError,KeyError,ValueError): raise HTTPException(502,'Weather service unavailable.')

@router.get('/route')
def route(lat:float=Query(ge=-90,le=90),lon:float=Query(ge=-180,le=180),dest_lat:float=Query(ge=-90,le=90),dest_lon:float=Query(ge=-180,le=180),radius:float=Query(default=40,ge=5,le=250),u=Depends(current_user)):
    if not POSTGIS: raise HTTPException(503,'Route hazard matching requires PostgreSQL/PostGIS.')
    base=os.getenv('OSRM_URL','https://router.project-osrm.org').rstrip('/')
    try:
        r=httpx.get(f'{base}/route/v1/driving/{lon},{lat};{dest_lon},{dest_lat}',params={'overview':'full','geometries':'geojson','steps':'false'},timeout=20);r.raise_for_status(); j=r.json(); route=j['routes'][0]; geo=json.dumps(route['geometry'])
    except (httpx.HTTPError,KeyError,IndexError,ValueError): raise HTTPException(502,'Routing service unavailable or no route found.')
    with connect() as c:
        q=f'''WITH path AS (SELECT ST_SetSRID(ST_GeomFromGeoJSON(CAST(? AS text)),4326) AS g) SELECT d.id,d.type,d.lat,d.lon,d.severity,d.status,ST_Distance(d.geog,path.g::geography) AS distance_m,ST_LineLocatePoint(path.g,d.geog::geometry) AS route_fraction FROM damage d,path WHERE {ACTIVE} AND ST_DWithin(d.geog,path.g::geography,?) ORDER BY route_fraction'''
        hazards=[dict(x) for x in c.execute(q,(geo,radius))]
    return {'geometry':route['geometry'],'distance_m':route['distance'],'duration_s':route['duration'],'hazards':hazards,'corridor_m':radius,'source':'OSRM'}
