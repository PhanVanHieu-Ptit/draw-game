#!/usr/bin/env node
// The SAME harness instruments both bundles. No production telemetry is installed.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Bench, gestureTemplates, buildStroke, drawStroke } from '../perf-bench.mjs';
import { distribution, frameStats, compareRows } from './metrics.mjs';

const args = process.argv.slice(2);
const opt = (key, fallback) => { const i = args.indexOf(`--${key}`); return i < 0 ? fallback : args[i + 1]; };
const seconds = Number(opt('seconds', 10)), trials = Number(opt('trials', 3));
const profiles = opt('profiles', 'desktop,tablet,mobile').split(',');
const out = path.resolve(opt('out', 'test-results/post-optimization'));
if (!Number.isFinite(seconds) || seconds < 2 || !Number.isInteger(trials) || trials < 1 ||
    profiles.some(p => !['desktop', 'tablet', 'mobile'].includes(p)) || new Set(profiles).size !== profiles.length) {
  throw new Error('Use --seconds >= 2, integer --trials >= 1, unique --profiles desktop,tablet,mobile');
}
// Never reuse stale successful evidence by accident.
if (fs.existsSync(path.join(out, 'results.json'))) throw new Error('Choose a new --out directory; results.json already exists');
fs.mkdirSync(out, { recursive: true });
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report = {
  schemaVersion: 1, generatedAt: new Date().toISOString(),
  configuration: { seconds, warmupSeconds: 2, trials, profiles, cpuThrottle: 1, frameRate: 60, quality: 'high', seed: 94721,
    cache: 'disabled; fresh tab per trial, shared disposable browser process', fonts: 'stubbed system fallback',
    scenarios: '10 stationary enemies; 30 stationary enemies + 14 bursts/s × 28 particles; spawning/damage/recording disabled',
    frameDefinition: 'Intervals between actual Game.render starts; excludes initial unpaired render',
    latencyDefinition: 'Oldest primary pointer event timestamp → InputHandler.render with active ink; excludes compositor/display scanout',
    recognitionDefinition: 'recognize call → resolved worker/fallback result, includes queue/transfer; 8 strokes per row',
    comparison: 'Median of per-trial values, min/max retained; >10% deterioration is a candidate requiring trace/retest, not proof',
  },
  harnessSha256: hash(new URL('./post-optimization.mjs', import.meta.url)),
  sharedHarnessSha256: hash(new URL('../perf-bench.mjs', import.meta.url)),
  statisticsSha256: hash(new URL('./metrics.mjs', import.meta.url)),
  rows: [], failures: [], artifacts: [],
  physicalInputToVisualMs: null,
  ux: { status: 'not-measured', participants: 0, reason: 'Requires observed human sessions; use docs/qa/UX-SESSION.csv' },
  limitations: ['Headless host GPU; mobile/tablet are viewport/touch emulation, not physical hardware.',
    'Input-to-ink is a software proxy. Physical input-to-visual requires high-speed camera or device instrumentation.',
    'JS heap excludes native, decoded audio, canvas and GPU allocations; no leak claim from endpoint heap.',
    'GPU process CPU is CPU time consumed by the GPU process, not hardware GPU utilization (unavailable).',
    'Local loading with cache disabled is not cold OS/disk cache or real production-network loading.',
    'Short trials are exploratory; run >=60s for release and review thermal state, traces and variability.',
    'Recognition uses deterministic templates, not human gesture accuracy.'],
};
const bench = new Bench({});
const save = () => fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(report, null, 2) + '\n');
const f = n => Number.isFinite(n) ? n.toFixed(2) : 'Chưa đo';
function writeReport() {
  report.comparisons = compareRows(report.rows, trials);
  report.ok = report.failures.length === 0 && report.rows.length === profiles.length * 2 * trials * report.artifacts.length;
  const lines = ['# Kiểm thử sau tối ưu Arcane Paws', '', `Thời điểm UTC: ${report.generatedAt}`, '',
    `Trạng thái thực thi: ${report.ok ? 'Đủ mẫu tự động đã yêu cầu' : 'THẤT BẠI / thiếu mẫu; xem failures trong JSON'}. Đây không phải phê duyệt phát hành.`, '',
    `Browser: ${report.environment?.chrome ?? 'Chưa đo'}; CPU: ${report.environment?.cpu ?? 'Chưa đo'}.`, '',
    'Giá trị trong bảng là median của các lần chạy thực tế; dữ liệu thiếu ghi “Chưa đo”. Không có baseline thì không kết luận cải thiện.', '',
    '| Kịch bản | Chỉ số | Trước | Sau | Thay đổi % | Đánh giá |', '| --- | --- | --- | --- | --- | --- |'];
  for (const r of report.comparisons) lines.push(`| ${r.scenario} | ${r.label} (${r.unit}) | ${f(r.before)} | ${f(r.after)} | ${f(r.changePct)} | ${r.status} |`);
  lines.push('', '## Regression cần điều tra', '');
  const candidates = report.comparisons.filter(r => r.status === 'regression-candidate');
  lines.push(...(candidates.length ? candidates.map(r => `- ${r.scenario} / ${r.label}: ${f(r.changePct)}%; kiểm tra range trong JSON, trace và chạy lại.`) :
    ['Không có candidate trong các cặp đủ dữ liệu; không suy ra toàn bộ game không có regression.']));
  lines.push('', '## Lỗi thực thi', '', ...(report.failures.length ? report.failures.map(r => `- ${r.context}: ${r.error.split('\n')[0]}`) : ['Không có lỗi trong các bài đã chạy.']),
    '', '## Chưa đo và giới hạn', '', ...report.limitations.map(s => `- ${s}`),
    '- UX người thật, tỷ lệ hoàn thành tutorial, số nét sai, nhận biết mục tiêu, phép hỗ trợ và độ rõ HUD/phản hồi: chưa đo, 0 người tham gia.',
    '', '## Bước tiếp theo', '',
    '1. Chạy lại candidate ≥60 giây × 3 lần, xem Performance trace trước khi quy kết regression.',
    '2. Kiểm tra thiết bị iOS/Android, tablet và stylus thật; đo scanout bằng camera ≥240fps.',
    '3. Chạy QA gameplay/responsive và soak 15–30 phút; thực hiện phiên UX theo POST-OPTIMIZATION.md.',
    '4. Chỉ chọn tối ưu CPU, GPU, gesture hoặc tải tài nguyên tiếp theo khi trace xác định nút thắt.');
  fs.writeFileSync(path.join(out, 'BENCHMARK.md'), lines.join('\n') + '\n');
  save();
}

