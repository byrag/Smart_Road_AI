import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ImagePlus,FileVideo} from 'lucide-react';

/* ---------- motion helpers ---------- */
export const reducedMotion=()=>typeof window!=='undefined'&&window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Counts up to a number when it first becomes available or changes. Non-numbers are shown as-is. */
export function CountUp({value,duration=700}){
 const [shown,setShown]=useState(typeof value==='number'?0:value);
 const from=useRef(0);
 useEffect(()=>{
  if(typeof value!=='number'){setShown(value);return}
  if(reducedMotion()){setShown(value);from.current=value;return}
  const start=performance.now(),a=from.current;let raf;
  const tick=now=>{const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);setShown(Math.round(a+(value-a)*e));if(t<1)raf=requestAnimationFrame(tick);else from.current=value};
  raf=requestAnimationFrame(tick);return()=>cancelAnimationFrame(raf);
 },[value,duration]);
 return <>{shown}</>;
}

/* ---------- segmented control with a sliding thumb ---------- */
export function Segmented({options,value,onChange,disabled=false,label,tones,className=''}){
 const items=options.map(o=>Array.isArray(o)?{value:o[0],label:o[1]}:{value:o,label:o});
 const index=Math.max(0,items.findIndex(i=>i.value===value));
 return <div className={'segmented '+className} role="radiogroup" aria-label={label} style={{'--n':items.length,'--i':index}} data-tone={tones?tones[value]:undefined}>
  <span className="seg-thumb" aria-hidden="true"/>
  {items.map(i=><button type="button" key={i.value} role="radio" aria-checked={i.value===value} disabled={disabled} className={'seg '+(i.value===value?'on':'')} onClick={()=>onChange(i.value)}>{i.label}</button>)}
 </div>;
}

/* ---------- drag & drop file zone with live preview ---------- */
export function Dropzone({kind='image',file,onFile,disabled=false,busy=false,inputRef,required=false,title}){
 const [over,setOver]=useState(false);
 const url=useMemo(()=>file?URL.createObjectURL(file):'',[file]);
 useEffect(()=>()=>{if(url)URL.revokeObjectURL(url)},[url]);
 const video=kind==='video';
 function drop(e){e.preventDefault();setOver(false);if(disabled)return;const f=e.dataTransfer.files?.[0];if(!f)return;if(!f.type.startsWith(video?'video/':'image/'))return;onFile(f)}
 return <label className={'dropzone '+(over?'over ':'')+(file?'filled ':'')+(busy?'busy ':'')+(disabled?'disabled':'')} onDragOver={e=>{e.preventDefault();if(!disabled)setOver(true)}} onDragLeave={()=>setOver(false)} onDrop={drop}>
  <input ref={inputRef} required={required} disabled={disabled} type="file" accept={video?'video/*':'image/*'} onChange={e=>onFile(e.target.files?.[0]||null)}/>
  {file?<div className="dz-preview">
    {video?<video src={url} muted playsInline preload="metadata"/>:<img src={url} alt="Selected file preview"/>}
    {busy&&<><span className="scanline"/><span className="scancorners"/></>}
    <span className="dz-name">{file.name}<small>{file.size<1048576?Math.max(1,Math.round(file.size/1024))+' KB':(file.size/1048576).toFixed(1)+' MB'} · {busy?'Analyzing':'Click or drop to replace'}</small></span>
  </div>:<div className="dz-empty">
    <span className="dz-icon">{video?<FileVideo/>:<ImagePlus/>}</span>
    <strong>{title||(video?'Drop a road video':'Drop a road photo')}</strong>
    <small>{video?'MP4 or MOV, up to 60 seconds / 100 MB':'JPG or PNG. You can also click to browse.'}</small>
  </div>}
 </label>;
}

/* ---------- repair status stepper ---------- */
export const REPAIR_STEPS=['Reported','Verified','Assigned','In Progress','Awaiting Verification','Fixed'];
export function Stepper({status}){
 const at=Math.max(0,REPAIR_STEPS.indexOf(status));
 return <ol className="stepper" style={{'--at':at,'--n':REPAIR_STEPS.length}} aria-label={'Repair progress: '+status}>
  <span className="step-track"><span className="step-fill"/></span>
  {REPAIR_STEPS.map((s,i)=><li key={s} className={i<at?'done':i===at?'now':''} aria-current={i===at?'step':undefined}><span className="step-dot">{i<at?'✓':''}</span><span className="step-label">{s}</span></li>)}
 </ol>;
}

