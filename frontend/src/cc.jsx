import React,{useEffect,useMemo,useRef,useState} from 'react';
import {MapContainer,TileLayer,Marker,CircleMarker,useMap,ZoomControl} from 'react-leaflet';
import L from 'leaflet';
import {AlertTriangle,CheckCircle,MapPin,Activity,Sun,Moon,Search,Maximize2,Minimize2,Table2,Eye,EyeOff,X,Zap,RefreshCw,ArrowRight,CornerDownLeft,Layers} from 'lucide-react';
import {CountUp,Pipeline,Stepper} from './ui.jsx';
import {ComplaintOverlay,ComplaintLegend,useComplaintFeatures,DatasetMarkers,DatasetNote} from './ComplaintLayer.jsx';
import {generatePotholes,statsFor,DATASET_TAG} from './bangaloreDataset.js';
import {useBangaloreApi} from './bangaloreApi.js';

export const SEV={Low:'#1fa971',Medium:'#f4c20d',High:'#ff5a36'};
export function ago(sec){if(!sec)return '';const d=Math.max(0,Date.now()/1000-sec);if(d<90)return 'just now';if(d<5400)return Math.round(d/60)+' min ago';if(d<129600)return Math.round(d/3600)+' h ago';return Math.round(d/86400)+' d ago'}
const pingIcon=L.divIcon({className:'hz-ping',iconSize:[44,44],iconAnchor:[22,22]});
const focusIcon=L.divIcon({className:'hz-focus',iconSize:[56,56],iconAnchor:[28,28]});

/* ---------------- map ---------------- */
function FitOnce({rows,pad}){const map=useMap();const done=useRef(false);useEffect(()=>{if(done.current||!rows.length)return;done.current=true;map.fitBounds(rows.map(r=>[r.lat,r.lon]),{paddingTopLeft:pad[0],paddingBottomRight:pad[1],maxZoom:15})},[rows.length]);return null}
function FlyTo({row}){const map=useMap();useEffect(()=>{if(row)map.flyTo([row.lat,row.lon],Math.max(map.getZoom(),15),{duration:.9})},[row?.id]);return null}
export function CommandMap({rows,selected,onSelect,pulse=true,pad=[[0,0],[0,0]],complaints,dataset=false}){
 const sel=rows.find(r=>r.id===selected);
 return <MapContainer className="cmap" center={rows.length?[rows[0].lat,rows[0].lon]:[12.9716,77.5946]} zoom={13} zoomControl={false} scrollWheelZoom style={{height:'100%',width:'100%'}}>
  <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>
  <ZoomControl position="bottomright"/>
  <FitOnce rows={rows} pad={pad}/><FlyTo row={sel}/>
  {complaints&&<ComplaintOverlay mode={complaints.mode} features={complaints.features} fitWhenEmpty={!rows.length}/>}
  {pulse&&!dataset&&rows.filter(r=>r.severity==='High'&&r.status!=='Fixed').map(r=><Marker key={'p'+r.id} position={[r.lat,r.lon]} icon={pingIcon} interactive={false} keyboard={false} zIndexOffset={-1000}/>)}
  {sel&&<Marker position={[sel.lat,sel.lon]} icon={focusIcon} interactive={false} keyboard={false} zIndexOffset={-500}/>}
  {dataset&&<DatasetMarkers rows={rows} onSelect={onSelect} colors={SEV}/>}
  {!dataset&&rows.map(r=><CircleMarker key={r.id} center={[r.lat,r.lon]} radius={r.id===selected?12:9} eventHandlers={{click:()=>onSelect(r.id)}} pathOptions={{color:'#0b0f15',weight:2,fillColor:r.status==='Fixed'?'#64748b':(SEV[r.severity]||'#64748b'),fillOpacity:.95}}/>)}
 </MapContainer>;
}

