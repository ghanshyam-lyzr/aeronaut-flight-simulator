async (page) => {
 const p=await page.context().newPage();
 try {
  await p.setViewportSize({width:1600,height:900});
  await p.route('**/vela-construction-benchmark',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Vela construction benchmark</title>'}));
  await p.goto('http://localhost:5173/vela-construction-benchmark');
  return await p.evaluate(async()=>{
   const {createAircraft:baseline}=await import('/src/.vela-construction-baseline.js');
   const {createAircraft:candidate}=await import('/src/aircraft.js');
   const {disposeObject}=await import('/src/helicopter.js');
   const checks=[];
   function graph(root) {
    const geometries=[], materials=[], nodes=[];
    const id=(list,value)=>{let i=list.indexOf(value);if(i<0){i=list.length;list.push(value);}return i;};
    root.traverse(o=>nodes.push({type:o.type,name:o.name,position:o.position.toArray(),quaternion:o.quaternion.toArray(),scale:o.scale.toArray(),visible:o.visible,castShadow:o.castShadow,receiveShadow:o.receiveShadow,renderOrder:o.renderOrder,geometry:o.geometry?id(geometries,o.geometry):null,material:o.material?(Array.isArray(o.material)?o.material:[o.material]).map(m=>id(materials,m)):null}));
    const ids=new Map();
    const canonical=value=>{
     if(typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(value)){if(!ids.has(value))ids.set(value,ids.size);return `resource-${ids.get(value)}`;}
     if(Array.isArray(value))return value.map(canonical);
     if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,canonical(v)]));
     return value;
    };
    return{nodes,geometries,materials:canonical(materials.map(m=>m.toJSON()))};
   }
   function compare(a,b,label){
    const x=graph(a.group),y=graph(b.group);
    if(JSON.stringify(x.nodes)!==JSON.stringify(y.nodes))throw Error(label+': graph/transforms differ');
    if(JSON.stringify(x.materials)!==JSON.stringify(y.materials))throw Error(label+': materials/textures differ');
    let bytes=0;
    const equal=(u,v)=>{if(u.constructor!==v.constructor||u.byteLength!==v.byteLength)throw Error('array type/length differs');const l=new Uint8Array(u.buffer,u.byteOffset,u.byteLength),r=new Uint8Array(v.buffer,v.byteOffset,v.byteLength);if(!l.every((n,i)=>n===r[i]))throw Error(label+': geometry bytes differ');bytes+=l.length;};
    if(x.geometries.length!==y.geometries.length)throw Error('geometry count differs');
    x.geometries.forEach((g,i)=>{const h=y.geometries[i];if(JSON.stringify(Object.keys(g.attributes))!==JSON.stringify(Object.keys(h.attributes)))throw Error('attribute names differ');for(const key of Object.keys(g.attributes)){const u=g.attributes[key],v=h.attributes[key];if(u.itemSize!==v.itemSize||u.normalized!==v.normalized)throw Error('attribute metadata differs');equal(u.array,v.array);}if(!!g.index!==!!h.index)throw Error('index presence differs');if(g.index)equal(g.index.array,h.index.array);if(JSON.stringify([g.groups,g.drawRange,g.boundingBox,g.boundingSphere])!==JSON.stringify([h.groups,h.drawRange,h.boundingBox,h.boundingSphere]))throw Error('geometry metadata differs');});
    checks.push({label,nodes:x.nodes.length,geometries:x.geometries.length,materials:x.materials.length,equalGeometryBytes:bytes});
   }
   const a=baseline('jet'),b=candidate('jet');
   try {
    compare(a,b,'factory construction');
    for(const preset of ['alpine-rescue','glacier','midnight','factory']){a.paint.apply(preset);b.paint.apply(preset);compare(a,b,'paint '+preset);}
    const s={gearDown:false,flaps:0,bank:0,pitch:0,heading:0,speed:100,flightTime:10,spool:.72,bodyRates:{roll:.1,pitch:-.03,yaw:.02}};
    for(let frame=0;frame<240;frame++){
     if(frame===20){s.gearDown=true;s.flaps=2;}
     if(frame===140){s.gearDown=false;s.flaps=0;}
     s.flightTime+=1/60;s.time=s.flightTime;
     a.update(1/60,.72,s);b.update(1/60,.72,s);
     if([0,20,100,140,239].includes(frame))compare(a,b,'animated frame '+frame);
    }
   }finally{disposeObject(a.group);disposeObject(b.group);}
   const warmupPairs=5,trials=25,batchSize=5,samples=[];
   function sample(make){let total=0;const durations=[];for(let n=0;n<batchSize;n++){const start=performance.now(),aircraft=make('jet');const ms=performance.now()-start;durations.push(ms);total+=ms;disposeObject(aircraft.group);}return{totalMs:total,meanMs:total/batchSize,durations};}
   for(let trial=-warmupPairs;trial<trials;trial++){const pair={trial};for(const label of trial%2?['candidate','baseline']:['baseline','candidate'])pair[label]=sample(label==='baseline'?baseline:candidate);if(trial>=0)samples.push(pair);}
   const distribution=values=>{const v=[...values].sort((a,b)=>a-b),q=p=>v[Math.ceil((v.length-1)*p)];return{min:v[0],p50:q(.5),p95:q(.95),p99:q(.99),max:v.at(-1)};};
   return{userAgent:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,warmupPairs,trials,batchSize,checks,samples,summary:{baselineMs:distribution(samples.map(s=>s.baseline.meanMs)),candidateMs:distribution(samples.map(s=>s.candidate.meanMs)),pairedReductionMs:distribution(samples.map(s=>s.baseline.meanMs-s.candidate.meanMs)),fasterPairs:samples.filter(s=>s.baseline.meanMs>s.candidate.meanMs).length},scope:'Actual complete Vela J8 createAircraft construction with browser canvas decals; warm imports/code, no CPU throttling. Alternating pairs, disposal outside timed regions. No scene/world, WebGL, GPU, complete startup, animation-frame, FPS or measured memory-size claim. Geometry buffers byte-identical; graph, sharing, material/texture data and selected animated outputs equal.'};
  });
 }finally{await p.close();}
}
