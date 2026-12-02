#!/usr/bin/env node
// One command for local use and CI. Runs all phases even when an earlier gate fails.
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeAssessment } from './report.mjs';
const args=process.argv.slice(2);
const option=(name,fallback)=>{const i=args.indexOf(`--${name}`);return i<0?fallback:args[i+1];};
const out=path.resolve(option('out','test-results/qa'));
fs.mkdirSync(out,{recursive:true});
const report={generatedAt:new Date().toISOString(),phases:[],manualReviewRequired:true};
async function run(name,cmd,argv,timeoutMs) {
  const log=path.join(out,`${name}.log`),fd=fs.openSync(log,'w'),start=Date.now();
  console.log(`Running ${name}; log: ${log}`);
  const result=await new Promise(resolve=>{
    const child=spawn(cmd,argv,{stdio:['ignore',fd,fd],env:process.env,detached:process.platform!=='win32'});let timedOut=false;
    const timer=setTimeout(()=>{
      timedOut=true;
      try { if(process.platform==='win32')child.kill('SIGTERM');else process.kill(-child.pid,'SIGTERM'); } catch { /* already exited */ }
    },timeoutMs);
    child.on('error',error=>{clearTimeout(timer);resolve({status:'blocked',error:error.message});});
    child.on('exit',(code,signal)=>{clearTimeout(timer);resolve({status:code===0&&!timedOut?'passed':'failed',code,signal,timedOut});});
  });
  fs.closeSync(fd);const phase={name,...result,durationMs:Date.now()-start,log:path.relative(out,log)};
  report.phases.push(phase);console.log(`${name}: ${phase.status}`);return phase;
}
const npm=process.platform==='win32'?'npm.cmd':'npm';
await run('node',process.execPath,['scripts/run-tests.mjs','--report',path.join(out,'node.json')],10*60*1000);
const build=await run('build',npm,['run','build'],2*60*1000);
if(build.status==='passed') {
  const browserArgs=['scripts/qa/browser.mjs','--out',path.join(out,'browser'),'--seconds',option('seconds','5'),'--cycles',option('cycles','12')];
  browserArgs.push('--soak',option('soak','60'));
  if(option('baseline',null))browserArgs.push('--baseline',option('baseline',null));
  await run('browser',process.execPath,browserArgs,20*60*1000);
  report.artifacts=['dist/index.html','dist/arcane-paws-standalone.html','arcane-paws-standalone.html'].map(file=>({file,bytes:fs.statSync(file).size,sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')}));
} else report.phases.push({name:'browser',status:'blocked',error:'Production build failed; stale bundles are never tested as current.'});
const nodePath=path.join(out,'node.json'),browserPath=path.join(out,'browser/results.json');
if(fs.existsSync(nodePath))report.node=JSON.parse(fs.readFileSync(nodePath,'utf8'));
if(build.status==='passed'&&fs.existsSync(browserPath)) {
  const browser=JSON.parse(fs.readFileSync(browserPath,'utf8'));
  report.browser={ok:browser.ok,...browser.summary,environment:browser.environment};
}
report.ok=report.phases.every(p=>p.status==='passed')&&report.node?.ok===true&&report.browser?.ok===true;
report.assessment=report.ok?'Automated gates passed; manual device, contrast and visual review remain required.':'Not release-ready: one or more automated gates failed or could not run.';
fs.writeFileSync(path.join(out,'summary.json'),JSON.stringify(report,null,2)+'\n');
writeAssessment(report,out);
console.log(report.assessment);process.exitCode=report.ok?0:1;
