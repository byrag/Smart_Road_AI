import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {groups,total,joinBoundaries,filterWards,colorFor,norm} from '../src/complaintAnalytics.js';
const wards=JSON.parse(readFileSync(new URL('../src/complaintData.json',import.meta.url)));
const fixture=(w,name=w.name)=>({type:'Feature',properties:{WARD_NO:w.id,WARD_NAME:name,LAT:12.97,LON:77.59},geometry:{type:'Polygon',coordinates:[[[77.59,12.97],[77.6,12.97],[77.6,12.98],[77.59,12.97]]]}});
const collection=features=>({type:'FeatureCollection',features});
test('original totals and distinct wards',()=>{assert.equal(wards.length,198);assert.equal(new Set(wards.map(w=>w.id)).size,198);assert.equal(total(wards),16545);assert.equal(Math.max(...wards.map(w=>w.complaints)),854)});
test('constituency totals not double counted',()=>{const g=groups(wards);assert.equal(g.length,28);assert.equal(total(g),16545);assert.equal(g[0].complaints,1832)});
test('join accepts matching historical edition',()=>{const r=joinBoundaries(collection(wards.map(w=>fixture(w))),wards);assert.equal(r.features.length,198);assert.equal(r.conflicts.length,0);assert.equal(r.features[0].properties.complaints,854)});
test('different ward names excluded pending review',()=>{const fs=wards.map((w,i)=>fixture(w,i===0?'Wrong ward':w.name));const r=joinBoundaries(collection(fs),wards);assert.equal(r.features.length,197);assert.equal(r.conflicts.length,1);assert.equal(joinBoundaries(collection(fs),wards,true).features.length,198)});
test('wrong edition or duplicate identifiers rejected',()=>{assert.throws(()=>joinBoundaries(collection(wards.slice(1).map(w=>fixture(w))),wards),/edition mismatch/);const fs=wards.map(w=>fixture(w));fs[1]=fs[0];assert.throws(()=>joinBoundaries(collection(fs),wards),/Duplicate/)});
test('ward reference coordinate is not invented',()=>{const fs=wards.map(w=>fixture(w));delete fs[0].properties.LAT;assert.equal(joinBoundaries(collection(fs),wards).features[0].properties.point,null)});
test('search and count threshold',()=>{assert.equal(filterWards(wards,{search:'Jnana Bharathi'}).length,1);assert.equal(filterWards(wards,{minimum:500}).length,1);assert.equal(filterWards(wards,{level:'constituency',minimum:1800}).every(w=>w.constituency==='RAJARAJESHWARI NAGAR'),true)});
test('legend and names',()=>{assert.equal(norm('Jnana Bharathi Ward'),'jnanabharathi');assert.notEqual(colorFor(1),colorFor(854));assert.equal(colorFor(25),colorFor(0))});

import {similarName} from '../src/complaintAnalytics.js';
test('spelling variants of the same ward match, different wards do not',()=>{
  assert.equal(similarName('Hebbala','Hebbal'),true);
  assert.equal(similarName('Rayapuram','Rayapura'),true);
  assert.equal(similarName('Jogupalya','Jogapalya'),true);
  assert.equal(similarName('Koramangala','Adugodi'),false);
});
