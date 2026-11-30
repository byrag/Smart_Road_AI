"""SQLAlchemy persistence; PostgreSQL/PostGIS is the deployment target."""
import os
from contextlib import contextmanager
from pathlib import Path
from sqlalchemy import (create_engine, MetaData, Table, Column, Integer, Float, Text, ForeignKey, text)
from sqlalchemy.engine import make_url

DATABASE_URL=os.environ.get('DATABASE_URL','postgresql+psycopg://smartroad:smartroad@localhost:5432/smartroad')
engine=create_engine(DATABASE_URL,pool_pre_ping=True)
POSTGIS=engine.dialect.name=='postgresql'
metadata=MetaData()
def idcol(): return Column('id',Integer,primary_key=True)
def txt(n,**kw): return Column(n,Text,**kw)
def num(n,**kw): return Column(n,Float,**kw)
damage=Table('damage',metadata,idcol(),txt('type'),num('lat'),num('lon'),txt('severity'),num('confidence'),txt('source'),txt('image'),txt('status',server_default='Reported'),Column('count',Integer,server_default='1'),num('created'),num('updated'),num('depth'),txt('lane'))
users=Table('users',metadata,idcol(),txt('email',nullable=False,unique=True),txt('password_hash',nullable=False),txt('role',nullable=False),num('created'))
reports=Table('reports',metadata,idcol(),Column('damage_id',ForeignKey('damage.id')),txt('reporter'),txt('note'),num('created'),Column('user_id',ForeignKey('users.id'),index=True),txt('image'))
observations=Table('observations',metadata,idcol(),Column('damage_id',ForeignKey('damage.id'),index=True),num('lat'),num('lon'),txt('severity'),num('confidence'),txt('source'),num('accuracy'),txt('address'),num('created'))
media=Table('media',metadata,Column('name',Text,primary_key=True),Column('user_id',ForeignKey('users.id'),nullable=False))
repairs=Table('repairs',metadata,idcol(),Column('damage_id',ForeignKey('damage.id'),unique=True,nullable=False),txt('team',nullable=False),txt('before_image'),txt('after_image'),txt('note'),num('assigned_at'),num('updated'),Column('verified_by',ForeignKey('users.id')),num('verified_at'))

def setup_spatial(conn):
    if not POSTGIS: return
    # Geography meters; GeoAlchemy2 supplies the geography type used by the schema.
    from geoalchemy2 import Geography
    geo=Geography(geometry_type='POINT',srid=4326).get_col_spec()
    conn.execute(text('CREATE EXTENSION IF NOT EXISTS postgis'))
    conn.execute(text(f'ALTER TABLE damage ADD COLUMN IF NOT EXISTS geog {geo} GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(lon,lat),4326)::geography) STORED'))
    conn.execute(text('CREATE INDEX IF NOT EXISTS ix_damage_geog ON damage USING GIST (geog)'))

class Result:
    def __init__(self,result): self.result=result; self.rowcount=result.rowcount
    def fetchall(self): return self.result.mappings().all()
    def fetchone(self): return self.result.mappings().first()
    def __iter__(self): return iter(self.result.mappings())
class Connection:
    def __init__(self,c): self.c=c
    def execute(self,sql,params=()):
        if sql=='BEGIN IMMEDIATE':
            if POSTGIS: self.c.execute(text('SELECT pg_advisory_xact_lock(821904)'))
            else: self.c.exec_driver_sql('BEGIN IMMEDIATE')
            return
        parts=sql.split('?')
        if len(parts)-1!=len(params): raise ValueError('SQL parameter mismatch')
        stmt=''.join(p+(f':p{i}' if i<len(params) else '') for i,p in enumerate(parts))
        return Result(self.c.execute(text(stmt),{f'p{i}':v for i,v in enumerate(params)}))
@contextmanager
def connect():
    with engine.begin() as c: yield Connection(c)

def init_dev():
    if not POSTGIS:
        if os.getenv('SMARTROAD_ALLOW_SQLITE')!='1': raise RuntimeError('SQLite is only for explicit development testing; configure PostgreSQL.')
        metadata.create_all(engine)
