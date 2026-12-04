from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Depends, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional
import math, time, os, uuid
from fastapi.responses import FileResponse
from pathlib import Path

from contextlib import nullcontext
from db import connect, POSTGIS, init_dev
from auth import current_user, allow
from phase10 import router, ACTIVE
from bangalore import router as bangalore_router
UPLOAD_DIR=os.path.join(os.path.dirname(__file__),'uploads')
os.makedirs(UPLOAD_DIR,exist_ok=True)
init_dev()
manager=allow('Authority','Admin')
scanner=allow('Driver','Authority','Admin')
app=FastAPI(title='SmartRoad AI API')
@app.get('/uploads/{name}')
def get_upload(name:str,u=Depends(current_user)):
    # No directory traversal and no unauthenticated access to photographs/videos.
    if Path(name).name!=name or not name.lower().endswith(('.jpg','.jpeg','.png','.mp4')): raise HTTPException(404,'Media not found.')
    if u['role'] not in ('Authority','Admin'):
        with connect() as c:
            owned=c.execute('SELECT name FROM media WHERE name=? AND user_id=?',(name,u['id'])).fetchone()
            complaint=c.execute('SELECT id FROM reports WHERE image=? AND user_id=?',(name,u['id'])).fetchone()
        if not owned and not complaint: raise HTTPException(404,'Media not found.')
    path=Path(UPLOAD_DIR)/name
    if not path.is_file(): raise HTTPException(404,'Media not found.')
    return FileResponse(path,headers={'Cache-Control':'private, no-store'})
def own_media(u,*names):
    with connect() as c:
        for name in names:
            c.execute('INSERT INTO media(name,user_id) VALUES(?,?)',(name,u['id']))
app.add_middleware(CORSMiddleware,allow_origins=os.getenv('SMARTROAD_CORS','http://localhost:5173,http://127.0.0.1:5173').split(','),allow_methods=['GET','POST','PATCH','DELETE'],allow_headers=['Authorization','Content-Type'])
app.include_router(router)
app.include_router(bangalore_router)
class DamageIn(BaseModel):
    type:str='Pothole'; lat:float=Field(ge=-90,le=90); lon:float=Field(ge=-180,le=180); severity:str='Medium'; confidence:float=0.8; source:str='Camera'; image:Optional[str]=None; depth:Optional[float]=None; lane:Optional[str]=None; note:Optional[str]=None; accuracy:Optional[float]=Field(default=None,ge=0); address:Optional[str]=None
class StatusIn(BaseModel): status:str
class ReportIn(BaseModel): reporter:str='Anonymous'; note:str=''; type:str='Pothole'; lat:float=Field(ge=-90,le=90); lon:float=Field(ge=-180,le=180); severity:str='Medium'; image:Optional[str]=None; accuracy:Optional[float]=Field(default=None,ge=0); address:Optional[str]=None

def dist(a,b,c,d):
    R=6371000; p1,p2=math.radians(a),math.radians(c); dp=math.radians(c-a); dl=math.radians(d-b)
    x=math.sin(dp/2)**2+math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return R*2*math.atan2(math.sqrt(min(1,x)),math.sqrt(max(0,1-x)))

