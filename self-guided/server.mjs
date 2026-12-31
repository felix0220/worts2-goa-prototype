import {examples} from './team/examples.mjs';
import http from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {mkdirSync, readFileSync} from 'node:fs';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {dirname, extname, join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {events, outcomes, pilot, revision, starts, templates} from './catalog.mjs';
import {productFiles} from './product.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const types = {
  '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.jpg':'image/jpeg', '.png':'image/png', '.json':'application/json', '.woff2':'font/woff2'
};
function check(ok, status=400) {
  if (!ok) throw Object.assign(Error('Invalid request'), {status});
}
function string(value, limit, required=false) {
  check(typeof value === 'string' && value.length <= limit && (!required || value.trim()));
  return value.trim();
}
function integer(value, min, max) {
  check(Number.isSafeInteger(value) && value >= min && value <= max);
  return value;
}
async function body(req) {
  check(req.headers['content-type']?.split(';')[0] === 'application/json', 415);
  const parts = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    check(bytes <= 256 * 1024, 413);
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts)); } catch { check(false); }
}
function makeStudy(data) {
  check(Array.isArray(data?.tasks) && data.tasks.length > 0 && data.tasks.length <= 8);
  const tasks = data.tasks.map(t => {
    const base = templates.find(item => item.key === t?.key);
    check(base && (base.key === 'explore' ? Object.hasOwn(starts, t.start) : t.start === base.start));
    return {...base, start:t.start, prompt:string(t.prompt, 420, true),followUp:string(t.followUp??'',240)};
  });
  return {title:string(data.title, 75, true), question:string(data.question, 280, true), tasks, revision};
}
function cleanSession(data, study, priorSession) {
  check(data && typeof data.id === 'string' && /^[a-f0-9]{32}$/.test(data.id));
  const seq = integer(data.seq, 1, 1000000);
  // Existing anonymous sessions stay anonymous. New sessions require both fields.
  const profile = priorSession && !priorSession.profile ? undefined : {
    name:string(data.profile?.name,90,true),
    responsibility:string(data.profile?.responsibility,360,true)
  };
  if (priorSession?.profile) check(priorSession.profile.name===profile.name &&
    priorSession.profile.responsibility===profile.responsibility,409);
  check(Array.isArray(data.attempts) && data.attempts.length > 0 && data.attempts.length <= study.tasks.length);
  const attempts = data.attempts.map((a, i) => {
    const goal = study.tasks[i].goal;
    // Preserve already-saved reviews, including responses from before mandatory feedback.
    const saved = priorSession?.attempts[i];
    check(Array.isArray(a?.path) && a.path.length <= 400);
    let prior = 0;
    const path = a.path.map(e => {
      check(typeof e?.code === 'string' && Object.hasOwn(events, e.code));
      prior = integer(e.ms, prior, 604800000);
      return {code:e.code, ms:prior};
    });
    const hit = goal ? path.find(e => e.code === goal) : null;
    const result = {path, firstHit:hit?.ms ?? null, truncated:a.truncated === true};
    if (a.outcome == null) {
      check(i === data.attempts.length-1);
      return result;
    }
    check(typeof a.outcome === 'string' && Object.hasOwn(outcomes, a.outcome));
    if (saved?.outcome && !Object.hasOwn(saved,'confidence')) {
      check(a.outcome===saved.outcome && a.ms===saved.ms && a.rating===saved.rating && a.note===saved.note &&
        JSON.stringify(path)===JSON.stringify(saved.path) && result.truncated===saved.truncated,409);
      return saved;
    }
    if (goal) check(hit ? a.outcome==='automatic' && hit.ms===a.ms : ['skipped','stuck'].includes(a.outcome));
    else check(a.outcome!=='automatic');
    return {...result, outcome:a.outcome, ms:a.outcome==='automatic' ? hit.ms : integer(a.ms, prior, 604800000),
      rating:integer(a.rating,1,5), confidence:integer(a.confidence,1,5), note:string(a.note,1200,true)};
  });
  const complete = data.complete === true;
  if (complete) check(attempts.length === study.tasks.length && attempts.at(-1).outcome);
  return {id:data.id, seq, attempts, complete, profile, feedback:complete ? string(data.feedback,2400) : ''};
}
function publicStudy(study) {
  return {title:study.title, question:study.question,
    tasks:study.tasks.map(({key,start,prompt,followUp}) => ({key,start,prompt,followUp}))};
}
function openStore(folder) {
  mkdirSync(folder, {recursive:true,mode:0o700});
  const db = new DatabaseSync(join(folder,'study.sqlite'));
  db.exec(`
    PRAGMA journal_mode=WAL;
    CREATE TABLE IF NOT EXISTS studies (
      slug TEXT PRIMARY KEY, spec TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1,
      created TEXT DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sessions (
      study TEXT REFERENCES studies(slug), id TEXT, seq INTEGER, payload TEXT NOT NULL,
      started TEXT NOT NULL, updated TEXT NOT NULL, PRIMARY KEY (study,id)
    );
  `);
  db.prepare('INSERT OR IGNORE INTO studies(slug,spec) VALUES(?,?)').run('pilot',JSON.stringify(pilot));
  return db;
}
export async function start({folder=join(here,'data'), port=8931, teamPort=8932, external='', product=productFiles()}={}) {
  const db = openStore(folder);
  const studyBySlug = slug => {
    const row = db.prepare('SELECT spec,active FROM studies WHERE slug=?').get(slug);
    check(row,404);
    return {...JSON.parse(row.spec),active:!!row.active};
  };
  const assetCache = new Map();
  const staticFiles = (dir, names) => new Map(names.map(name=>['/'+name,readFileSync(join(here,dir,name))]));
  const common = staticFiles('public',['base.css','mark.svg']);
  const forTeam = new Map([...common,...staticFiles('public',['feedback.js']),
    ...staticFiles('team',['team.js','results.js','results.css','team.css','index.html'])]);
  const forStudy = new Map([...common,...staticFiles('public',['study.js','presentation.js','feedback.js','guidance.js','targets.js','workspace.js','study.css','frame.js','chair.svg','index.html']),...product]);
  const remote = external ? new URL(external) : null;
  if (remote && (remote.protocol !== 'https:' || remote.origin !== external)) throw Error('Use an HTTPS origin without a trailing slash');
  let studyOrigin,teamOrigin;
  const rehearsals = new Map();
  const timers = new Map();
  function expire(code) {
    clearTimeout(timers.get(code));
    timers.delete(code);
    rehearsals.delete(code);
  }
  async function serve(team, target) {
    const server = http.createServer(async (req,res) => {
      const fileMap = team ? forTeam : forStudy;
      const send = (status,value) => {
        res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});
        res.end(JSON.stringify(value));
      };
      try {
        const localHost = '127.0.0.1:'+server.address().port;
        const host = req.headers.host;
        const proxied = !team && remote && host === remote.host;
        check(host === localHost || proxied,403);
        const origin = proxied ? remote.origin : 'http://'+localHost;
        const url = new URL(req.url,origin);
        check(url.origin === origin,403);
        const path = url.pathname;
        const frame = !team && path.startsWith('/prototype/');
        res.setHeader('Cache-Control','no-store');
        res.setHeader('Referrer-Policy','no-referrer');
        res.setHeader('X-Content-Type-Options','nosniff');
        res.setHeader('X-Frame-Options',frame?'SAMEORIGIN':'DENY');
        res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
        res.setHeader('Content-Security-Policy', `default-src 'self'; frame-ancestors ${frame?"'self'":"'none'"}; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self' ${frame?"'unsafe-inline'":""}; object-src 'none'; base-uri 'none'; form-action 'self'`);
        const write = req.method === 'POST';
        check(write || req.method === 'GET',405);
        if (write) check(req.headers.origin === origin,403);
        if (team && path === '/api/demo' && !write) {
          return send(200,{simulated:true,study:{...pilot,slug:'demo'},events,starts,outcomes,
            sessions:examples(pilot,cleanSession),rehearsals:[...rehearsals.values()].reverse(),
            rehearsalURL:remote ? null : studyOrigin+'/s/pilot?rehearsal=1'});
        }
        if (!team && !remote && path==='/api/rehearsal' && write) {
          const {id,...report} = cleanSession(await body(req),pilot);
          check(report.complete);
          const code = 'R'+id.slice(0,12);
          expire(code);
          if (rehearsals.size>=8) expire(rehearsals.keys().next().value);
          rehearsals.set(code,{...report,code,updated:new Date().toISOString()});
          timers.set(code,setTimeout(()=>expire(code),30*60*1000).unref());
          return send(200,{seq:report.seq,reportURL:teamOrigin+'/demo?report='+code});
        }
        if (team && path === '/api/team' && !write) {
          const studies = db.prepare('SELECT slug,active,spec FROM studies ORDER BY rowid DESC').all()
            .map(r=>({...JSON.parse(r.spec), slug:r.slug,active:!!r.active}));
          return send(200,{studies,templates,events,starts,outcomes,studyOrigin});
        }
        if (team && path === '/api/studies' && write) {
          const study = makeStudy(await body(req));
          const slug = randomBytes(12).toString('hex');
          db.prepare('INSERT INTO studies(slug,spec) VALUES(?,?)').run(slug,JSON.stringify(study));
          return send(201,{slug});
        }
        const match = path.match(/^\/api\/study\/(pilot|[a-f0-9]{24})(\/sessions|\/active)?$/);
        if (match) {
          const [,slug,action] = match;
          const study = studyBySlug(slug);
          if (team && write && action === '/active') {
            const {active} = await body(req);
            check(typeof active === 'boolean');
            db.prepare('UPDATE studies SET active=? WHERE slug=?').run(+active, slug);
            return send(200,{active});
          }
          if (team && !write && action === '/sessions') {
            const rows = db.prepare('SELECT payload,started,updated FROM sessions WHERE study=? ORDER BY updated DESC').all(slug);
            return send(200,rows.map(r=> {
              const {id, ...rest} = JSON.parse(r.payload);
              return {...rest,code:id.slice(0,8),started:r.started,updated:r.updated};
            }));
          }
          if (!team && !write && !action) {
            check(study.active && study.revision === revision,410);
            return send(200,publicStudy(study));
          }
          if (!team && write && action === '/sessions') {
            const payload = await body(req);
            const {id,seq} = payload || {};
            check(typeof id==='string' && /^[a-f0-9]{32}$/.test(id));
            const previous = db.prepare('SELECT seq,payload FROM sessions WHERE study=? AND id=?').get(slug,id);
            const prior = previous && JSON.parse(previous.payload);
            const session = cleanSession(payload, study, prior);
            // Pausing stops new sessions. A participant in progress can still finish.
            check((studyBySlug(slug).active || previous) && study.revision === revision,410);
            if (previous && seq <= previous.seq) {
              check(seq === previous.seq && previous.payload === JSON.stringify(session),409);
              return send(200,{seq});
            }
            if (previous) {
              check(!prior.complete && prior.attempts.length <= session.attempts.length,409);
              prior.attempts.forEach((a,i)=>{
                const now = session.attempts[i];
                if (a.outcome) check(JSON.stringify(a) === JSON.stringify(now),409);
                else check(JSON.stringify(a.path) === JSON.stringify(now.path.slice(0,a.path.length)),409);
              });
            }
            const now = new Date().toISOString();
            db.prepare(`INSERT INTO sessions VALUES(?,?,?,?,?,?) ON CONFLICT(study,id) DO UPDATE SET
              seq=excluded.seq,payload=excluded.payload,updated=excluded.updated`)
              .run(slug,id,seq,JSON.stringify(session),now,now);
            return send(200,{seq});
          }
        }
        check(!write,404);
        const entry = team ? ['/', '/demo'].includes(path) : /^\/s\/(pilot|[a-f0-9]{24})$/.test(path);
        const file = entry ? '/index.html' : path;
        const content = fileMap.get(file);
        check(content && (entry || file !== '/index.html'),404);
        const type = types[extname(file)] || 'text/plain';
        const gzip = content.length > 2048 && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
        if (gzip && !assetCache.has(content)) assetCache.set(content,gzipSync(content));
        res.writeHead(200, {'Content-Type':type+(type.startsWith('text')?'; charset=utf-8':''),...(gzip?{'Content-Encoding':'gzip'}:{})});
        res.end(gzip ? assetCache.get(content) : content);
      } catch (err) {
        if (!err.status) console.error(err.message);
        send(err.status || 500,{error:err.status === 410 ? 'Study unavailable' : 'Request failed'});
      }
    });
    await new Promise((resolve,reject)=>server.once('error',reject).listen(target,'127.0.0.1',resolve));
    return server;
  }
  const publicServer = await serve(false,port);
  studyOrigin = external || 'http://127.0.0.1:'+publicServer.address().port;
  let teamServer;
  try { teamServer = await serve(true,teamPort); }
  catch (err) { publicServer.close(); db.close(); throw err; }
  teamOrigin='http://127.0.0.1:'+teamServer.address().port;
  return {studyOrigin,teamOrigin,
    close:async()=>{for (const code of rehearsals.keys()) expire(code);await Promise.all([publicServer,teamServer].map(s=>new Promise(resolve=>s.close(resolve))));db.close();}};
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await start({port:Number(process.env.PORT||8931),teamPort:Number(process.env.TEAM_PORT||8932),
    external:process.env.STUDY_ORIGIN||'',folder:process.env.STUDY_DATA});
  console.log('Participant pilot  '+app.studyOrigin+'/s/pilot\nTeam workspace     '+app.teamOrigin+'/');
}
