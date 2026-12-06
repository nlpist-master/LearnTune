// כלי בדיקה בלבד (לא חלק מהאפליקציה): מפעיל Chrome/Edge עם פרופיל זמני ושולט בו דרך
// Chrome DevTools Protocol (CDP), בלי תלויות – Node 24 כולל WebSocket מובנה.
// מאפשר לבדוק את האפליקציה כפי שהמשתמש פותח אותה: file:// בדפדפן אמיתי.
'use strict';
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const BROWSERS = {
  chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitFor(fn, timeoutMs = 15000, stepMs = 100) {
  const t0 = Date.now();
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() - t0 > timeoutMs) throw new Error('timeout waiting');
    await sleep(stepMs);
  }
}

async function launch(name, profileDir, { headless = true, extraArgs = [] } = {}) {
  profileDir = path.resolve(profileDir);
  fs.mkdirSync(profileDir, { recursive: true });
  const portFile = path.join(profileDir, 'DevToolsActivePort');
  try { fs.unlinkSync(portFile); } catch (e) { /* none */ }
  const args = [
    '--remote-debugging-port=0', `--user-data-dir=${profileDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    ...(headless ? ['--headless=new'] : []), ...extraArgs, 'about:blank'
  ];
  const proc = spawn(BROWSERS[name], args, { stdio: 'ignore' });
  const port = await waitFor(() => {
    try { return fs.readFileSync(portFile, 'utf8').split('\n')[0].trim(); } catch (e) { return null; }
  });
  const targets = await waitFor(async () => {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      return list.find((t) => t.type === 'page') ? list : null;
    } catch (e) { return null; }
  });
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const listeners = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { res, rej } = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
    } else if (msg.method) {
      listeners.forEach((l) => l(msg));
    }
  };
  const send = (method, params = {}) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  const consoleMsgs = [];
  listeners.push((m) => {
    if (m.method === 'Runtime.consoleAPICalled') consoleMsgs.push({ type: m.params.type, text: m.params.args.map((a) => a.value ?? a.description).join(' ') });
    if (m.method === 'Runtime.exceptionThrown') consoleMsgs.push({ type: 'exception', text: m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text });
    if (m.method === 'Log.entryAdded') consoleMsgs.push({ type: 'log-' + m.params.entry.level, text: m.params.entry.text });
  });
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');

  async function evaluate(expr, awaitPromise = true) {
    const r = await send('Runtime.evaluate', { expression: expr, awaitPromise, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  }
  async function navigate(url) {
    const loaded = new Promise((res) => listeners.push((m) => { if (m.method === 'Page.loadEventFired') res(); }));
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(10000)]);
  }
  async function click(x, y) {
    for (const type of ['mousePressed', 'mouseReleased']) {
      await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    }
  }
  async function clickSelector(sel) {
    const box = await evaluate(`(function(){var r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2};})()`);
    await click(box.x, box.y);
  }
  async function screenshot(file) {
    const r = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(file, Buffer.from(r.data, 'base64'));
  }
  async function close() {
    try { await send('Browser.close'); } catch (e) { /* closing */ }
    await new Promise((res) => { if (proc.exitCode !== null) return res(); proc.once('exit', res); setTimeout(res, 5000); });
  }
  return { send, evaluate, navigate, click, clickSelector, screenshot, close, consoleMsgs, proc };
}

function fileUrl(p) { return 'file:///' + path.resolve(p).replace(/\\/g, '/'); }

module.exports = { launch, fileUrl, sleep, waitFor, BROWSERS };