def add_damage(data, connection=None):
    now=time.time()
    with (nullcontext(connection) if connection else connect()) as c:
        c.execute('BEGIN IMMEDIATE')
        if POSTGIS:
            row=c.execute("SELECT * FROM damage WHERE status!='Fixed' AND ST_DWithin(geog,ST_SetSRID(ST_MakePoint(?,?),4326)::geography,10) ORDER BY ST_Distance(geog,ST_SetSRID(ST_MakePoint(?,?),4326)::geography)",(data.lon,data.lat,data.lon,data.lat)).fetchall()
        else:
            row=sorted(c.execute("SELECT * FROM damage WHERE status!='Fixed' AND (lane IS NULL OR lane!='Bangalore dataset')").fetchall(),key=lambda r:dist(data.lat,data.lon,r['lat'],r['lon']))
        def observe(id_):
            c.execute('INSERT INTO observations(damage_id,lat,lon,severity,confidence,source,accuracy,address,created) VALUES(?,?,?,?,?,?,?,?,?)',(id_,data.lat,data.lon,data.severity,data.confidence,data.source,data.accuracy,data.address,now))
        for r in row:
            if dist(data.lat,data.lon,r['lat'],r['lon'])<=10 and r['type']==data.type and (r['source']=='Demo')==(data.source=='Demo'):
                c.execute('UPDATE damage SET count=count+1, updated=?, confidence=CASE WHEN confidence>? THEN confidence ELSE ? END, severity=?, image=COALESCE(?,image) WHERE id=?',(now,data.confidence,data.confidence,data.severity,data.image,r['id']))
                observe(r['id'])
                return r['id'],'updated'
        cur=c.execute('INSERT INTO damage(type,lat,lon,severity,confidence,source,image,status,count,created,updated,depth,lane) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?) RETURNING id',(data.type,data.lat,data.lon,data.severity,data.confidence,data.source,data.image,'Reported',1,now,now,data.depth,data.lane))
        id_=cur.fetchone()['id']; observe(id_)
        return id_,'created'
@app.get('/api/health')
def health(): return {'status':'ok','app':'SmartRoad AI','version':'3.0','database':'PostgreSQL/PostGIS' if POSTGIS else 'SQLite development'}

@app.get('/api/heatmap')
def get_heatmap(u=Depends(manager)):
    """
    Return active, non-demo pothole records for the existing
    Leaflet heatmap.

    Historical area-level records use their imported count.
    Live GPS records retain their recorded coordinates.
    """

    with connect() as c:
        rows = c.execute("""
            SELECT
                id,
                type,
                lat,
                lon,
                severity,
                status,
                source,
                count,
                lane
            FROM damage
            WHERE status != 'Fixed'
              AND source != 'Demo'
              AND lat IS NOT NULL
              AND lon IS NOT NULL
        """).fetchall()

    points = []

    severity_weights = {
        'Low': 1,
        'Medium': 2,
        'High': 3,
        'Unknown': 1
    }

    for row in rows:
        item = dict(row)

        record_count = max(1, int(item.get('count') or 1))
        severity_weight = severity_weights.get(
            item.get('severity'), 1
        )

        # Historical imported records represent multiple reports
        # at one approximate area reference point.
        if item.get('source') == 'Bangalore_Area_Dataset':
            weight = record_count
        else:
            # Live GPS records are weighted by severity and
            # repeat detections.
            weight = record_count * severity_weight

        points.append({
            'id': item['id'],
            'lat': float(item['lat']),
            'lon': float(item['lon']),
            'weight': float(weight),
            'count': record_count,
            'severity': item.get('severity'),
            'source': item.get('source'),
            'area': item.get('lane'),
            'type': item.get('type')
        })

    return points

@app.get('/api/model-status')
def model_status(u=Depends(scanner)):
    from model_utils import load_model
    try:
        model=load_model()
        return {'ready':model is not None,'task':getattr(model,'task',None),'classes':getattr(model,'names',{}),'weights_file':'best.pt'}
    except Exception:
        return {'ready':False,'message':'Model could not be loaded. Check weights and dependencies.'}
@app.get('/api/damage')
def all_damage(u=Depends(manager)):
    with connect() as c: return [dict(r) for r in c.execute('SELECT id,type,lat,lon,severity,confidence,source,image,status,count,created,updated,depth,lane FROM damage WHERE (lane IS NULL OR lane!=\'Bangalore dataset\') ORDER BY updated DESC')]
@app.get('/api/damage/{id}/observations')
def observations(id:int,u=Depends(manager)):
    with connect() as c: return [dict(r) for r in c.execute('SELECT * FROM observations WHERE damage_id=? ORDER BY created DESC',(id,))]
