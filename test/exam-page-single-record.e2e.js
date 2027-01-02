// Second check: one attempt started with a site-side placeholder record must stay ONE
// record after the exam page submits (exam.js adopts the placeholder instead of duplicating).
const { spawn } = require('child_process');
const http = require('http');

const PORT = 8766;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const STUDENT = 'stmye9fxju8448e943f87aa6ff36d13b9b';
const EXAM = 'science-full';

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => resolve(b)); }).on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
    const cdp = new CDP(ws);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && cdp.waiting.has(msg.id)) {
        const { resolve, reject } = cdp.waiting.get(msg.id);
        cdp.waiting.delete(msg.id);
        if (msg.error) reject(new Error(JSON.stringify(msg.error))); else resolve(msg.result);
      }
    };
    return cdp;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => { this.waiting.set(id, { resolve, reject }); this.ws.send(JSON.stringify({ id, method, params })); });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 300));
    return r.result.value;
  }
}

async function runCase(cdp, { id, seedPlaceholder }) {
  const draft = { examId: EXAM, studentId: STUDENT, answers: { 1: 0, 2: 1, 3: 2, 7: 1, 36: 3 }, encouraged: false, savedAt: new Date().toISOString() };
  const attempts = [];
  if (seedPlaceholder) {
    attempts.push({ id, examId: EXAM, subjectId: 'science', title: 'المنهج كله: علوم — الوحدات ١–٤', subject: 'علوم', count: 50, countWord: 'سؤال', startedAt: new Date().toISOString(), score: null, total: null, seenAt: null, name: 'Aly Mohamed Shaban' });
  }
  await cdp.send('Page.navigate', { url: ORIGIN + '/index.html' });
  await sleep(1200);
  await cdp.eval(`localStorage.clear();
    localStorage.setItem('exams.identity', JSON.stringify({name:'Aly Mohamed Shaban', studentId:'${STUDENT}', savedAt:'2027-01-02T10:00:00.000Z'}));
    localStorage.setItem('exams.device', 'dkae3cc10f7cc2f92d9fce41863332405b');
    localStorage.setItem('exams.attempts', ${JSON.stringify(JSON.stringify(attempts))});
    var d = {}; d[${JSON.stringify(id + '|' + EXAM + '|' + STUDENT)}] = ${JSON.stringify(draft)};
    localStorage.setItem('exams.drafts', JSON.stringify(d));
    'seeded'`);

  await cdp.send('Page.navigate', { url: `${ORIGIN}/exam.html?student=${STUDENT}&exam=${EXAM}&attempt=${id}` });
  await sleep(2500);
  // no network for the result: blank the endpoint so nothing reaches the real sheet
  await cdp.eval(`window.RESULTS_ENDPOINT = ''; document.getElementById('mode-all').click(); 'all'`);
  await sleep(400);
  await cdp.eval(`document.getElementById('next').click(); 'submit-tap'`);
  await sleep(600);
  const sheetGo = await cdp.eval(`(function(){
    var btns = Array.from(document.querySelectorAll('button')).filter(function(b){ return b.offsetParent !== null && /سلّم/.test(b.textContent||''); });
    if (!btns.length) return 'no go button';
    btns[btns.length-1].click(); return btns[btns.length-1].textContent;
  })()`);
  await sleep(1800);
  const result = await cdp.eval(`({
    attempts: JSON.parse(localStorage.getItem('exams.attempts')||'[]').map(function(a){return {id:a.id, studentId:a.studentId||'', hasAnswers: !!a.answers, sendState:a.sendState, submittedAt:a.submittedAt||'', title:a.title}}),
    doneText: (document.getElementById('screen')||document.body).innerText.replace(/\\s+/g,' ').slice(0,160)
  })`);
  return { id, sheetGo, result };
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/workspace/exams'], { stdio: 'ignore' });
  const chrome = spawn('google-chrome', ['--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9334', '--user-data-dir=/tmp/cdp-profile2-' + Date.now(), '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try { targets = JSON.parse(await get('http://127.0.0.1:9334/json/list')); if (targets.length) break; } catch (e) {}
      await sleep(250);
    }
    const cdp = await CDP.connect(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    const legacy = await runCase(cdp, { id: 'at-legacy0001', seedPlaceholder: true });   // placeholder with no studentId (his phone today)
    const modern = await runCase(cdp, { id: 'at-modern0001', seedPlaceholder: true });   // same, after app.js writes studentId
    console.log(JSON.stringify({ legacy, modern }, null, 2));
  } finally {
    try { chrome.kill(); } catch (e) {}
    try { server.kill(); } catch (e) {}
  }
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
