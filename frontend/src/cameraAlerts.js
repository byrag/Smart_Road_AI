// Experimental warning policy for sampled camera frames, not a safety guarantee.
export const CAMERA_CONFIDENCE = 0.60;
export const MAX_FRAME_AGE_MS = 4000;
export const CAMERA_COOLDOWN_MS = 10000;
const MATCH_WINDOW_MS = 8000;
const known = new Map([['pothole','pothole'],['d40','pothole'],['longitudinal crack','crack'],['transverse crack','crack'],['alligator crack','crack'],['d00','crack'],['d10','crack'],['d20','crack']]);
export function cameraCandidates(detections, width, height) {
  if (!Array.isArray(detections) || !(width > 0 && height > 0)) return [];
  return detections.flatMap(d => {
    const kind = known.get(String(d?.type ?? '').trim().toLowerCase());
    if (!kind || typeof d.confidence !== 'number' || !Number.isFinite(d.confidence) || d.confidence < CAMERA_CONFIDENCE || d.confidence > 1 || !Array.isArray(d.box) || d.box.length !== 4 || !d.box.every(Number.isFinite)) return [];
    const [x1,y1,x2,y2] = d.box;
    if (x1 < 0 || y1 < 0 || x2 > width+1 || y2 > height+1 || x2 <= x1 || y2 <= y1) return [];
    const x = (x1+x2)/(2*width), y = (y1+y2)/(2*height);
    // Image position only; this is not a measured lane or driving trajectory.
    const central = y >= .40 && Math.abs(x-.5) <= .15 + .25*y;
    return [{kind,type:d.type,confidence:d.confidence,severity:d.severity,x,y,central}];
  });
}
export function evaluateCameraFrame(previous, detections, width, height, capturedAt, now) {
  if (!Number.isFinite(capturedAt) || now < capturedAt || now-capturedAt > MAX_FRAME_AGE_MS) return {previous:null,warning:null,stale:true,count:0};
  const candidates=cameraCandidates(detections,width,height);
  const matched = previous && capturedAt > previous.capturedAt && capturedAt-previous.capturedAt <= MATCH_WINDOW_MS
    ? candidates.filter(c => previous.candidates.some(p => p.kind===c.kind && Math.hypot(p.x-c.x,p.y-c.y)<=.18)) : [];
  const sorted=[...matched].sort((a,b)=>Number(b.central)-Number(a.central)||Number(b.kind==='pothole')-Number(a.kind==='pothole')||b.confidence-a.confidence);
  const top=sorted[0];
  let warning=null;
  if(top){
    const message=sorted.length>1?'Caution. Multiple possible road hazards detected.':top.kind==='pothole'?'Caution. Possible pothole detected.':'Caution. Possible road damage detected.';
    warning={message, count:sorted.length, central:top.central, severity:top.severity, confidence:top.confidence};
  }
  return {previous:{capturedAt,candidates},warning,stale:false,count:candidates.length};
}
// One utterance at a time across GPS and camera. Never queue outdated warnings.
let owner=null, current=null, lastSpoken=-Infinity;
export function speechAvailable(){return typeof window!=='undefined' && !!window.speechSynthesis && typeof window.SpeechSynthesisUtterance==='function';}
export function speakWarning(source,message,{onError=()=>{},onEnd=()=>{},test=false}={}){
  if(!speechAvailable())return false;
  const synth=window.speechSynthesis, now=Date.now();
  if(current||synth.speaking||synth.pending||(!test&&now-lastSpoken<2500))return false;
  try{
    const utter=new window.SpeechSynthesisUtterance(message); utter.rate=.95; utter.lang='en';
    current=utter; owner=source;
    const finish=()=>{if(current===utter){current=null;owner=null;return true}return false};
    utter.onend=()=>{if(finish())onEnd()};
    utter.onerror=e=>{if(finish())onError(e.error||'Speech unavailable')};
    synth.speak(utter); lastSpoken=now;return true;
  }catch(e){current=null;owner=null;onError(e.message||'Speech unavailable');return false}
}
export function cancelWarning(source){if(owner!==source)return; current=null;owner=null;window.speechSynthesis?.cancel();}
