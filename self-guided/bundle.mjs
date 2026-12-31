// Build a self-contained server archive from an explicit list. No study data travels with it.
import {execFileSync} from 'node:child_process';
import {copyFileSync,mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {revision} from './catalog.mjs';
const root = mkdtempSync(join(tmpdir(),'prism-package-'));
try {
  const exportFiles = ['catalog.mjs','product.mjs','server.mjs','README.md',
    'public/base.css','public/index.html','public/mark.svg','public/chair.svg',
    'public/study.js','public/presentation.js','public/feedback.js','public/guidance.js','public/targets.js','public/workspace.js','public/study.css','public/frame.js',
    'team/index.html','team/team.js','team/team.css','team/results.js','team/results.css','team/examples.mjs'];
  for (const subdir of ['team','public','product']) mkdirSync(join(root,subdir));
  for (const name of exportFiles) copyFileSync(name,join(root,name));
  const product = execFileSync('git',['-C','..','archive',revision,'app','docs/THIRD_PARTY_NOTICES.md','docs/third-party'],{maxBuffer:12*1024*1024});
  execFileSync('tar',['-xf','-','-C',join(root,'product')],{input:product});
  writeFileSync(join(root,'product','REVISION'),revision+'\n');
  writeFileSync(join(root,'package.json'),JSON.stringify({name:'prism-study-runtime',private:true,type:'module',engines:{node:'>=24'},scripts:{start:'STUDY_PRODUCT=./product node server.mjs'}},null,2));
  const file=resolve('prism-study-'+revision.slice(0,7)+'-'+Date.now()+'.tar.gz');
  execFileSync('tar',['-czf',file,'-C',root,'.']);
  console.log(file);
} finally {
  rmSync(root,{force:true,recursive:true});
}
