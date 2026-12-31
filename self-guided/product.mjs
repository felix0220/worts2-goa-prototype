import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {join, relative, dirname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {revision} from './catalog.mjs';

const here = dirname(fileURLToPath(import.meta.url));

// Materialize only committed runtime blobs in RAM. Never serve the working tree or its .git directory.
export function productFiles() {
  const files = new Map();
  const cwd = join(here, '..');
  const git = (...args) => execFileSync('git', args, {cwd, maxBuffer: 8 * 1024 * 1024});
  if (process.env.STUDY_PRODUCT) {
    const folder = process.env.STUDY_PRODUCT;
    if (readFileSync(join(folder, 'REVISION'), 'utf8').trim() !== revision) throw Error('Prototype revision mismatch');
    const app = join(folder, 'app');
    for (const file of readdirSync(app, {recursive:true, withFileTypes:true})) {
      if (!file.isFile() || file.name.startsWith('.')) continue;
      const path = join(file.parentPath, file.name);
      files.set('/prototype/'+relative(app, path).split(sep).join('/'), readFileSync(path));
    }
  } else {
    const paths = git('ls-tree','-r','--name-only', revision, 'app/').toString().trim().split('\n');
    for (const path of paths) files.set('/prototype/'+path.slice(4), git('show', revision+':'+path));
  }
  const key = '/prototype/requester.html';
  const html = files.get(key).toString();
  if (!html.includes('<head>')) throw Error('Check prototype bootstrap location');
  files.set(key, Buffer.from(html.replace('<head>', '<head><script src="/workspace.js"></script><script src="/frame.js"></script>')));
  // Do not contact external font services from a study. Keep the GOA fallback stack.
  const sheet = '/prototype/goa.css';
  files.set(sheet, Buffer.from(files.get(sheet).toString()
    .replace(/@import"https:\/\/fonts\.googleapis\.com[^;]*;/g,'')
    .replace(/@font-face\{[^}]*https:\/\/(?:use\.typekit\.net|fonts\.gstatic\.com)[^}]*\}/g,'')));
  return files;
}
