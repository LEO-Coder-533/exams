// End-to-end check of the duplicate-attempt fix, driving headless Chrome over CDP.
// Serves /workspace/exams locally, seeds localStorage with the broken state found on
// 3ly's phone (two records, one attempt id), and checks the box shows one card.
const { spawn } = require('child_process');
const http = require('http');

const PORT = 8765;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const ID = 'at-mye9gaek01qpc';
const STUDENT = 'stmye9fxju8448e943f87aa6ff36d13b9b';

const fromExamPage = {
  id: ID, examId: 'science-full', subjectId: 'science',
  title: 'المنهج كله: علوم — الوحدات ١–٤ (امتحان شامل)', subject: 'علوم',
  count: 50, countWord: 'سؤال',
  startedAt: '2027-01-02T10:10:00.000Z', submittedAt: '2027-01-02T10:26:34.000Z',
  dueAt: '2027-01-02T10:10:00.000Z', seenAt: null,
  studentId: STUDENT, name: 'Aly Mohamed Shaban',
  score: 48, total: 50, wrong: ['7', '36'],
  review: [
    { n: 7, text: 'أى الغازات التالية بنى اللون وذو رائحة نفاذة وينتج عن احتراق نوع من الشوائب فى الوقود الحفرى؟', correct: 'ثانى أكسيد الكبريت', picked: 'أول أكسيد الكربون', unanswered: false },
    { n: 36, text: 'ما العامل البيئى الذى يمنع استمرار «النمو الأسى» للكائنات الحية إلى ما لا نهاية؟', correct: 'المقاومة البيئية', picked: 'الوفرة الغذائية', unanswered: false }
  ],
  answers: { 7: 'ب', 36: 'د' },
  submit: { action: 'submit' }, sendState: 'sent', sentAt: '2027-01-02T10:26:40.000Z'
};
const fromSite = {
  id: ID, examId: 'science-full', subjectId: 'science',
  title: 'المنهج كله: علوم — الوحدات ١–٤', subject: 'علوم',
  count: 50, countWord: 'سؤال',
  startedAt: '2027-01-02T10:10:00.000Z',
  score: 48, total: 50, wrong: ['7', '36'],
  seenAt: null, name: 'Aly Mohamed Shaban'
};

function get(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve(body));
    }).on('error', reject);
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.waiting = new Map(); this.events = []; }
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
      } else cdp.events.push(msg);
    };
    return cdp;
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expr) {
    const r = await this.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  }
}

(async () => {
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', '/workspace/exams'], { stdio: 'ignore' });
  const chrome = spawn('google-chrome', [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--remote-debugging-port=9333',
    '--user-data-dir=/tmp/cdp-profile-' + Date.now(), '--window-size=390,844', 'about:blank'
  ], { stdio: 'ignore' });

  const cleanup = () => { try { chrome.kill(); } catch (e) {} try { server.kill(); } catch (e) {} };

  try {
    let targets = null;
    for (let i = 0; i < 40; i++) {
      try { targets = JSON.parse(await get('http://127.0.0.1:9333/json/list')); if (targets.length) break; } catch (e) {}
      await sleep(250);
    }
    if (!targets || !targets.length) throw new Error('chrome did not start');
    const page = targets.find((t) => t.type === 'page') || targets[0];
    const cdp = await CDP.connect(page.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');

    // 1. seed the broken state
    await cdp.send('Page.navigate', { url: ORIGIN + '/index.html' });
    await sleep(1500);
    await cdp.eval(`localStorage.clear();
      localStorage.setItem('exams.identity', JSON.stringify({name:'Aly Mohamed Shaban', studentId:'${STUDENT}', savedAt:'2027-01-02T10:00:00.000Z'}));
      localStorage.setItem('exams.device', 'dkae3cc10f7cc2f92d9fce41863332405b');
      localStorage.setItem('exams.attempts', ${JSON.stringify(JSON.stringify([fromExamPage, fromSite]))});
      'seeded'`);

    // 2. open the box
    await cdp.send('Page.navigate', { url: ORIGIN + '/index.html#/box' });
    await sleep(2500);

    const cards = await cdp.eval(`document.querySelectorAll('.result-card').length`);
    const titles = await cdp.eval(`Array.from(document.querySelectorAll('.result-card .card-title')).map(function(n){return n.textContent})`);
    const metas = await cdp.eval(`Array.from(document.querySelectorAll('.result-card .card-meta')).map(function(n){return n.textContent})`);
    const statuses = await cdp.eval(`Array.from(document.querySelectorAll('.result-card .result-status')).map(function(n){return n.textContent})`);
    const stored = await cdp.eval(`JSON.parse(localStorage.getItem('exams.attempts')||'[]').map(function(a){return {id:a.id, hasAnswers: !!a.answers, score: a.score, title: a.title, submittedAt: a.submittedAt}})`);

    // 3. open the review card
    await cdp.eval(`document.querySelector('.result-card').click(); 'clicked'`);
    await sleep(1200);
    const sheetText = await cdp.eval(`(document.querySelector('#sheet-body')||document.body).innerText.replace(/\\s+/g,' ')`);

    console.log(JSON.stringify({
      cards, titles, metas, statuses, stored,
      sheetHasYourAnswer: /إجابتك:/.test(sheetText),
      sheetSaysNoAnswer: /ماسبتش إجابة/.test(sheetText),
      sheetSnippet: sheetText.slice(0, 600)
    }, null, 2));

    // 4. start a brand-new attempt from the site and make sure only one record appears
    await cdp.send('Page.navigate', { url: ORIGIN + '/index.html#/s/science' });
    await sleep(1200);
    await cdp.eval(`localStorage.setItem('exams.attempts','[]'); 'cleared'`);
    await cdp.send('Page.navigate', { url: ORIGIN + '/index.html#/s/science' });
    await sleep(1500);
    const tapped = await cdp.eval(`(function(){
      var cards = Array.from(document.querySelectorAll('.card'));
      var target = cards.filter(function(c){ return (c.textContent||'').indexOf('المنهج كله') !== -1; })[0];
      if (!target) return 'no card';
      target.click(); return 'opened';
    })()`);
    await sleep(900);
    const startBtn = await cdp.eval(`(function(){
      var b = Array.from(document.querySelectorAll('.sheet-start')).filter(function(n){return n.offsetParent!==null})[0];
      if (!b) return 'no start';
      b.click(); return 'started';
    })()`);
    await sleep(3000);
    const url = await cdp.eval(`location.href`);
    const localAfterStart = await cdp.eval(`JSON.parse(localStorage.getItem('exams.attempts')||'[]').map(function(a){return {id:a.id, studentId:a.studentId, title:a.title, answers: !!a.answers}})`);

    console.log(JSON.stringify({ tapped, startBtn, url, localAfterStart }, null, 2));

    // 5. answer two questions and submit (no network: endpoint blanked so nothing hits the sheet)
    const submitState = await cdp.eval(`(function(){
      window.RESULTS_ENDPOINT = '';
      var opt = document.querySelector('.opt, .choice, [data-opt], .q-opt');
      return document.body.innerText.slice(0, 200);
    })()`);
    console.log('exam page text:', JSON.stringify(submitState));
  } finally {
    cleanup();
  }
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
