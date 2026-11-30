// Aggregated historical complaints only. Never passed to driver hazard APIs.
export const BOUNDARY_URL='https://raw.githubusercontent.com/datameet/Municipal_Spatial_Data/master/Bangalore/BBMP_oldWards.geojson';
const lev=(a,b)=>{let prev=Array.from({length:b.length+1},(_,j)=>j);for(let i=1;i<=a.length;i++){const cur=[i];for(let j=1;j<=b.length;j++)cur[j]=Math.min(prev[j]+1,cur[j-1]+1,prev[j-1]+(a[i-1]===b[j-1]?0:1));prev=cur}return prev[b.length]};
// Same ward number AND names that differ only by spelling (<=25% edit distance) count as the same ward.
export const similarName=(a,b)=>{const x=norm(a),y=norm(b);if(!x||!y)return false;return x===y||lev(x,y)/Math.max(x.length,y.length)<=0.25};
export const norm=s=>String(s??'').toLowerCase().replace(/\bward\b/g,'').replace(/[^a-z0-9]/g,'');
export function groups(wards){
  const by=new Map();
  for(const w of wards){const g=by.get(w.constituency)||{name:w.constituency,complaints:0,wards:0};g.complaints+=w.complaints;g.wards++;by.set(w.constituency,g)}
  return [...by.values()].sort((a,b)=>b.complaints-a.complaints||a.name.localeCompare(b.name));
}
export const total=rows=>rows.reduce((n,r)=>n+r.complaints,0);
export const bands=[{max:25,color:'#d9f0a3',label:'0–25'},{max:75,color:'#addd8e',label:'26–75'},{max:150,color:'#fec44f',label:'76–150'},{max:300,color:'#fe9929',label:'151–300'},{max:600,color:'#e34a33',label:'301–600'},{max:Infinity,color:'#99000d',label:'601+'}];
export const colorFor=n=>bands.find(b=>n<=b.max)?.color||'#94a3b8';
export function joinBoundaries(data,wards,acceptNumberOnly=false){
 if(data?.type!=='FeatureCollection'||!Array.isArray(data.features))throw Error('Expected a GeoJSON FeatureCollection.');
 const byId=new Map(wards.map(w=>[w.id,w])), byCon=new Map(groups(wards).map(g=>[g.name,g.complaints]));
 const seen=new Set(), candidates=[], conflicts=[], missing=[], rejected=[];
 // 198-ward historical edition only. Newer boundary IDs can name different wards.
 for(const feature of data.features){
   const p=feature.properties||{}; const id=Number(p.WARD_NO); const w=byId.get(id);
   if(!w||!['Polygon','MultiPolygon'].includes(feature.geometry?.type)||!Array.isArray(feature.geometry.coordinates)) {rejected.push(id);continue}
   if(seen.has(id))throw Error('Duplicate ward number '+id+' in boundary file.');
   seen.add(id); const boundaryName=String(p.WARD_NAME||'');
   const same=!!boundaryName&&similarName(boundaryName,w.name);
   if(!same)conflicts.push({id,csv:w.name,boundary:boundaryName||'(missing)'});
   const lat=Number(p.LAT),lon=Number(p.LON);
   const point=p.LAT!=null&&p.LON!=null&&lat>12.6&&lat<13.4&&lon>77.2&&lon<78?[lat,lon]:null;
   candidates.push({type:'Feature',geometry:feature.geometry,properties:{...w,boundaryName,same,point,constituencyTotal:byCon.get(w.constituency)}});
 }
 if(seen.size!==wards.length||data.features.length!==wards.length||rejected.length)throw Error('Boundary edition mismatch: expected '+wards.length+' distinct ward polygons matching the CSV IDs; found '+seen.size+'. Use the historical 198-ward file.');
 const features=candidates.filter(f=>f.properties.same||acceptNumberOnly);
 for(const w of wards)if(!features.some(f=>f.properties.id===w.id))missing.push(w.id);
 return {features,conflicts,missing};
}
export function filterWards(wards,{level='ward',search='',constituency='',minimum=0}={}){
 const q=search.trim().toLowerCase(), totals=new Map(groups(wards).map(r=>[r.name,r.complaints]));
 return wards.filter(w=>(!constituency||w.constituency===constituency)&&(!q||`${w.id} ${w.name} ${w.constituency}`.toLowerCase().includes(q))&&(level==='ward'?w.complaints:totals.get(w.constituency))>=minimum);
}