@app.post('/api/damage')
def create_damage(d:DamageIn,u=Depends(manager)):
    if d.source!='Demo': raise HTTPException(403,'Use citizen reports or AI scans for real damage.')
    id_,status=add_damage(d); return {'id':id_,'status':status}
@app.get('/api/nearby')
def nearby(lat:float=Query(ge=-90,le=90),lon:float=Query(ge=-180,le=180),radius:float=Query(default=100,ge=10,le=2000),u=Depends(current_user)):
    with connect() as c:
        if POSTGIS:
            q=f"WITH p AS (SELECT ST_SetSRID(ST_MakePoint(?,?),4326)::geography AS g) SELECT id,type,lat,lon,severity,status,source,ST_Distance(geog,p.g) AS distance_m FROM damage,p WHERE {ACTIVE} AND ST_DWithin(geog,p.g,?) ORDER BY distance_m"
            return [dict(r) for r in c.execute(q,(lon,lat,radius))]
        rows=c.execute(f"SELECT * FROM damage WHERE {ACTIVE}").fetchall()
    out=[{**dict(r),'distance_m':round(dist(lat,lon,r['lat'],r['lon']))} for r in rows if dist(lat,lon,r['lat'],r['lon'])<=radius]
    return sorted(out,key=lambda x:x['distance_m'])
@app.get('/api/reports')
def report_history(u=Depends(manager)):
    with connect() as c: return [dict(x) for x in c.execute('SELECT reports.*,damage.type,damage.lat,damage.lon,damage.severity,damage.status FROM reports LEFT JOIN damage ON damage.id=reports.damage_id ORDER BY reports.created DESC')]
@app.get('/api/analytics')
def analytics(u=Depends(manager)):
    with connect() as c: rows=c.execute("SELECT * FROM damage WHERE (lane IS NULL OR lane!='Bangalore dataset')").fetchall()
    return {'total':len(rows),'active':sum(r['status']!='Fixed' for r in rows),'high':sum(r['severity']=='High' and r['status']!='Fixed' for r in rows),'fixed':sum(r['status']=='Fixed' for r in rows),'types':{t:sum(r['type']==t for r in rows) for t in ['Pothole','Longitudinal Crack','Transverse Crack','Alligator Crack','Other']},'statuses':{s:sum(r['status']==s for r in rows) for s in ['Reported','Verified','Assigned','In Progress','Awaiting Verification','Fixed']}}
