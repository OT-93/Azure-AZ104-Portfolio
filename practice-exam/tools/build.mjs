// Build + validate the question pool.
// Usage: node tools/build.mjs [--report]
// Reads src-data/*.js (each calls Q([...])), validates every question, balances the stored
// position of correct answers, writes data/questions.js and prints a quality report.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(root, 'src-data');
const outFile = path.join(root, 'data', 'questions.js');

const DOMAINS = ['identity', 'storage', 'compute', 'network', 'monitor'];
const TYPES = ['single', 'multi', 'yesno', 'goal', 'order', 'drop', 'match'];
const TARGET = { identity: 122, storage: 95, compute: 122, network: 95, monitor: 66 };

// ---- load ----
const all = [];
const ctx = { Q: (arr) => all.push(...arr) };
vm.createContext(ctx);
for (const f of fs.readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort()) {
  const code = fs.readFileSync(path.join(srcDir, f), 'utf8');
  const before = all.length;
  vm.runInContext(code, ctx, { filename: f });
  for (let i = before; i < all.length; i++) all[i]._file = f;
}

// ---- validate ----
const errors = [];
const ids = new Set();
const err = (q, m) => errors.push(`${q.id || '?'} (${q._file}): ${m}`);
for (const q of all) {
  if (!q.id) err(q, 'missing id');
  if (ids.has(q.id)) err(q, 'duplicate id');
  ids.add(q.id);
  if (!DOMAINS.includes(q.d)) err(q, 'bad domain ' + q.d);
  if (!TYPES.includes(q.t)) err(q, 'bad type ' + q.t);
  if (!q.q || q.q.length < 20) err(q, 'question text too short');
  if (!q.e || q.e.length < 30) err(q, 'explanation missing/short');
  if (!q.s) err(q, 'missing sub-skill');
  const isIdx = (x, n) => Number.isInteger(x) && x >= 0 && x < n;
  switch (q.t) {
    case 'single':
      if (!Array.isArray(q.o) || q.o.length !== 4) err(q, 'single needs 4 options');
      else if (!isIdx(q.a, q.o.length)) err(q, 'bad answer index');
      break;
    case 'multi':
      if (!Array.isArray(q.o) || q.o.length < 4) err(q, 'multi needs >=4 options');
      if (!Array.isArray(q.a) || q.a.length < 2 || q.a.some((x) => !isIdx(x, q.o.length)) || new Set(q.a).size !== q.a.length) err(q, 'bad multi answers');
      break;
    case 'yesno':
      if (!Array.isArray(q.st) || q.st.length < 2) err(q, 'yesno needs statements');
      if (!Array.isArray(q.a) || q.a.length !== (q.st || []).length || q.a.some((x) => typeof x !== 'boolean')) err(q, 'bad yesno answers');
      break;
    case 'goal':
      if (typeof q.a !== 'boolean') err(q, 'goal answer must be boolean');
      break;
    case 'order':
      if (!Array.isArray(q.o) || q.o.length < 3) err(q, 'order needs options');
      if (!Array.isArray(q.a) || q.a.length < 2 || q.a.some((x) => !isIdx(x, q.o.length)) || new Set(q.a).size !== q.a.length) err(q, 'bad order answer');
      break;
    case 'drop':
      if (!Array.isArray(q.slots) || !q.slots.length) err(q, 'drop needs slots');
      else q.slots.forEach((s, i) => { if (!Array.isArray(s.o) || s.o.length < 2 || !isIdx(s.a, s.o.length)) err(q, 'bad slot ' + i); });
      if (q.code) {
        const n = (q.code.match(/\{\d+\}/g) || []).length;
        if (n !== q.slots.length) err(q, `code has ${n} placeholders but ${q.slots.length} slots`);
      } else if (q.slots && q.slots.some((s) => !s.l)) err(q, 'row-style drop slots need labels');
      break;
    case 'match':
      if (!Array.isArray(q.items) || q.items.length < 2) err(q, 'match needs items');
      if (!Array.isArray(q.o) || q.o.length < 2) err(q, 'match needs values');
      if (!Array.isArray(q.a) || q.a.length !== (q.items || []).length || q.a.some((x) => !isIdx(x, q.o.length))) err(q, 'bad match answer');
      break;
  }
}
if (errors.length) {
  console.error('VALIDATION ERRORS:\n' + errors.join('\n'));
  process.exit(1);
}

