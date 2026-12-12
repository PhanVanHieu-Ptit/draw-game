#!/usr/bin/env node
// Isolated feasibility experiment. This does not enable a worker in the shipped game.
import fs from 'node:fs';
import path from 'node:path';
import { Bench } from './perf-bench.mjs';

const args = process.argv.slice(2);
const i = args.indexOf('--out');
const out = i < 0 ? 'test-results/background-worker.json' : args[i + 1];
const bench = new Bench({});
const result = { rows: [], limitations: ['Isolated background workload, not a full-game worker integration.', 'HTML canvas and worker draw the same level at 30 Hz; worker includes bitmap transfer and main-thread blit.'] };
try {
  await bench.start(); result.meta = bench.meta;
  const base = await bench.serveRoot(process.cwd());
  for (const profile of ['desktop', 'mobile']) {
    const page = await bench.newPage(profile, { cpu: profile === 'mobile' ? 4 : 1 });
    try {
      await page.send('Page.navigate', { url: base + 'package.json' });
      // Navigation completes before resolving the module import against this origin.
      for (let n = 0; n < 100; n++) {
        if ((await page.eval('location.href')) === base + 'package.json') break;
        await new Promise(resolve => setTimeout(resolve, 50));
      }
      const support = await page.eval(`(async () => {
        const supported = typeof OffscreenCanvas === 'function' && typeof Worker === 'function';
        if(!supported) return {supported:false};
        const moduleUrl=location.origin+'/src/systems/BackgroundRenderer.js';
        const {BackgroundRenderer}=await import(moduleUrl);
        const source=\`import {BackgroundRenderer} from '\${moduleUrl}';
          let renderer,canvas,ctx;
          onmessage=({data:d})=>{try {
            if(d.init){canvas=new OffscreenCanvas(d.w,d.h);ctx=canvas.getContext('2d');
              if(!ctx) throw Error('No worker 2D context'); renderer=new BackgroundRenderer(); postMessage({ready:true});return;}
            const t=performance.now();renderer.update(1/30);renderer.render(ctx,canvas.width,canvas.height,1,d.time);
            const bitmap=canvas.transferToImageBitmap();postMessage({bitmap,ms:performance.now()-t},[bitmap]);
          }catch(error){postMessage({error:String(error)})}};\`;
        const blob=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
        const worker=new Worker(blob,{type:'module'});
        const w=${profile === 'desktop' ? 1440 : 390},h=${profile === 'desktop' ? 900 : 600};
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
        const ctx=canvas.getContext('2d');
        const output=document.createElement('canvas');output.width=w;output.height=h;document.body.replaceChildren(output);
        const destination=output.getContext('2d');
        const renderer=new BackgroundRenderer();
        let pending;
        worker.onmessage=({data})=>{if(pending){const resolve=pending;pending=null;resolve(data);}};
        const send=data=>new Promise(resolve=>{pending=resolve;worker.postMessage(data)});
        const ready=await Promise.race([send({init:true,w,h}),new Promise(resolve=>setTimeout(()=>resolve({error:'Worker startup timeout'}),5000))]);
        if(!ready.ready){worker.terminate();URL.revokeObjectURL(blob);return {supported:false,error:ready.error};}
        window.__backgroundExperiment={
          async run(mode,seconds=5){
            const samples=[],submission=[],jobs=[],intervals=[];
            let next=0,last=0;
            const start=performance.now();
            while(performance.now()-start<seconds*1000){
              const timestamp=await new Promise(requestAnimationFrame);
              if(timestamp+.5<next)continue;
              next=timestamp+1000/30-.5;
              const t=performance.now();
              if(mode==='worker'){
                const data=await send({time:timestamp/1000});if(data.error)throw Error(data.error);
                const issued=performance.now();destination.drawImage(data.bitmap,0,0);data.bitmap.close();
                submission.push(performance.now()-issued);jobs.push(data.ms);
              }else{
                renderer.update(1/30);renderer.render(ctx,w,h,1,timestamp/1000);destination.drawImage(canvas,0,0);
                submission.push(performance.now()-t);
              }
              const end=performance.now();samples.push(end-t);if(last)intervals.push(end-last);last=end;
            }
            const dist=values=>{values.sort((a,b)=>a-b);return{n:values.length,mean:values.reduce((a,b)=>a+b,0)/(values.length||1),p95:values[Math.ceil(values.length*.95)-1]||0,p99:values[Math.ceil(values.length*.99)-1]||0}};
            return {mode,frames:samples.length,fps:samples.length/((performance.now()-start)/1000),endToEndMs:dist(samples),mainSubmissionMs:dist(submission),workerJobMs:dist(jobs),frameMs:dist(intervals)};
          },cleanup(){worker.terminate();URL.revokeObjectURL(blob);}
        };
        return {supported:true,w,h};
      })()`);
      if (!support.supported) { result.rows.push({ profile, ...support }); continue; }
      for (const mode of ['main', 'worker']) {
        await page.eval(`__backgroundExperiment.run('${mode}', 1)`);
        const m0 = await bench.perfMetrics(page), c0 = await bench.cpuTimes(), t0 = performance.now();
        const sample = await page.eval(`__backgroundExperiment.run('${mode}', 5)`);
        const wall = (performance.now() - t0) / 1000;
        const m1 = await bench.perfMetrics(page), c1 = await bench.cpuTimes();
        const row = { profile, ...support, ...sample, mainThreadBusyPct: (m1.TaskDuration - m0.TaskDuration) / wall * 100,
          rendererCpuPct: (c1.renderer - c0.renderer) / wall * 100 };
        result.rows.push(row);
        console.log(`${profile} ${mode}: ${row.fps.toFixed(1)}fps main ${row.mainThreadBusyPct.toFixed(1)}% CPU ${row.rendererCpuPct.toFixed(1)}% end-to-end p95 ${row.endToEndMs.p95.toFixed(2)}ms`);
      }
      await page.eval('__backgroundExperiment.cleanup()');
    } finally { await page.close(); }
  }
} finally {
  await bench.stop();fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,JSON.stringify(result,null,2)+'\n');
}
