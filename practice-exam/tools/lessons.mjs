// Builds data/lessons.js from the study log (Markdown) so every question can show
// the matching lesson, word for word, inside the app.
//
//   node tools/lessons.mjs [path/to/AZ-104_study_log.md]
//
// Log format: "# LEARNING PATH N — title" starts a learning path, "## [date] Lezione N — Topic"
// starts a lesson (quiz and Q&A sections are not lessons), "### heading" starts a section. Images are Markdown image links relative to
// the log's folder; they are resized for phones into lessons/img/. In a "Domanda" section, a
// "### ... Lezione N" heading is attached to lesson N. An optional line "Topics: A, B" in a
// lesson links it to those question sub-skills (see lessons/topics.json) in addition to its title.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { updateServiceWorker } from './sw.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_LOG = '/mnt/project-files/az104-study/AZ-104_study_log.md';
const src = process.argv[2] || DEFAULT_LOG;
if (!fs.existsSync(src)) { console.error('Study log not found: ' + src); process.exit(1); }
const srcDir = path.dirname(src);
const imgOut = path.join(root, 'lessons', 'img');
fs.mkdirSync(imgOut, { recursive: true });
const topics = JSON.parse(fs.readFileSync(path.join(root, 'lessons', 'topics.json'), 'utf8'));
const TOPIC_NAMES = Object.keys(topics).filter((k) => !k.startsWith('_'));
const warnings = [];

// ---------- text helpers ----------
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const norm = (s) => ' ' + String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/https?:\/\/\S+/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
function hasKw(text, kw) {
  const t = norm(text), k = norm(kw).trim();
  if (!k) return false;
  return k.length <= 4 ? t.includes(' ' + k + ' ') : t.includes(' ' + k);
}
function topicsIn(text, onlyLp) {
  return TOPIC_NAMES.filter((n) => (onlyLp == null || topics[n].lp === onlyLp) && topics[n].kw.some((k) => hasKw(text, k)));
}

// ---------- images ----------
const usedImages = new Set();
function image(rel) {
  if (/^https?:/i.test(rel)) { warnings.push('Remote image skipped (needs internet): ' + rel); return null; }
  const base = path.basename(rel).replace(/\.[^.]+$/, '').replace(/[^A-Za-z0-9._-]/g, '_') + '.jpg';
  const out = path.join(imgOut, base), from = path.join(srcDir, rel);
  if (fs.existsSync(from) && (!fs.existsSync(out) || fs.statSync(from).mtimeMs > fs.statSync(out).mtimeMs)) {
    try {
      execFileSync('python3', ['-c', [
        'import sys', 'from PIL import Image',
        'im = Image.open(sys.argv[1]).convert("RGB")',
        'w = 1400',
        'im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS) if im.width > w else im',
        'im.save(sys.argv[2], "JPEG", quality=82, progressive=True)'].join('\n'), from, out]);
    } catch (e) { warnings.push('Could not resize ' + rel + ' (needs python3 + Pillow): ' + e.message.split('\n')[0]); }
  }
  if (!fs.existsSync(out)) { warnings.push('Image not found: ' + rel); return null; }
  usedImages.add(base);
  return 'lessons/img/' + base;
}