/* ---------------- small widgets ---------------- */
export function Donut({data,label}){
 const total=data.reduce((a,d)=>a+d.value,0),R=46,C=2*Math.PI*R;let off=0;
 return <div className="donut"><svg viewBox="0 0 120 120" role="img" aria-label={label+': '+data.map(d=>d.value+' '+d.label).join(', ')}>
  <circle cx="60" cy="60" r={R} className="donut-bg"/>
  {total>0&&data.map(d=>{const len=C*d.value/total;const el=d.value>0&&<circle key={d.label} cx="60" cy="60" r={R} className="donut-seg" strokeDasharray={Math.max(0,len-3)+' '+C} style={{'--c':C,stroke:d.color,strokeDashoffset:-off}}/>;off+=len;return el})}
 </svg><div className="donut-mid"><strong style={total>9999?{fontSize:22}:undefined}><CountUp value={total}/></strong><small>{label}</small></div></div>;
}
function Kpi({icon,label,value,tone,pct}){return <div className="kpi" data-tone={tone}><span className="kpi-ic">{icon}</span><div><small>{label}</small><strong><CountUp value={value}/></strong></div><i className="kpi-bar"><b style={{width:(pct||0)+'%'}}/></i></div>}

export function ReportDrawer({row,onClose,onOpen,History,side='left'}){
 if(!row)return null;
 return <aside className={'drawer glass '+side} key={row.id} aria-label="Selected report">
  <div className="drawer-head"><span className={'dot '+String(row.severity).toLowerCase()}/><div><b>{row.type}</b><small>SR-{String(row.id).padStart(4,'0')} · {ago(row.created)}</small></div><button className="iconbtn" onClick={onClose} aria-label="Close report"><X size={16}/></button></div>
  <Stepper status={row.status}/>
  <dl className="facts"><div><dt>Severity</dt><dd><span className={'badge '+String(row.severity).toLowerCase()}>{row.severity}</span></dd></div><div><dt>Status</dt><dd>{row.status}</dd></div><div><dt>Reports</dt><dd>{row.count}</dd></div><div><dt>Source</dt><dd>{row.source||'—'}</dd></div><div className="wide"><dt>Location</dt><dd>{row.lat.toFixed(5)}, {row.lon.toFixed(5)}</dd></div></dl>
  {onOpen&&<button className="primary" onClick={onOpen}>Open in Maintenance <ArrowRight size={16}/></button>}
  <History id={row.id}/>
 </aside>;
}

