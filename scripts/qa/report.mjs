import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const cell=value=>String(value??'not measured').replace(/\|/g,'\\|').replace(/\n/g,' ');
const fixed=(value,digits=2)=>Number.isFinite(value)?value.toFixed(digits):'not measured';

export function writeAssessment(summary,out) {
  const browserFile=path.join(out,'browser/results.json');
  const browser=summary.browser&&fs.existsSync(browserFile)?JSON.parse(fs.readFileSync(browserFile,'utf8')):{};
  const failures=(browser.tests||[]).filter(t=>t.status==='failed');
  const lines=[
    '# Arcane Paws quality assessment', '',
    `Generated: ${summary.generatedAt}`, '',
    summary.assessment, '',
    '| Phase | Result |', '| --- | --- |',
    ...summary.phases.map(p=>`| ${cell(p.name)} | ${cell(p.status)} |`), '',
    `Node suites: ${(summary.node?.results||[]).filter(r=>r.ok).length}/${summary.node?.results?.length??0} passed; ${summary.node?.quarantinedNotRun?.length??0} quarantined, not run.`,
    `Browser checks: ${browser.summary?.passed??0} passed, ${browser.summary?.failed??'not measured'} failed.`, '',
    `Browser: ${cell(browser.environment?.chrome)}; CPU: ${cell(browser.environment?.cpu)}.`,
    `Bundle SHA-256: ${browser.bundleSha256??'not measured'}.`, '',
    '## Viewport performance', '',
    'Sequential headless measurements on this host; these are not physical phone measurements. No approved historical baseline is implied.', '',
    '| CSS viewport | Ready ms | 10 enemies p95 ms | 30 enemies + particles p95 ms | Heavy long tasks |',
    '| --- | --- | --- | --- | --- |',
  ];
  for(const v of browser.viewports||[]) {
    const normal=browser.performance?.find(p=>p.viewport===v.id&&p.enemies===10);
    const heavy=browser.performance?.find(p=>p.viewport===v.id&&p.enemies===30);
    const loading=browser.loading?.find(p=>p.viewport===v.id);
    lines.push(`| ${v.id} | ${fixed(loading?.readyMs,1)} | ${fixed(normal?.frameMs?.p95)} | ${fixed(heavy?.frameMs?.p95)} | ${cell(heavy?.longTasks?.count)} |`);
  }
  lines.push('', '## Retained memory', '',
    '| Scenario | Heap growth MiB | Node growth | Listener growth |', '| --- | --- | --- | --- |');
  for(const m of browser.memory||[])lines.push(`| ${cell(m.scenario||m.viewport+' repeated cycles')} | ${fixed(m.growth?.heapBytes/2**20,3)} | ${cell(m.growth?.nodes)} | ${cell(m.growth?.listeners)} |`);
  if(!browser.memory?.length)lines.push('| No memory measurements available | not measured | not measured | not measured |');
  lines.push('', '## Failures', '');
  if(failures.length)for(const t of failures)lines.push(`- ${cell(t.name)}: ${cell(t.error?.split('\n')[0])}${t.screenshot?` ([screenshot](browser/${t.screenshot}))`:''}`);
  else lines.push(browser.ok?'No browser assertions failed.':'Browser verification is incomplete; inspect phase logs.');
  lines.push('', '## Remaining review and risks', '',
    '- Physical iOS/Android, Safari/Firefox, notches, OS gestures, screen readers and longer thermal/memory soaks remain unverified.',
    '- Glass, gradients and canvas contrast require a composited visual audit. Opaque-background ratios cover only a subset of text.',
    '- Screenshots are evidence for review; there is no approved pixel-diff baseline.',
    '- Bounded post-GC scenarios passed only when recorded above. They cannot establish the absence of all leaks or whether a leak is newly introduced without a trusted comparison.',
    '- Existing quarantined suites and CI-platform execution still require follow-up.');
  const file=path.join(out,'ASSESSMENT.md');fs.writeFileSync(file,lines.join('\n')+'\n');return file;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href) {
  const out=path.resolve(process.argv[2]||'test-results/qa');
  console.log(writeAssessment(JSON.parse(fs.readFileSync(path.join(out,'summary.json'),'utf8')),out));
}
