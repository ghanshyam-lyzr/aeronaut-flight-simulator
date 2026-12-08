import {createAircraft as baseline} from '../src/.vela-stations-baseline.js';
import {createAircraft as candidate} from '../src/aircraft.js';
import {disposeObject} from '../src/helicopter.js';
import assert from 'node:assert/strict';
import os from 'node:os';

const reverse=process.argv.includes('--reverse'),checks=[];
function snapshot(a){
 const geometries=[],materials=[],nodes=[];
 const id=(list,v)=>{let n=list.indexOf(v);if(n<0){n=list.length;list.push(v);}return n;};
 a.group.traverse(o=>nodes.push({type:o.type,name:o.name,position:o.position.toArray(),quaternion:o.quaternion.toArray(),scale:o.scale.toArray(),visible:o.visible,castShadow:o.castShadow,receiveShadow:o.receiveShadow,renderOrder:o.renderOrder,geometry:o.geometry?id(geometries,o.geometry):null,materials:o.material?(Array.isArray(o.material)?o.material:[o.material]).map(m=>id(materials,m)):null}));
 const ids=new Map();
 const canonical=v=>{
  if(typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(v)){if(!ids.has(v))ids.set(v,ids.size);return `resource-${ids.get(v)}`;}
  if(Array.isArray(v))return v.map(canonical);
  if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,canonical(x)]));
  return v;
 };
 return{nodes,geometries,materials:canonical(materials.map(m=>m.toJSON()))};
}
function compare(a,b,label){
 const x=snapshot(a),y=snapshot(b);assert.deepEqual(x.nodes,y.nodes);assert.deepEqual(x.materials,y.materials);
 assert.equal(x.geometries.length,y.geometries.length);let bytes=0;
 const equal=(u,v)=>{assert.equal(u.constructor,v.constructor);assert.deepEqual(u,v);bytes+=u.byteLength;};
 x.geometries.forEach((g,i)=>{const h=y.geometries[i];assert.deepEqual(Object.keys(g.attributes),Object.keys(h.attributes));for(const k of Object.keys(g.attributes)){const u=g.attributes[k],v=h.attributes[k];assert.equal(u.itemSize,v.itemSize);assert.equal(u.normalized,v.normalized);equal(u.array,v.array);}assert.equal(!!g.index,!!h.index);if(g.index)equal(g.index.array,h.index.array);assert.deepEqual([g.groups,g.drawRange,g.boundingBox,g.boundingSphere],[h.groups,h.drawRange,h.boundingBox,h.boundingSphere]);});
 checks.push({label,nodes:x.nodes.length,geometries:x.geometries.length,materials:x.materials.length,equalGeometryBytes:bytes});
}
const a=baseline('jet'),b=candidate('jet');
try{
 compare(a,b,'factory');
 for(const preset of ['alpine-rescue','glacier','midnight','factory']){a.paint.apply(preset);b.paint.apply(preset);compare(a,b,'paint '+preset);}
 const s={gearDown:false,flaps:0,bank:0,pitch:0,heading:0,speed:100,flightTime:10,spool:.72,bodyRates:{roll:.1,pitch:-.03,yaw:.02}};
 for(let frame=0;frame<240;frame++){
  if(frame===20){s.gearDown=true;s.flaps=2;}if(frame===140){s.gearDown=false;s.flaps=0;}
  s.flightTime+=1/60;s.time=s.flightTime;a.update(1/60,.72,s);b.update(1/60,.72,s);
  if([0,20,100,140,239].includes(frame))compare(a,b,'animated frame '+frame);
 }
}finally{disposeObject(a.group);disposeObject(b.group);}
const samples=[],warmupPairs=5,trials=25,batchSize=5;
function sample(make){const durations=[];for(let i=0;i<batchSize;i++){const start=performance.now(),a=make('jet');durations.push(performance.now()-start);disposeObject(a.group);}return {durations,meanMs:durations.reduce((a,b)=>a+b,0)/batchSize};}
for(let trial=-warmupPairs;trial<trials;trial++){
 const pair={trial};
 for(const label of !!(trial%2)!==reverse?['candidate','baseline']:['baseline','candidate'])pair[label]=sample(label==='baseline'?baseline:candidate);
 if(trial>=0)samples.push(pair);
}
const distribution=a=>{const v=[...a].sort((a,b)=>a-b),q=p=>v[Math.ceil((v.length-1)*p)];return{min:v[0],p50:q(.5),p95:q(.95),p99:q(.99),max:v.at(-1)};};
const output={time:new Date().toISOString(),startingOrder:reverse?'candidate, baseline':'baseline, candidate',environment:{node:process.version,v8:process.versions.v8,platform:os.platform(),arch:os.arch(),cpus:os.cpus().length,cpu:os.cpus()[0].model,memoryBytes:os.totalmem()},checks,warmupPairs,trials,batchSize,samples,summary:{baselineMs:distribution(samples.map(s=>s.baseline.meanMs)),candidateMs:distribution(samples.map(s=>s.candidate.meanMs)),pairedReductionMs:distribution(samples.map(s=>s.baseline.meanMs-s.candidate.meanMs)),fasterPairs:samples.filter(s=>s.baseline.meanMs>s.candidate.meanMs).length},scope:'Complete Node Vela construction, with disposal outside individual timed regions. Browser-only Canvas decals absent; no renderer, GPU, browser startup, FPS or memory-size claim. Same-process alternating pairs; fresh process with reversed first order separately. Geometry/graph/material checks outside timing.'};
console.log(JSON.stringify(output,null,2));