/* ---------------- top bar ---------------- */
export function TopBar({title,blurb,manager,loading,onRefresh,lastSync,theme,onTheme,onPalette,user}){
 const [now,setNow]=useState(Date.now());
 useEffect(()=>{const t=setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(t)},[]);
 const secs=lastSync?Math.max(0,Math.round((now-lastSync)/1000)):null,d=new Date(now);
 return <div className="topbar">
  <div className="tb-title"><h1>{title}</h1><p>{blurb}</p></div>
  <button className="tb-search" onClick={onPalette}><Search size={16}/><span>Jump to a page or action</span><kbd>Ctrl K</kbd></button>
  <div className="tb-right">
   {manager&&<span className={'live '+(loading?'busy':'')}><i/>{loading?'Syncing':secs!=null?'Live, synced '+secs+'s ago':'Live'}</span>}
   <span className="clock">{d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}<small>{d.toLocaleDateString([],{weekday:'short',day:'numeric',month:'short'})}</small></span>
   <button className="tb-btn" onClick={onTheme} aria-label={theme==='dark'?'Switch to light theme':'Switch to dark theme'} title="Switch theme">{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
   {manager&&<button className="tb-btn" onClick={onRefresh} disabled={loading} aria-label="Refresh data" title="Refresh data"><RefreshCw size={18} className={loading?'spin':''}/></button>}
   <div className="avatar" title={user.email}>{user.email[0].toUpperCase()}</div>
  </div>
 </div>;
}

/* ---------------- command palette ---------------- */
export function Palette({open,onClose,items}){
 const [q,setQ]=useState(''),[i,setI]=useState(0),input=useRef(null);
 const list=items.filter(x=>x.label.toLowerCase().includes(q.toLowerCase()));
 useEffect(()=>{if(open){setQ('');setI(0);const t=setTimeout(()=>input.current?.focus(),30);return()=>clearTimeout(t)}},[open]);
 useEffect(()=>setI(0),[q]);
 if(!open)return null;
 function key(e){if(e.key==='Escape')onClose();else if(e.key==='ArrowDown'){e.preventDefault();setI(v=>Math.min(list.length-1,v+1))}else if(e.key==='ArrowUp'){e.preventDefault();setI(v=>Math.max(0,v-1))}else if(e.key==='Enter'&&list[i]){list[i].run();onClose()}}
 return <div className="palette-back" onMouseDown={onClose}><div className="palette" role="dialog" aria-label="Command palette" onMouseDown={e=>e.stopPropagation()}>
  <div className="pal-in"><Search size={18}/><input ref={input} autoFocus value={q} onChange={e=>setQ(e.target.value)} onKeyDown={key} placeholder="Search pages and actions" aria-label="Search pages and actions"/><kbd>Esc</kbd></div>
  <ul>{list.map((x,k)=>{const Icon=x.icon;return <li key={x.label}><button className={k===i?'on':''} onMouseEnter={()=>setI(k)} onClick={()=>{x.run();onClose()}}><Icon size={17}/><span>{x.label}</span><small>{x.hint}</small>{k===i&&<CornerDownLeft size={14}/>}</button></li>})}{!list.length&&<li className="empty">No match. Try a page name.</li>}</ul>
 </div></div>;
}

/* ---------------- overview command center ---------------- */
function SimHistory(){return <p className="sim-note">Simulated record from the Bangalore complaint dataset. It has no repair history.</p>}
export function CommandCenter({rows:liveRows,stats:liveStats,statusFilter,setStatusFilter,setTab,History:LiveHistory,Table}){
 const [sel,setSel]=useState(null),[focus,setFocus]=useState(false),[sheet,setSheet]=useState(false),[pulse,setPulse]=useState(true),[showFixed,setShowFixed]=useState(true),[cmode,setCmode]=useState('off'),[src,setSrc]=useState('bangalore'),cf=useComplaintFeatures();
 const api=useBangaloreApi(),ds=src==='bangalore',fromApi=api.state==='ready';
 const generated=useMemo(()=>cf.features&&api.state==='unavailable'?generatePotholes(cf.features):[],[cf.features,api.state]);
 const data=fromApi?api.rows:generated,liveOnly=useMemo(()=>liveRows.filter(r=>r.lane!==DATASET_TAG),[liveRows]);
 const rows=ds?data:liveOnly,stats=statsFor(rows),History=ds&&!fromApi?SimHistory:LiveHistory;
 const filtered=useMemo(()=>rows.filter(r=>(!statusFilter||r.status===statusFilter)&&(showFixed||r.status!=='Fixed')),[rows,statusFilter,showFixed]);
 const active=filtered.filter(r=>r.status!=='Fixed');
 const rank={High:3,Medium:2,Low:1};
 const queue=[...active].sort((a,b)=>(rank[b.severity]||0)-(rank[a.severity]||0)||b.count-a.count||(b.hot||0)-(a.hot||0)).slice(0,14);
 const sevData=['High','Medium','Low'].map(s=>({label:s,value:active.filter(r=>r.severity===s).length,color:SEV[s]}));
 const feed=[...rows].sort((a,b)=>b.created-a.created||(b.hot||0)-(a.hot||0)).slice(0,8);
 const row=rows.find(r=>r.id===sel);
 const total=stats.total,pc=n=>total?Math.round(100*(n||0)/total):0;
 const ticker=queue.length?queue:feed;
 return <div className={'cc '+(focus?'focus':'')}>
  <CommandMap key={src} dataset={ds} rows={filtered} selected={sel} onSelect={setSel} pulse={pulse&&!ds} pad={[[400,120],[420,90]]} complaints={{mode:cmode,features:cf.features}}/>
  <div className="cc-vignette"/>
  <div className="cc-hud">
   <div className="cc-kpis">
    <Kpi icon={<MapPin/>} label="Total reports" value={stats.total??'—'} tone="blue" pct={100}/>
    <Kpi icon={<AlertTriangle/>} label="Active issues" value={stats.active??'—'} tone="orange" pct={pc(stats.active)}/>
    <Kpi icon={<Activity/>} label="High severity" value={stats.high??'—'} tone="red" pct={pc(stats.high)}/>
    <Kpi icon={<CheckCircle/>} label="Resolved" value={stats.fixed??'—'} tone="green" pct={pc(stats.fixed)}/>
   </div>
   <section className="glass cc-left"><div className="gh"><h2>Priority queue</h2><span>{active.length} open</span></div>
    <div className="cc-list">{queue.map((r,k)=><button type="button" key={r.id} style={{'--k':k}} className={'qrow '+(sel===r.id?'picked':'')} onClick={()=>setSel(r.id)}><span className={'dot '+r.severity.toLowerCase()}/><span className="qi"><b>{r.type}</b><small>{r.status} · {r.count} report{r.count===1?'':'s'}</small></span><span className={'badge '+r.severity.toLowerCase()}>{r.severity}</span></button>)}
     {!queue.length&&<div className="empty">Nothing open{statusFilter?' with this status':''}. Load demo data from the command menu to explore.</div>}</div>
   </section>
   <div className="cc-right">
    <section className="glass"><div className="gh"><h2>Repair pipeline</h2><span>Select to filter</span></div><Pipeline rows={rows} active={statusFilter} onPick={setStatusFilter}/></section>
    <section className="glass donut-card"><div className="gh"><h2>Open by severity</h2></div><div className="donut-row"><Donut data={sevData} label="open"/><ul className="donut-key">{sevData.map(d=><li key={d.label}><i style={{background:d.color}}/>{d.label}<b>{d.value}</b></li>)}</ul></div></section>
    <section className="glass cc-feed"><div className="gh"><h2>Recent activity</h2></div><ul>{feed.map((r,k)=><li key={r.id} style={{'--k':k}}><button type="button" onClick={()=>setSel(r.id)}><i style={{background:r.status==='Fixed'?'#64748b':SEV[r.severity]}}/><span><b>{r.type}</b> {r.status==='Reported'?'reported':r.status.toLowerCase()}<small>{ago(r.created)}</small></span></button></li>)}</ul></section>
   </div>
   {ds&&<DatasetNote count={data.length} stored={fromApi}/>}
   <ComplaintLegend mode={cmode} error={cf.error} loading={!cf.features&&!cf.error}/>
   {row&&<ReportDrawer row={row} onClose={()=>setSel(null)} onOpen={()=>setTab('Maintenance')} History={History} side="left"/>}
   <div className="cc-bar glass">
    <button className={'chip '+(focus?'on':'')} onClick={()=>setFocus(!focus)} aria-pressed={focus}>{focus?<Minimize2 size={15}/>:<Maximize2 size={15}/>}{focus?'Show panels':'Focus map'}</button>
    <button className={'chip '+(ds?'on':'')} onClick={()=>setSrc(ds?'live':'bangalore')} aria-label={'Data source: '+(ds?'Bangalore dataset':'live reports')+'. Click to switch.'}><MapPin size={15}/>Data: {ds?'Bangalore dataset':'Live reports'}</button>
    <button className={'chip '+(pulse?'on':'')} onClick={()=>setPulse(!pulse)} aria-pressed={pulse}><Zap size={15}/>Pulse high severity</button>
    <button className={'chip '+(showFixed?'on':'')} onClick={()=>setShowFixed(!showFixed)} aria-pressed={showFixed}>{showFixed?<Eye size={15}/>:<EyeOff size={15}/>}Resolved</button>
    <button className={'chip '+(cmode!=='off'?'on':'')} onClick={()=>setCmode(m=>m==='off'?'heat':m==='heat'?'wards':'off')} aria-label={'Complaint density layer: '+cmode+'. Click to change.'}><Layers size={15}/>Complaints: {cmode==='off'?'Off':cmode==='heat'?'Heat':'Wards'}</button>
    <button className={'chip '+(sheet?'on':'')} onClick={()=>setSheet(!sheet)} aria-pressed={sheet}><Table2 size={15}/>Reports table</button>
    <div className="ticker" aria-hidden="true"><div className="ticker-track">{[0,1].map(n=><span key={n}>{ticker.map(r=><em key={n+'-'+r.id}><i style={{background:SEV[r.severity]}}/>{r.type}, {r.severity}, {r.lat.toFixed(3)} {r.lon.toFixed(3)}</em>)}</span>)}</div></div>
   </div>
  </div>
  <section className={'glass cc-sheet '+(sheet?'open':'')} aria-hidden={!sheet}><div className="gh"><h2>All reports{statusFilter?' · '+statusFilter:''}</h2><button className="iconbtn" onClick={()=>setSheet(false)} aria-label="Close table"><X size={16}/></button></div><Table rows={filtered.slice(0,60)} status={()=>{}}/></section>
 </div>;
}

/* ---------------- filterable road map ---------------- */
export function RoadMapView({rows,setTab,History}){
 const [sel,setSel]=useState(null),[sev,setSev]=useState(['High','Medium','Low']),[st,setSt]=useState(null),[q,setQ]=useState('');
 const filtered=rows.filter(r=>sev.includes(r.severity)&&(!st||r.status===st)&&(!q||r.type.toLowerCase().includes(q.trim().toLowerCase())));
 const row=rows.find(r=>r.id===sel);
 const statuses=[...new Set(rows.map(r=>r.status))];
 const toggle=s=>setSev(v=>v.includes(s)?v.filter(x=>x!==s):[...v,s]);
 return <div className="cc rm">
  <CommandMap rows={filtered} selected={sel} onSelect={setSel} pad={[[60,110],[60,60]]}/>
  <div className="cc-vignette"/>
  <div className="cc-hud">
   <div className="glass rm-filters">
    <div className="chips">{['High','Medium','Low'].map(s=><button key={s} type="button" className={'chip sev '+(sev.includes(s)?'on':'')} aria-pressed={sev.includes(s)} onClick={()=>toggle(s)}><i style={{background:SEV[s]}}/>{s}</button>)}</div>
    <div className="chips">{statuses.map(s=><button key={s} type="button" className={'chip '+(st===s?'on':'')} aria-pressed={st===s} onClick={()=>setSt(st===s?null:s)}>{s}</button>)}</div>
    <label className="rm-search"><Search size={15}/><input value={q} onChange={e=>setQ(e.target.value)} placeholder="Filter by type" aria-label="Filter by damage type"/></label>
    <span className="rm-count"><b><CountUp value={filtered.length} duration={300}/></b> of {rows.length} shown</span>
   </div>
   {row&&<ReportDrawer row={row} onClose={()=>setSel(null)} onOpen={()=>setTab('Maintenance')} History={History} side="right"/>}
   <div className="glass rm-legend"><span><i style={{background:SEV.Low}}/>Low</span><span><i style={{background:SEV.Medium}}/>Medium</span><span><i style={{background:SEV.High}}/>High, pulsing while open</span><span><i style={{background:'#64748b'}}/>Fixed</span></div>
  </div>
 </div>;
}
