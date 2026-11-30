import test from 'node:test';
import assert from 'node:assert/strict';
import {cameraCandidates,evaluateCameraFrame,speakWarning,cancelWarning,speechAvailable,CAMERA_COOLDOWN_MS} from '../src/cameraAlerts.js';
const pothole=(box=[240,220,400,330],confidence=.87)=>({type:'Pothole',confidence,box,severity:'Medium'});
const evaluate=(previous,detections,capturedAt=1000,now=capturedAt+100)=>evaluateCameraFrame(previous,detections,640,360,capturedAt,now);
test('rejects low confidence, unknown classes and malformed boxes',()=>{
 assert.equal(cameraCandidates([pothole(undefined,.59),pothole([0,0,700,200]),{...pothole(),type:'car'},{...pothole(),confidence:NaN}],640,360).length,0);
});
test('requires two nearby matching samples, no GPS input needed',()=>{
 const a=evaluate(null,[pothole()]);assert.equal(a.warning,null);
 const b=evaluate(a.previous,[pothole([250,225,410,335])],2000);assert.match(b.warning.message,/Possible pothole/);assert.equal(b.warning.central,true);
});
test('distant detection or empty frame resets confirmation',()=>{
 const a=evaluate(null,[pothole()]);assert.equal(evaluate(a.previous,[pothole([0,0,50,50])],2000).warning,null);
 const b=evaluate(a.previous,[],2000);assert.equal(evaluate(b.previous,[pothole()],3000).warning,null);
});
test('stale frames and long gaps cannot confirm warnings',()=>{
 const a=evaluate(null,[pothole()]);const b=evaluate(a.previous,[pothole()],2000,6500);assert.equal(b.stale,true);assert.equal(b.warning,null);assert.equal(b.previous,null);
 assert.equal(evaluate(a.previous,[pothole()],11000).warning,null);
});
test('multiple confirmed hazards and crack warning',()=>{
 const crack={...pothole([100,160,200,210]),type:'Longitudinal Crack'};
 const a=evaluate(null,[crack]);assert.match(evaluate(a.previous,[crack],2000).warning.message,/road damage/);
 const b=evaluate(null,[pothole(),crack]);assert.match(evaluate(b.previous,[pothole(),crack],2000).warning.message,/Multiple/);
});
test('shared voice prevents queueing, source cancellation does not interrupt other source',()=>{
 let utter, cancelled=0;globalThis.window={SpeechSynthesisUtterance:class{constructor(text){this.text=text}},speechSynthesis:{speaking:false,pending:false,speak(u){utter=u;this.speaking=true},cancel(){cancelled++;this.speaking=false}}};
 try{assert.equal(speechAvailable(),true);assert.equal(speakWarning('camera','test',{test:true}),true);assert.equal(speakWarning('gps','test',{test:true}),false);cancelWarning('gps');assert.equal(cancelled,0);cancelWarning('camera');assert.equal(cancelled,1);assert.equal(speakWarning('gps','test',{test:true}),true);window.speechSynthesis.speaking=false;utter.onend();assert.equal(speakWarning('camera','test',{test:true}),true);cancelWarning('camera');assert.equal(CAMERA_COOLDOWN_MS,10000)}finally{delete globalThis.window}
});
