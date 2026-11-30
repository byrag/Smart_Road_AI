import React,{useMemo,useEffect,useState,useRef} from 'react';import{createRoot}from'react-dom/client';import{MapContainer,TileLayer,Marker,Popup,CircleMarker,useMapEvents,useMap}from'react-leaflet';import L from'leaflet';import{Activity,AlertTriangle,CheckCircle,MapPin,Plus,RefreshCw,Shield,TrendingUp,Upload,Construction,Camera,Download,Wrench,Layers,Users,ClipboardList,Navigation,ScanLine,LogOut,Check,Download as DownloadIcon,Sun,Moon,RefreshCw as RefreshIcon}from'lucide-react';import'leaflet/dist/leaflet.css';import'./style.css';import'./command.css';import'./complaintDensity.css';
import {API,apiFetch,request,setToken,Auth,Driver,Citizen,RepairPortal,GeoAnalytics,AdminUsers,ProtectedMedia} from './portals.jsx';
import VideoWarnings from './VideoWarnings.jsx';
import {Segmented,Dropzone,CountUp,Pipeline} from './ui.jsx';
import {CommandCenter,RoadMapView,TopBar,Palette} from './cc.jsx';
import InspectionSummary from './InspectionSummary.jsx';
import {formatDepth,depthForDetection} from './inspectionSummary.js';
import {evaluateCameraFrame,CAMERA_COOLDOWN_MS,speechAvailable,speakWarning,cancelWarning} from './cameraAlerts.js';
const icon=L.icon({iconUrl:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',iconRetinaUrl:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',shadowUrl:'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',iconSize:[25,41],iconAnchor:[12,41]});
const BLURBS={'Overview':'Every report, repair and hotspot on one live map.','Road Map':'Filter reported damage and inspect each location.','Maintenance':'Verify complaints, assign crews and approve finished repairs.','Predictions':'Maintenance priorities ranked by severity, age and repeat sightings.','AI Scan':'Inspect a photo, a video or a live camera feed.','Geospatial Analytics':'Where reports cluster, and the weather there.','Users':'Choose who can access what.','Citizen Reports':'Report a damaged road and follow your complaints.','Driver Safety':'Live hazard warnings from camera and GPS.'};
const NAV_ICONS={'Overview':Activity,'Road Map':MapPin,'Maintenance':Wrench,'Predictions':TrendingUp,'AI Scan':ScanLine,'Geospatial Analytics':Layers,'Users':Users,'Citizen Reports':ClipboardList,'Driver Safety':Navigation};
function Workspace({user,onLogout}){
 const [rows,setRows]=useState([]),[stats,setStats]=useState({}),[pred,setPred]=useState([]),[tab,setTab]=useState('Overview'),[loading,setLoading]=useState(false),[msg,setMsg]=useState('');
 const appRows=useMemo(()=>rows.filter(r=>r.lane!=='Bangalore dataset'),[rows]); // seeded Bangalore dataset is shown on the Overview only
 const [form,setForm]=useState({type:'Pothole',lat:'',lon:'',severity:'Medium',note:'',reporter:'Community member'});
 const [statusFilter,setStatusFilter]=useState(null),[lastSync,setLastSync]=useState(null),[palette,setPalette]=useState(false);
 const [theme,setTheme]=useState(()=>{try{return localStorage.getItem('sr-theme')||'dark'}catch{return 'dark'}});
 const manager=['Authority','Admin'].includes(user.role);
 async function refresh(){if(!manager)return;setLoading(true);try{const [a,b,c]=await Promise.all([request('/damage'),request('/analytics'),request('/predictions')]);setRows(a);setStats(b);setPred(c);setLastSync(Date.now())}catch(e){setMsg(e.message)}finally{setLoading(false)}}
 useEffect(()=>{if(manager){refresh();let t=setInterval(refresh,15000);return()=>clearInterval(t)}},[manager]);
 useEffect(()=>{setTab(manager?'Overview':user.role==='Driver'?'Driver Safety':'Citizen Reports')},[user.role]);
 useEffect(()=>{if(!msg)return;const t=setTimeout(()=>setMsg(''),6000);return()=>clearTimeout(t)},[msg]);
 useEffect(()=>{document.documentElement.dataset.theme=theme;try{localStorage.setItem('sr-theme',theme)}catch{}},[theme]);
 useEffect(()=>()=>{delete document.documentElement.dataset.theme},[]);
 useEffect(()=>{const k=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();setPalette(p=>!p)}};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k)},[]);
 async function seed(){try{const examples=[['Pothole',12.9716,77.5946,'High'],['Longitudinal Crack',12.9752,77.6010,'Medium'],['Alligator Crack',12.9690,77.5890,'High'],['Pothole',12.9820,77.6080,'Low']];for(const [type,lat,lon,severity]of examples)await request('/damage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,lat,lon,severity,confidence:.88,source:'Demo'})});refresh();setMsg('Demo records added. Excluded from driver alerts and heatmap.')}catch(e){setMsg(e.message)}}
 const status=()=>{};
 const nav=manager?['Overview','Road Map','Maintenance','Predictions','AI Scan','Geospatial Analytics',...(user.role==='Admin'?['Users','Citizen Reports']:[])]:user.role==='Driver'?['Driver Safety','AI Scan']:['Citizen Reports'];
 const full=manager&&(tab==='Overview'||tab==='Road Map');
 const toggleTheme=()=>setTheme(t=>t==='dark'?'light':'dark');
 const actions=[
  ...nav.map(n=>({label:n,hint:'Go to page',icon:NAV_ICONS[n]||Activity,run:()=>setTab(n)})),
  {label:theme==='dark'?'Switch to light theme':'Switch to dark theme',hint:'Appearance',icon:theme==='dark'?Sun:Moon,run:toggleTheme},
  ...(manager?[{label:'Refresh data',hint:'Action',icon:RefreshIcon,run:refresh},{label:'Export reports as CSV',hint:'Action',icon:DownloadIcon,run:()=>exportCSV(appRows)},{label:'Load demo data',hint:'Action',icon:Plus,run:seed}]:[]),
  {label:'Sign out',hint:'Account',icon:LogOut,run:onLogout}];
 return <div className="app">
  <aside className="sidebar rail">
   <div className="brand"><div className="logo"><Construction/></div><div className="brandtxt"><strong>SmartRoad <span>AI</span></strong><small>Road intelligence</small></div></div>
   <nav className="navlist" aria-label="Workspace" style={{'--i':Math.max(0,nav.indexOf(tab))}}>
    <span className="navind" aria-hidden="true"/>
    {nav.map(n=>{const Icon=NAV_ICONS[n]||Activity;return <button className={'nav '+(tab===n?'active':'')} aria-current={tab===n?'page':undefined} aria-label={n} title={n} onClick={()=>setTab(n)} key={n}><Icon/><span className="lbl">{n}</span></button>})}
   </nav>
   <div className="sidebottom"><Shield size={18}/><span className="lbl">{user.role} · {user.email}</span></div>
   <button className="nav signout" onClick={onLogout} aria-label="Sign out" title="Sign out"><LogOut/><span className="lbl">Sign out</span></button>
  </aside>
  <main className="stage">
   <TopBar title={tab} blurb={BLURBS[tab]||'Detect, monitor and manage road damage.'} manager={manager} loading={loading} onRefresh={refresh} lastSync={lastSync} theme={theme} onTheme={toggleTheme} onPalette={()=>setPalette(true)} user={user}/>
   {msg&&<div className="toast" role="status" onClick={()=>setMsg('')} key={msg}><Check size={18}/><span>{msg}</span></div>}
   <div className={'view '+(full?'view-full':'page')} key={tab}>
    {manager&&tab==='Overview'&&<CommandCenter rows={rows} stats={stats} statusFilter={statusFilter} setStatusFilter={setStatusFilter} setTab={setTab} History={History} Table={Table}/>}
    {manager&&tab==='Road Map'&&<RoadMapView rows={appRows} setTab={setTab} History={History}/>}
    {tab==='Citizen Reports'&&['Citizen','Admin'].includes(user.role)&&<Citizen LocationPicker={LocationPicker} validLocation={validLocation} setMsg={setMsg}/>}
    {tab==='Driver Safety'&&user.role==='Driver'&&<div className="cols2"><section className='panel'><PanelTitle title='Live camera hazard warnings' subtitle='Camera and GPS alerts can operate together'/><AIScan form={form} setForm={setForm} setMsg={setMsg} refresh={refresh} canRegister={false} cameraOnly/></section><div className="stack"><Driver setMsg={setMsg}/></div></div>}
    {tab==='Maintenance'&&manager&&<RepairPortal rows={appRows} refresh={refresh} setMsg={setMsg} user={user}/>}
    {tab==='Geospatial Analytics'&&manager&&<GeoAnalytics setMsg={setMsg}/>}
    {tab==='Users'&&user.role==='Admin'&&<AdminUsers user={user} setMsg={setMsg}/>}
    {tab==='AI Scan'&&(manager||user.role==='Driver')&&<section className="panel"><PanelTitle title="AI road damage inspection" subtitle="Image, video and live camera segmentation"/><AIScan form={form} setForm={setForm} setMsg={setMsg} refresh={refresh} canRegister={manager}/></section>}
    {tab==='Predictions'&&manager&&<RiskDashboard pred={pred}/>}
    {!full&&<footer><span>SmartRoad AI prototype</span>{manager&&<><button className="light" onClick={()=>exportCSV(appRows)}><Download size={14}/> Export CSV</button><button className="light" onClick={seed}>Load demo data</button><span>Demo data uses approximate coordinates</span></>}</footer>}
   </div>
  </main>
  <Palette open={palette} onClose={()=>setPalette(false)} items={actions}/>
 </div>}
function exportCSV(rows){const cols=['id','type','lat','lon','severity','confidence','source','status','count','created'];const csv=[cols.join(','),...rows.map(r=>cols.map(k=>JSON.stringify(r[k]??'')).join(','))].join('\n');const blob=new Blob([csv],{type:'text/csv'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='smartroad-reports.csv';a.click();URL.revokeObjectURL(url)}
function AIScan({form,setForm,setMsg,refresh,canRegister,cameraOnly=false}){
 const [mode,setMode]=useState(cameraOnly?'camera':'image'),[file,setFile]=useState(null),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[ready,setReady]=useState(null),[live,setLive]=useState(false),[register,setRegister]=useState(false),[confirmed,setConfirmed]=useState(false);
 const [lane,setLane]=useState(false),[depth,setDepth]=useState(false);
 const camera=useRef(null),stream=useRef(null),running=useRef(false),generation=useRef(0),lastFrame=useRef(null);
 const [cameraVoice,setCameraVoice]=useState(!canRegister),[alert,setAlert]=useState(null),[speechNote,setSpeechNote]=useState(''),[cameraState,setCameraState]=useState('Camera off'),[lastSample,setLastSample]=useState(null);
 const voiceRef=useRef(!canRegister),previous=useRef(null),lastSpoken=useRef(-Infinity),abortScan=useRef(null),speechSource=useRef(Symbol('camera'));
 function toggleCameraVoice(value){voiceRef.current=value;setCameraVoice(value);setSpeechNote('');if(!value)cancelWarning(speechSource.current)}
 function testVoice(){setSpeechNote('');if(!speakWarning(speechSource.current,'Camera warning audio test.',{test:true,onEnd:()=>setSpeechNote('Audio test completed.'),onError:e=>setSpeechNote('Audio unavailable: '+e)}))setSpeechNote('Audio busy or unsupported. Try again.')}
 useEffect(()=>{apiFetch(API+'/model-status').then(r=>r.json()).then(setReady).catch(()=>setReady(null));return ()=>{running.current=false;generation.current++;abortScan.current?.abort();stream.current?.getTracks().forEach(t=>t.stop());cancelWarning(speechSource.current)}},[]);
 function stop(){running.current=false;generation.current++;abortScan.current?.abort();abortScan.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;cancelWarning(speechSource.current);previous.current=null;setAlert(null);setCameraState('Camera off');setLive(false)}
 function change(m){stop();setMode(m);setFile(null);setResult(null);setRegister(false);setConfirmed(false);lastFrame.current=null}
 async function request(blob,kind,save,signal){const fd=new FormData();fd.append('file',blob,blob.name||'camera.jpg');fd.append('lat',save?form.lat:0);fd.append('lon',save?form.lon:0);if(save&&form.accuracy!=null)fd.append('accuracy',form.accuracy);if(save&&form.address)fd.append('address',form.address);fd.append('register',String(save&&canRegister));fd.append('lane_analysis',String(lane));if(kind!=='video')fd.append('depth_analysis',String(depth));fd.append('source',kind==='camera'?'AI Live Camera':'AI Image Scan');const r=await apiFetch(API+(kind==='video'?'/detect-video':'/detect-image'),{method:'POST',body:fd,signal});const j=await r.json();if(!r.ok)throw new Error(typeof j.detail==='string'?j.detail:'Scan failed');return j}
 async function run(){if(!file){setMsg('Select a file first.');return}if(register&&(!confirmed||!validLocation(form))){setMsg('Confirm the actual damage location first.');return}setBusy(true);setResult(null);try{const j=await request(file,mode,register);setResult(j);setMsg(j.message);refresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}
 async function start(previewOnly=false){
  if(running.current)return;
  const g=++generation.current; running.current=true; previous.current=null; lastSpoken.current=-Infinity;
  setLive(true);setAlert(null);setResult(null);setLastSample(null);setSpeechNote('');setCameraState('Starting camera…');lastFrame.current=null;
  try{
   if(!navigator.mediaDevices?.getUserMedia)throw Error('Camera unavailable. Use localhost or HTTPS and allow camera access.');
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(g!==generation.current){media.getTracks().forEach(t=>t.stop());return}
   stream.current=media;camera.current.srcObject=media;await camera.current.play();
   if(g!==generation.current)return;
   setCameraState(previewOnly?'Camera preview only — AI detection and camera warnings are off.':'Camera connected — starting AI inference…');
   if(previewOnly)return;
   while(running.current&&g===generation.current){
    if(!media.getVideoTracks().some(t=>t.readyState==='live'))throw Error('Camera disconnected.');
    const v=camera.current;if(!v||!v.videoWidth||!v.videoHeight||v.readyState<2){await new Promise(r=>setTimeout(r,100));continue}
    const c=document.createElement('canvas');c.width=Math.min(v.videoWidth,640);c.height=Math.round(v.videoHeight*c.width/v.videoWidth);
    const capturedAt=performance.now();c.getContext('2d').drawImage(v,0,0,c.width,c.height);
    setAlert(null);setCameraState('Analyzing sampled frame… preview remains live.');
    const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.85));
    if(g!==generation.current)break;if(!blob)throw Error('Could not capture camera frame.');
    const controller=new AbortController();abortScan.current=controller;
    const timeout=setTimeout(()=>controller.abort(),180000);let j;
    try{j=await request(blob,'camera',false,controller.signal)}finally{clearTimeout(timeout);if(abortScan.current===controller)abortScan.current=null}
    if(g!==generation.current)break;
    lastFrame.current=blob;setResult(j);const now=performance.now();setLastSample(Math.round(now-capturedAt));
    const evaluation=evaluateCameraFrame(previous.current,j.detections,c.width,c.height,capturedAt,now);previous.current=evaluation.previous;
    if(evaluation.stale){setCameraState('Delayed result — camera warnings paused for this frame.');setAlert(null)}
    else if(evaluation.warning){
     const warning=evaluation.warning;setAlert(warning);setCameraState('Possible road hazard detected');
     if(voiceRef.current&&now-lastSpoken.current>=CAMERA_COOLDOWN_MS){
      const accepted=speakWarning(speechSource.current,warning.message,{onError:e=>{if(g===generation.current&&voiceRef.current)setSpeechNote('Audio unavailable: '+e+'. Try Test audio while parked.')},onEnd:()=>{if(g===generation.current&&voiceRef.current)setSpeechNote('Last warning audio completed.')}});
      if(accepted){lastSpoken.current=now;setSpeechNote('Warning sent to speech engine.')}else setSpeechNote('Audio busy or unavailable; visual warning shown.');
     }
    }else{setAlert(null);setCameraState(evaluation.count?'Possible detection — waiting for a matching sample.':'No qualifying detection in this sample (not an all-clear).')}
    await new Promise(r=>setTimeout(r,500));
   }
  }catch(e){
   if(g!==generation.current)return;
   const message=e.name==='AbortError'?'AI inference timed out after 180 seconds (3 minutes).':'Camera or AI error: '+e.message;
   const previewActive=stream.current?.getVideoTracks().some(t=>t.readyState==='live')&&camera.current?.readyState>=2;
   if(previewActive){
    previous.current=null;lastFrame.current=null;setAlert(null);setResult(null);setLastSample(null);cancelWarning(speechSource.current);
    setCameraState(message+' Preview remains on; camera hazard warnings are paused. Stop the camera before retrying.');
    setMsg(message+' Check backend logs; an inference request may still be running.');
   }else{stop();setMsg(message+' Check camera permissions and close other camera apps.')}
  }
 }
 async function saveFrame(){if(!lastFrame.current||!confirmed||!validLocation(form))return;setBusy(true);try{const j=await request(lastFrame.current,'camera',true);setResult(j);setMsg(j.message);refresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}
 return <div className='form scan2'><div className='scan-left'><p className={'modelchip '+(ready?.ready&&ready?.task==='segment'?'ready':'')}><i/>Model: {ready?.ready&&ready?.task==='segment'?'Segmentation ready':'Not ready / checking'}</p>{!cameraOnly&&<div className='scanmodes'><Segmented label="Scan type" options={[['image','Image scan'],['video','Video scan'],['camera','Live camera']]} value={mode} disabled={busy} onChange={change}/></div>}
 {mode!=='camera'?<Dropzone key={mode} kind={mode} file={file} disabled={busy} busy={busy} onFile={f=>{setFile(f);setResult(null);setConfirmed(false)}}/>:<div className={'viewfinder '+(alert?'alerting':'')}><span className={'vf-badge '+(live?'live':'')}><i/>{live?'Live':'Camera off'}</span><video ref={camera} autoPlay muted playsInline className='inspectionimage' style={{width:'100%',maxWidth:640,aspectRatio:'16 / 9',objectFit:'contain',background:'#111'}}/>{alert&&<div className='vf-alert' role='alert'>{alert.message}</div>}</div>}
 {mode==='camera'&&<div className='camera-warning-controls'><div className='portalactions'><label><input type='checkbox' checked={cameraVoice} disabled={!speechAvailable()} onChange={e=>toggleCameraVoice(e.target.checked)}/> Automatic camera voice warnings</label><button className='light' disabled={live||!speechAvailable()} onClick={testVoice}>Test audio (parked)</button></div><div className={'camera-warning-status '+(alert?'camera-warning-active':'')} role='status'><strong>{cameraState}</strong>{alert&&<p>{alert.message} {alert.central?'Central image region (not verified lane).':''} Confidence: {Math.round(alert.confidence*100)}%.</p>}{lastSample!==null&&live&&<small>Last sample latency: {lastSample} ms</small>}</div>{speechNote&&<p className='hint'>{speechNote}</p>}{!speechAvailable()&&<p className='notice'>Browser speech synthesis unavailable; visual warnings only.</p>}<p className='hint'>Experimental, sampled detection: two matching samples at 60% confidence or higher; minimum 10 seconds between camera announcements. No GPS required. Set up and test while parked. No warning does not mean the road is safe. Lane lines and depth are optional display aids, not validated hazard distance or lane membership.</p></div>}
 <div className='portalactions'><label><input type='checkbox' checked={lane} disabled={busy||live} onChange={e=>setLane(e.target.checked)}/> Experimental lane lines</label>{mode!=='video'&&<label><input type='checkbox' checked={depth} disabled={busy||live} onChange={e=>setDepth(e.target.checked)}/> Depth Anything V2 (relative depth; slower)</label>}</div>{canRegister&&<LocationPicker form={form} setForm={v=>{setForm(v);setConfirmed(false)}} setMsg={setMsg} disabled={busy||live}/>}
 {canRegister&&<label><input type='checkbox' checked={confirmed} disabled={busy||live} onChange={e=>setConfirmed(e.target.checked)}/> I confirm these coordinates are the actual damage location.</label>}
 {mode!=='camera'?<>{canRegister&&<label><input type='checkbox' checked={register} disabled={busy} onChange={e=>setRegister(e.target.checked)}/> Save one location record per damage class</label>}<button className='primary' disabled={busy} onClick={run}>{busy?'Analyzing… please wait':mode==='video'?'Analyze road video':'Run image inspection'}</button></>:<><button className='primary' disabled={busy} onClick={live?stop:()=>start(false)}>{live?'Stop camera':'Start camera + AI'}</button>{!live&&<button className='light' disabled={busy} onClick={()=>start(true)}>Preview camera only</button>}{canRegister&&<button className='light' disabled={live||busy||!confirmed||!lastFrame.current} onClick={saveFrame}>Save last scanned frame as location report</button>}</>}</div><div className='scan-right'>
 {!result&&<div className='scan-idle' aria-live='polite'><div className='idle-radar'><i/><i/><i/><b/></div><strong>{busy?'Analyzing your upload':live?'Watching the camera feed':'Results appear here'}</strong><small>{busy?'Segmenting damage and scoring severity.':live?'Warnings show on the camera view as soon as two samples match.':'Choose a scan type, add a photo or video, then run the inspection.'}</small></div>}{result&&<div className='scanresult'><h3>Inspection result</h3><p>{result.message}</p>
 <InspectionSummary result={result} mode={mode} live={live}/>
 {result.vision?.lane_segments!=null&&<p>Lane line segments: {result.vision.lane_segments}</p>}
 {result.vision?.depth_error&&<p className="notice">{result.vision.depth_error}</p>}
 {(result.annotated_image_url||result.vision?.depth_image)&&<div className="inspection-visuals">
 {result.annotated_image_url&&<div className="inspection-visual"><h3>Segmentation result</h3><ProtectedMedia path={result.annotated_image_url} alt='AI annotated road damage'/></div>}
 {result.vision?.depth_image&&<div className="inspection-visual"><h3>Relative depth heatmap</h3><img className="inspectionimage" src={result.vision.depth_image} alt="Relative inverse depth heatmap"/><p>{result.vision.depth_note}</p></div>}
 </div>}
 {result.video_url&&<VideoWarnings key={result.video_url} path={result.video_url} events={result.warning_events}/>}
 {result.detections?.length>0&&<div className='tablewrap'>{mode==='video'&&<p>Representative detection per damage class (largest coverage), not every video detection.</p>}<table><thead><tr><th>Class</th><th>Confidence</th><th>Coverage</th><th>Severity (proxy)</th><th>Relative inverse depth</th></tr></thead><tbody>{result.detections.map((d,i)=><tr key={i}><td>{d.type}</td><td><span className='meter'><i style={{'--w':(d.confidence*100)+'%'}}/>{(d.confidence*100).toFixed(1)}%</span></td><td>{d.coverage_percent}%</td><td><span className={'badge '+String(d.severity).toLowerCase()}>{d.severity}</span></td><td>{formatDepth(depthForDetection(result,i))}</td></tr>)}</tbody></table></div>}</div>}

 <div className='notice'>Model classes depend on trained weights. ByteTrack IDs are not verified unique potholes. Save a video only when it represents one confirmed location. Camera scanning is sampled and hardware-dependent; stop before saving a frame. Severity is image coverage, not physical depth.</div></div></div>
}
function Stat({icon,label,value,tone}){return <div className="stat"><div className={'staticon '+tone}>{icon}</div><div><small>{label}</small><strong><CountUp value={value}/></strong></div></div>}
function PanelTitle({title,subtitle}){return <div className="panelhead"><div><h2>{title}</h2><p>{subtitle}</p></div></div>}
function validLocation(f){return f.lat!==''&&f.lon!==''&&Number.isFinite(+f.lat)&&Number.isFinite(+f.lon)&&Math.abs(+f.lat)<=90&&Math.abs(+f.lon)<=180}
function PickEvents({onPick,position}){const map=useMapEvents({click:e=>onPick(e.latlng.lat,e.latlng.lng)});useEffect(()=>{if(position)map.setView(position,Math.max(map.getZoom(),15))},[position?.[0],position?.[1]]);return null}
function LocationPicker({form,setForm,setMsg,disabled=false}){const [pending,setPending]=useState(false);const [lookup,setLookup]=useState(false);const latest=useRef(form);latest.current=form;const alive=useRef(true);useEffect(()=>()=>{alive.current=false},[]);function update(lat,lon,accuracy=null){setForm({...latest.current,lat,lon,accuracy,address:'',confirmed:false})}const position=validLocation(form)?[+form.lat,+form.lon]:null;return <div className="locationpicker"><h3>Damage location</h3><div className="coords">{['lat','lon'].map(k=><label key={k}>{k==='lat'?'Latitude':'Longitude'}<input disabled={disabled||pending||lookup} type="number" step="any" value={form[k]} onChange={e=>update(k==='lat'?e.target.value:form.lat,k==='lon'?e.target.value:form.lon)}/></label>)}</div><button type="button" className="light" disabled={disabled||pending||lookup} onClick={()=>{if(!navigator.geolocation){setMsg('Geolocation unavailable; use map selection.');return}setPending(true);navigator.geolocation.getCurrentPosition(p=>{if(!alive.current)return;update(p.coords.latitude,p.coords.longitude,p.coords.accuracy);setPending(false)},e=>{if(!alive.current)return;setPending(false);setMsg('Location unavailable: '+e.message)},{enableHighAccuracy:true,timeout:15000,maximumAge:0})}}>{pending?'Locating…':'Use my location'}</button><p className="hint">{form.accuracy!=null?'Device accuracy: ±'+Math.round(form.accuracy)+' m. ':'Click the map or enter coordinates. '}Confirm the actual pothole location, not merely the device location.</p><MapContainer center={position||[12.9716,77.5946]} zoom={13} style={{height:280,width:'100%'}}><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><PickEvents position={position} onPick={(a,b)=>{if(!disabled&&!pending&&!lookup)update(a,b)}}/>{position&&<CircleMarker center={position} radius={9} pathOptions={{color:'#2563eb'}}/>}</MapContainer><label>Road / address (optional)<input disabled={disabled||lookup||pending} value={form.address||''} onChange={e=>setForm({...form,address:e.target.value,confirmed:false})}/></label><button type="button" className="light" disabled={disabled||!position||pending||lookup} onClick={async()=>{setLookup(true);try{const r=await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat='+position[0]+'&lon='+position[1]);if(!r.ok)throw Error();const j=await r.json();if(alive.current&&+latest.current.lat===position[0]&&+latest.current.lon===position[1])setForm({...latest.current,address:j.display_name||'',confirmed:false})}catch{setMsg('Address lookup unavailable; enter road name manually.')}finally{if(alive.current)setLookup(false)}}}>{lookup?'Looking up…':'Look up road name (OpenStreetMap)'}</button></div>}
function History({id}){const [items,setItems]=useState(null);return <div><button className="light" onClick={async()=>{try{const r=await apiFetch(API+'/damage/'+id+'/observations');if(!r.ok)throw Error();setItems(await r.json())}catch{setItems(false)}}}>Observation history</button>{items===false?<p>History unavailable.</p>:items&&<div style={{maxHeight:180,overflow:'auto'}}>{items.length?items.map(o=><p key={o.id}>{new Date(o.created*1000).toLocaleString()} · {o.severity} · {o.source}<br/>{o.lat.toFixed(5)}, {o.lon.toFixed(5)}{o.accuracy!=null?' ±'+Math.round(o.accuracy)+' m':''}<br/>{o.address}</p>):<p>No Phase 8 observations yet.</p>}</div>}</div>}
function DamageList({rows,onPick,picked}){return rows.length?rows.map(r=><button type="button" className={'damageitem '+(picked===r.id?'picked':'')} key={r.id} onClick={()=>onPick&&onPick(r.id)}><span className={'dot '+r.severity.toLowerCase()}></span><span className="damageinfo"><b>{r.type}</b><small>{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</small></span><span className={'badge '+r.severity.toLowerCase()}>{r.severity}</span></button>):<div className="empty">No active reports yet. Load demo data to explore.</div>}
function Table({rows,status,maintenance=false}){return <div className="tablewrap"><table><thead><tr><th>Issue</th><th>Location</th><th>Severity</th><th>Reports</th><th>Status</th>{maintenance&&<th>Update</th>}</tr></thead><tbody>{rows.map(r=><tr key={r.id}><td><b>{r.type}</b><small>SR-{String(r.id).padStart(4,'0')}</small></td><td>{r.lat.toFixed(4)}, {r.lon.toFixed(4)}</td><td><span className={'badge '+r.severity.toLowerCase()}>{r.severity}</span></td><td>{r.count}</td><td><span className="status" data-s={r.status}>{r.status}</span></td>{maintenance&&<td><select value={r.status} onChange={e=>status(r.id,e.target.value)}>{['Reported','Verified','Assigned','In Progress','Fixed'].map(s=><option>{s}</option>)}</select></td>}</tr>)}</tbody></table>{!rows.length&&<div className="empty">No records. Use Load demo data or submit a report.</div>}</div>}
function App(){const [user,setUser]=useState(null),[checking,setChecking]=useState(true);useEffect(()=>{const expire=()=>setUser(null);window.addEventListener('smartroad-expired',expire);const t=sessionStorage.getItem('sr-token');if(t){setToken(t);request('/auth/me').then(setUser).catch(()=>setToken('')).finally(()=>setChecking(false))}else setChecking(false);return()=>window.removeEventListener('smartroad-expired',expire)},[]);if(checking)return <div className="splash"><div className="logo"><Construction/></div><span>Checking session…</span></div>;return user?<Workspace key={user.id+':'+user.role} user={user} onLogout={()=>{setToken('');setUser(null)}}/>:<Auth onLogin={setUser}/>}
createRoot(document.getElementById('root')).render(<App/>);

function RiskDashboard({pred}){
 const [demo,setDemo]=useState(false),[filter,setFilter]=useState('All'),[selected,setSelected]=useState(null);
 const records=Array.isArray(pred)?pred.filter(p=>demo||p.source!=='Demo'):[];
 const visible=records.filter(p=>filter==='All'||p.risk===filter);
 const detail=visible.find(p=>p.id===selected);
 const colors={Critical:'#b91c1c',High:'#ea580c',Medium:'#ca8a04',Low:'#16a34a'};
 return <><div className="notice">Rule-based maintenance assessment, not a trained forecast or a probability of failure. Severity from AI scans is image coverage, not physical depth. Field verification is required.</div>
 <div className="stats">{Object.keys(colors).map(r=><Stat key={r} icon={<AlertTriangle/>} label={r+' priority'} value={records.filter(p=>p.risk===r).length} tone={r==='Critical'?'red':r==='Low'?'green':'orange'}/>)}</div>
 <section className="panel"><PanelTitle title="Maintenance priority" subtitle="Active records ranked by severity, age and observation history"/><div className="risk-controls"><label>Risk <select value={filter} onChange={e=>setFilter(e.target.value)}>{['All',...Object.keys(colors)].map(r=><option key={r}>{r}</option>)}</select></label><label><input type="checkbox" checked={demo} onChange={e=>setDemo(e.target.checked)}/> Include demo records</label><button className="light" onClick={()=>exportRisk(visible)}>Export priorities CSV</button></div>
 <div className="risk-table"><table><thead><tr><th>Record</th><th>Severity</th><th>Score / 100</th><th>Priority</th><th>Age (days)</th><th>Trend</th><th>Action</th></tr></thead><tbody>{visible.map(p=><tr key={p.id}><td><button className="light" onClick={()=>setSelected(p.id)}>#{p.id} {p.type}</button>{p.source==='Demo'?' (Demo)':''}</td><td>{p.severity}</td><td><span className="meter"><i style={{'--w':Math.min(100,p.risk_score)+'%','--c':colors[p.risk]}}/>{p.risk_score}</span></td><td style={{color:colors[p.risk],fontWeight:700}}>{p.risk}</td><td>{p.age_days}</td><td>{p.trend}</td><td>{p.recommendation}</td></tr>)}</tbody></table></div>{!visible.length&&<p>No matching active records. Register a confirmed damage location to begin.</p>}</section>
 {detail&&<section className="panel"><PanelTitle title={'Observation history #'+detail.id} subtitle={detail.reason}/><p>{detail.observation_count} observations across {detail.observation_days} distinct days. {detail.trend}.</p><table><thead><tr><th>Date</th><th>Observed severity</th></tr></thead><tbody>{detail.history.map((o,i)=><tr key={i}><td>{new Date(o.created*1000).toLocaleString()}</td><td>{o.severity}</td></tr>)}</tbody></table><p className="hint">Latest 30 observations; changes can reflect camera viewpoint rather than physical deterioration.</p></section>}
 <section className="panel"><PanelTitle title="Maintenance risk map" subtitle="Select a marker for priority details"/><MapContainer center={visible.length?[visible[0].lat,visible[0].lon]:[12.9716,77.5946]} zoom={12} style={{height:360,width:'100%'}}><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><RiskBounds rows={visible}/>{visible.map(p=><CircleMarker key={p.id} center={[p.lat,p.lon]} radius={9} pathOptions={{color:colors[p.risk],fillColor:colors[p.risk],fillOpacity:.8}}><Popup>#{p.id} · {p.risk} · {p.risk_score}/100<br/>{p.recommendation}</Popup></CircleMarker>)}</MapContainer></section></>;
}
function RiskBounds({rows}){const map=useMap();const key=rows.map(r=>r.id+':'+r.lat+':'+r.lon).join('|');useEffect(()=>{if(rows.length)map.fitBounds(rows.map(r=>[r.lat,r.lon]),{padding:[30,30],maxZoom:15})},[key,map]);return null;}
function exportRisk(rows){const keys=['id','type','lat','lon','source','severity','status','risk_score','risk','age_days','observation_days','trend','recommendation','reason'];const escape=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';const csv=[keys.join(','),...rows.map(r=>keys.map(k=>escape(r[k])).join(','))].join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='maintenance-priorities.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