// ---------- Markdown to HTML (the subset the study log uses) ----------
const LINK = (u, t) => '<a href="' + u + '" target="_blank" rel="noopener">' + t + '</a>';
function inline(s) {
  const codes = [], figs = [];
  s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, a, r) => { figs.push(figure(a, r)); return '\u0001' + (figs.length - 1) + '\u0001'; });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, t, u) => LINK(u, t));
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1'); // links to local files (PDF...) are not in the app: keep the text
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s)<]+)/g, (_, p, u) => p + LINK(u, u));
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => '<code>' + esc(codes[+i]) + '</code>');
  return s.replace(/\u0001(\d+)\u0001/g, (_, i) => figs[+i]);
}
const LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const isBlockStart = (l) => /^```/.test(l) || /^\s*---+\s*$/.test(l) || /^#{1,6}\s/.test(l) || /^\s*!\[/.test(l) || /^\s*\|/.test(l) || /^\s*>/.test(l) || LIST_RE.test(l);
function figure(alt, rel) {
  const src = image(rel);
  if (!src) return '';
  return '<figure class="lz-fig"><img src="' + src + '" alt="' + esc(alt) + '" loading="lazy" data-act="zoom">' +
    '<figcaption>' + esc(alt) + ' · tocca per ingrandire</figcaption></figure>';
}
function table(rows) {
  const cells = (r) => r.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
  let body = rows.slice(1);
  if (body.length && /^[\s|:-]+$/.test(body[0])) body = body.slice(1);
  return '<div class="tbl"><table><thead><tr>' + cells(rows[0]).map((c) => '<th>' + inline(c) + '</th>').join('') + '</tr></thead><tbody>' +
    body.map((r) => '<tr>' + cells(r).map((c) => '<td>' + inline(c) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div>';
}
function list(buf) {
  let html = ''; const stack = [];
  for (const l of buf) {
    const m = l.match(LIST_RE);
    if (!m) { html += '<br>' + inline(l.trim()); continue; }
    const ind = m[1].replace(/\t/g, '    ').length, ord = /\d/.test(m[2]), num = parseInt(m[2], 10);
    while (stack.length && ind < stack[stack.length - 1].ind) html += '</li></' + stack.pop().tag + '>';
    const top = stack[stack.length - 1];
    if (!top || ind > top.ind) {
      const tag = ord ? 'ol' : 'ul';
      html += '<' + tag + (ord && num > 1 ? ' start="' + num + '"' : '') + '>'; stack.push({ ind, tag });
    } else html += '</li>';
    html += '<li>' + inline(m[3]);
  }
  while (stack.length) html += '</li></' + stack.pop().tag + '>';
  return html;
}
function md(lines) {
  const out = []; let i = 0, m;
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    if (/^```/.test(l)) {
      const buf = []; i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++; out.push('<pre><code>' + esc(buf.join('\n')) + '</code></pre>'); continue;
    }
    if (/^\s*---+\s*$/.test(l)) { out.push('<hr>'); i++; continue; }
    if ((m = l.match(/^(#{1,6})\s+(.*)$/))) { const n = Math.min(m[1].length + 1, 6); out.push('<h' + n + '>' + inline(m[2]) + '</h' + n + '>'); i++; continue; }
    if ((m = l.match(/^\s*!\[([^\]]*)\]\(([^)\s]+)\)\s*$/))) { out.push(figure(m[1], m[2])); i++; continue; }
    if (/^\s*\|/.test(l)) { const rows = []; while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]); out.push(table(rows)); continue; }
    if (/^\s*>/.test(l)) { const buf = []; while (i < lines.length && /^\s*>/.test(lines[i])) buf.push(lines[i++].replace(/^\s*>\s?/, '')); out.push('<blockquote>' + md(buf) + '</blockquote>'); continue; }
    if (LIST_RE.test(l)) {
      const buf = [];
      while (i < lines.length && (LIST_RE.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && buf.length))) buf.push(lines[i++]);
      out.push(list(buf)); continue;
    }
    const buf = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) buf.push(lines[i++]);
    if (!buf.length) { out.push('<p>' + inline(l) + '</p>'); i++; continue; }
    out.push('<p>' + buf.map(inline).join('<br>') + '</p>');
  }
  return out.join('\n');
}
function trimEnd(lines) {
  const a = lines.slice();
  while (a.length && (!a[a.length - 1].trim() || /^\s*---+\s*$/.test(a[a.length - 1]))) a.pop();
  while (a.length && !a[0].trim()) a.shift();
  return a;
}
function splitSections(lines) {
  const intro = [], sections = []; let cur = null;
  for (const l of lines) {
    const m = l.match(/^###\s+(.*)$/);
    if (m) { cur = { h: m[1].trim(), lines: [] }; sections.push(cur); } else (cur ? cur.lines : intro).push(l);
  }
  return { intro, sections };
}

// ---------- parse the log ----------
const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/);
const lps = {}; const lessons = []; const extras = []; const recaps = [];
let lp = 0, cur = null;
for (const line of lines) {
  let m;
  if ((m = line.match(/^#\s+LEARNING PATH\s+(\d+)\s*[—–:-]\s*(.+)$/i))) { lp = +m[1]; lps[lp] = m[2].trim(); cur = null; continue; }
  if (/^#\s/.test(line)) { cur = null; continue; }
  if ((m = line.match(/^##\s+(.*)$/))) {
    const h = m[1], lm = h.match(/^(?:\[[^\]]*\]\s*)?Lezione\s+(\d+)\s*[—–:-]\s*(.+)$/i);
    const date = (h.match(/\[(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    const rm = h.match(/^(?:\[[^\]]*\]\s*)?Learning Path\s+(\d+)\s*[—–:-]\s*(Chiusura|Riepilogo|Recap)/i);
    if (lm && lp) { cur = { lp, n: +lm[1], title: lm[2].trim(), date, lines: [] }; lessons.push(cur); }
    else if (rm) { cur = { lp: +rm[1], recap: true, date, lines: [] }; recaps.push(cur); }
    else if (lp) { cur = { lp, extra: true, h, lines: [] }; extras.push(cur); }
    else cur = null;
    continue;
  }
  if (cur) cur.lines.push(line);
}

const out = lessons.map((L) => {
  let explicit = [];
  const body = L.lines.filter((l) => {
    const m = l.match(/^\s*(?:🏷️\s*)?(?:Topics|Argomenti)\s*:\s*(.+)$/i);
    if (m) { explicit = explicit.concat(m[1].split(',').map((s) => s.trim()).filter(Boolean)); return false; }
    return true;
  });
  const { intro, sections } = splitSections(body);
  // sections from Q&A blocks that name this lesson ("### Risposta — Glossario Lezione 1")
  for (const X of extras.filter((x) => x.lp === L.lp)) {
    for (const s of splitSections(X.lines).sections) {
      const m = s.h.match(/Lezione\s+(\d+)/i);
      if (m && +m[1] === L.n && !/quiz|correzion|risposte di/i.test(s.h)) sections.push(s);
    }
  }
  const sk = new Set(topicsIn(L.title));
  for (const t of explicit) {
    const name = TOPIC_NAMES.find((n) => n.toLowerCase() === t.toLowerCase());
    if (name) sk.add(name); else topicsIn(t).forEach((n) => sk.add(n));
  }
  return {
    id: 'LP' + L.lp + '-L' + L.n, lp: L.lp, n: L.n, title: L.title, date: L.date, sk: [...sk],
    intro: md(trimEnd(intro)),
    sections: sections.map((s) => ({
      h: inline(s.h),
      sk: topicsIn(s.h.replace(/\(https?:[^)]*\)/g, ''), L.lp).filter((n) => !sk.has(n)),
      html: md(trimEnd(s.lines)),
    })),
  };
});

// learning path recap ("Learning Path N — Chiusura"): summary image, full acronym list...
// shown under every lesson of that path; quiz sections are left out
for (const R of recaps) {
  const { intro, sections } = splitSections(R.lines);
  const lpLessons = out.filter((L) => L.lp === R.lp);
  out.push({
    id: 'LP' + R.lp + '-recap', lp: R.lp, n: 0, recap: true, title: 'Riepilogo Learning Path ' + R.lp, date: R.date,
    sk: [...new Set(lpLessons.flatMap((L) => L.sk))],
    intro: md(trimEnd(intro)),
    sections: sections.filter((x) => !/quiz|correzion|risposte di/i.test(x.h)).map((x) => ({ h: inline(x.h), sk: [], html: md(trimEnd(x.lines)) })),
  });
}

// drop resized images that the log no longer uses
for (const f of fs.readdirSync(imgOut)) if (!usedImages.has(f)) fs.unlinkSync(path.join(imgOut, f));

const skillLp = Object.fromEntries(TOPIC_NAMES.map((n) => [n, topics[n].lp]));
const data = { built: new Date().toISOString().slice(0, 10), lps, skillLp, lessons: out };
fs.mkdirSync(path.join(root, 'data'), { recursive: true });
fs.writeFileSync(path.join(root, 'data', 'lessons.js'),
  '/* Generated by tools/lessons.mjs from the study log. Do not edit by hand. */\nwindow.AZL = ' + JSON.stringify(data) + ';\n');
const sw = updateServiceWorker();

console.log(`Lessons: ${out.length} (from ${path.basename(src)}), images: ${usedImages.size}`);
for (const L of out) {
  const secs = L.sections.filter((s) => s.sk.length).map((s) => s.h.replace(/<[^>]+>/g, '') + ' → ' + s.sk.join(', '));
  console.log(`  ${L.id} ${L.title} → ${L.sk.join(', ') || '(no topic matched)'}${secs.length ? '\n    sections: ' + secs.join(' | ') : ''}`);
}
console.log(`sw.js: cache az104-exam-${sw.version}, ${sw.count} files`);
if (warnings.length) console.log('Warnings:\n  ' + warnings.join('\n  '));
