import React,{useEffect,useMemo,useState} from 'react';
import {GeoJSON,Pane,useMap} from 'react-leaflet';
import L from 'leaflet';
import wards from './complaintData.json';
import {BOUNDARY_URL,bands,colorFor,joinBoundaries,total,groups} from './complaintAnalytics.js';

/* Historical ward complaint counts shown on the Overview map.
   Read-only: nothing here is written to the hazard database or the driver-alert system. */

let cache=null,heatImport=null;
function loadFeatures(){
  if(cache)return cache;
  const base=import.meta.env.BASE_URL;
  cache=(async()=>{let last;
    for(const url of [`${base}data/BBMP_oldWards.geojson`,BOUNDARY_URL]){
      try{const r=await fetch(url);if(!r.ok)throw Error('HTTP '+r.status);
        const {features}=joinBoundaries(await r.json(),wards,true);return features}
      catch(e){last=e}}
    throw last||Error('boundaries unavailable')})();
  cache.catch(()=>{cache=null});return cache;
}
export function useComplaintFeatures(){
  const [state,set]=useState({features:null,error:''});
  useEffect(()=>{let alive=true;loadFeatures().then(f=>alive&&set({features:f,error:''})).catch(e=>alive&&set({features:null,error:e.message}));return()=>{alive=false}},[]);
  return state;
}
export const COMPLAINT_TOTAL=total(wards);
export const COMPLAINT_TOP=[...wards].sort((a,b)=>b.complaints-a.complaints)[0];
export const COMPLAINT_TOP_AREA=groups(wards)[0];

function Heat({features}){
  const map=useMap();
  useEffect(()=>{
    let alive=true,layer;const pts=features.filter(f=>f.properties.point).map(f=>[...f.properties.point,Math.min(1,Math.sqrt(f.properties.complaints/854))]);
    window.L=L;(heatImport||(heatImport=import('leaflet.heat'))).then(()=>{if(alive)layer=L.heatLayer(pts,{radius:34,blur:26,max:1,maxZoom:13,minOpacity:.3,
      gradient:{.2:'#3b82f6',.4:'#22c55e',.6:'#facc15',.8:'#f97316',1:'#ef4444'}}).addTo(map)}).catch(()=>{heatImport=null});
    return()=>{alive=false;if(layer)map.removeLayer(layer)};
  },[map,features]);
  return null;
}
function FitWards({features,active}){
  const map=useMap();
  useEffect(()=>{if(active&&features?.length)map.fitBounds(L.geoJSON({type:'FeatureCollection',features}).getBounds(),{padding:[60,60]})},[active,features]);
  return null;
}

/* react-leaflet children for <CommandMap>. mode: 'off' | 'heat' | 'wards' */
export function ComplaintOverlay({mode,features,fitWhenEmpty}){
  if(mode==='off'||!features)return null;
  return <>
    <FitWards features={features} active={fitWhenEmpty}/>
    <Pane name="complaints" style={{zIndex:380}}>
      {mode==='heat'&&<Heat features={features}/>}
      {mode==='wards'&&<GeoJSON key="wards" pane="complaints" data={{type:'FeatureCollection',features}}
        style={f=>({color:'#0b0f15',weight:.6,fillColor:colorFor(f.properties.complaints),fillOpacity:.55})}
        onEachFeature={(f,l)=>l.bindTooltip(`<b>${f.properties.name}</b><br>${f.properties.complaints} historical complaints`,{sticky:true})}/>}
    </Pane>
  </>;
}

export function ComplaintLegend({mode,error,loading}){
  if(mode==='off')return null;
  return <div className="cc-legend glass" role="note" aria-label="Complaint density legend">
    <div className="lg-head"><b>Historical complaints</b><span>{COMPLAINT_TOTAL.toLocaleString()} across {wards.length} wards</span></div>
    {error?<p className="lg-err">Ward boundaries unavailable ({error}). Add <code>public/data/BBMP_oldWards.geojson</code>.</p>
     :loading?<p className="lg-note">Loading ward boundaries…</p>
     :mode==='wards'?<div className="lg-bands">{bands.map(b=><span key={b.label}><i style={{background:b.color}}/>{b.label}</span>)}</div>
     :<div className="lg-ramp"><span>Fewer</span><i/><span>More</span></div>}
    <small>Top ward: {COMPLAINT_TOP.name} ({COMPLAINT_TOP.complaints}). Complaint counts, not verified road damage.</small>
  </div>;
}

/* Draws every dataset pothole on one canvas layer (16k+ markers stay fast). */
export function DatasetMarkers({rows,onSelect,colors}){
  const map=useMap();
  useEffect(()=>{
    const renderer=L.canvas({padding:.4});
    const g=L.featureGroup(rows.map(r=>L.circleMarker([r.lat,r.lon],{renderer,radius:3.4,weight:.6,color:'#0b0f15',fillColor:colors[r.severity],fillOpacity:.9}).on('click',()=>onSelect(r.id)))).addTo(map);
    return()=>{try{g.clearLayers();map.removeLayer(g)}catch{}};
  },[map,rows]);
  return null;
}
export function DatasetNote({count,stored}){
  return <div className="cc-dsnote glass" role="note"><b>Bangalore complaint dataset</b><span>{count.toLocaleString()} potholes, one per complaint, placed inside their ward. {stored?'Loaded from your database (source Demo). ':'Generated in the browser (not stored). '}Severity is randomly assigned and simulated: the CSV has no severity.</span></div>;
}
