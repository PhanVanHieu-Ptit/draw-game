import assert from 'node:assert/strict';
import { GestureEngine, getMissHint, resample, sampleStroke, smoothStroke, normalizePlayArea, distance } from '../src/GestureEngine.js';
import { InputHandler } from '../src/systems/InputHandler.js';
import { evaluationFixtures, shapes, interpolate } from './fixtures/gestures.js';
const engine=new GestureEngine();
for(const f of evaluationFixtures) {
 const original=JSON.stringify(f.points), r=engine.recognize(f.points);
 assert.equal(r.gesture,f.gesture,f.id);
 assert.ok(r.confidence>=0 && r.confidence<=1);
 assert.equal(JSON.stringify(f.points),original,'input mutation');
 if(!f.gesture) assert.ok(r.reason);
}
for(const pointCount of [8,16,64]) for(const boxSize of [50,200]) {
 const e=new GestureEngine({pointCount,boxSize});
 for(const gesture of ['horizontal','vertical','caret','v_shape']) assert.equal(e.recognize(shapes[gesture]).gesture,gesture);
}
assert.equal(engine.recognize([{x:NaN,y:0},{x:1,y:2}]).reason,'invalid_input');
assert.equal(engine.recognize([{x:Infinity,y:0},{x:1,y:2}]).reason,'invalid_input');
assert.equal(engine.recognize(Array(9000).fill({x:0,y:0})).reason,'too_complex');
assert.throws(()=>new GestureEngine({pointCount:1}),RangeError);
assert.equal(new GestureEngine({thresholds:{horizontal:1.01}}).recognize(shapes.horizontal).reason,'low_score');
const ambiguous=new GestureEngine();
ambiguous.addTemplate('other-horizontal',shapes.horizontal);
assert.equal(ambiguous.recognize(shapes.horizontal).reason,'ambiguous');
assert.equal(new GestureEngine({minMargin:1}).recognize(shapes.heart).reason,'ambiguous');
assert.equal(engine.recognize([{x:-1e308,y:0},{x:1e308,y:0}]).reason,'invalid_input');
assert.ok(getMissHint('ambiguous','circle',.8));
let analyses=0;const analyze=engine._analyze.bind(engine);engine._analyze=(...args)=>{analyses++;return analyze(...args)};
assert.equal(engine.scoreFor(shapes.heart,'heart').passed,true);assert.equal(analyses,1);
// Real input architecture, mocked DOM: all pointer types, ownership, cancellation, coalescing.
globalThis.window={innerWidth:800,innerHeight:600};
for(const pointerType of ['mouse','touch','pen']) {
 const listeners={}, calls=[];
 const canvas={addEventListener:(name,fn)=>listeners[name]=fn,getBoundingClientRect:()=>({left:10,top:20,width:400,height:300}),setPointerCapture(){},hasPointerCapture:()=>false};
 const handler=new InputHandler(canvas,new GestureEngine(),null,(r)=>calls.push(r),null,()=>({width:800,height:600}));
 handler.setEnabled(true);
 const event=(x,y,extra={})=>({pointerId:1,pointerType,clientX:x,clientY:y,timeStamp:10,button:0,...extra});
 listeners.pointerdown(event(30,60));
 listeners.pointerdown(event(90,90,{pointerId:2}));
 listeners.pointermove(event(60,60,{pointerId:2}));
 assert.equal(handler.currentPoints.length,1);
 listeners.pointermove(event(90,60,{getCoalescedEvents:()=>[event(60,60)]}));
 assert.equal(handler.currentPoints.length,3);
 listeners.pointerup(event(130,60,{type:'pointerup'}));
 assert.equal(calls[0].gesture,'horizontal');assert.equal(handler.lastStroke.at(-1).x,240);
 assert.equal(handler.replayLastStroke(),true);
 listeners.pointerdown(event(30,60));listeners.pointercancel(event(80,60,{type:'pointercancel'}));
 assert.equal(calls.length,1);
 listeners.pointerdown(event(30,60));listeners.lostpointercapture(event(80,60,{type:'lostpointercapture'}));
 assert.equal(calls.length,1);
}
console.log('Gesture fixtures, configuration, diagnostics and mouse/touch/stylus regressions passed.');