// Independent from the historical harness' rAF sampler and generic pointer recorder.
const probeSource = `(() => {
  const g=__ARCANE_GAME__, p=window.__post={on:false,last:null,frames:[],events:[],ink:[],recognition:[],results:[]};
  const render=g.render;
  g.render=function(...args){const now=performance.now();if(p.on){if(p.last!==null)p.frames.push(now-p.last);p.last=now;}return render.apply(this,args);};
  for(const type of ['pointerdown','pointermove'])g.canvas.addEventListener(type,e=>{
    if(g.inputHandler.isDrawing&&e.isPrimary)p.events.push(e.timeStamp);
  });
  const ink=g.inputHandler.render;
  g.inputHandler.render=function(...args){const active=this.isDrawing&&this.currentPoints.length>0;const r=ink.apply(this,args);
    if(active&&p.events.length)p.ink.push(performance.now()-p.events[0]);p.events.length=0;return r;};
  const recognizer=g.inputHandler.recognition||g.gestureEngine, recognize=recognizer.recognize;
  recognizer.recognize=function(...args){const t=performance.now();const done=r=>{p.recognition.push(performance.now()-t);return r;};
    const r=recognize.apply(this,args);return r?.then?r.then(done):done(r);};
  const recognized=g.onGestureRecognized;
  g.onGestureRecognized=function(r,...args){p.results.push(r.gesture);return recognized.call(this,r,...args);};
  const begin=__bench.begin;__bench.begin=()=>{p.frames=[];p.last=null;p.on=true;begin();};
  const end=__bench.end;__bench.end=()=>{p.on=false;return end();};
})()`;

