import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';

const root = fileURLToPath(new URL('../', import.meta.url));
const port = Number(process.env.QA_PORT ?? 18100);
const apiPort = Number(process.env.QA_API_PORT ?? 18101);
const seconds = Number(process.env.QA_SECONDS ?? 180);
if (!Number.isInteger(seconds) || seconds < 5) throw Error('QA_SECONDS must be an integer of at least 5 seconds');
const bind = process.env.QA_BIND ?? '127.0.0.1';
const publicOrigin = process.env.QA_PUBLIC_ORIGIN ? new URL(process.env.QA_PUBLIC_ORIGIN) : null;
if (bind !== '127.0.0.1' && !publicOrigin) throw Error('QA_PUBLIC_ORIGIN is required for public demo');
if (publicOrigin && (!['http:', 'https:'].includes(publicOrigin.protocol)
  || publicOrigin.href !== publicOrigin.origin + '/')) throw Error('QA_PUBLIC_ORIGIN must be an HTTP(S) origin');
const origin = publicOrigin?.origin ?? `http://127.0.0.1:${port}`;
const build = resolve(root, 'web/dist');
await Promise.all([stat(join(build, 'index.html')), stat(join(root, 'api/dist/main.js'))]);
const temp = await mkdtemp(join(tmpdir(), 'santa-postcard-qa-'));
const sessions = new Map();
const sessionLifetime = 30 * 60 * 1000;
const maxSessions = publicOrigin ? 8 : 1;

function sessionId(req) {
  if (!publicOrigin) return 'local';
  return req.headers.cookie?.match(/(?:^|; *)santa_demo=([a-f0-9-]{36})(?:;|$)/)?.[1];
}

async function stop(session) {
  const child = session.child;
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  }
  if (session.directory) await rm(session.directory, { recursive: true, force: true });
}

async function start(session) {
  await stop(session);
  session.data = null;
  session.directory = await mkdtemp(join(temp, 'round-'));
  const api = session.api;
  const closesAt = new Date(Date.now() + seconds * 1000).toISOString();
  const child = session.child = spawn(process.execPath, [join(root, 'api/dist/main.js')], {
    stdio: 'inherit',
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(session.port), BEHIND_PROXY: '0',
      DATABASE_PATH: join(session.directory, 'santa.sqlite'), REGISTRATION_CLOSES_AT: closesAt },
  });
  for (let attempt = 0; ; attempt++) {
    if (child.exitCode !== null || attempt >= 60) throw Error('QA API failed to start');
    const status = await fetch(api + '/api/status').catch(() => null);
    if (status?.ok) break;
    await delay(100);
  }
  const codes = [];
  for (const [name, wishes, budget] of [
    ['Анна Соколова', 'Книга о зимних путешествиях', 900],
    ['Мария Волкова', 'Чай или тёплые варежки', 1300],
  ]) {
    const result = await fetch(api + '/api/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ name, wishes, budget, giftUrl: 'https://example.com/' }),
    });
    if (!result.ok) throw Error('QA participant could not be created');
    codes.push({ name, code: (await result.json()).code });
  }
  session.data = { closesAt, codes };
}

function controls(session) {
  const format = new Intl.DateTimeFormat('ru', {
    timeZone: 'Europe/Moscow', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  return `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
  <title>Тестовая открытка</title><style>body{font:18px/1.5 system-ui;max-width:620px;margin:6vh auto;padding:0 20px;background:#f4dfb9;color:#274734}button{font:inherit}</style>
  <h1>Проверка Тайного Санты</h1>
  <p>Используйте вымышленные ФИО и пожелания. Тестовый розыгрыш длится ${seconds} с. Можно добавить свою заявку или использовать коды двух участников.</p>
  <form method="post" action="/qa/restart"><button>Начать новый тестовый розыгрыш</button></form>
  ${session ? `<p>Дедлайн ${format.format(new Date(session.closesAt))} МСК.</p>
    <ul>${session.codes.map(({name,code})=>`<li>${name} <code>${code}</code></li>`).join('')}</ul>
    <p><a href="/" target="_blank" rel="noopener">Открыть открытку в соседней вкладке</a></p>` : ''}
  </html>`;
}

const types = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg' };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(req.url, origin).pathname;
    res.setHeader('Cache-Control', 'no-store');
    const id = sessionId(req);
    let session = sessions.get(id);
    if (path === '/qa/restart' && req.method === 'POST' && req.headers.origin === origin) {
      if (session?.busy) return res.writeHead(409).end('Перезапуск уже выполняется.');
      if (publicOrigin && session && Date.now() - session.startedAt < 5000) {
        return res.writeHead(429).end('Подождите несколько секунд и начните заново.');
      }
      const key = publicOrigin ? (session ? id : randomUUID()) : 'local';
      if (!session) {
        if (sessions.size >= maxSessions) return res.writeHead(503).end('Все тестовые места заняты. Попробуйте позже.');
        const used = new Set([...sessions.values()].map(item => item.port));
        let nextPort = apiPort;
        while (used.has(nextPort)) nextPort += 1;
        session = { port: nextPort, api: `http://127.0.0.1:${nextPort}` };
        sessions.set(key, session);
      }
      session.busy = true;
      session.startedAt = Date.now();
      try {
        await start(session);
      } catch (error) {
        await stop(session);
        sessions.delete(key);
        throw error;
      } finally { session.busy = false; }
      if (publicOrigin) {
        const secure = publicOrigin.protocol === 'https:' ? '; Secure' : '';
        res.setHeader('Set-Cookie', `santa_demo=${key}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${sessionLifetime / 1000}`);
      }
      return res.writeHead(303, { Location: '/qa' }).end();
    }
    if (path === '/qa' || (path === '/' && !session?.data)) {
      return res.writeHead(200, { 'Content-Type': types['.html'] }).end(controls(session?.data));
    }
    if (!session?.data || session.busy) return res.writeHead(503).end('Откройте /qa и запустите демо.');
    if (path.startsWith('/api/')) {
      const headers = {};
      for (const name of ['content-type', 'idempotency-key']) if (req.headers[name]) headers[name] = req.headers[name];
      let body;
      if (req.method === 'POST') {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 32000) return res.writeHead(413).end();
          chunks.push(chunk);
        }
        body = Buffer.concat(chunks);
      }
      const result = await fetch(session.api + path, { method: req.method, headers, body });
      return res.writeHead(result.status, { 'Content-Type': result.headers.get('content-type') ?? 'application/json' })
        .end(Buffer.from(await result.arrayBuffer()));
    }
    const file = resolve(build, '.' + decodeURIComponent(path === '/' ? '/index.html' : path));
    if (!file.startsWith(build + sep) || !(await stat(file).catch(() => null))?.isFile()) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  } catch (error) {
    console.error(error);
    res.writeHead(503).end('Стенд не отвечает. Откройте /qa и запустите розыгрыш заново.');
  }
});
const expire = setInterval(async () => {
  if (!publicOrigin) return;
  for (const [id, session] of sessions) {
    if (session.busy || Date.now() - session.startedAt < sessionLifetime) continue;
    session.busy = true;
    try { await stop(session); } catch (error) { console.error(error); }
    finally { sessions.delete(id); }
  }
}, 30_000).unref();

server.listen(port, bind, () => console.log(`Тестовый стенд: ${origin}/qa`));
for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, async () => {
  clearInterval(expire);
  server.close();
  await Promise.all([...sessions.values()].map(stop));
  await rm(temp, { recursive: true, force: true });
  process.exit(0);
});
