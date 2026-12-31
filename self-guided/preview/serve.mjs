// Serve exactly the static preview, never the study source or local pilot data.
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync} from 'node:fs';
import {createRequire} from 'node:module';
import {join, resolve} from 'node:path';
import {tmpdir} from 'node:os';

const dir = mkdtempSync(join(tmpdir(),'prism-preview-'));
process.once('exit',()=>rmSync(dir,{recursive:true,force:true}));
const scripts = join(dir,'scripts');
mkdirSync(scripts);
const server = join(scripts,'serve.cjs');
copyFileSync(resolve(import.meta.dirname,'../../scripts/serve.cjs'),server);
execFileSync(process.execPath,[join(import.meta.dirname,'build.mjs'),join(dir,'app')]);
const {serve}=createRequire(import.meta.url)(server);
const {url}=await serve({port:Number(process.env.PORT || 8933)});
console.log('Self-guided preview  '+url+'study/');
process.once('SIGINT',()=>process.exit(0));
process.once('SIGTERM',()=>process.exit(0));
