const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../app');
function checkSource(){
  let scripts=0;
  for(const name of fs.readdirSync(root).filter(n=>n.endsWith('.js'))) {new vm.Script(fs.readFileSync(path.join(root,name),'utf8'),{filename:name});scripts++;}
  for(const name of ['requester.html','external.html','frc.html','index.html']){
    const content=fs.readFileSync(path.join(root,name),'utf8');
    for(const m of content.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){const src=m[1].match(/\bsrc="([^"]+)"/);if(src)assert.ok(fs.existsSync(path.join(root,src[1])),'Missing script '+src[1]);else if(m[2].trim()){new vm.Script(m[2],{filename:name});scripts++;}}
    for(const m of content.matchAll(/<link[^>]*href="([^"]+\.css)"/g))assert.ok(fs.existsSync(path.join(root,m[1])),'Missing stylesheet '+m[1]);
  }
  for(const name of ['timing-policy.json','status-policy.json'])JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
  JSON.parse(fs.readFileSync(path.resolve(root,'../package.json'),'utf8'));
  assert.equal(JSON.parse(fs.readFileSync(path.join(root,'status-policy.json'))).stageInactivityDays,null,'Do not invent an inactivity threshold');
  console.log('PASS source syntax, static script/style references and policy JSON ('+scripts+' scripts)');
  return {scripts,checks:['Source syntax','Script/style assets','Policy JSON','No invented inactivity threshold']};
}
module.exports=checkSource;if(require.main===module)checkSource();
