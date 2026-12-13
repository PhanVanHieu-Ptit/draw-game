// Independent, deterministic synthetic fixtures; coordinates are logical pixels.
const p = pairs => pairs.map(([x,y]) => ({x,y}));
export const shapes = {
 horizontal:p([[0,50],[100,50]]), vertical:p([[50,0],[50,100]]),
 caret:p([[0,100],[50,0],[100,100]]), v_shape:p([[0,0],[50,100],[100,0]]),
 lightning:p([[55,0],[20,40],[75,40],[40,100]]),
 heart:p([[50,25],[32,8],[15,5],[0,25],[6,55],[25,80],[50,100],[75,80],[94,55],[100,25],[85,5],[68,8],[50,25]]),
 circle:Array.from({length:65},(_,i)=>({x:50+48*Math.cos(i*Math.PI/32+.17),y:50+48*Math.sin(i*Math.PI/32+.17)})),
 spiral:Array.from({length:81},(_,i)=>{const t=i/80,a=t*3.1*Math.PI,r=48*(1-.75*t);return {x:50+r*Math.cos(a),y:50+r*Math.sin(a)}})
};
export function interpolate(points, steps) {
 const out=[];
 for(let i=1;i<points.length;i++) for(let j=0;j<steps;j++){const t=j/steps;out.push({x:points[i-1].x*(1-t)+points[i].x*t,y:points[i-1].y*(1-t)+points[i].y*t});}
 return [...out, {...points.at(-1)}];
}
export const fixtures=[];
for(const [gesture,shape] of Object.entries(shapes)) for(const scale of [.35,1,4]) for(const steps of [1,5,20]) for(const reverse of [false,true]) for(const noise of [0,.35]) {
 let points=interpolate(reverse?[...shape].reverse():shape,steps).map((p,i)=>({x:250+scale*(p.x+noise*Math.sin(i*1.71)),y:200+scale*(p.y+noise*Math.cos(i*2.31)),timestamp:i*(steps===1?40:4)}));
 fixtures.push({id:`${gesture}/${scale}/${steps}/${reverse}/${noise}`,gesture,points});
}
export const negatives = [
 {id:'diagonal',gesture:null,points:p([[0,0],[100,100]])},
 {id:'half-circle',gesture:null,points:shapes.circle.slice(0,33)},
 {id:'backtrack',gesture:null,points:p([[0,0],[100,0],[0,0],[100,0]])},
 {id:'incomplete-angle',gesture:null,points:p([[0,100],[50,0]])},
 {id:'tap',gesture:null,points:p([[30,30],[31,31]])},
 {id:'square',gesture:null,points:p([[0,0],[100,0],[100,100],[0,100],[0,0]])}
];

