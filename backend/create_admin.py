import getpass,time
from auth import hash_password,email_key
from db import connect,init_dev
if __name__=='__main__':
    init_dev(); email=email_key(input('Admin email: ')); password=getpass.getpass('Password (10+ characters): ')
    if len(password)<10 or len(password)>128: raise SystemExit('Password must be 10–128 characters.')
    with connect() as c:
        if c.execute('SELECT id FROM users WHERE email=?',(email,)).fetchone(): raise SystemExit('Account already exists; use an existing admin to change its role.')
        c.execute('INSERT INTO users(email,password_hash,role,created) VALUES(?,?,?,?)',(email,hash_password(password),'Admin',time.time()))
    print('Admin created.')
