// Rewrites the precache list and cache name in sw.js.
// The cache name is a hash of every precached file, so any change to the app,
// the questions or the lessons makes installed copies download the new version.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASE = ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'data/questions.js', 'data/lessons.js',
  'icons/icon-192-v2.png', 'icons/icon-512-v2.png', 'icons/icon-512-maskable-v2.png', 'icons/apple-touch-icon-v2.png'];

export function updateServiceWorker() {
  const imgDir = path.join(root, 'lessons', 'img');
  const imgs = fs.existsSync(imgDir) ? fs.readdirSync(imgDir).filter((f) => /\.(jpe?g|png|webp|svg)$/i.test(f)).sort().map((f) => 'lessons/img/' + f) : [];
  const files = BASE.filter((f) => fs.existsSync(path.join(root, f))).concat(imgs);
  const hash = crypto.createHash('sha256');
  for (const f of files) hash.update(f).update(fs.readFileSync(path.join(root, f)));
  const version = hash.digest('hex').slice(0, 10);
  const swPath = path.join(root, 'sw.js');
  let sw = fs.readFileSync(swPath, 'utf8');
  sw = sw.replace(/var CACHE = '[^']*';/, `var CACHE = 'az104-exam-${version}';`);
  sw = sw.replace(/var FILES = \[[\s\S]*?\];/, 'var FILES = [\n  \'./\',\n' + files.map((f) => `  './${f}'`).join(',\n') + '\n];');
  fs.writeFileSync(swPath, sw);
  return { version, count: files.length + 1 };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = updateServiceWorker();
  console.log(`sw.js: cache az104-exam-${r.version}, ${r.count} files`);
}