/* ---------- repair pipeline (clickable status breakdown) ---------- */
const PIPE_COLORS={Reported:'#8a94a6',Verified:'#2f6fe4','Assigned':'#7a4fd6','In Progress':'#f26a1b','Awaiting Verification':'#d99a00',Fixed:'#1fa971'};
export function Pipeline({rows,active,onPick}){
 const counts=REPAIR_STEPS.map(s=>[s,rows.filter(r=>r.status===s).length]);
 const total=rows.length||1;
 return <div className="pipeline">
  <div className="pipe-bar" role="img" aria-label="Reports by repair status">
   {counts.map(([s,n])=>n>0&&<button type="button" key={s} className={'pipe-seg '+(active===s?'on':active?'dim':'')} style={{flexGrow:n,background:PIPE_COLORS[s]}} onClick={()=>onPick(active===s?null:s)} title={s+': '+n}/>)}
   {!rows.length&&<span className="pipe-empty"/>}
  </div>
  <div className="pipe-legend">
   {counts.map(([s,n])=><button type="button" key={s} className={'pipe-key '+(active===s?'on':'')} onClick={()=>onPick(active===s?null:s)}><i style={{background:PIPE_COLORS[s]}}/>{s}<b>{n}</b></button>)}
  </div>
  {active&&<p className="hint">Showing {active.toLowerCase()} reports only. <button type="button" className="linkbtn" onClick={()=>onPick(null)}>Show all</button></p>}
 </div>;
}

/* ---------- hazard radar (north-up, straight-line distances) ---------- */
const SEV_COLOR={High:'#f26a1b',Medium:'#f4c20d',Low:'#1fa971'};
export function HazardRadar({pos,hazards,radius,active}){
 const size=260,c=size/2,R=c-14;
 const dots=pos?hazards.map(h=>{
  const dy=(h.lat-pos[0])*111320,dx=(h.lon-pos[1])*111320*Math.cos(pos[0]*Math.PI/180);
  const d=Math.hypot(dx,dy),k=Math.min(1,d/radius);
  const ang=Math.atan2(dx,dy);
  return {...h,x:c+Math.sin(ang)*k*R,y:c-Math.cos(ang)*k*R,d,close:d<=radius/3};
 }):[];
 const nearest=dots.length?dots.reduce((a,b)=>a.d<b.d?a:b):null;
 return <div className={'radar '+(active?'on':'')}>
  <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={nearest?`Nearest hazard ${Math.round(nearest.d)} metres away`:'Hazard radar'}>
   <defs><radialGradient id="rdbg"><stop offset="0" stopColor="#1d2a3a"/><stop offset="1" stopColor="#0f151d"/></radialGradient>
    <linearGradient id="rdsweep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#f4c20d" stopOpacity="0"/><stop offset="1" stopColor="#f4c20d" stopOpacity=".5"/></linearGradient></defs>
   <circle cx={c} cy={c} r={R+8} fill="url(#rdbg)"/>
   {[1/3,2/3,1].map(f=><circle key={f} cx={c} cy={c} r={R*f} className="rd-ring"/>)}
   <line x1={c} y1={c-R-6} x2={c} y2={c+R+6} className="rd-ring"/><line x1={c-R-6} y1={c} x2={c+R+6} y2={c} className="rd-ring"/>
   <text x={c} y={12} className="rd-n" textAnchor="middle">N</text>
   <g className="rd-sweep" style={{transformOrigin:`${c}px ${c}px`}}><path d={`M${c} ${c} L${c} ${c-R} A${R} ${R} 0 0 1 ${c+R*Math.sin(.7)} ${c-R*Math.cos(.7)} Z`} fill="url(#rdsweep)"/></g>
   {dots.map(d=><g key={d.id} transform={`translate(${d.x} ${d.y})`}>{d.close&&<circle r="6" className="rd-ping" fill={SEV_COLOR[d.severity]||'#f26a1b'}/>}<circle r="5" fill={SEV_COLOR[d.severity]||'#f26a1b'} stroke="#0f151d" strokeWidth="2"/><title>{d.type} · {Math.round(d.d)} m · {d.severity}</title></g>)}
   <path d={`M${c} ${c-8} L${c+6} ${c+6} L${c} ${c+3} L${c-6} ${c+6} Z`} className="rd-me"/>
  </svg>
  <div className="rd-read">
   <small>{active?(nearest?'Nearest hazard':'Nothing in range'):'GPS off'}</small>
   <strong>{nearest?<><CountUp value={Math.round(nearest.d)} duration={350}/> m</>:active?'Clear':'—'}</strong>
   <span>{nearest?`${nearest.type} · ${nearest.severity}`:`Range ${radius} m, north up`}</span>
  </div>
 </div>;
}