// Sampling must bound geometric error without erasing traversal reversals or corners.
for (const name of ['horizontal', 'caret', 'v_shape', 'lightning', 'circle', 'heart', 'spiral']) {
 const dense = interpolate(shapes[name], 50), frozen = JSON.stringify(dense);
 const sampled = sampleStroke(dense, .2);
 assert.deepEqual(sampled[0], dense[0]); assert.deepEqual(sampled.at(-1), dense.at(-1));
 assert.ok(sampled.length < dense.length / 2, `${name}: dense sampling reduced`);
 const error = p => Math.min(...sampled.slice(1).map((b,i) => {
  const a=sampled[i],dx=b.x-a.x,dy=b.y-a.y,len=dx*dx+dy*dy;
  const t=len?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len)):0;
  return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy);
 }));
 assert.ok(dense.every(p => error(p) <= .200001), `${name}: bounded sampling deviation`);
 assert.equal(JSON.stringify(dense),frozen);
}
const retraced = [{x:0,y:0},{x:100,y:0},{x:20,y:0},{x:110,y:0}];
assert.deepEqual(sampleStroke(retraced, .2),retraced,'preserve collinear reversals');
const duplicates=[{x:0,y:0},{x:0,y:0},{x:50,y:0},{x:100,y:0},{x:100,y:0}];
assert.deepEqual(resample(duplicates,5),[0,25,50,75,100].map(x=>({x,y:0})));
assert.equal(resample([{x:1,y:2}],32).length,32);
assert.throws(()=>resample(shapes.horizontal,1),RangeError);
const smoothed=smoothStroke(shapes.caret,.3);
assert.deepEqual(smoothed,shapes.caret,'smoothing leaves sharp corner intact');
const noisy=resample(interpolate(shapes.circle,4),32), filtered=smoothStroke(noisy,.3);
assert.ok(filtered.every((p,i)=>distance(p,noisy[i])<=.300001));
assert.deepEqual(filtered[0],noisy[0]);assert.deepEqual(filtered.at(-1),noisy.at(-1));
for (const size of [240,320,600,1440,2160]) {
 const viewport={width:size*1.6,height:size};
 for (const [gesture,points] of Object.entries(shapes)) {
  const scaled=points.map(p=>({...p,x:p.x*size/600,y:p.y*size/600}));
  assert.equal(engine.recognize(scaled,viewport).gesture,gesture,`${gesture}: play-area normalized at ${size}`);
 }
 const short=[{x:0,y:0},{x:11*size/600,y:0}];
 assert.equal(engine.recognize(short,viewport).reason,'too_short');
}
assert.equal(engine.recognize(shapes.horizontal,{width:0,height:600}).reason,'invalid_input');
assert.equal(normalizePlayArea(shapes.horizontal,{width:600,height:900})[1].x,100);
assert.equal(new GestureEngine({smoothing:0,samplingTolerance:0}).recognize(shapes.lightning).gesture,'lightning');
for (const options of [{smoothing:.5},{samplingTolerance:-1},{minSpan:NaN},{minScore:NaN},{thresholds:{heart:Infinity}},{maxInputPoints:0}]) assert.throws(()=>new GestureEngine(options),RangeError);
for (const reason of ['not_straight','rounded','backtrack','no_cleft','not_round','radial_change','no_spiral']) assert.ok(getMissHint(reason),'Vietnamese rejection hint');
for (const [target,points] of Object.entries(shapes)) {
 const result=engine.recognize(points);
 const count=analyses;const score=engine.scoreResult(result,target);
 assert.equal(analyses,count,'practice reuses classification');
 assert.deepEqual(score,engine.scoreFor(points,target));
}
console.log(`${evaluationFixtures.length} accuracy/rejection fixtures plus bounded sampling, smoothing, viewport and practice reuse checks passed.`);

for (const level of ['easy','normal','strict']) {
 const e = new GestureEngine();e.setSensitivity(level);
 for (const f of evaluationFixtures.filter(f=>!f.gesture)) assert.equal(e.recognize(f.points).gesture,null,`${level}/${f.id}`);
}
console.log('All negative fixtures remain rejected at every sensitivity level.');
