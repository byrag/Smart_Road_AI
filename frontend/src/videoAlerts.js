// Select only warnings newly crossed during normal playback, never a backlog.
export function normalizeEvents(events){
 return Array.isArray(events)?events.filter(e=>Number.isFinite(e?.time_seconds)&&e.time_seconds>=0&&typeof e.message==='string'&&e.message.length>0).sort((a,b)=>a.time_seconds-b.time_seconds):[];
}
export function crossedWarning(events,previous,current){
 if(!Number.isFinite(previous)||!Number.isFinite(current)||current<previous||current-previous>1.5)return null;
 return events.filter(e=>e.time_seconds>previous&&e.time_seconds<=current&&current-e.time_seconds<=1).at(-1)??null;
}