def maintenance_risk(r, history, now):
    levels={'Low':1,'Medium':2,'High':3}
    valid=[o for o in history if o['severity'] in levels and o['created'] is not None]
    valid.sort(key=lambda o:o['created'])
    days=max(0,(now-(r['created'] or now))/86400)
    severity=r['severity']
    base={'Low':20,'Medium':45,'High':70}.get(severity,30)
    age_points=min(15,int(days/2))
    # Distinct observation days, not video frames or repeated same-day scans.
    visits=len({int(o['created']//86400) for o in valid})
    repeat_points=min(10,max(0,visits-1)*2)
    trend='Insufficient history'
    trend_points=0
    if len(valid)>=2 and valid[-1]['created']-valid[0]['created']>=86400:
        delta=levels[valid[-1]['severity']]-levels[valid[0]['severity']]
        trend='Worsening' if delta>0 else 'Improving' if delta<0 else 'Unchanged'
        trend_points=10 if delta>0 else 0
    score=min(100,base+age_points+repeat_points+trend_points)
    risk='Critical' if score>=85 else 'High' if score>=65 else 'Medium' if score>=40 else 'Low'
    action={'Critical':'Urgent field inspection; assess traffic protection and repair', 'High':'Prioritize field inspection and repair planning', 'Medium':'Schedule inspection and monitor condition', 'Low':'Monitor and reassess during routine inspection'}[risk]
    return {'id':r['id'],'lat':r['lat'],'lon':r['lon'],'type':r['type'],'severity':severity,'status':r['status'],'source':r['source'],'risk_score':score,'risk':risk,'age_days':round(days,1),'observation_days':visits,'observation_count':len(valid),'trend':trend,'recommendation':action,'reason':f'Severity {base} + age {age_points} + repeat days {repeat_points} + worsening {trend_points}', 'history':[{'created':o['created'],'severity':o['severity']} for o in valid[-30:]]}

@app.get('/api/predictions')
def predictions(u=Depends(manager)):
    with connect() as c:
        rows=c.execute("SELECT * FROM damage WHERE status!='Fixed' AND (lane IS NULL OR lane!='Bangalore dataset')").fetchall()
        histories={}
        for o in c.execute('SELECT * FROM observations ORDER BY created'):
            histories.setdefault(o['damage_id'],[]).append(o)
    now=time.time()
    return sorted([maintenance_risk(r,histories.get(r['id'],[]),now) for r in rows],key=lambda x:(-x['risk_score'],x['id']))
@app.post('/api/detect-image')
def detect_image(file:UploadFile=File(...), lat:float=Form(...), lon:float=Form(...), source:str=Form('AI Image Scan'), conf:float=Form(.25), register:bool=Form(False), accuracy:Optional[float]=Form(None), address:Optional[str]=Form(None), lane_analysis:bool=Form(False), depth_analysis:bool=Form(False), u=Depends(scanner)):
    from model_utils import load_model, inference_lock
    if register and u['role']=='Driver': raise HTTPException(403,'Only authority can register AI inspections.')
    from PIL import Image, ImageOps
    import io
    if source not in ('AI Image Scan','AI Live Camera'): raise HTTPException(422,'Invalid scan source.')
    if not (-90<=lat<=90 and -180<=lon<=180 and 0<conf<1 and (accuracy is None or (math.isfinite(accuracy) and accuracy>=0))):
        raise HTTPException(422,'Invalid coordinates or confidence threshold.')
    content=file.file.read(12*1024*1024+1)
    if len(content)>12*1024*1024: raise HTTPException(413,'Image must be smaller than 12 MB.')
    try:
        with Image.open(io.BytesIO(content)) as im:
            if im.width*im.height>25000000: raise ValueError('Image too large')
            image=ImageOps.exif_transpose(im).convert('RGB')
    except Exception: raise HTTPException(400,'Invalid or oversized image.')
    try:
        camera_sample = source == 'AI Live Camera' and not register
        if camera_sample:
            import logging
            camera_log = logging.getLogger('uvicorn.error')
            sample_started = time.perf_counter()
            camera_log.info('Camera sample received; waiting for model inference.')
        with inference_lock:
            if camera_sample: camera_log.info('Camera model lock acquired after %.2fs', time.perf_counter()-sample_started)
            model=load_model()
            if model is None: raise HTTPException(503,'Train and install backend/best.pt first.')
            if model.task!='segment': raise HTTPException(503,'A YOLO segmentation model is required.')
            # Smaller inference input for sampled live frames; retain original image/video scan settings.
            camera_options = {'imgsz': 416} if camera_sample else {}
            result=model.predict(image,conf=conf,verbose=False,retina_masks=True,**camera_options)[0]
            if camera_sample: camera_log.info('Camera YOLO inference completed in %.2fs including lock wait and model loading', time.perf_counter()-sample_started)
        import cv2, numpy as np
        from vision import analyze_frame
        frame=cv2.cvtColor(np.asarray(image),cv2.COLOR_RGB2BGR)
        plotted,vision=analyze_frame(frame,result.plot(),lane_analysis,depth_analysis,result)
        name=uuid.uuid4().hex+'.jpg'; annotated_name=uuid.uuid4().hex+'_annotated.jpg'
        if source=='AI Live Camera' and not register:
            import base64
            ok,encoded=cv2.imencode('.jpg',plotted)
            if not ok: raise RuntimeError('Could not encode annotation')
            annotated_url='data:image/jpeg;base64,'+base64.b64encode(encoded.tobytes()).decode('ascii')
            original_url=None
        else:
            image.save(os.path.join(UPLOAD_DIR,name))
            if not cv2.imwrite(os.path.join(UPLOAD_DIR,annotated_name),plotted):
                raise RuntimeError('Could not save annotation')
            annotated_url=f'/uploads/{annotated_name}'
            original_url=f'/uploads/{name}'
            own_media(u,name,annotated_name)
        detections=[]; groups={}
        for i,b in enumerate(result.boxes):
            cls=int(b.cls[0]); confidence=float(b.conf[0]); raw=str(result.names[cls]); label={'d40':'Pothole','pothole':'Pothole','d00':'Longitudinal Crack','d10':'Transverse Crack','d20':'Alligator Crack'}.get(raw.lower(),raw)
            if result.masks is None: raise RuntimeError('Missing segmentation masks')
            mask=result.masks.data[i]; coverage=float((mask>0.5).float().mean().item())*100
            severity='High' if coverage>=5 else 'Medium' if coverage>=1 else 'Low'
            d={'class':cls,'type':label,'confidence':round(confidence,4),'box':[round(float(v),2) for v in b.xyxy[0].tolist()],'coverage_percent':round(coverage,3),'severity':severity}
            detections.append(d)
            if label not in groups or coverage>groups[label]['coverage_percent']: groups[label]=d
        created=updated=0
        for label,d in (groups.items() if register else []):
            _,status=add_damage(DamageIn(type=label,lat=lat,lon=lon,severity=d['severity'],confidence=d['confidence'],source=source,image=annotated_name,accuracy=accuracy,address=address))
            created+=status=='created'; updated+=status=='updated'
        return {'vision':vision,'mode':'yolo','image_url':original_url,'annotated_image_url':annotated_url,'detections':detections,'records_created':created,'records_updated':updated,'message':f'{len(detections)} masks; {created} new and {updated} updated location records. Severity is an image-coverage heuristic.'}
    except HTTPException: raise
    except Exception:
        import logging
        logging.exception('Inference failed')
        raise HTTPException(500,'Inference failed. Check backend logs.')

@app.post('/api/detect-video')
def detect_video(file:UploadFile=File(...), lat:float=Form(...), lon:float=Form(...), conf:float=Form(.25), register:bool=Form(False), accuracy:Optional[float]=Form(None), address:Optional[str]=Form(None), lane_analysis:bool=Form(False), u=Depends(scanner)):
    import cv2, tempfile, subprocess, imageio_ffmpeg, logging
    from vision import analyze_frame
    from video_alerts import VideoAlerts
    from inspection_summary import VideoInspectionSummary
    from model_utils import WEIGHTS
    from ultralytics import YOLO
    if register and u['role']=='Driver': raise HTTPException(403,'Only authority can register AI inspections.')
    from model_utils import load_model, inference_lock
    if not (-90<=lat<=90 and -180<=lon<=180 and 0<conf<1 and (accuracy is None or (math.isfinite(accuracy) and accuracy>=0))):
        raise HTTPException(422,'Invalid coordinates or confidence.')
    token=uuid.uuid4().hex
    output=token+'.mp4'; preview=token+'.jpg'
    groups={}; frames=0; peak=0; hits=0; track_ids=set(); video_alerts=VideoAlerts(); inspection_summary=VideoInspectionSummary()
    try:
        with tempfile.TemporaryDirectory() as tmp:
            path=os.path.join(tmp,'input'+os.path.splitext(file.filename or '.mp4')[1][:8])
            size=0
            with open(path,'wb') as f:
                while chunk:=file.file.read(1024*1024):
                    size+=len(chunk)
                    if size>100*1024*1024: raise HTTPException(413,'Maximum video size is 100 MB.')
                    f.write(chunk)
            if not os.path.isfile(WEIGHTS): raise HTTPException(503,'Segmentation model unavailable.')
            model=YOLO(WEIGHTS)  # independent tracker per upload
            if model.task!='segment': raise HTTPException(503,'Segmentation model required.')
            cap=cv2.VideoCapture(path); writer=None
            try:
                fps=cap.get(cv2.CAP_PROP_FPS)
                if not cap.isOpened() or not math.isfinite(fps) or fps<=0: raise HTTPException(400,'Invalid or unsupported video.')
                if cap.get(cv2.CAP_PROP_FRAME_COUNT)>fps*60: raise HTTPException(400,'Use a video of at most 60 seconds.')
                avi=os.path.join(tmp,'annotated.avi')
                while True:
                    ok,frame=cap.read()
                    if not ok: break
                    if frames>=min(int(fps*60)+1,3600): raise HTTPException(400,'Video exceeds processing limit.')
                    h,w=frame.shape[:2]; scale=min(1,960/max(h,w)); frame=cv2.resize(frame,(max(2,int(w*scale)//2*2),max(2,int(h*scale)//2*2)))
                    with inference_lock:
                        r=model.track(frame,persist=True,tracker='bytetrack.yaml',conf=conf,verbose=False,retina_masks=True)[0]
                    annotated,_=analyze_frame(frame,r.plot(),lane_analysis,False,r);
                    if r.boxes.id is not None: track_ids.update(int(v) for v in r.boxes.id.tolist())
                    n=len(r.boxes); peak=max(peak,n); hits+=int(n>0)
                    if writer is None:
                        h,w=annotated.shape[:2]; writer=cv2.VideoWriter(avi,cv2.VideoWriter_fourcc(*'MJPG'),fps,(w,h))
                        if not writer.isOpened(): raise RuntimeError('Video writer unavailable')
                    writer.write(annotated); frames+=1
                    frame_detections=[]
                    for i,b in enumerate(r.boxes):
                        label=str(r.names[int(b.cls[0])]); label='Pothole' if label.lower() in ('pothole','d40') else label
                        coverage=float((r.masks.data[i]>0.5).float().mean().item())*100
                        d={'type':label,'confidence':float(b.conf[0]),'coverage_percent':round(coverage,3),'severity':'High' if coverage>=5 else 'Medium' if coverage>=1 else 'Low'}
                        frame_detections.append({'type':label,'confidence':d['confidence'],'track_id':int(b.id[0]) if b.id is not None else None,'severity':d['severity']})
                        if label not in groups or coverage>groups[label]['coverage_percent']:
                            groups[label]=d; cv2.imwrite(os.path.join(UPLOAD_DIR,preview),annotated)
                    inspection_summary.observe(frame_detections)
                    video_alerts.observe((frames-1)/fps,frame_detections)
                if not frames: raise HTTPException(400,'No readable video frames.')
            finally:
                cap.release()
                if writer is not None: writer.release()
            subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-y','-i',avi,'-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','-an',os.path.join(UPLOAD_DIR,output)],check=True,capture_output=True,timeout=180)
        own_media(u,output,*([preview] if os.path.isfile(os.path.join(UPLOAD_DIR,preview)) else []))
        created=updated=0
        if register:
            for d in groups.values():
                _,status=add_damage(DamageIn(type=d['type'],lat=lat,lon=lon,severity=d['severity'],confidence=d['confidence'],source='AI Video Scan',image=preview,accuracy=accuracy,address=address))
                created+=status=='created'; updated+=status=='updated'
        return {'mode':'video','video_url':'/uploads/'+output,'warning_events':video_alerts.events,'inspection_summary':inspection_summary.as_dict(),'frames':frames,'frames_with_damage':hits,'peak_detections':peak,'track_ids':len(track_ids),'detections':list(groups.values()),'records_created':created,'records_updated':updated,'message':f'{frames} frames analyzed; {hits} with damage. Peak simultaneous detections: {peak}. {created} new / {updated} updated location records. ByteTrack IDs: {len(track_ids)} (not a verified unique pothole count).'}
    except HTTPException: raise
    except Exception:
        logging.exception('Video inference failed'); raise HTTPException(500,'Video processing failed. Check backend logs.')
