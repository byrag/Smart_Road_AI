import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeEvents,crossedWarning} from '../src/videoAlerts.js';
const a={time_seconds:.04,message:'Pothole'},b={time_seconds:7,message:'Crack'};
test('normalizes, filters and sorts events',()=>assert.deepEqual(normalizeEvents([b,null,{time_seconds:-1,message:'bad'},a]),[a,b]));
test('speaks only newly crossed events',()=>{assert.equal(crossedWarning([a,b],-.001,.2),a);assert.equal(crossedWarning([a,b],.2,.5),null);assert.equal(crossedWarning([a,b],6.9,7.1),b)});
test('skips stale warnings, forward seeks and backward jumps',()=>{assert.equal(crossedWarning([a,b],0,7.1),null);assert.equal(crossedWarning([a,b],8,.1),null);assert.equal(crossedWarning([a,b],0,1.2),null)});
test('rewinding and replaying can trigger warnings again',()=>assert.equal(crossedWarning([a,b],-.001,.2),a));
