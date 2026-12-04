import os, time, hashlib, secrets, hmac
import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from db import connect
from pydantic import BaseModel, Field
SECRET=os.environ.get('SMARTROAD_JWT_SECRET','')
if len(SECRET)<32: raise RuntimeError('Set SMARTROAD_JWT_SECRET to a random secret of at least 32 characters.')
ROLES=('Driver','Citizen','Authority','Admin')
bearer=HTTPBearer(auto_error=False)
class Credentials(BaseModel):
    email:str=Field(min_length=3,max_length=254)
    password:str=Field(min_length=10,max_length=128)
class Registration(Credentials):
    role:str='Citizen'
def email_key(email):
    email=email.strip().lower()
    if '@' not in email or not email.split('@')[0] or '.' not in email.split('@')[-1]: raise HTTPException(422,'Enter a valid email address.')
    return email
def hash_password(password):
    salt=secrets.token_hex(16)
    digest=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),600000).hex()
    return salt+':'+digest
def check_password(password,stored):
    salt,digest=stored.split(':'); actual=hashlib.pbkdf2_hmac('sha256',password.encode(),bytes.fromhex(salt),600000).hex()
    return hmac.compare_digest(digest,actual)
def token(user):
    now=int(time.time()); return jwt.encode({'sub':str(user['id']),'iat':now,'exp':now+3600,'iss':'smartroad'},SECRET,algorithm='HS256')
def current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer)):
    try:
        if not credentials:
            raise ValueError()

        payload = jwt.decode(
            credentials.credentials,
            SECRET,
            algorithms=['HS256'],
            issuer='smartroad',
            options={'require': ['exp', 'sub', 'iat', 'iss']}
        )

        uid = int(payload['sub'])

    except (jwt.PyJWTError, ValueError, TypeError):
        raise HTTPException(
            401,
            'Sign in again.',
            headers={'WWW-Authenticate': 'Bearer'}
        )

    with connect() as c:
        user = c.execute(
            'SELECT id, email, role, is_active FROM users WHERE id=?',
            (uid,)
        ).fetchone()

    if not user:
        raise HTTPException(401, 'Account not found.')

    if not user['is_active']:
        raise HTTPException(
            403,
            'Your account has been banned or deactivated. Contact the administrator.'
        )

    if user['role'] not in ROLES:
        raise HTTPException(401, 'Account unavailable.')

    return dict(user)

def allow(*roles):
    def guard(user=Depends(current_user)):
        if user['role'] not in roles: raise HTTPException(403,'Insufficient permissions.')
        return user
    return guard