// Independent analytic curves and adversarial shapes. These are not recognizer templates.
const curve = (fn, count = 121) => Array.from({ length: count }, (_, i) => fn(i / (count - 1)));
const round = (turns = 1, phase = .37) => curve(t => ({ x: 50 + 48 * Math.cos(phase + t * turns * 2 * Math.PI), y: 50 + 48 * Math.sin(phase + t * turns * 2 * Math.PI) }));
const heartCurve = phase => curve(t => {
 const a = phase + t * Math.PI * 2;
 return { x: 50 + 48 * Math.sin(a) ** 3, y: 48 - 3 * (13 * Math.cos(a) - 5 * Math.cos(2*a) - 2 * Math.cos(3*a) - Math.cos(4*a)) };
});
const varied = [
 ...[0, .65, 2.2, 4.4].map(phase => ({ id: `analytic-heart/${phase}`, gesture: 'heart', points: heartCurve(phase) })),
 ...[.4, .8, 1.5, 2.5].map(ratio => ({ id: `ellipse/${ratio}`, gesture: 'circle', points: round().map(p => ({ x: p.x * ratio, y: p.y })) })),
 ...[.35, .9, 1.9, 2.7].flatMap(phase => [1.25, 1.5, 1.85].flatMap(turns => [false, true].map(outward => ({
   id: `analytic-spiral/${phase}/${turns}/${outward}`, gesture: 'spiral', points: curve(t => {
    const a = phase + t * turns * Math.PI * 2, r = 48 * (outward ? .16 + .84*t : 1 - .75*t);
    return { x: 50 + r * Math.cos(a), y: 50 + r * Math.sin(a) };
   })
 })))),
 ...['caret', 'v_shape'].flatMap(gesture => [.55, 1.6].map(ratio => ({id: `angle-aspect/${gesture}/${ratio}`, gesture, points: interpolate(shapes[gesture], 24).map(p => ({x:p.x*ratio,y:p.y}))}))),
 { id:'freehand-horizontal',gesture:'horizontal',points:curve(t=>({x:100*t,y:50+1.2*Math.sin(t*15)})) },
 { id:'freehand-vertical',gesture:'vertical',points:curve(t=>({x:50+1.2*Math.sin(t*15),y:100*t})) }
];
export const challengingFixtures = varied.flatMap(f => [false, true].flatMap(reverse => [0, 1].map(noise => ({
 ...f, id: `${f.id}/${reverse}/${noise}`,
 points: (reverse ? [...f.points].reverse() : f.points).map((p,i,a) => ({
  x: 37 + p.x + noise * .8 * Math.sin(i * 1.31), y: 61 + p.y + noise * .8 * Math.cos(i * 1.79), timestamp: i * (i % 3 ? 2 : 17)
 }))
}))));
const invalidShapes = [
 ['jitter',curve(t=>({x:50+2*Math.sin(t*160),y:50+2*Math.cos(t*183)}),501)],
 ['double-circle',round(2)],
 ['thirty-circles-alias',curve(t=>({x:50+48*Math.cos(t*60*Math.PI),y:50+48*Math.sin(t*60*Math.PI)}),3001)],
 ['thirty-two-circles-alias',curve(t=>({x:50+48*Math.cos(t*64*Math.PI),y:50+48*Math.sin(t*64*Math.PI)}),3201)],
 ['repeated-retraced-line',Array.from({length:51},(_,i)=>({x:i%2?100:0,y:50}))],
 ['circle-and-a-half',round(1.5)],
 ['almost-circle-not-spiral',round(1.25)],
 ['quarter-circle',round().slice(0,31)],
 ['rounded-u',curve(t=>({x:50-48*Math.cos(t*Math.PI),y:5+90*Math.sin(t*Math.PI)}))],
 ['rounded-arch',curve(t=>({x:50-48*Math.cos(t*Math.PI),y:95-90*Math.sin(t*Math.PI)}))],
 ['diamond',p([[50,0],[100,50],[50,100],[0,50],[50,0]])],
 ['triangle',p([[50,0],[100,100],[0,100],[50,0]])],
 ['figure-eight',curve(t=>({x:50+48*Math.sin(t*Math.PI*2),y:50+48*Math.sin(t*Math.PI*4)}))],
 ['sine-wave',curve(t=>({x:100*t,y:50+35*Math.sin(t*Math.PI*4)}))],
 ['right-chevron',p([[0,0],[100,50],[0,100]])],
 ['left-chevron',p([[100,0],[0,50],[100,100]])],
 ['l-shape',p([[0,0],[0,100],[100,100]])],
 ['looped-line',p([[0,0],[100,0],[30,0],[110,0]])],
 ['too-many-zigzags',p([[0,0],[80,20],[0,40],[80,60],[0,80],[80,100],[0,120]])],
 ['shallow-bump',curve(t=>({x:t*100,y:50+15*Math.sin(t*Math.PI)}))],
 ['open-heart',heartCurve(0).slice(0,75)]
];
export const challengingNegatives = invalidShapes.flatMap(([id,points]) => [.4,1,3].flatMap(scale => [false,true].map(reverse => ({
 id:`reject/${id}/${scale}/${reverse}`,gesture:null,
 points:(reverse?[...points].reverse():points).map((p,i)=>({x:211+p.x*scale,y:99+p.y*scale,timestamp:i*3}))
}))));
export const evaluationFixtures = [...fixtures, ...challengingFixtures, ...negatives, ...challengingNegatives];
