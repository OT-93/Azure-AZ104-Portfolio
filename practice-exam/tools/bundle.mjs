// Bundle the app into ONE self-contained HTML file (works offline by double-click, no server needed).
// Usage: node tools/bundle.mjs  -> dist/az104-practice-exam.html
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const icon = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'icons/apple-touch-icon-v2.png')).toString('base64');
let html = rd('index.html');
const safe = (s) => s.replace(/<\/script/gi, '<\\/script');
html = html.replace('<link rel="manifest" href="manifest.webmanifest">\n', '');
html = html.replace('href="icons/apple-touch-icon-v2.png"', `href="${icon}"`).replace('href="icons/icon-192-v2.png"', `href="${icon}"`);
html = html.replace('<title>AZ-104 Practice Exam</title>', '<title>AZ-104 Practice Exam</title>\n<meta name="claude:search" content="An offline practice exam simulator for the Microsoft AZ-104 Azure Administrator certification. You pick a timed mode (100, 60, 40 or 20 minutes) or practice by skill area, answer multiple choice, multiple select, yes/no, drag and drop, build list and hot area questions, then see a scaled score with explanations. Dark, modern exam interface with a timer, review screen and mark for review.">');
html = html.replace('<link rel="stylesheet" href="styles.css">', '<style>\n' + rd('styles.css') + '\n</style>');
html = html.replace('<script src="data/questions.js"></script>', '<script>\n' + safe(rd('data/questions.js')) + '\n</script>');
// lessons: inline the script and turn the lesson images into data URIs
const lessons = fs.existsSync(path.join(root, 'data/lessons.js'))
  ? rd('data/lessons.js').replace(/lessons\/img\/([A-Za-z0-9._-]+\.(jpe?g|png|webp|svg))/g, (m, f, ext) => {
    const file = path.join(root, 'lessons', 'img', f);
    if (!fs.existsSync(file)) return m;
    const type = ext === 'svg' ? 'image/svg+xml' : ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
    return 'data:' + type + ';base64,' + fs.readFileSync(file).toString('base64');
  })
  : 'window.AZL = { lessons: [], lps: {}, skillLp: {} };';
html = html.replace('<script src="data/lessons.js"></script>', '<script>\n' + safe(lessons) + '\n</script>');
html = html.replace('<script src="app.js"></script>', '<script>\n' + safe(rd('app.js').split('icons/icon-192-v2.png').join(icon)) + '\n</script>');
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist', 'az104-practice-exam.html'), html);
console.log('dist/az104-practice-exam.html', (html.length / 1024).toFixed(0) + ' KB');
