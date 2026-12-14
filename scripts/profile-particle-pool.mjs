#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf(`--${name}`); return i < 0 ? fallback : args[i + 1]; };
const { ParticleSystem } = await import(pathToFileURL(path.resolve(opt('module', 'src/systems/ParticleSystem.js'))));
const result = { label: opt('label', 'after'), node: process.version, particles: 700, bursts: 10000, samples: [],
  note: 'Isolated saturated-pool emission CPU benchmark, not browser FPS. First trial includes JIT warmup. Excess visual emissions may be dropped.' };
const ps = new ParticleSystem(result.particles); ps.emitMagicSparks(0, 0, result.particles);
for (let trial = 0; trial < 4; trial++) {
  const start = performance.now();
  for (let i = 0; i < result.bursts; i++) ps.emitHitBurst(100, 100);
  result.samples.push({ trial, ms: performance.now() - start, active: ps.activeParticleCount });
}
const out = opt('out', 'test-results/particle-pool-profile.json'); fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(result, null, 2) + '\n'); console.log(JSON.stringify(result));
