// Exercise the orchestrator with real child processes and disposable fixture apps.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { arenaInputReady } from '../scripts/qa/config.mjs';
const runner=fileURLToPath(new URL('../scripts/qa/run.mjs',import.meta.url));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'arcane-qa-runner-test-'));
let count=0;
try {
  for (const zoom of [1, 0.86, 0.72]) {
    const ready = { enabled: true, queued: false, hit: 'gameCanvas', zoom,
      logical: { width: 308 / zoom, height: 348 / zoom }, display: { width: 308, height: 348 }, centerError: { x: 0, y: 0 } };
    assert.equal(arenaInputReady(ready), true);
    assert.equal(arenaInputReady({ ...ready, logical: { ...ready.logical, width: ready.logical.width + 10 } }), false);
    assert.equal(arenaInputReady({ ...ready, centerError: { x: 1, y: 0 } }), false);
    for (const mismatch of [{ enabled: false }, { queued: true }, { hit: 'tutorial-overlay' }, { zoom: 0 }]) {
      assert.equal(arenaInputReady({ ...ready, ...mismatch }), false);
    }
  }
  count++;console.log('PASS arena readiness respects zoom and rejects stale geometry, mapping, disabled input and overlays');
  for(const scenario of [
    {name:'green automation still requires manual review',node:true,build:true,browser:true,expected:true},
    {name:'red Node gate cannot be hidden by a green browser',node:false,build:true,browser:true,expected:false},
    {name:'browser unavailable cannot produce a green result',node:true,build:true,browser:false,expected:false},
    {name:'failed build blocks browser and ignores stale green results',node:true,build:false,browser:true,expected:false},
  ]) {
    const root=path.join(temp,String(count));
    fs.mkdirSync(path.join(root,'scripts/qa'),{recursive:true});
    fs.writeFileSync(path.join(root,'package.json'),JSON.stringify({scripts:{build:`node -e "process.exit(${scenario.build?0:1})"`}}));
    fs.writeFileSync(path.join(root,'scripts/run-tests.mjs'),`import fs from 'node:fs';const out=process.argv[process.argv.indexOf('--report')+1];fs.writeFileSync(out,JSON.stringify({ok:${scenario.node}}));process.exit(${scenario.node?0:1});`);
    fs.writeFileSync(path.join(root,'scripts/qa/browser.mjs'),`import fs from 'node:fs';const out=process.argv[process.argv.indexOf('--out')+1];fs.mkdirSync(out,{recursive:true});fs.writeFileSync(out+'/results.json',JSON.stringify({ok:${scenario.browser},summary:{passed:${scenario.browser?1:0},failed:${scenario.browser?0:1}}}));process.exit(${scenario.browser?0:1});`);
    fs.mkdirSync(path.join(root,'dist'));
    for(const file of ['dist/index.html','dist/arcane-paws-standalone.html','arcane-paws-standalone.html'])fs.writeFileSync(path.join(root,file),'fixture');
    // Deliberately plant old green evidence; build failure must not reuse it.
    fs.mkdirSync(path.join(root,'test-results/qa/browser'),{recursive:true});
    fs.writeFileSync(path.join(root,'test-results/qa/browser/results.json'),JSON.stringify({ok:true,summary:{passed:999,failed:0}}));
    const result=spawnSync(process.execPath,[runner],{cwd:root,encoding:'utf8',timeout:15000});
    assert.equal(result.error,undefined,result.stderr);
    assert.equal(result.status,scenario.expected?0:1,scenario.name+'\n'+result.stdout+result.stderr);
    const report=JSON.parse(fs.readFileSync(path.join(root,'test-results/qa/summary.json')));
    assert.equal(report.ok,scenario.expected,scenario.name);
    assert.equal(report.manualReviewRequired,true);
    assert.equal(report.phases.length,3);
    const assessment=fs.readFileSync(path.join(root,'test-results/qa/ASSESSMENT.md'),'utf8');
    assert.ok(assessment.includes(report.assessment));
    assert.ok(assessment.includes('Physical iOS/Android'));
    if(!scenario.build) {assert.equal(report.phases[2].status,'blocked');assert.equal(report.browser,undefined);}
    count++;console.log('PASS '+scenario.name);
  }
} finally {fs.rmSync(temp,{recursive:true,force:true});}
console.log(`QA Workflow Tests: ${count} Passed, 0 Failed`);
