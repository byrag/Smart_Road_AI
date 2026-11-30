import React,{useEffect,useMemo,useState,useRef} from 'react';
import {MapContainer,TileLayer,useMap} from 'react-leaflet';
import L from 'leaflet';
import wards from './complaintData.json';
import {BOUNDARY_URL,bands,colorFor,filterWards,groups,joinBoundaries,total} from './complaintAnalytics.js';
import './complaintDensity.css';
const constituencyRows=groups(wards), cityTotal=total(wards), fmt=n=>n.toLocaleString('en-IN');
const attribution='DataMeet Municipal Spatial Data — Bangalore Ward Maps 2012 (CC BY-SA 2.5 India)';
let heatImport;
function ComplaintLayer({features,level,view,onSelect,setLayerError,focusId}){
 const map=useMap(), selectRef=useRef(onSelect), layerRef=useRef(null);
 selectRef.current=onSelect;
 useEffect(()=>{map.invalidateSize();let cancelled=false,layer,hit;
  setLayerError(''); if(!features.length)return;
  try{
   const boundaries=L.geoJSON({type:'FeatureCollection',features},{style:f=>({color:'#334155',weight:0.8,fillColor:colorFor(level==='ward'?f.properties.complaints:f.properties.constituencyTotal),fillOpacity:view==='heat'?0.08:0.72}),onEachFeature:(f,l)=>{const p=f.properties;const node=document.createElement('span');node.textContent=`${p.name} · ${fmt(p.complaints)} complaints`;l.bindTooltip(node);l.on('click',()=>selectRef.current(p.id));}});
   layer=boundaries.addTo(map);layerRef.current=layer;
   const bounds=layer.getBounds();if(bounds.isValid())map.fitBounds(bounds,{padding:[20,20],maxZoom:14});
   if(view==='heat'){
    const points=features.filter(f=>f.properties.point).map(f=>[...f.properties.point,f.properties.complaints/Math.max(...wards.map(w=>w.complaints))]);
    if(!points.length){setLayerError('No ward reference points are available. Use the ward boundary map.');}
    else{window.L=L; (heatImport||(heatImport=import('leaflet.heat'))).then(()=>{if(!cancelled)hit=L.heatLayer(points,{radius:32,blur:25,max:1,maxZoom:12}).addTo(map)}).catch(()=>{if(!cancelled)setLayerError('Heat layer unavailable. Switch to the ward boundary map.');heatImport=null});}
   }
  }catch(e){setLayerError('Unable to draw boundaries: '+e.message);}
  return()=>{cancelled=true;if(hit)map.removeLayer(hit);if(layer)map.removeLayer(layer);layerRef.current=null};
 },[map,features,level,view,setLayerError]);
 useEffect(()=>{if(!focusId||!layerRef.current)return;layerRef.current.eachLayer(l=>{if(l.feature?.properties.id===focusId){const b=l.getBounds();if(b.isValid())map.fitBounds(b,{padding:[45,45],maxZoom:15});l.openTooltip();}})},[focusId,map]);
 return null;
}
export default function ComplaintDensity(){
 const [boundary,setBoundary]=useState(null),[status,setStatus]=useState('Loading historical ward boundaries…'),[loading,setLoading]=useState(true),[allowAliases,setAllowAliases]=useState(false),[layerError,setLayerError]=useState(''),[level,setLevel]=useState('ward'),[view,setView]=useState('area'),[search,setSearch]=useState(''),[constituency,setConstituency]=useState(''),[minimum,setMinimum]=useState(0),[selected,setSelected]=useState(null),[focusId,setFocusId]=useState(null),[attempt,setAttempt]=useState(0);
 const sequence=useRef(0);
 function validate(data,origin){joinBoundaries(data,wards);setBoundary(data);setStatus(origin);setAllowAliases(false)}
 useEffect(()=>{const controller=new AbortController();const seq=++sequence.current;setLoading(true);setStatus('Loading historical ward boundaries…');
  const timer=setTimeout(()=>controller.abort(),90000);
  (async()=>{let last;for(const [url,label] of [[`${import.meta.env.BASE_URL}data/BBMP_oldWards.geojson`,'Local historical boundary file'],[BOUNDARY_URL,'DataMeet historical boundary file']]){try{const r=await fetch(url,{signal:controller.signal});if(!r.ok)throw Error('HTTP '+r.status);const data=await r.json();if(seq!==sequence.current)return;validate(data,label);setLoading(false);return}catch(e){last=e;if(controller.signal.aborted)break}}if(seq===sequence.current){setStatus('Boundaries unavailable: '+(last?.name==='AbortError'?'download timed out (check your internet, or use the bundled local file)':(last?.message||'download failed'))+'. Download or select the historical GeoJSON below.');setLoading(false)}})().finally(()=>clearTimeout(timer));
  return()=>{controller.abort();clearTimeout(timer);sequence.current++};
 },[attempt]);
 async function importBoundary(file){if(!file)return;const seq=++sequence.current;setLoading(true);try{if(file.size>20*1024*1024)throw Error('Boundary file exceeds 20 MB');const data=JSON.parse(await file.text());if(seq===sequence.current)validate(data,'Imported '+file.name)}catch(e){if(seq===sequence.current)setStatus('Boundary import failed: '+e.message)}finally{if(seq===sequence.current)setLoading(false)}}
 const joined=useMemo(()=>boundary?joinBoundaries(boundary,wards,allowAliases):{features:[],conflicts:[],missing:wards.map(w=>w.id)},[boundary,allowAliases]);
 const visible=useMemo(()=>filterWards(wards,{level,search,constituency,minimum}),[level,search,constituency,minimum]);
 const visibleIds=useMemo(()=>new Set(visible.map(w=>w.id)),[visible]);
 const features=useMemo(()=>joined.features.filter(f=>visibleIds.has(f.properties.id)),[joined,visibleIds]);
 const listing=useMemo(()=>level==='ward'?[...visible].sort((a,b)=>b.complaints-a.complaints):constituencyRows.filter(g=>visible.some(w=>w.constituency===g.name)),[level,visible]);
 const selectedWard=wards.find(w=>w.id===selected);
 function reset(){setSearch('');setConstituency('');setMinimum(0);setSelected(null);setFocusId(null)}
 return <section className="panel cd-root"><div className="cd-heading"><div><div className="eyebrow">DATASET ANALYTICS / BENGALURU</div><h2>Complaint concentration</h2><p>Historical ward-level complaint counts from your uploaded CSV, not verified road hazards. Complaint type and reporting period are unspecified.</p></div><span className="cd-label">READ-ONLY DATASET</span></div>
 <div className="cd-stats">{[['Total complaints',fmt(cityTotal)],['Historical wards',wards.length],['Constituencies',constituencyRows.length],['Mapped wards',`${joined.features.length}/${wards.length}`]].map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>
 <div className="cd-toolbar"><label>Analysis level<select value={level} onChange={e=>{setLevel(e.target.value);setView('area');setMinimum(0)}}><option value="ward">Ward counts</option><option value="constituency">Constituency totals</option></select></label><label>Map type<select value={view} onChange={e=>setView(e.target.value)}><option value="area">Boundary colour map</option><option value="heat" disabled={level==='constituency'}>Approximate ward-point heatmap</option></select></label><label>Search<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Ward name, number or constituency"/></label><label>Constituency<select value={constituency} onChange={e=>setConstituency(e.target.value)}><option value="">All constituencies</option>{[...constituencyRows].sort((a,b)=>a.name.localeCompare(b.name)).map(g=><option key={g.name}>{g.name}</option>)}</select></label><label>Minimum complaints<input type="number" min="0" step="1" value={minimum} onChange={e=>setMinimum(Math.max(0,Number(e.target.value)||0))}/></label><button type="button" className="light" onClick={reset}>Reset filters</button></div>
 <p className="hint">{visible.length} matching wards · {fmt(total(visible))} complaints in matching wards · {features.length} drawn on map. Constituency colours and rankings show full constituency totals, not partial filtered sums.</p>
 <div className="cd-boundary"><div role="status">{loading?'Loading ward boundaries…':status}</div><div className="cd-actions"><button type="button" className="light" disabled={loading} onClick={()=>setAttempt(n=>n+1)}>Reload boundaries</button><a href={BOUNDARY_URL} target="_blank" rel="noreferrer">Get historical GeoJSON</a><label>Use local GeoJSON<input type="file" accept=".geojson,.json,application/json" onChange={e=>{importBoundary(e.target.files?.[0]);e.target.value=''}}/></label></div>
 {joined.conflicts.length>0&&<details><summary>{joined.conflicts.length} ward name differences — review before mapping</summary><p>Number matches with different names are excluded by default. Only enable after confirming the historical numbering and names refer to the same wards.</p><label className="cd-check"><input type="checkbox" checked={allowAliases} onChange={e=>setAllowAliases(e.target.checked)}/> Include number matches with differing names (reviewed)</label><div className="cd-conflicts">{joined.conflicts.map(c=><div key={c.id}>#{c.id}: {c.csv} ↔ {c.boundary}</div>)}</div></details>}
 </div>
 <div className="cd-layout"><div className="cd-mapcol"><MapContainer center={[12.9716,77.5946]} zoom={11} style={{height:480,width:'100%'}}><TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/><ComplaintLayer features={features} level={level} view={view} onSelect={id=>{setSelected(id);setFocusId(null)}} setLayerError={setLayerError} focusId={focusId}/></MapContainer>{!features.length&&<p role="status" className="notice">{boundary?'No mapped wards match the current filters.':'Boundary data is needed to display geographical colours. Rankings remain available below.'}</p>}{layerError&&<p role="alert" className="notice">{layerError}</p>}
 {view==='area'?<div className="cd-legend" aria-label="Complaint count legend">{bands.map(b=><span key={b.label}><i style={{background:b.color}}/>{b.label}</span>)}</div>:<p className="hint">Approximate intensity weighted by ward complaints at supplied ward reference points, not individual complaint locations. Relative intensity varies with map zoom.</p>}
 <p className="hint">Boundary source: <a href="https://github.com/datameet/Municipal_Spatial_Data/tree/master/Bangalore" target="_blank" rel="noreferrer">{attribution}</a>. Historical boundaries, not current administrative geography.</p></div>
 <aside className="cd-side"><h3>{selectedWard?'Selected ward':'Highest complaint counts'}</h3>{selectedWard&&<div className="cd-selected"><b>#{selectedWard.id} · {selectedWard.name}</b><strong>{fmt(selectedWard.complaints)}</strong><span>{selectedWard.constituency}</span><button type="button" className="light" onClick={()=>{setSelected(null);setFocusId(null)}}>Clear selection</button></div>}<div className="cd-ranking">{listing.slice(0,12).map((r,i)=><button type="button" key={level==='ward'?r.id:r.name} className="cd-rank" onClick={()=>{if(level==='ward'){setSelected(r.id);setFocusId(r.id)}else{setConstituency(r.name);setSearch('');setSelected(null);setFocusId(null)}}}><span><small>{i+1}.</small> {r.name}</span><b>{fmt(r.complaints)}</b><i style={{width:`${100*r.complaints/Math.max(1,listing[0]?.complaints||1)}%`,background:colorFor(r.complaints)}}/></button>)}{!listing.length&&<p>No matching records.</p>}</div></aside></div>
 <details className="cd-table"><summary>Explore all matching {level==='ward'?'wards':'constituencies'} ({listing.length})</summary><div className="cd-scroll"><table><thead><tr><th>{level==='ward'?'Ward':'Constituency'}</th>{level==='ward'&&<th>Constituency</th>}<th>Complaints</th></tr></thead><tbody>{listing.map(r=><tr key={r.id??r.name}><td>{level==='ward'?`#${r.id} ${r.name}`:r.name}</td>{level==='ward'&&<td>{r.constituency}</td>}<td>{fmt(r.complaints)}</td></tr>)}</tbody></table></div></details><p className="hint">Source: <a href={`${import.meta.env.BASE_URL}data/heatmap.csv`} download>uploaded heatmap.csv</a>. Constituency totals are derived from wards and are not added to the ward total. No records are inserted into the hazard database or driver alert system.</p></section>
}
