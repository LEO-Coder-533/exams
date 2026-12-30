/* اختبار كود Apps Script (code.gs) من غير جوجل: بنحاكي الشيت والكاش والقفل،
   وبعدين بنشغّل نفس الأكشنز اللي الموقع ولوحة المعلّم بينادوا عليها.
   التشغيل: node test/mock-run.js */

"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "code.gs"), "utf8");

/* ---------- محاكاة الشيت ---------- */

function makeSheet(name) {
  const rows = [];
  const sheet = {
    name,
    rows,
    frozen: 0,
    getLastRow() { return rows.length; },
    getLastColumn() { return rows.reduce((w, r) => Math.max(w, r.length), 0); },
    getMaxColumns() { return 26; },
    setFrozenRows(n) { sheet.frozen = n; },
    appendRow(values) {
      if (!rows.length) rows.push(values.slice());
      else rows.push(values.slice());
    },
    getRange(r, c, nr, nc) {
      nr = nr === undefined ? 1 : nr;
      nc = nc === undefined ? 1 : nc;
      return {
        getValues() {
          const out = [];
          for (let i = 0; i < nr; i++) {
            const row = [];
            for (let j = 0; j < nc; j++) {
              const src = rows[r - 1 + i] || [];
              row.push(src[c - 1 + j] === undefined ? "" : src[c - 1 + j]);
            }
            out.push(row);
          }
          return out;
        },
        setValues(values) {
          for (let i = 0; i < values.length; i++) {
            const target = r - 1 + i;
            while (rows.length <= target) rows.push([]);
            for (let j = 0; j < values[i].length; j++) {
              const col = c - 1 + j;
              while (rows[target].length < col) rows[target].push("");
              rows[target][col] = values[i][j];
            }
          }
        },
        setValue(v) { this.setValues([[v]]); },
        setNumberFormat() {}
      };
    }
  };
  return sheet;
}

const sheets = {};
function book() {
  return {
    getSheetByName(name) { return sheets[name] || null; },
    insertSheet(name) {
      const sheet = makeSheet(name);
      sheets[name] = sheet;
      return sheet;
    },
    getSheets() { return Object.keys(sheets).map((k) => sheets[k]); },
    getActiveSheet() { return Object.keys(sheets).map((k) => sheets[k])[0] || null; }
  };
}

/* ---------- محاكاة باقي خدمات Apps Script ---------- */

const cacheStore = {};
const propsStore = {};
const cache = {
  get(key) { return Object.prototype.hasOwnProperty.call(cacheStore, key) ? cacheStore[key] : null; },
  put(key, value) { cacheStore[key] = String(value); },
  remove(key) { delete cacheStore[key]; }
};

function pad(n) { return String(n).padStart(2, "0"); }

let uuidSeq = 0;