try {
  const targets = [{ variant: 'after', root: path.resolve(opt('root', 'dist')), revision: opt('after-revision', 'working-tree') }];
  if (opt('baseline-root', null)) targets.unshift({ variant: 'before', root: path.resolve(opt('baseline-root', null)), revision: opt('before-revision', 'unspecified') });
  for (const target of targets) report.artifacts.push({ variant: target.variant, revision: target.revision, root: target.root,
    bytes: fs.statSync(path.join(target.root, 'index.html')).size, sha256: hash(path.join(target.root, 'index.html')) });
  await bench.start(); report.environment = bench.meta;
  for (const target of targets) target.url = await bench.serveRoot(target.root);
  const templates = await gestureTemplates();
  for (const profile of profiles) for (const enemies of [10, 30]) for (let trial = 1; trial <= trials; trial++) {
    for (const target of trial % 2 ? targets : targets.toReversed()) {
      const context = `${target.variant}/${profile}/${enemies}/trial-${trial}`;
      let page, row;
      try {
        page = await bench.newPage(profile);
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Math.random=(()=>{let s=94721;return()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296)})();` });
        await bench.load(page, target.url);
        await page.eval('new Promise((resolve,reject)=>{const end=performance.now()+5000;function poll(){if(__perf.firstFrameAt>0)resolve();else if(performance.now()>end)reject(Error("First-frame marker missing"));else requestAnimationFrame(poll);}poll();})');
        const loading = await page.eval('({readyMs:__perf.gameReadyAt,firstFrameMs:__perf.firstFrameAt})');
        await page.eval(`(async()=>{const g=__ARCANE_GAME__;g.settings.set('highlight',false);g.settings.set('frameRate',60);__bench.play();__bench.setTier('high');__bench.park(${enemies});if(${enemies}===30)__bench.particles(14,28);await g.inputHandler.recognition?.ready;})()`);
        await page.eval(probeSource);
        const sample = await bench.sample(page, seconds, { warmup: 2 });
        const memory = await bench.perfMetrics(page);
        const rawFrames = await page.eval('__post.frames');
        if (rawFrames.length < seconds * 10) throw new Error('Insufficient actual rendered frames');
        row = { variant: target.variant, profile, viewport: page.profile, enemies, trial,
          ...loading, ...frameStats(rawFrames), inputToInkMs: distribution([]), recognitionMs: distribution([]),
          heapMiB: Number.isFinite(memory.JSHeapUsedSize) ? memory.JSHeapUsedSize / 2 ** 20 : null,
          rendererCpuPct: sample.rendererCpuPct, gpuProcessCpuPct: sample.gpuCpuPct,
          gpuUtilizationPct: null, physicalInputToVisualMs: null, frames: rawFrames, sample, inputStatus: 'pending' };
        report.rows.push(row); save(); // Preserve valid frame measurements even if the later input phase fails.
        // Latency is a separate real-input phase; drawing/CDP overhead cannot contaminate frame benchmarks.
        for (const [i, [gesture, template]] of Object.entries(templates).entries()) {
          await page.eval('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
          const box = await page.eval('(()=>{const r=__ARCANE_GAME__.canvas.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()');
          const points = buildStroke(template, box.x + box.w / 2, box.y + box.h * .55, Math.min(box.w, box.h) * .43, 6, 5000 + i);
          await drawStroke(page, points, { touch: page.profile.touch, intervalMs: 4 });
          await page.eval(`new Promise((resolve,reject)=>{const end=performance.now()+4000;function poll(){if(__post.results.length>${i})resolve();else if(performance.now()>end)reject(Error('Recognition timeout'));else setTimeout(poll,5);}poll();})`);
          if (await page.eval(`__post.results[${i}]!==${JSON.stringify(gesture)}`)) throw new Error(`Wrong recognition: ${gesture}`);
        }
        const input = await page.eval('({ink:__post.ink,recognition:__post.recognition,results:__post.results,workerActive:!!__ARCANE_GAME__.inputHandler.recognition?.worker,errors:__perf.errors})');
        if (!input.ink.length || input.recognition.length !== 8 || input.results.length !== 8 || input.errors.length) throw new Error(`Input/JS failure: ${JSON.stringify(input)}`);
        Object.assign(row, { inputToInkMs: distribution(input.ink), recognitionMs: distribution(input.recognition),
          inputSamplesMs: input.ink, recognitionSamplesMs: input.recognition, inputStatus: 'passed',
          recognitionMode: input.workerActive ? 'worker' : 'main-thread-fallback', recognized: input.results });
        console.log(`${context}: ${f(row.averageFps)} FPS / 1% ${f(row.fps1PercentLow)} / p95 ${f(row.frameMs.p95)} ms`);
      } catch (error) {
        if(row) { row.inputStatus='failed'; try { row.inputDiagnostics=await page.eval('({recognized:__post.results,ink:__post.ink,recognition:__post.recognition,state:__bench.state(),errors:__perf.errors})'); } catch { /* dead page */ } }
        report.failures.push({ context, error: error.stack || String(error) }); console.error(context, error.message);
      }
      finally { if (page) { await page.eval('__bench.stopTimers()').catch(() => {}); await page.close().catch(() => {}); } save(); }
    }
  }
} catch (error) { report.failures.push({ context: 'infrastructure', error: error.stack || String(error) }); console.error(error); }
finally { await bench.stop(); writeReport(); }
process.exitCode = report.ok ? 0 : 1;
