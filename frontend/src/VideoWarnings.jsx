import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ProtectedMedia} from './portals.jsx';
import {speechAvailable,speakWarning,cancelWarning} from './cameraAlerts.js';
import {normalizeEvents,crossedWarning} from './videoAlerts.js';

export default function VideoWarnings({path,events}){
 const timeline=useMemo(()=>normalizeEvents(events),[events]);
 const [enabled,setEnabled]=useState(true),[note,setNote]=useState(''),[active,setActive]=useState(null);
 const source=useRef(Symbol('video')),previous=useRef(-0.001),seeking=useRef(false),ended=useRef(false);
 useEffect(()=>()=>cancelWarning(source.current),[]);
 function toggle(value){setEnabled(value);setNote('');if(!value)cancelWarning(source.current)}
 function test(){setNote('');if(!speakWarning(source.current,'Video hazard warning audio test.',{test:true,onEnd:()=>setNote('Audio test completed.'),onError:e=>setNote('Audio unavailable: '+e)}))setNote('Audio busy or unavailable. Try again.')}
 function timeUpdate(e){
   const v=e.currentTarget,t=v.currentTime;
   if(seeking.current||v.seeking||v.paused||v.ended)return;
   if(active&&t-active.time_seconds>4)setActive(null);
   const alert=crossedWarning(timeline,previous.current,t);previous.current=t;
   if(!alert)return;
   setActive(alert);
   if(enabled&&speechAvailable()){
     setNote('');
     if(!speakWarning(source.current,alert.message,{onError:e=>setNote('Audio unavailable: '+e+'. Visual warning shown.')}))setNote('Audio busy or unavailable. Visual warning shown.');
   }
 }
 function pause(){cancelWarning(source.current);setActive(null)}
 return <div className='camera-warning-controls'>
   <h3>Video playback hazard warnings</h3>
   <div className='portalactions'><label><input type='checkbox' checked={enabled} disabled={!speechAvailable()} onChange={e=>toggle(e.target.checked)}/> Automatic video voice warnings</label><button className='light' disabled={!speechAvailable()} onClick={test}>Test video audio</button></div>
   <p className='hint'>Warnings are synchronized with the analyzed video during playback, not during upload. Pause or seek to stop speech; skipped warnings are not queued. Audio plays through your browser, not inside the downloaded MP4.</p>
   <p>{!Array.isArray(events)?'Warning timeline unavailable. Restart the upgraded backend and analyze the video again.':`${timeline.length} scheduled warning event${timeline.length===1?'':'s'}.`}</p>
   {!speechAvailable()&&<p className='notice'>Speech synthesis unavailable; visual warnings only.</p>}
   <ProtectedMedia path={path} video videoProps={{onTimeUpdate:timeUpdate,onPlay:e=>{if(ended.current||e.currentTarget.currentTime===0)previous.current=-0.001;ended.current=false},onPause:pause,onSeeking:()=>{seeking.current=true;pause()},onSeeked:e=>{previous.current=e.currentTarget.currentTime===0?-0.001:e.currentTarget.currentTime;seeking.current=false},onEnded:()=>{ended.current=true;pause()},onEmptied:()=>{pause();previous.current=-0.001}}}/>
   <div className={'camera-warning-status '+(active?'camera-warning-active':'')} role='status'>{active?<><strong>{active.message}</strong><p>Video timestamp: {active.time_seconds.toFixed(2)} s · Confidence: {Math.round(active.confidence*100)}%</p></>:<p>No current video alert.</p>}</div>
   {note&&<p className='hint'>{note}</p>}
   {timeline.length>0&&<details><summary>Warning timeline</summary><ul>{timeline.map((a,i)=><li key={i}>{a.time_seconds.toFixed(2)} s — {a.message}</li>)}</ul></details>}
   <p className='notice'>Experimental video review only. Events require 60% confidence in two adjacent frames, with at least six seconds between scheduled alerts. ByteTrack IDs are not verified unique hazards. Short or low-confidence detections may be omitted.</p>
 </div>
}