// ---- deterministic RNG ----
function rng(seed) {
  let s = 0;
  for (const c of String(seed)) s = (s * 31 + c.charCodeAt(0)) >>> 0;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
function shuffled(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

// ---- balance stored positions ----
const out = all.map((q) => { const c = { ...q }; delete c._file; return c; });
out.sort((a, b) => a.id.localeCompare(b.id));

// single: exact round-robin over positions, in a shuffled block order so the pattern isn't obvious
const singles = out.filter((q) => q.t === 'single');
const r0 = rng('positions');
let block = [];
singles.forEach((q, i) => {
  if (i % 4 === 0) block = shuffled([0, 1, 2, 3], r0);
  const target = block[i % 4];
  const r = rng(q.id);
  const correct = q.o[q.a];
  const others = shuffled(q.o.filter((_, k) => k !== q.a), r);
  others.splice(target, 0, correct);
  q.o = others;
  q.a = target;
});
// multi: seeded shuffle, remap answers
for (const q of out.filter((q) => q.t === 'multi')) {
  const r = rng(q.id + 'm');
  const perm = shuffled(q.o.map((_, i) => i), r); // perm[newPos] = oldIdx
  const newO = perm.map((i) => q.o[i]);
  q.a = q.a.map((old) => perm.indexOf(old)).sort((x, y) => x - y);
  q.o = newO;
}
// match: seeded shuffle of values
for (const q of out.filter((q) => q.t === 'match')) {
  const r = rng(q.id + 'v');
  const perm = shuffled(q.o.map((_, i) => i), r);
  q.o = perm.map((i) => q.o[i]);
  q.a = q.a.map((old) => perm.indexOf(old));
}
// order: seeded shuffle of action list
for (const q of out.filter((q) => q.t === 'order')) {
  const r = rng(q.id + 'o');
  const perm = shuffled(q.o.map((_, i) => i), r);
  q.o = perm.map((i) => q.o[i]);
  q.a = q.a.map((old) => perm.indexOf(old));
}

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, '/* Generated by tools/build.mjs — do not edit. Edit src-data/*.js instead. */\nwindow.AZQ = ' + JSON.stringify(out) + ';\n');

// ---- report ----
const pct = (a, b) => (b ? (100 * a / b).toFixed(1) + '%' : '-');
const lines = [];
lines.push(`Questions: ${out.length}`);
lines.push('By domain (actual / target): ' + DOMAINS.map((d) => `${d} ${out.filter((q) => q.d === d).length}/${TARGET[d]}`).join(', '));
lines.push('By type: ' + TYPES.map((t) => `${t} ${out.filter((q) => q.t === t).length}`).join(', '));

const pos = [0, 0, 0, 0];
singles.forEach((q) => pos[q.a]++);
lines.push(`Single-choice correct position A/B/C/D: ${pos.join(' / ')} (${pos.map((p) => pct(p, singles.length)).join(' / ')})`);

const multis = out.filter((q) => q.t === 'multi');
const mpos = [0, 0, 0, 0, 0, 0];
multis.forEach((q) => q.a.forEach((i) => mpos[i]++));
lines.push(`Multi-select correct positions A..F: ${mpos.slice(0, 6).join(' / ')}`);

const yn = out.filter((q) => q.t === 'yesno').flatMap((q) => q.a);
lines.push(`Yes/No statements: ${yn.filter(Boolean).length} Yes, ${yn.filter((x) => !x).length} No (${pct(yn.filter(Boolean).length, yn.length)} Yes)`);
const goals = out.filter((q) => q.t === 'goal');
lines.push(`Problem/solution: ${goals.filter((q) => q.a).length} Yes, ${goals.filter((q) => !q.a).length} No`);

// option length analysis (single + multi)
let longest = 0, shortest = 0, n = 0;
const outliers = [];
for (const q of out.filter((q) => q.t === 'single' || q.t === 'multi')) {
  const corr = q.t === 'single' ? [q.a] : q.a;
  const lens = q.o.map((s) => s.length);
  const max = Math.max(...lens), min = Math.min(...lens);
  n++;
  const cMax = Math.max(...corr.map((i) => lens[i]));
  const cMin = Math.min(...corr.map((i) => lens[i]));
  const uniqueLongest = lens.filter((l) => l === max).length === 1;
  if (cMax === max && uniqueLongest) longest++;
  if (cMin === min && lens.filter((l) => l === min).length === 1) shortest++;
  const others = lens.filter((_, i) => !corr.includes(i));
  const secondMax = Math.max(...others);
  if (cMax > secondMax * 1.35 && cMax - secondMax > 12) outliers.push(`${q.id}: correct ${cMax} chars vs longest distractor ${secondMax}`);
  if (max / Math.max(1, min) > 2.2 && max - min > 25) outliers.push(`${q.id}: option length spread ${min}-${max}`);
}
lines.push(`Correct option is the unique longest in ${pct(longest, n)} of choice questions, unique shortest in ${pct(shortest, n)} (ideal ≈ 25% for single)`);
if (outliers.length) lines.push('Length outliers:\n  ' + outliers.join('\n  '));

// near-duplicate detection on question stems
const words = (s) => new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 3));
const sets = out.map((q) => ({ id: q.id, t: q.t, w: words(q.q + ' ' + (q.o || q.st || q.items || []).join(' ')) }));
const dups = [];
for (let i = 0; i < sets.length; i++) for (let j = i + 1; j < sets.length; j++) {
  const A = sets[i].w, B = sets[j].w;
  let inter = 0; for (const w of A) if (B.has(w)) inter++;
  const jac = inter / (A.size + B.size - inter);
  if (jac > 0.55 && !(sets[i].t === 'goal' && sets[j].t === 'goal')) dups.push(`${sets[i].id} ~ ${sets[j].id} (${jac.toFixed(2)})`);
}
lines.push(dups.length ? 'Possible near-duplicates:\n  ' + dups.join('\n  ') : 'Near-duplicates: none above 0.55 similarity');

const report = lines.join('\n');
console.log(report);
fs.writeFileSync(path.join(root, 'tools', 'last-report.txt'), report + '\n');

// keep the offline cache in step with the new questions
const { updateServiceWorker } = await import('./sw.mjs');
const swInfo = updateServiceWorker();
console.log(`sw.js: cache az104-exam-${swInfo.version}, ${swInfo.count} files`);
