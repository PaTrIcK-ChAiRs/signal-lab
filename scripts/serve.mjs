/**
 * 本地静态服务器：把已经构建好的 dist/ 挂到 http://127.0.0.1:5173
 *
 * 为什么要有这个文件：
 *   vite dev server 是开发者用的，它带 HMR、watcher、esbuild 服务进程，
 *   一旦终端/会话结束就被系统带走（退出码 0x40010004）。用户每次开机重来都打不开页面。
 *   只是「看成品」的话根本不需要 dev server，一个几十行的静态文件服务器就够了：
 *   没有 watcher、没有 esbuild、没有子进程，关掉终端也活着，开机自启也不会崩。
 *
 * 用法：
 *   node scripts/serve.mjs          启动并自动打开浏览器
 *   node scripts/serve.mjs --silent 不打开浏览器（给开机自启用）
 */
import { createServer, request } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { spawn } from 'node:child_process';

const root = resolve(import.meta.dirname, '..');
const dist = join(root, 'dist');
const PREFERRED = 5173;
const MAX_TRIES = 8;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.map': 'application/json; charset=utf-8',
};

/** 把 URL 路径翻成一个一定落在 dist/ 里面的绝对路径。越界返回 null。 */
const safeJoin = (urlPath) => {
  const clean = decodeURIComponent(urlPath.split('?')[0].split('#')[0]);
  const full = resolve(dist, '.' + normalize(clean));
  return full === dist || full.startsWith(dist + sep) ? full : null;
};

const send = (res, code, body, headers = {}) => {
  res.writeHead(code, { 'Cache-Control': 'no-cache', ...headers });
  res.end(body);
};

const handler = async (req, res) => {
  try {
    let target = safeJoin(req.url || '/');
    if (!target) return send(res, 403, 'forbidden');

    let info = await stat(target).catch(() => null);
    if (info?.isDirectory()) {
      target = join(target, 'index.html');
      info = await stat(target).catch(() => null);
    }
    // 哈希路由不需要回退，但直接敲 /lesson 这类路径时给个首页更友好
    if (!info) {
      target = join(dist, 'index.html');
      info = await stat(target).catch(() => null);
      if (!info) return send(res, 404, 'dist/index.html 不存在，先跑一次构建');
    }

    const body = await readFile(target);
    send(res, 200, body, { 'Content-Type': MIME[extname(target).toLowerCase()] || 'application/octet-stream' });
  } catch (err) {
    send(res, 500, String(err));
  }
};

/**
 * 端口被占时依次往后试；占用无妨，只要不是我们的页面就让位。
 *
 * 开机自启和手动双击可能几乎同时发生，两边都通过了 alreadyServing 检查、
 * 然后一起 listen，其中一份必然 EADDRINUSE。所以端口冲突时再探一次：
 * 如果占着的是我们自己，说明另一份已经起来了，直接复用它的端口收工，
 * 不要让书签里的 5173 悄悄变成 5174。
 *
 * 返回 { port, existing }：existing 表示端口上是早就跑着的另一份自己。
 */
const listen = async (server, port, tries = 0) => {
  try {
    const p = await new Promise((ok, fail) => {
      const onError = (err) => {
        server.off('listening', onListening);
        fail(err);
      };
      const onListening = () => {
        server.off('error', onError);
        ok(port);
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(port, '127.0.0.1');
    });
    return { port: p, existing: false };
  } catch (err) {
    if (err.code !== 'EADDRINUSE') throw err;
    if (await alreadyServing(port)) return { port, existing: true };
    if (tries >= MAX_TRIES) throw err;
    return listen(server, port + 1, tries + 1);
  }
};

/**
 * 5173 上是不是已经有一份自己在跑。
 *
 * 开机自启 + 用户手动双击，两份同时启动是常事；端口顺延虽然能避开冲突，
 * 但用户书签里存的是 5173，落到 5174 就打不开了。所以先探一下：
 * 如果应答的是我们这个页面，直接告诉用户地址，不再起第二份。
 */
const alreadyServing = (port) =>
  new Promise((ok) => {
    const req = request({ host: '127.0.0.1', port, path: '/', timeout: 700 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 4000) res.destroy();
      });
      res.on('end', () => ok(body.includes('信号实验室')));
      res.on('close', () => ok(body.includes('信号实验室')));
    });
    req.on('timeout', () => { req.destroy(); ok(false); });
    req.on('error', () => ok(false));
    req.end();
  });

const open = (url) => {
  // 用 start 走系统默认浏览器；失败也不影响服务本身
  try {
    spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  } catch {
    /* 打不开就算了，URL 已经打印出来了 */
  }
};

const main = async () => {
  const silent = process.argv.includes('--silent');
  const exists = await stat(join(dist, 'index.html')).catch(() => null);
  if (!exists) {
    console.error('dist/ 里没有 index.html。先跑一次构建（双击 scripts\\build.cmd）。');
    process.exit(1);
  }

  // 已经有一份在跑：不再起第二份，直接把地址打开即可
  if (await alreadyServing(PREFERRED)) {
    const url = `http://127.0.0.1:${PREFERRED}/`;
    console.log('');
    console.log('  信号实验室已经在运行');
    console.log(`  ${url}`);
    console.log('');
    if (!silent) open(url);
    return;
  }

  const server = createServer(handler);
  const { port, existing } = await listen(server, PREFERRED);
  const url = `http://127.0.0.1:${port}/`;

  // 抢占时输给了另一份自己：端口上已经有页面了，什么都不用做
  if (existing) {
    console.log('');
    console.log('  信号实验室已经在运行');
    console.log(`  ${url}`);
    console.log('');
    if (!silent) open(url);
    return;
  }

  console.log('');
  console.log('  信号实验室已启动');
  console.log(`  ${url}`);
  console.log('');
  console.log('  这个窗口可以最小化，但别关：关掉服务就停了。');
  console.log('  想停止服务，直接关掉这个窗口（或按 Ctrl+C）。');
  console.log('');

  if (!silent) open(url);
};

main().catch((err) => {
  console.error('启动失败：', err);
  process.exit(1);
});
