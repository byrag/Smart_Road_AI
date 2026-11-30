"""Run in an isolated process: python test_phase10.py (no PostGIS/model needed)."""
import os, tempfile, time, io
from pathlib import Path
from unittest.mock import patch, Mock
with tempfile.TemporaryDirectory() as td:
    os.environ['DATABASE_URL']='sqlite:///'+str(Path(td)/'smoke.db')
    os.environ['SMARTROAD_ALLOW_SQLITE']='1'
    os.environ['SMARTROAD_JWT_SECRET']='test-only-secret-not-for-deployment-1234567890'
    import main, phase10
    from fastapi.testclient import TestClient
    from db import connect
    from auth import hash_password
    from PIL import Image
    from vision import lane_lines
    import numpy as np
    main.UPLOAD_DIR=td; phase10.UPLOAD_DIR=Path(td)
    client=TestClient(main.app)
    with connect() as db: db.execute('INSERT INTO users(email,password_hash,role,created) VALUES(?,?,?,?)',('admin@example.com',hash_password('password1234'),'Admin',time.time()))
    def auth(role,email):
        data={'email':email,'password':'password1234'}
        if role!='Admin':data['role']=role
        r=client.post('/api/auth/'+('login' if role=='Admin' else 'register'),json=data)
        assert r.status_code in (200,201),r.text
        return {'Authorization':'Bearer '+r.json()['access_token']}
    a=auth('Admin','admin@example.com');u=auth('Citizen','citizen@example.com');v=auth('Citizen','second@example.com');d=auth('Driver','driver@example.com')
    assert client.post('/api/auth/register',json={'email':'bad@example.com','password':'password1234','role':'Authority'}).status_code==403
    assert client.get('/api/damage').status_code==401
    assert client.get('/api/damage',headers=d).status_code==403
    assert client.get('/api/users',headers=u).status_code==403
    img=io.BytesIO();Image.new('RGB',(64,64),'red').save(img,'PNG');raw=img.getvalue()
    def photo():return {'file':('test.png',raw,'image/png')}
    r=client.post('/api/citizen/report',headers=u,files=photo(),data={'lat':'12.9','lon':'77.5','severity':'High','note':'test'})
    assert r.status_code==201,r.text;id=r.json()['damage_id']
    my=client.get('/api/citizen/reports',headers=u).json();assert my[0]['status']=='Reported'
    url='/uploads/'+my[0]['image'];assert client.get(url).status_code==401;assert client.get(url,headers=v).status_code==404;assert client.get(url,headers=u).status_code==200;assert client.get(url,headers=a).status_code==200
    assert client.get('/api/citizen/reports',headers=v).json()==[]
    assert client.get('/api/nearby?lat=12.9&lon=77.5',headers=d).json()[0]['id']==id
    assert client.get('/api/heatmap',headers=a).json()[0]['count']==1
    assert client.post(f'/api/repairs/{id}/verify-complaint',headers=d).status_code==403
    assert client.post(f'/api/repairs/{id}/verify-repair',headers=a).status_code==409
    for path,kwargs in [('verify-complaint',{}),('assign',{'json':{'team':'Team A'}}),('evidence',{'files':photo(),'data':{'stage':'before'}}),('evidence',{'files':photo(),'data':{'stage':'after'}}),('request-rework',{}),('evidence',{'files':photo(),'data':{'stage':'after'}}),('verify-repair',{})]:
        r=client.post(f'/api/repairs/{id}/{path}',headers=a,**kwargs);assert r.status_code==200,(path,r.text)
    assert client.get('/api/citizen/reports',headers=u).json()[0]['status']=='Fixed'
    assert client.get('/api/nearby?lat=12.9&lon=77.5',headers=d).json()==[]
    for path in ['/api/damage','/api/predictions','/api/analytics','/api/heatmap','/api/repairs','/api/reports','/api/damage/1/observations']:
        assert client.get(path,headers=a).status_code==200,path
    result=Mock();result.json.return_value={'current':{'temperature_2m':25},'current_units':{'temperature_2m':'°C'},'timezone':'Asia/Kolkata'}
    with patch('phase10.httpx.get',return_value=result): assert client.get('/api/weather?lat=12.9&lon=77.5',headers=d).json()['current']['temperature_2m']==25
    assert client.get('/api/route?lat=12.9&lon=77.5&dest_lat=13&dest_lon=77.6',headers=d).status_code==503
    frame=np.zeros((480,640,3),dtype=np.uint8);assert lane_lines(frame,frame.copy())==0
    print('PASS: authentication, role guards, private media, report ownership, nearby, heatmap, repair workflow/rework, legacy dashboards, mocked weather, lane blank-frame check.')
