import {useEffect,useState} from 'react';
import {request} from './portals.jsx';
import {DATASET_TAG} from './bangaloreDataset.js';

/* Loads the seeded Bangalore potholes from the backend (/api/bangalore/*).
   state: 'loading' | 'ready' | 'unavailable' (endpoints missing or nothing seeded yet). */
const SEV={H:'High',M:'Medium',L:'Low'};
export function toRows(payload){
  return payload.rows.map(([id,lat,lon,s,status])=>({id,lat,lon,type:'Pothole',severity:SEV[s]||'Low',status,count:1,created:0,source:'Demo',lane:DATASET_TAG}));
}
export function useBangaloreApi(){
  const [s,set]=useState({state:'loading',rows:[],summary:null});
  useEffect(()=>{let alive=true;
    (async()=>{try{
      const summary=await request('/bangalore/summary');
      if(!summary.available)throw Error('not seeded');
      const pts=await request('/bangalore/potholes');
      if(alive)set({state:'ready',rows:toRows(pts),summary});
    }catch{if(alive)set({state:'unavailable',rows:[],summary:null})}})();
    return()=>{alive=false}},[]);
  return s;
}
/* Ward severity table + heat cells for Geospatial Analytics. Returns nulls when the backend has no dataset. */
export function useBangaloreWards(){
  const [s,set]=useState({state:'loading',wards:null,heat:null,totals:null});
  useEffect(()=>{let alive=true;
    (async()=>{try{
      const w=await request('/bangalore/wards');
      if(!w.available)throw Error('not seeded');
      let heat=null;try{heat=await request('/bangalore/heatmap')}catch{}
      if(alive)set({state:'ready',heat,totals:w.totals,wards:w.wards.map(r=>({id:r.ward_no,name:r.ward_name,constituency:r.constituency,complaints:r.complaints,high:r.high,medium:r.medium,low:r.low}))});
    }catch{if(alive)set({state:'unavailable',wards:null,heat:null,totals:null})}})();
    return()=>{alive=false}},[]);
  return s;
}
