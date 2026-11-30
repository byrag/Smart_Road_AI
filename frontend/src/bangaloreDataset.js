/* Builds individual pothole records from the Bangalore ward complaint counts.
   Each complaint becomes one pothole placed at a random point inside its ward boundary and given a
   random severity. Severity is SIMULATED (the CSV has none) and seeded, so it is identical on every load. */
export const SEVERITIES=['High','Medium','Low'];
export const SEED=20260630;
export function rng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}
export function inPolygon(lon,lat,rings){let inside=false;for(const ring of rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){const [xi,yi]=ring[i],[xj,yj]=ring[j];if((yi>lat)!==(yj>lat)&&lon<(xj-xi)*(lat-yi)/(yj-yi)+xi)inside=!inside}return inside}
function parts(geometry){const polys=geometry.type==='Polygon'?[geometry.coordinates]:geometry.coordinates;return polys.map(rings=>{let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const [x,y] of rings[0]){if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y}return{rings,x0,x1,y0,y1,area:(x1-x0)*(y1-y0)}})}
export function randomPointIn(geometry,rand){
  const ps=parts(geometry),sum=ps.reduce((n,p)=>n+p.area,0);let pick=rand()*sum,part=ps[0];for(const p of ps){if(pick<=p.area){part=p;break}pick-=p.area}
  for(let k=0;k<60;k++){const lon=part.x0+rand()*(part.x1-part.x0),lat=part.y0+rand()*(part.y1-part.y0);if(inPolygon(lon,lat,part.rings))return[lat,lon]}
  return[(part.y0+part.y1)/2,(part.x0+part.x1)/2];
}
export function generatePotholes(features,seed=SEED){
  const rand=rng(seed),rows=[];let id=1;
  const ordered=[...features].sort((a,b)=>a.properties.id-b.properties.id);
  for(const f of ordered){const p=f.properties,n=Number(p.complaints)||0;
    for(let i=0;i<n;i++){const [lat,lon]=randomPointIn(f.geometry,rand);
      rows.push({id:id++,lat,lon,type:'Pothole',severity:SEVERITIES[Math.floor(rand()*3)],status:'Reported',count:1,created:0,source:'Bangalore complaint dataset (simulated severity)',ward:p.name,wardNo:p.id,hot:n})}}
  return rows;
}
export const DATASET_TAG='Bangalore dataset';
export function statsFor(rows){let total=0,active=0,high=0,medium=0,low=0,fixed=0;for(const r of rows){total++;if(r.status==='Fixed'){fixed++;continue}active++;if(r.severity==='High')high++;else if(r.severity==='Medium')medium++;else low++}return{total,active,high,medium,low,fixed}}
