/**
 * 用 Chrome DevTools Protocol 驱动 Edge headless。
 *
 * 为什么不用 `msedge --screenshot`：那个模式没法执行 JS、没法设视口尺寸、
 * 也没法知道页面到底溢出到多宽。做视觉验证时，"量一下"比"看一眼"可靠得多。
 *
 * 用法：
 *   node scripts/cdp.mjs shot  <url> <width> <height> <out.png> [--full]
 *   node scripts/cdp.mjs eval  <url> <width> <height> <js表达式>
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const PORT = 9333;
const PROFILE = 'C:\\Users\\10787\\AppData\\Local\\Temp\\cdp-profile';

const [mode, url, wArg, hArg, ...rest] = process.argv.slice(2);
const width = Number(wArg) || 1280;
const height = Number(hArg) || 900;

if (existsSync(PROFILE)) {
  try {
    rmSync(PROFILE, { recursive: true, force: true });
  } catch {
    /* 上次没退干净就算了，Edge 会自己处理 */
  }
}

const edge = spawn(
  EDGE,
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--no-first-run',
    '--disable-extensions',
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    'about:blank',
  ],
  { stdio: 'ignore', detached: false }
);

const cleanup = () => {
  try {
    edge.kill();
  } catch {
    /* ignore */
  }
};
process.on('exit', cleanup);

const waitForDevtools = async () => {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      if (r.ok) return await r.json();
    } catch {
      /* 还没起来 */
    }
    await sleep(120);
  }
  throw new Error('DevTools 端口在 12 秒内没起来');
};

/** 极简 CDP 客户端：发命令、等 id 匹配的回复 */
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
}

const main = async () => {
  await waitForDevtools();

  const newTarget = await fetch(`http://127.0.0.1:${PORT}/json/new?about:blank`, {
    method: 'PUT',
  }).then((r) => r.json());

  const ws = new WebSocket(newTarget.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });

  const cdp = new CDP(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  // 用设备模拟而不是窗口尺寸：窗口尺寸在 headless 下会被浏览器 UI 挤占
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: 2,
    mobile: width < 600,
  });

  await cdp.send('Page.navigate', { url });
  await sleep(600);

  // 等字体与 rAF 稳定。KaTeX 字体加载完公式宽度会变，必须等。
  await cdp.send('Runtime.evaluate', {
    expression: 'document.fonts.ready',
    awaitPromise: true,
  });
  await sleep(700);

  if (mode === 'eval') {
    const expr = rest.join(' ');
    const r = await cdp.send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      console.log('EXCEPTION: ' + (r.exceptionDetails.exception?.description ?? ''));
    } else {
      console.log(JSON.stringify(r.result.value, null, 2));
    }
  } else {
    const out = rest[0];
    const full = rest.includes('--full');
    // 截图前可先跑一段 JS（模拟拖动滑块等交互），用于验证"拖了之后画面真的变"
    const jsArg = rest.find((a) => a.startsWith('--js='));
    if (jsArg) {
      const expr = jsArg.slice('--js='.length);
      await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true });
      await sleep(600);
    }

    let clip;
    if (full) {
      const m = await cdp.send('Page.getLayoutMetrics');
      const h = Math.ceil(m.cssContentSize.height);
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: h,
        deviceScaleFactor: 2,
        mobile: width < 600,
      });
      await sleep(400);
    }

    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      captureBeyondViewport: !!full,
      ...(clip ? { clip } : {}),
    });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, Buffer.from(shot.data, 'base64'));
    console.log(`saved ${out}`);
  }

  ws.close();
  cleanup();
  await sleep(200);
  process.exit(0);
};

main().catch((e) => {
  console.error('FAILED: ' + e.message);
  cleanup();
  process.exit(1);
});
