import React,{useState,useEffect,useRef} from 'react';
import {MapContainer,TileLayer,CircleMarker,Popup,Polyline,useMap,useMapEvents} from 'react-leaflet';
import L from 'leaflet';
import {speakWarning,cancelWarning} from './cameraAlerts.js';
import {Construction,Volume2,UserRound,Car,ScanLine,ClipboardList,Wrench} from 'lucide-react';
import {Segmented,Dropzone,Stepper,HazardRadar} from './ui.jsx';
import ComplaintDensity from './ComplaintDensity.jsx';
import {useBangaloreWards} from './bangaloreApi.js';
let heatReady;
function loadHeat(){window.L=L;return heatReady||(heatReady=import('leaflet.heat'))}
export const API=(import.meta.env.VITE_API_URL||'http://127.0.0.1:8000')+'/api';
export const HOST=API.slice(0,-4);
let accessToken='';
export function setToken(t){accessToken=t||'';if(t)sessionStorage.setItem('sr-token',t);else sessionStorage.removeItem('sr-token')}
export async function apiFetch(url,options={}){const headers=new Headers(options.headers||{});if(accessToken)headers.set('Authorization','Bearer '+accessToken);const r=await fetch(url,{...options,headers});if(r.status===401&&accessToken){setToken('');window.dispatchEvent(new Event('smartroad-expired'))}return r}
export async function request(path,options={}){const r=await apiFetch(API+path,options);let data;try{data=await r.json()}catch{throw Error('Invalid server response')}if(!r.ok)throw Error(typeof data.detail==='string'?data.detail:'Request failed ('+r.status+')');return data}
export const json=(method,body)=>({method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
function CarRear(){
 return <div className="car"><div className="car-sway"><svg viewBox="0 0 220 150" role="presentation">
  <ellipse cx="110" cy="138" rx="104" ry="10" fill="#000" opacity=".55"/>
  <rect x="12" y="96" width="36" height="42" rx="9" fill="#090c11"/><rect x="172" y="96" width="36" height="42" rx="9" fill="#090c11"/>
  <path d="M40 62 L60 16 Q63 9 71 9 H149 Q157 9 160 16 L180 62 Z" fill="#c4cedb"/>
  <path d="M55 58 L69 22 H151 L165 58 Z" fill="#16202c"/><path d="M69 22 H98 L84 58 H55 Z" fill="#ffffff14"/>
  <rect x="8" y="58" width="204" height="62" rx="18" fill="#e7edf5"/>
  <rect x="8" y="104" width="204" height="16" rx="8" fill="#9aa7ba"/>
  <rect x="86" y="84" width="48" height="18" rx="3" fill="#f4c20d"/><rect x="92" y="89" width="36" height="2.5" fill="#2a2200" opacity=".55"/><rect x="92" y="94" width="26" height="2.5" fill="#2a2200" opacity=".55"/>
  <rect className="taillight" x="14" y="70" width="44" height="14" rx="6" fill="#ff3b30"/><rect className="taillight" x="162" y="70" width="44" height="14" rx="6" fill="#ff3b30"/>
 </svg></div></div>;
}
function RoadScene(){
 return <div className="scene" aria-hidden="true">
  <div className="scene-stage"><div className="road">
   <span className="crack"/><span className="lane"/>
   <div className="pit a"><span className="pit-hole"/><span className="pit-box"/><span className="pit-tag">Pothole 94%</span></div>
   <div className="pit b"><span className="pit-hole"/><span className="pit-box"/><span className="pit-tag">Pothole 91%</span></div>
  </div></div>
  <CarRear/>
  <div className="scene-voice"><Volume2 size={18}/>Caution. Possible pothole ahead.</div>
 </div>;
}
export function Auth({onLogin}){
 const [register,setRegister]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[role,setRole]=useState('Citizen'),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e){e.preventDefault();setBusy(true);setError('');try{const r=await request('/auth/'+(register?'register':'login'),json('POST',{email,password,...(register?{role}:{})}));setToken(r.access_token);onLogin(r.user)}catch(e){setError(e.message)}finally{setBusy(false)}}
 const shell=useRef(null);
 const track=e=>{const el=shell.current;if(!el)return;el.style.setProperty('--mx',e.clientX+'px');el.style.setProperty('--my',e.clientY+'px')};
 return <div className="authshell" ref={shell} onMouseMove={track}>
  <RoadScene/>
  <section className="authintro">
   <div className="authbrand"><div className="logo"><Construction/></div><div>SmartRoad <span>AI</span></div></div>
   <h1>Intelligent Roads. Safer Journeys.</h1>
   <p>Spot road damage the moment it appears, warn drivers before they reach it, and send repair crews where they matter most.</p>
   <ul className="featurepills">{[[ScanLine,'Detect damage','From photos, video and live camera'],[Volume2,'Warn drivers','Voice alerts before they arrive'],[ClipboardList,'Collect reports','Citizens report and track repairs'],[Wrench,'Verify repairs','Before and after photo proof']].map(([Icon,t,d],k)=><li key={t} style={{'--k':k}}><Icon size={20}/><span><b>{t}</b><small>{d}</small></span></li>)}</ul>
   <p className="fine">Experimental driver assistance. Not a substitute for attentive driving.</p>
  </section>
  <section className="panel authpanel">
   <Segmented label="Sign in or create account" options={[[false,'Sign in'],[true,'Create account']]} value={register} onChange={v=>{setRegister(v);setError('')}}/>
   <div className="formswap" key={String(register)}>
    <h2 style={{marginTop:22}}>{register?'Create your account':'Welcome back'}</h2>
    <p style={{color:'#677185',marginTop:0}}>{register?'Authority access is assigned by an administrator.':'Open your role-specific workspace.'}</p>
    <form className="form" onSubmit={submit}>
     <label>Email<input required type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
     <label>Password<input required type="password" autoComplete={register?'new-password':'current-password'} minLength={10} maxLength={128} value={password} onChange={e=>setPassword(e.target.value)}/>{register&&<small style={{color:'#677185'}}>At least 10 characters.</small>}</label>
     {register&&<div className="fieldlabel">I am a
      <div className="rolepick">
       {[['Citizen',UserRound,'Report damage and track repairs'],['Driver',Car,'Get hazard warnings on the road']].map(([r,Icon,d])=><button type="button" key={r} className={'rolecard '+(role===r?'on':'')} onClick={()=>setRole(r)} aria-pressed={role===r}><Icon size={22}/><strong>{r}</strong><small>{d}</small></button>)}
      </div></div>}
     {error&&<div className="notice" role="alert">{error}</div>}
     <button className="primary" disabled={busy}>{busy?'Connecting…':register?'Create account':'Sign in'}</button>
    </form>
   </div>
  </section>
 </div>}
function BaseTiles(){return <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>}
function Move({position,route}){const map=useMap();useEffect(()=>{if(route?.length)map.fitBounds(route,{padding:[20,20]});else if(position)map.setView(position,15)},[map,route,position]);return null}
function Destination({onPick}){useMapEvents({click:e=>onPick([e.latlng.lat,e.latlng.lng])});return null}
export function Driver({setMsg}){const [pos,setPos]=useState(null),[accuracy,setAccuracy]=useState(null),[near,setNear]=useState([]),[watch,setWatch]=useState(false),[voice,setVoice]=useState(false),[dest,setDest]=useState(['','']),[route,setRoute]=useState(null),[weather,setWeather]=useState(null),[error,setError]=useState(''),[radius,setRadius]=useState(150);const alerted=useRef(new Map());const active=useRef(true);const gpsSpeech=useRef(Symbol('gps'));
useEffect(()=>{active.current=true;return()=>{active.current=false;cancelWarning(gpsSpeech.current)}},[]);
useEffect(()=>{if(!watch)return;if(!navigator.geolocation){setError('GPS unavailable.');setWatch(false);return}const id=navigator.geolocation.watchPosition(p=>{setPos([p.coords.latitude,p.coords.longitude]);setAccuracy(p.coords.accuracy);setError('')},e=>{setError(e.message);setNear([]);setPos(null);setWatch(false)},{enableHighAccuracy:true,maximumAge:3000,timeout:15000});return()=>navigator.geolocation.clearWatch(id)},[watch]);
useEffect(()=>{if(!pos||!watch)return;let alive=true;async function update(){try{const data=await request(`/nearby?lat=${pos[0]}&lon=${pos[1]}&radius=${radius}`);if(!alive)return;setNear(data);if(voice&&accuracy!=null&&accuracy<=50&&window.speechSynthesis){const now=Date.now();const h=data.find(x=>x.status!=='Reported'&&now-(alerted.current.get(x.id)||0)>60000);if(h){if(speakWarning(gpsSpeech.current,'Reported road hazard nearby. Drive with caution.'))alerted.current.set(h.id,now)}}}catch(e){if(alive){setNear([]);setError(e.message)}}}update();const t=setInterval(update,12000);return()=>{alive=false;clearInterval(t)}},[pos,watch,voice,radius,accuracy]);
async function plan(){if(!pos||dest.some(v=>v===''||!Number.isFinite(+v))||Math.abs(+dest[0])>90||Math.abs(+dest[1])>180){setError('Enable GPS and enter or pick a valid destination.');return}try{setRoute(null);setRoute(await request(`/route?lat=${pos[0]}&lon=${pos[1]}&dest_lat=${+dest[0]}&dest_lon=${+dest[1]}`));setError('')}catch(e){setError(e.message)}}
async function getWeather(){if(!pos)return;try{setWeather(await request(`/weather?lat=${pos[0]}&lon=${pos[1]}`));setError('')}catch(e){setWeather(null);setError(e.message)}}
const path=React.useMemo(()=>route?.geometry?.coordinates?.map(([x,y])=>[y,x])||null,[route]);return <><div className="notice">Prototype assistance only. Set up while parked; do not operate the screen while driving. GPS distances are straight-line estimates, not stopping distances. Unverified reports may be inaccurate. No warning does not imply a safe road.</div><section className="panel"><h2>Driver safety · GPS monitor</h2><div className="portalactions"><button className="primary" onClick={()=>{setWatch(!watch);if(watch){setNear([]);setPos(null);setVoice(false);setRoute(null);setWeather(null);cancelWarning(gpsSpeech.current)}}}>{watch?'Stop GPS':'Start GPS monitoring'}</button><label><input type="checkbox" checked={voice} onChange={e=>{setVoice(e.target.checked);if(!e.target.checked)cancelWarning(gpsSpeech.current)}}/> Voice warnings (verified nearby records)</label><label>Radius <select value={radius} onChange={e=>setRadius(+e.target.value)}>{[50,100,150,300,500].map(n=><option key={n} value={n}>{n} m</option>)}</select></label></div><p>{pos?`${pos[0].toFixed(5)}, ${pos[1].toFixed(5)} · GPS accuracy ±${Math.round(accuracy)} m`:'GPS not active'}</p>{accuracy>50&&<p className="notice">Low GPS accuracy: voice warnings paused.</p>}{error&&<p className="notice">{error}</p>}<div className="grid2"><div><HazardRadar pos={pos} hazards={near} radius={radius} active={watch&&!!pos}/><h3>Nearby active hazards ({near.length})</h3>{near.map(h=><div className="damageitem" key={h.id}><b>{h.type}</b><span>{Math.round(h.distance_m)} m · {h.severity} · {h.status}</span></div>)}{!near.length&&<p className="hint">No nearby records returned.</p>}</div><div><h3>Route planning</h3><p className="hint">Pick destination on map or enter coordinates. Route is not live navigation.</p><div className="coords"><input aria-label="Destination latitude" placeholder="Latitude" type="number" step="any" value={dest[0]} onChange={e=>{setDest([e.target.value,dest[1]]);setRoute(null)}}/><input aria-label="Destination longitude" placeholder="Longitude" type="number" step="any" value={dest[1]} onChange={e=>{setDest([dest[0],e.target.value]);setRoute(null)}}/></div><button className="primary" disabled={!pos} onClick={plan}>Check route hazards</button>{route&&<p>{(route.distance_m/1000).toFixed(2)} km · {Math.round(route.duration_s/60)} min estimated · {route.hazards.length} hazards within {route.corridor_m} m corridor</p>}</div></div><MapContainer center={[12.9716,77.5946]} zoom={12} style={{height:400}}><BaseTiles/><Move position={pos} route={path}/><Destination onPick={p=>{setDest(p);setRoute(null)}}/>{pos&&<CircleMarker center={pos} pathOptions={{color:'blue'}}><Popup>Current GPS</Popup></CircleMarker>}{dest.every(v=>v!==''&&Number.isFinite(+v))&&Math.abs(+dest[0])<=90&&Math.abs(+dest[1])<=180&&<CircleMarker center={dest.map(Number)} pathOptions={{color:'green'}}><Popup>Destination</Popup></CircleMarker>}{path&&<Polyline positions={path}/>} {[...new Map([...near,...(route?.hazards||[])].map(h=>[h.id,h])).values()].map(h=><CircleMarker key={h.id} center={[h.lat,h.lon]} pathOptions={{color:'red'}}><Popup>{h.type} · {h.status}</Popup></CircleMarker>)}</MapContainer>{route&&<div><h3>Route corridor alerts</h3>{route.hazards.map(h=><p key={h.id}>#{h.id} {h.type} · {h.status} · {Math.round(h.distance_m)} m from route</p>)}</div>}</section><section className="panel"><h2>Current weather</h2><button className="light" disabled={!pos} onClick={getWeather}>Fetch weather for GPS location</button><WeatherData data={weather}/></section></>}
export function WeatherData({data}){return data&&<div className="weatherdata"><p>{data.current.time} ({data.timezone}) · Open-Meteo</p>{Object.entries(data.current).filter(([k])=>!['time','interval'].includes(k)).map(([k,v])=><div key={k}><b>{k.replaceAll('_',' ')}</b> {v} {data.units[k]}</div>)}<p className="hint">Weather is contextual information, not measured road friction.</p></div>}
export function Citizen({LocationPicker,validLocation,setMsg}){const [form,setForm]=useState({type:'Pothole',severity:'Medium',lat:'',lon:'',note:'',confirmed:false}),[file,setFile]=useState(null),[history,setHistory]=useState([]),[busy,setBusy]=useState(false);const input=useRef(null);async function refresh(){try{setHistory(await request('/citizen/reports'))}catch(e){setMsg(e.message)}}useEffect(()=>{refresh();const t=setInterval(refresh,15000);return()=>clearInterval(t)},[]);async function submit(e){e.preventDefault();if(!file||!form.confirmed||!validLocation(form)){setMsg('Select a photograph and confirm the actual damage location.');return}const f=new FormData();f.append('file',file);for(const k of ['type','severity','lat','lon','note','accuracy','address'])if(form[k]!=null)f.append(k,form[k]);setBusy(true);try{const r=await request('/citizen/report',{method:'POST',body:f});setMsg('Complaint #'+r.id+' submitted.');setFile(null);if(input.current)input.current.value='';setForm({...form,note:'',confirmed:false});refresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}return <div className="grid2"><section className="panel"><h2>Submit road damage complaint</h2><form className="form" onSubmit={submit}><div className="fieldlabel">Type<div className="typegrid">{['Pothole','Longitudinal Crack','Transverse Crack','Alligator Crack','Other'].map(v=><button type="button" key={v} className={'typechip '+(form.type===v?'on':'')} onClick={()=>setForm({...form,type:v})}>{v}</button>)}</div></div><div className="fieldlabel">Severity<Segmented label="Severity" options={['Low','Medium','High']} value={form.severity} onChange={v=>setForm({...form,severity:v})} tones={{Low:'Low',Medium:'Medium',High:'High'}} disabled={busy}/></div><LocationPicker form={form} setForm={setForm} setMsg={setMsg} disabled={busy}/><label><input type="checkbox" checked={!!form.confirmed} onChange={e=>setForm({...form,confirmed:e.target.checked})}/> I confirm the actual damage location.</label><div className="fieldlabel">Photograph<Dropzone kind="image" file={file} onFile={setFile} inputRef={input} disabled={busy} required={!file}/></div><label>Notes<textarea maxLength={2000} value={form.note} onChange={e=>setForm({...form,note:e.target.value})}/></label><button type="submit" className="primary" disabled={busy}>{busy?'Submitting…':'Submit complaint'}</button></form></section><section className="panel"><h2>My complaint status</h2><button className="light" onClick={refresh}>Refresh</button>{history.map(r=><div className="complaint" key={r.id}><b>Complaint #{r.id} · {r.type}</b><p>Damage #{r.damage_id} <span className="status" data-s={r.status}>{r.status}</span></p><p>{r.note}</p><Photo name={r.image}/><small>{new Date(r.created*1000).toLocaleString()}</small></div>)}{!history.length&&<p>No complaints yet.</p>}</section></div>}
export function ProtectedMedia({path,video=false,videoProps={},className='inspectionimage',alt='Road inspection evidence'}){const [url,setUrl]=useState(''),[error,setError]=useState('');useEffect(()=>{if(!path)return;let alive=true,blobUrl;setUrl('');setError('');if(path.startsWith('data:')){setUrl(path);return}apiFetch(HOST+path).then(r=>{if(!r.ok)throw Error('Media unavailable');return r.blob()}).then(blob=>{if(alive){blobUrl=URL.createObjectURL(blob);setUrl(blobUrl)}}).catch(e=>{if(alive)setError(e.message)});return()=>{alive=false;if(blobUrl)URL.revokeObjectURL(blobUrl)}},[path]);if(error)return <p className="hint">{error}</p>;if(!url)return <p className="hint">Loading media…</p>;return video?<><video controls playsInline className={className} src={url} {...videoProps}/><a href={url} download="smartroad-annotated.mp4">Save annotated video</a></>:<a href={url} target="_blank" rel="noreferrer"><img className={className} src={url} alt={alt}/></a>}
function Photo({name}){return name&&<ProtectedMedia path={'/uploads/'+encodeURIComponent(name)} className="evidence"/>}
function useBlobUrl(path){const [state,setState]=useState({url:'',failed:false});useEffect(()=>{if(!path){setState({url:'',failed:false});return}let alive=true,blobUrl;setState({url:'',failed:false});apiFetch(HOST+path).then(r=>{if(!r.ok)throw Error();return r.blob()}).then(b=>{if(alive){blobUrl=URL.createObjectURL(b);setState({url:blobUrl,failed:false})}}).catch(()=>{if(alive)setState({url:'',failed:true})});return()=>{alive=false;if(blobUrl)URL.revokeObjectURL(blobUrl)}},[path]);return state}
function BeforeAfter({before,after}){const a=useBlobUrl(before),b=useBlobUrl(after),[pos,setPos]=useState(50);if(a.failed||b.failed)return <p className="hint">Comparison unavailable. The evidence photos could not be loaded.</p>;if(!a.url||!b.url)return <div className="ba"><span className="skel" style={{position:'absolute',inset:0,borderRadius:0}}/></div>;return <div className="ba" style={{'--pos':pos+'%'}}><img src={a.url} alt="Before repair"/><img className="after" src={b.url} alt="After repair"/><span className="ba-tag l">Before</span><span className="ba-tag r">After</span><span className="ba-handle"/><input type="range" min="0" max="100" value={pos} aria-label="Drag to compare before and after repair photos" onChange={e=>setPos(+e.target.value)}/></div>}
export function RepairPortal({rows,refresh,setMsg,user}){const [repairs,setRepairs]=useState([]),[reports,setReports]=useState([]),[id,setId]=useState(null),[team,setTeam]=useState(''),[note,setNote]=useState(''),[photo,setPhoto]=useState(null),[busy,setBusy]=useState(false);const fileRef=useRef(null);const item=rows.find(r=>r.id===id),repair=repairs.find(r=>r.damage_id===id);async function load(){try{const [a,b]=await Promise.all([request('/repairs'),request('/reports')]);setRepairs(a);setReports(b)}catch(e){setMsg(e.message)}}useEffect(()=>{load()},[]);async function action(path,body){setBusy(true);try{await request(`/repairs/${id}/${path}`,body||{method:'POST'});setMsg('Repair workflow updated.');setPhoto(null);if(fileRef.current)fileRef.current.value='';await load();await refresh()}catch(e){setMsg(e.message)}finally{setBusy(false)}}return <div className="grid2"><section className="panel"><h2>Repair queue</h2><button className="light" onClick={()=>{load();refresh()}}>Refresh queue</button><div className="queuelist">{rows.map(r=><button key={r.id} data-sev={r.severity} className={'queueitem '+(id===r.id?'selected':'')} onClick={()=>{setId(r.id);setTeam('');setNote('');setPhoto(null);if(fileRef.current)fileRef.current.value=''}}><b>#{r.id} {r.type}</b><span>{r.severity} · {r.status}{r.source==='Demo'?' · Demo':''}</span></button>)}</div></section><section className="panel"><h2>{item?`Damage #${id} · ${item.status}`:'Select damage to manage'}</h2>{item&&<><Stepper status={item.status}/><p>{item.type} · {item.lat.toFixed(5)}, {item.lon.toFixed(5)}</p><Photo name={item.image}/><h3>Citizen reports</h3>{reports.filter(r=>r.damage_id===id).map(r=><div key={r.id} className="complaint"><b>#{r.id} · {r.reporter}</b><p>{r.note}</p><Photo name={r.image}/></div>)}{repair&&<><p>Assigned to: {repair.team}</p><p>{repair.note}</p>{repair.before_image&&repair.after_image?<><h3>Before and after</h3><BeforeAfter before={'/uploads/'+encodeURIComponent(repair.before_image)} after={'/uploads/'+encodeURIComponent(repair.after_image)}/></>:<div className="grid2"><div>Before repair<Photo name={repair.before_image}/></div><div>After repair<Photo name={repair.after_image}/></div></div>}{repair.verified_at&&<p>Verified {new Date(repair.verified_at*1000).toLocaleString()} by authority #{repair.verified_by}</p>}</>}{item.status==='Reported'&&<button disabled={busy} className="primary" onClick={()=>action('verify-complaint')}>Verify complaint</button>}{item.status==='Verified'&&<div className="form"><label>Repair team<input value={team} onChange={e=>setTeam(e.target.value)}/></label><label>Assignment instructions<textarea value={note} onChange={e=>setNote(e.target.value)}/></label><button disabled={busy||!team.trim()} className="primary" onClick={()=>action('assign',json('POST',{team,note}))}>Assign repair</button></div>}{repair&&['Assigned','In Progress'].includes(item.status)&&<div className="form"><label>{item.status==='Assigned'?'Before-repair photo':'After-repair photo'}<input ref={fileRef} type="file" accept="image/*" onChange={e=>setPhoto(e.target.files?.[0])}/></label><button disabled={!photo||busy} className="primary" onClick={()=>{const f=new FormData();f.append('file',photo);f.append('stage',item.status==='Assigned'?'before':'after');action('evidence',{method:'POST',body:f})}}>Upload evidence</button></div>}{item.status==='Awaiting Verification'&&<div className="portalactions"><button className="primary" disabled={busy} onClick={()=>action('verify-repair')}>Approve repair as fixed</button><button className="light" disabled={busy} onClick={()=>action('request-rework')}>Request rework</button></div>}{['Assigned','In Progress','Awaiting Verification'].includes(item.status)&&!repair&&<p className="notice">Legacy status without repair evidence; an administrator must reconcile it before using the new workflow.</p>}{user.role==='Admin'&&['Assigned','In Progress','Awaiting Verification'].includes(item.status)&&!repair&&<button className="light" disabled={busy} onClick={()=>{if(window.confirm('Reset this legacy record to Verified so evidence can be collected?'))action('reconcile-legacy')}}>Reconcile legacy status to Verified</button>}</>}</section></div>}
function HeatLayer({points}){const map=useMap();useEffect(()=>{if(!points.length)return;let alive=true,layer;loadHeat().then(()=>{if(!alive)return;layer=L.heatLayer(points.map(p=>[p.lat,p.lon,Math.min(1,p.weight/10)]),{radius:30,blur:22,max:1}).addTo(map);map.fitBounds(points.map(p=>[p.lat,p.lon]),{maxZoom:14,padding:[30,30]})}).catch(e=>console.error('Heatmap plugin unavailable',e));return()=>{alive=false;if(layer)map.removeLayer(layer)}},[map,points]);return null}
function ActiveGeoAnalytics({setMsg}){const [points,setPoints]=useState([]),[weather,setWeather]=useState(null),[pos,setPos]=useState([12.9716,77.5946]);async function load(){try{setPoints(await request('/heatmap'))}catch(e){setMsg(e.message)}}useEffect(()=>{load()},[]);return <><section className="panel"><h2>Geographical concentration</h2><p>Active non-demo reports grouped into spatial cells and weighted by severity. This is reporting density, not measured road risk.</p><button className="light" onClick={load}>Refresh heatmap</button><p>{points.length} cells · {points.reduce((n,p)=>n+p.count,0)} records</p><MapContainer center={pos} zoom={12} style={{height:420}}><BaseTiles/><HeatLayer points={points}/><Destination onPick={setPos}/><CircleMarker center={pos}/></MapContainer></section><section className="panel"><h2>Weather at selected map point</h2><p>{pos.map(n=>n.toFixed(5)).join(', ')}</p><button className="primary" onClick={async()=>{try{setWeather(await request(`/weather?lat=${pos[0]}&lon=${pos[1]}`))}catch(e){setWeather(null);setMsg(e.message)}}}>Get current weather</button><WeatherData data={weather}/></section></>}
export function GeoAnalytics({setMsg}){const [source,setSource]=useState('complaints'),bw=useBangaloreWards();return <><section className="panel cd-switch"><div><h2>Geospatial analytics</h2><p>Historical complaint counts by ward, or live road damage records.</p></div><Segmented label="Geospatial data source" options={[['complaints','Complaint density (CSV)'],['active','Active road hazards']]} value={source} onChange={setSource}/></section>{source==='complaints'?<ComplaintDensity data={bw.wards} heat={bw.heat}/>:<ActiveGeoAnalytics setMsg={setMsg}/>}</>}
export function AdminUsers({setMsg,user}) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [banningId, setBanningId] = useState(null);

  async function load() {
    setLoading(true);
    try {
      const data = await request('/users');
      setUsers(data);
    } catch (e) {
      setMsg(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function banUser(u) {
    const confirmed = window.confirm(
      `Are you sure you want to ban ${u.email}?\n\n` +
      'This account will no longer be able to log in. ' +
      'Its existing reports will be preserved.'
    );

    if (!confirmed) return;

    setBanningId(u.id);

    try {
      const result = await request('/users/' + u.id, {
        method: 'DELETE'
      });

      setMsg(result.message || 'User successfully banned.');
      await load();
    } catch (e) {
      setMsg(e.message);
    } finally {
      setBanningId(null);
    }
  }

  async function changeRole(uid, role) {
    try {
      await request('/users/' + uid, json('PATCH', {role}));
      setMsg('User role updated successfully.');
      await load();
    } catch (e) {
      setMsg(e.message);
    }
  }

  const activeCount = users.filter(u => u.is_active !== false).length;
  const bannedCount = users.filter(u => u.is_active === false).length;

  return (
    <section className="panel admin-users">
      <div className="panelhead">
        <div>
          <h2>Account administration</h2>
          <p>Manage user access, roles and account bans.</p>
        </div>

        <button className="light" onClick={load} disabled={loading}>
          {loading ? 'Refreshing...' : 'Refresh users'}
        </button>
      </div>

      <div className="admin-user-stats">
        <div>
          <small>Total users</small>
          <strong>{users.length}</strong>
        </div>
        <div>
          <small>Active accounts</small>
          <strong>{activeCount}</strong>
        </div>
        <div>
          <small>Banned accounts</small>
          <strong>{bannedCount}</strong>
        </div>
      </div>

      <div className="tablewrap">
        <table className="admin-user-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Email</th>
              <th>Role</th>
              <th>Account status</th>
              <th>Action</th>
            </tr>
          </thead>

          <tbody>
            {users.map(u => {
              const active = u.is_active !== false;
              const isSelf = u.id === user.id;
              const isBanning = banningId === u.id;

              return (
                <tr key={u.id}>
                  <td>#{u.id}</td>

                  <td>
                    <b>{u.email}</b>
                    {isSelf && <small>Your account</small>}
                  </td>

                  <td>
                    <select
                      value={u.role}
                      disabled={!active || isSelf}
                      onChange={e => changeRole(u.id, e.target.value)}
                    >
                      {['Driver', 'Citizen', 'Authority', 'Admin'].map(r => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>

                  <td>
                    <span className={
                      'admin-account-status ' +
                      (active ? 'active' : 'banned')
                    }>
                      {active ? 'Active' : 'Banned'}
                    </span>
                  </td>

                  <td>
                    {isSelf ? (
                      <span className="admin-protected">
                        Current Admin
                      </span>
                    ) : active ? (
                      <button
                        className="ban-button"
                        disabled={isBanning}
                        onClick={() => banUser(u)}
                      >
                        {isBanning ? 'Banning...' : 'Ban user'}
                      </button>
                    ) : (
                      <span className="admin-protected">
                        Account banned
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!users.length && !loading && (
        <p className="empty">No registered users found.</p>
      )}

      <p className="hint admin-user-note">
        Banning disables login and preserves existing reports.
        Your own Admin account cannot be banned from this page.
      </p>
    </section>
  );
}
