// Produce one static, allowlisted Vercel upload. Read only the approved Git revision.
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join,resolve,dirname} from 'node:path';
import {pilot, revision} from '../catalog.mjs';
import {productFiles} from '../product.mjs';

const here=dirname(fileURLToPath(import.meta.url));
const repo=resolve(here,'../..');
const output=resolve(process.argv[2] || join(here,'../test-results/site-'+Date.now()));
if (existsSync(output)) throw Error('Choose a fresh output directory.');
if (process.env.STUDY_PRODUCT) throw Error('Build against committed product files only.');
const git=(...args)=>execFileSync('git',args,{cwd:repo,maxBuffer:8*1024*1024});
const write=(path,data)=>{
  const file=join(output,path);
  mkdirSync(dirname(file),{recursive:true});
  writeFileSync(file,data,{flag:'wx'});
};
const replaceOnce=(value,anchor,replacement)=>{
  if (value.split(anchor).length!==2) throw Error('Check the product integration point: '+anchor);
  return value.replace(anchor,replacement);
};
const original=git('ls-tree','-r','--name-only',revision,'app/').toString().trim().split('\n');
for (const name of original) {
  let data=git('show',revision+':'+name);
  if (name==='app/requester.html') {
    data=replaceOnce(data.toString(),'<script src="requester-guide.js"></script>',
      '<script src="requester-guide.js"></script>\n<script src="study/entry.js"></script>');
  }
  write(name.slice(4),data);
}
for(const asset of ['index.html','entry.js','preview.js','preview.css']) write('study/'+asset,readFileSync(join(here,asset)));
for(const asset of ['base.css','study.css','mark.svg','chair.svg','workspace.js','presentation.js','feedback.js','guidance.js','targets.js']) {
  write('study/'+asset,readFileSync(join(here,'../public',asset)));
}
const sample={title:pilot.title,question:pilot.question,tasks:pilot.tasks.map(({key,prompt,start})=>({key,prompt,start}))};
write('study/sample.js','export const study = '+JSON.stringify(sample,null,2)+';\n');
for (const [path,data] of productFiles()) {
  // Only the CMAC requester page is an entry to the study.
  if (['/prototype/index.html','/prototype/frc.html','/prototype/external.html'].includes(path)) continue;
  let source=data;
  if (path==='/prototype/requester.html') {
    const csp="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; form-action 'none'; base-uri 'none'; object-src 'none'";
    source=replaceOnce(data.toString(),'<script src="/workspace.js"></script><script src="/frame.js"></script>',
      '<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer">'+
      '<meta http-equiv="Content-Security-Policy" content="'+csp+'">'+
      '<script>Object.defineProperty(window,"indexedDB",{value:undefined});</script><script src="/study/workspace.js"></script>');
  }
  write('study'+path,source);
}
console.log(output);