const sandbox = {
  console,
  JSON,
  Date,
  Math,
  String,
  Number,
  Array,
  Object,
  isFinite,
  SpreadsheetApp: {
    openById: () => book(),
    getSpreadsheetTimeZone: () => "Africa/Cairo"
  },
  CacheService: { getScriptCache: () => cache },
  LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
  PropertiesService: {
    getScriptProperties: () => ({
      getProperty: (k) => (Object.prototype.hasOwnProperty.call(propsStore, k) ? propsStore[k] : null),
      setProperty: (k, v) => { propsStore[k] = String(v); },
      deleteProperty: (k) => { delete propsStore[k]; }
    })
  },
  Utilities: {
    getUuid: () => "0123456789abcdef0123456789abcde" + (uuidSeq++),
    formatDate(date, tz, fmt) {
      const d = new Date(date.getTime() + 2 * 3600 * 1000); /* القاهرة UTC+2 */
      if (fmt === "yyyy-MM-dd HH:mm:ss") {
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
          `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
      }
      if (fmt === "yyyy-MM-dd") {
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
      }
      if (fmt === "yyyy-MM-dd HH:mm") {
        return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ` +
          `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
      }
      return String(date);
    }
  },
  ContentService: {
    MimeType: { JSON: "application/json" },
    createTextOutput(text) {
      return {
        text,
        setMimeType() { return this; },
        getContent() { return this.text; }
      };
    }
  },
  Logger: { log: () => {} }
};

vm.createContext(sandbox);
vm.runInContext(source, sandbox, { filename: "code.gs" });

/* ---------- أدوات الاختبار ---------- */

let failures = 0;
function check(label, ok, extra) {
  if (ok) {
    console.log("PASS  " + label);
  } else {
    failures++;
    console.log("FAIL  " + label + (extra === undefined ? "" : "  →  " + JSON.stringify(extra)));
  }
}

function post(body) {
  const out = sandbox.doPost({ postData: { contents: JSON.stringify(body) } });
  return JSON.parse(out.getContent());
}

function get(params) {
  const out = sandbox.doGet({ parameter: params || {} });
  return JSON.parse(out.getContent());
}

const STUDENT = "st-0123456789abcdef";

/* ---------- 0. ورقة «أوراق»: الأسئلة والإجابات الصح ----------
   الأسئلة والإجابات مش في الريبو (ده الهدف). الاختبار بياخدها من ملف
   الصفوف اللي بيعمله scripts/split-papers.js أو من PAPERS_ROWS. */
const rowsFile = process.env.PAPERS_ROWS || "/tmp/papers-sheet-rows.json";
let paperRows = [];
if (fs.existsSync(rowsFile)) {
  paperRows = JSON.parse(fs.readFileSync(rowsFile, "utf8"));
  if (!Array.isArray(paperRows)) paperRows = paperRows.values || [];
}
if (paperRows.length) {
  const paperSheet = sandbox.papersSheet_();
  paperSheet.getRange(2, 1, paperRows.length, 9).setValues(paperRows);
}
check("ورقة «أوراق» اتقرت من ملف الصفوف", paperRows.length > 0, paperRows.length);

/* ---------- 1. السكريبت عايش ورقم النسخة ١٥ ---------- */
const alive = get({});
const SCRIPT_VERSION_EXPECTED = /var SCRIPT_VERSION = '(\d+)'/.exec(require("fs").readFileSync(require("path").join(__dirname, "..", "code.gs"), "utf8"))[1];
check("doGet بيرد alive ونسخة السكريبت", alive.ok === true && alive.version === SCRIPT_VERSION_EXPECTED, alive);

/* ---------- 2. كلمة السر ---------- */
const noPass = post({ action: "adminLogin", password: "x" });
check("من غير كلمة سر في السكريبت: no_password_set",
  noPass.ok === false && noPass.error === "no_password_set", noPass);

sandbox.TEACHER_PASSWORD = "pass-1234";
const wrong = post({ action: "adminLogin", password: "nope" });
check("كلمة سر غلط: wrong_password", wrong.ok === false && wrong.error === "wrong_password", wrong);

const login = post({ action: "adminLogin", password: "pass-1234" });
check("كلمة سر صح: توكن", login.ok === true && typeof login.token === "string" && login.token.length >= 32, login);
const token = login.token;

/* ---------- 3. رسالة من طالب ---------- */
const sent = post({
  action: "msg",
  name: "طالب تجربة",
  kind: "غلط في امتحان",
  exam: "مراجعة شاملة — الوحدة الرابعة (70 سؤال)",
  text: "السؤال ١٢ فيه اختيارين صح",
  studentId: STUDENT
});
check("msg: الرسالة اتقبلت", sent.ok === true && sent.version === SCRIPT_VERSION_EXPECTED, sent);

const msgSheet = sheets["رسايل"];
check("ورقة «رسايل» اتعملت بعناوينها",
  !!msgSheet && msgSheet.rows.length === 2 && msgSheet.rows[0].length === 9 &&
  msgSheet.rows[0][0] === "التاريخ والوقت" && msgSheet.rows[0][4] === "الرسالة",
  msgSheet && msgSheet.rows[0]);
check("صف الرسالة فيه الاسم والنوع والامتحان والنص",
  !!msgSheet && msgSheet.rows[1][1] === "طالب تجربة" && msgSheet.rows[1][2] === "غلط في امتحان" &&
  msgSheet.rows[1][4] === "السؤال ١٢ فيه اختيارين صح" && msgSheet.rows[1][5] === STUDENT,
  msgSheet && msgSheet.rows[1]);

/* ---------- 4. الحماية ---------- */
const fast = post({ action: "msg", name: "طالب تجربة", text: "تاني على طول", studentId: STUDENT });
check("رسالة تانية على طول: too_fast", fast.ok === false && fast.error === "too_fast", fast);

const short = post({ action: "msg", name: "طالب تجربة", text: "ا", studentId: "st-ffffffffffffffff" });
check("رسالة قصيرة أوي: short_message", short.ok === false && short.error === "short_message", short);

const noName = post({ action: "msg", name: "", text: "رسالة", studentId: "st-ffffffffffffffff" });
check("من غير اسم: missing_name", noName.ok === false && noName.error === "missing_name", noName);

const noId = post({ action: "msg", name: "طالب", text: "رسالة", studentId: "x" });
check("من غير معرّف جهاز: no_id", noId.ok === false && noId.error === "no_id", noId);

const oddKind = post({
  action: "msg", name: "طالب ٢", kind: "حاجة غريبة", text: "نوع مش معروف",
  studentId: "st-aaaaaaaaaaaaaaaa"
});
check("نوع مش معروف بيتكتب «رسالة»",
  oddKind.ok === true && sheets["رسايل"].rows[2][2] === "رسالة", oddKind);

/* ---------- 5. الرسايل للوحة المعلّم ---------- */
const noAuth = post({ action: "messages" });
check("messages من غير توكن: need_password", noAuth.ok === false && noAuth.error === "need_password", noAuth);

const listMsgs = post({ action: "messages", token });
check("messages بالتوكن: بيرجّع الرسايل", listMsgs.ok === true && listMsgs.count === 2, listMsgs.count);
check("الرسايل الأحدث الأول",
  listMsgs.rows && listMsgs.rows[0] && listMsgs.rows[0].name === "طالب ٢", listMsgs.rows && listMsgs.rows[0]);
check("الرسالة راجعة بنصها ونوعها ووقتها",
  listMsgs.rows[1] && listMsgs.rows[1].text === "السؤال ١٢ فيه اختيارين صح" &&
  listMsgs.rows[1].kind === "غلط في امتحان" && /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(listMsgs.rows[1].at),
  listMsgs.rows[1]);

/* ---------- 6. save مرفوض خالص (v16) ---------- */
const saved = post({
  action: "save", name: "طالب تجربة", exam: "امتحان تجربة", total: 10, score: 8,
  studentId: STUDENT, attemptId: "at-test-0001", wrong: [2, 5]
});
check("save: مرفوض حتى من غير إجابات", saved.ok === false && saved.error === "use_submit", saved);

const savedWithAnswers = post({
  action: "save", name: "طالب تجربة", exam: "امتحان تجربة", examId: "science-u1-chem",
  total: 10, score: 10, studentId: STUDENT, attemptId: "at-test-0002", answers: {}, wrong: []
});
check("save: مرفوض كمان لو بعت answers فاضية",
  savedWithAnswers.ok === false && savedWithAnswers.error === "use_submit", savedWithAnswers);

check("مفيش أي صف اتكتب من save",
  !sheets["النتائج"] || sheets["النتائج"].rows.length <= 1,
  sheets["النتائج"] && sheets["النتائج"].rows.length);

/* ---------- 7. نص فيه HTML بيتخزن زي ما هو (العرض هو اللي بيهرب) ---------- */
post({
  action: "msg", name: "طالب ٣", kind: "اقتراح",
  text: "<b>عايز</b> امتحان تاني\nوفيه سطر جديد", studentId: "st-bbbbbbbbbbbbbbbb"
});
const raw = sheets["رسايل"].rows[3];
check("الرسالة بتتخزن نص زي ما هو + السطر الجديد فاضل",
  raw[4] === "<b>عايز</b> امتحان تاني\nوفيه سطر جديد", raw[4]);

/* ---------- 8. رد المعلّم والطالب بيشوفه ---------- */
const msgId = sheets["رسايل"].rows[1][8];
check("صف الرسالة فيه معرّف رسالة", typeof msgId === "string" && msgId.indexOf("msg-") === 0, msgId);

const replied = post({ action: "reply", token, id: msgId, text: "شكرًا يا بطل، هصلّح السؤال." });
check("reply بالتوكن: اتقبل", replied.ok === true && !!replied.at, replied);

const afterReply = post({ action: "messages", token });
const repliedRow = (afterReply.rows || []).filter((r) => r.id === msgId)[0];
check("الرد اتخزن في نفس صف الرسالة",
  !!repliedRow && repliedRow.reply === "شكرًا يا بطل، هصلّح السؤال." && !!repliedRow.repliedAt,
  repliedRow);

const noAuthReply = post({ action: "reply", id: msgId, text: "من غير توكن" });
check("reply من غير توكن: need_password", noAuthReply.ok === false && noAuthReply.error === "need_password", noAuthReply);

const badReply = post({ action: "reply", token, id: "msg-nope", text: "رسالة مش موجودة" });
check("reply على معرّف مش موجود: no_message", badReply.ok === false && badReply.error === "no_message", badReply);

const mineMsgs = post({ action: "mine_msgs", studentId: STUDENT });
check("mine_msgs: الطالب بيشوف رسالته", mineMsgs.ok === true && mineMsgs.count === 1, mineMsgs.count);
check("mine_msgs: الرد ظاهر للطالب",
  mineMsgs.rows && mineMsgs.rows[0] && mineMsgs.rows[0].reply === "شكرًا يا بطل، هصلّح السؤال." &&
  mineMsgs.rows[0].kind === "غلط في امتحان",
  mineMsgs.rows && mineMsgs.rows[0]);

const otherStudent = post({ action: "mine_msgs", studentId: "st-bbbbbbbbbbbbbbbb" });
check("mine_msgs: طالب تاني مايشوفش رسايل غيره",
  otherStudent.ok === true && otherStudent.rows.length === 1 && otherStudent.rows[0].text.indexOf("عايز") > -1,
  otherStudent.rows && otherStudent.rows[0]);

/* ---------- 9. السقف العام: لو حد غرق الشيت، الرسايل الجديدة بتترفض ---------- */
cacheStore["msgTotal"] = "300";
const flooded = post({
  action: "msg", name: "طالب ٤", kind: "اقتراح", text: "رسالة والسقف كامل",
  studentId: "st-cccccccccccccccc"
});
check("السقف العام بيرفض: too_many", flooded.ok === false && flooded.error === "too_many", flooded);
delete cacheStore["msgTotal"];

/* ---------- 10. التصحيح على السيرفر (v15) ---------- */
if (paperRows.length) {
  const byExam = {};
  paperRows.forEach((row) => {
    if (!row[0]) return;
    (byExam[row[0]] = byExam[row[0]] || []).push(row);
  });
  const listIds = Object.keys(byExam);

  const papersList = get({ action: "papers" });
  check("papers: بيرجّع كل الأوراق ببصمتها",
    papersList.ok === true && papersList.count === listIds.length &&
    papersList.exams.every((e) => e.count > 0 && /^[0-9a-f]{8}$/.test(e.sig)),
    papersList.count);

  const one = get({ action: "paper", exam: listIds[0] });
  check("paper: بيرجّع الأسئلة من غير أي إجابة صح",
    one.ok === true && one.paper.questions.length === byExam[listIds[0]].length &&
    one.paper.questions.every((q) => q.correct === undefined && q.options.length >= 2),
    one.ok);
  check("paper: البصمة زي اللي في papers",
    one.ok === true && one.paper.sig === (papersList.exams.filter((e) => e.id === listIds[0])[0] || {}).sig,
    one.ok && one.paper.sig);

  function answersFor(examId, wrongCount) {
    const rows = byExam[examId];
    const answers = {};
    let wrongLeft = wrongCount || 0;
    rows.forEach((row) => {
      const n = Number(row[1]);
      const correct = Number(row[4]);
      const options = JSON.parse(row[3] || "[]");
      if (wrongLeft > 0) {
        answers[n] = (correct + 1) % options.length;
        wrongLeft--;
      } else {
        answers[n] = correct;
      }
    });
    return answers;
  }
  const sigOf = (id) => (papersList.exams.filter((e) => e.id === id)[0] || {}).sig;
  const totalOf = (id) => byExam[id].length;

  const full = post({
    action: "submit", exam: listIds[0], sig: sigOf(listIds[0]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0001",
    answers: answersFor(listIds[0], 0)
  });
  check("submit: كل الإجابات صح = الدرجة الكاملة",
    full.ok === true && full.score === totalOf(listIds[0]) && full.total === totalOf(listIds[0]) &&
    full.wrong.length === 0 && full.review.length === 0,
    { score: full.score, total: full.total, wrong: full.wrong });

  const partly = post({
    action: "submit", exam: listIds[1], sig: sigOf(listIds[1]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0002",
    answers: answersFor(listIds[1], 3)
  });
  check("submit: ٣ غلط = الدرجة ناقصة ٣ والغلط راجع بأرقامه",
    partly.ok === true && partly.score === totalOf(listIds[1]) - 3 &&
    partly.wrong.length === 3 && partly.review.length === 3,
    { score: partly.score, total: partly.total, wrong: partly.wrong });
  check("submit: «اعرف غلطك» بيرجّع نص السؤال والإجابة الصح وإجابة الطالب",
    partly.ok === true && partly.review.every((r) => r.text && r.correct && r.picked),
    partly.review && partly.review[0]);

  const rowAfter = sheets["النتائج"].rows.length;
  const dup = post({
    action: "submit", exam: listIds[1], sig: sigOf(listIds[1]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0002",
    answers: answersFor(listIds[1], 3)
  });
  check("submit: نفس المحاولة تاني = duplicate ومفيش صف جديد",
    dup.ok === true && dup.duplicate === true && sheets["النتائج"].rows.length === rowAfter, dup);

  const rowsBefore = sheets["النتائج"].rows.length;
  const stale = post({
    action: "submit", exam: listIds[0], sig: "00000000",
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0003",
    answers: answersFor(listIds[0], 0)
  });
  check("submit: بصمة غلط = paper_mismatch ومفيش صف",
    stale.ok === false && stale.error === "paper_mismatch" && sheets["النتائج"].rows.length === rowsBefore, stale);

  const noSig = post({
    action: "submit", exam: listIds[0], name: "طالب تجربة", studentId: STUDENT,
    attemptId: "at-paper-0004", answers: answersFor(listIds[0], 0)
  });
  check("submit: من غير بصمة = no_sig", noSig.ok === false && noSig.error === "no_sig", noSig);

  const unknown = post({
    action: "submit", exam: "no-such-exam", sig: "00000000", name: "طالب تجربة",
    studentId: STUDENT, attemptId: "at-paper-0005", answers: {}
  });
  check("submit: امتحان مش موجود = unknown_exam", unknown.ok === false && unknown.error === "unknown_exam", unknown);

  const fakeSave = post({
    action: "save", name: "طالب تجربة", exam: papersList.exams[0].title, total: totalOf(listIds[0]),
    score: totalOf(listIds[0]), studentId: STUDENT, attemptId: "at-fake-0001", wrong: []
  });
  check("save: درجة جاهزة من غير إجابات لامتحان معروف = use_submit",
    fakeSave.ok === false && fakeSave.error === "use_submit", fakeSave);

  const knownRow = sheets["النتائج"].rows.filter((r) => r[8] === "at-paper-0001")[0];
  check("صف الامتحان في الشيت فيه اسم الامتحان من الشيت والدرجة",
    !!knownRow && knownRow[2] === papersList.exams.filter((e) => e.id === listIds[0])[0].title &&
    Number(knownRow[3]) === totalOf(listIds[0]), knownRow);
  check("صف الامتحان فيه معرّف الامتحان (عمود ١٢)", !!knownRow && knownRow[11] === listIds[0], knownRow && knownRow[11]);

  const adminRows = post({ action: "list", token });
  const firstTitle = papersList.exams.filter((e) => e.id === listIds[0])[0].title;
  const listRow = (adminRows.rows || []).filter((r) => r.exam === firstTitle && r.score === totalOf(listIds[0]))[0];
  check("list بالتوكن: الصف ظاهر بالدرجة الصح",
    adminRows.ok === true && !!listRow && listRow.score === totalOf(listIds[0]) &&
    listRow.total === totalOf(listIds[0]) && listRow.percent === "100%",
    listRow);

  const mine = post({ action: "mine", studentId: STUDENT });
  check("mine: الطالب بيشوف محاولاته", mine.ok === true && mine.results.length === 2, mine.results && mine.results.length);

  /* المحاولة المكررة بإجابات مختلفة: لازم ترجّع الدرجة الأصلية، مش حساب جديد. */
  const dupChanged = post({
    action: "submit", exam: listIds[1], sig: sigOf(listIds[1]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0002",
    answers: answersFor(listIds[1], 0)
  });
  check("تكرار المحاولة بإجابات مختلفة: بيرجّع الدرجة الأصلية",
    dupChanged.ok === true && dupChanged.duplicate === true &&
    dupChanged.score === totalOf(listIds[1]) - 3 && dupChanged.review.length === 0,
    dupChanged);

  /* سؤال ماسابش عليه إجابة: مفيش إجابة صح في الرد. */
  const blanks = answersFor(listIds[2], 0);
  blanks[1] = null;
  blanks[2] = null;
  const withBlank = post({
    action: "submit", exam: listIds[2], sig: sigOf(listIds[2]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0006",
    deviceKey: "dkblank00000000000000000000000001", answers: blanks
  });
  const blankReview = (withBlank.review || []).filter((r) => r.n === 1 || r.n === 2);
  check("السؤال الفاضي: مفيش إجابة صح في الرد",
    withBlank.ok === true && blankReview.length === 2 &&
    blankReview.every((r) => r.correct === "" && r.unanswered === true),
    blankReview);

  /* البصمة القديمة (من غير النوع والمقطع) لسه مقبولة للصفحات اللي في الكاش. */
  const legacySig = (function () {
    let t = "";
    for (const row of byExam[listIds[3]]) {
      const options = JSON.parse(row[3] || "[]").map((o) => String(o).trim());
      t += row[1] + "\u0001" + String(row[2]).trim() + "\u0001" + options.join("\u0002") + "\u0003";
    }
    let h = 0x811c9dc5;
    for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return h.toString(16).padStart(8, "0");
  })();
  const legacy = post({
    action: "submit", exam: listIds[3], sig: legacySig,
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0007",
    deviceKey: "dklegacy0000000000000000000000001", answers: answersFor(listIds[3], 0)
  });
  check("البصمة القديمة مقبولة (فترة انتقال)", legacy.ok === true && legacy.score === totalOf(listIds[3]), legacy);

  /* من غير مفتاح جهاز (صفحة قديمة): مسار توافق بسقف صغير جدًا (٢ في اليوم). */
  const compat = [1, 2, 3].map((k) => post({
    action: "submit", exam: listIds[3], sig: sigOf(listIds[3]),
    name: "طالب توافق", studentId: "stcompat0001abcdef", attemptId: "at-compat-000" + k,
    answers: answersFor(listIds[3], 0)
  }));
  check("من غير مفتاح جهاز: أول اتنين عدّوا والتالت too_many",
    compat[0].ok === true && compat[1].ok === true &&
    compat[2].ok === false && compat[2].error === "too_many",
    compat.map((r) => r.ok === true ? "ok" : r.error));

  /* مفتاح الجهاز: النتايج مابتتقراش بمعرّف الطالب لوحده. */
  const DK = "dk0123456789abcdef0123456789abcdef";
  const withKey = post({
    action: "submit", exam: listIds[4], sig: sigOf(listIds[4]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0008",
    deviceKey: DK, answers: answersFor(listIds[4], 1)
  });
  check("submit بمفتاح جهاز: اتسجل", withKey.ok === true, withKey);
  const mineRight = post({ action: "mine", studentId: STUDENT, deviceKey: DK });
  const mineWrong = post({ action: "mine", studentId: STUDENT, deviceKey: "dkffffffffffffffffffffffffffffffff" });
  check("mine: بمفتاح الجهاز الصح بيرجّع المحاولة",
    mineRight.ok === true && mineRight.results.some((r) => r.attemptId === "at-paper-0008"),
    mineRight.results && mineRight.results.length);
  check("mine: بمفتاح جهاز غلط مابيرجّعش المحاولة",
    mineWrong.ok === true && !mineWrong.results.some((r) => r.attemptId === "at-paper-0008"),
    mineWrong.results && mineWrong.results.length);
  check("صف المحاولة فيه مفتاح الجهاز (عمود ١٣)",
    sheets["النتائج"].rows.some((r) => r[12] === DK), true);

  /* سقف التسليمات لنفس الجهاز. */
  let limited = null;
  for (let i = 0; i < 25 && !limited; i++) {
    const r = post({
      action: "submit", exam: listIds[0], sig: sigOf(listIds[0]),
      name: "طالب تجربة", studentId: "st-limit-0000000001", attemptId: "at-limit-" + i,
      answers: answersFor(listIds[0], 1)
    });
    if (r.error === "too_many") limited = r;
  }
  check("سقف التسليمات: too_many بعد عدد كبير في نفس الساعة", !!limited, limited);

  /* المحاولة المكررة بعد الوصول للسقف: لازم ترجّع الدرجة الأصلية مش too_many. */
  const dupAfterLimit = post({
    action: "submit", exam: listIds[1], sig: sigOf(listIds[1]),
    name: "طالب تجربة", studentId: STUDENT, attemptId: "at-paper-0002",
    answers: answersFor(listIds[1], 3)
  });
  check("محاولة مسجلة قبل السقف: بترجّع الدرجة الأصلية مش too_many",
    dupAfterLimit.ok === true && dupAfterLimit.duplicate === true &&
    dupAfterLimit.score === totalOf(listIds[1]) - 3, dupAfterLimit);
}

console.log("\n" + (failures ? failures + " فشل" : "كله عدّى"));
process.exit(failures ? 1 : 0);
