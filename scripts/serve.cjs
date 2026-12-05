const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const root=path.resolve(__dirname,'../app');
function serve({port=8911,host='127.0.0.1'}={}) {
  const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8'};
  const server=http.createServer((req,res)=>{
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
    let rel;try{rel=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400);res.end();return;}
    if(rel.split('/').some(p=>p.startsWith('.')||p==='node_modules')){res.writeHead(404);res.end();return;}
    let file=path.resolve(root,'.'+rel);
    if(file!==root&&!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
    try{
      if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');
      if(!fs.statSync(file).isFile())throw new Error('Not a file');
      const ext=path.extname(file),content=fs.readFileSync(file),gzip=/\bgzip\b/.test(req.headers['accept-encoding']||'')&&['.html','.js','.css','.json'].includes(ext);
      const body=gzip?zlib.gzipSync(content):content;
      res.writeHead(200,{'Content-Type':mime[ext]||'application/octet-stream','Cache-Control':'no-cache','Vary':'Accept-Encoding','Content-Length':body.length,...(gzip?{'Content-Encoding':'gzip'}:{})});
      res.end(req.method==='HEAD'?undefined:body);
    }catch{res.writeHead(404,{'Content-Type':'text/plain'});res.end('Not found');}
  });
  return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,host,()=>resolve({server,url:`http://${host}:${server.address().port}/`}));});
}
module.exports={serve};
if(require.main===module){const i=process.argv.indexOf('--port'),value=i>=0?Number(process.argv[i+1]):Number(process.env.PORT||8911);serve({port:value}).then(({url})=>console.log('WORTS 2 preview: '+url)).catch(e=>{console.error(e.code==='EADDRINUSE'?'That port is already in use. Try npm start -- --port 8912':e.message);process.exitCode=1;});}
