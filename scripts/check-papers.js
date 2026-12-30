/* فحص قبل النشر:
   1) papers.js سليم (عدد الأسئلة، الترقيم، الاختيارات) ومفيهوش أي إجابة صح.
   2) ولا أي ملف بيتحمّل في المتصفح فيه مفتاح إجابات.
   3) اللي على السيرفر (سكريبت النتايج) هو نفسه اللي في papers.js: نفس العدد
      ونفس البصمة لكل امتحان — يعني نفس الأسئلة بنفس الترتيب.

   التشغيل: node scripts/check-papers.js [--offline]
   من غير --offline بيقارن مع الـendpoint الحقيقي (window.RESULTS_ENDPOINT في exams.js). */

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const offline = process.argv.includes("--offline");
const errors = [];

const context = { window: {}, fetch: typeof fetch === "function" ? fetch : null };
vm.createContext(context);
for (const file of ["exams.js", "papers.js"]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), "utf8"), context, { filename: file });
}
const data = context.window.EXAM_DATA;
const papers = context.window.EXAM_PAPERS || {};

/* نفس بصمة السكريبت (paperSig_ في code.gs و paperSig في exam.js):
   أسئلة الورقة + إصدار مفتاح الإجابة (rev) اللي build-papers.js بيحسبه. */
function paperSig(questions, rev) {
  let s = "";
  for (const q of questions) {
    const options = Array.isArray(q.options) ? q.options.map((o) => String(o == null ? "" : o).trim()) : [];
    s += q.n + "\u0001" + String(q.text == null ? "" : q.text).trim() + "\u0001" + options.join("\u0002") +
      "\u0001" + (q.kind === "written" ? "written" : "mcq") + "\u0001" + String(q.passage == null ? "" : q.passage).trim() + "\u0003";
  }
  s += "\u0005" + String(rev || "");
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/* 1) الأوراق نفسها */
const ids = Object.keys(papers);
for (const id of ids) {
  const paper = papers[id];
  const exam = (data.exams || []).find((e) => e.id === id);
  if (!exam) { errors.push(id + ": ورقة مش مسجلة في exams.js."); continue; }
  const questions = Array.isArray(paper.questions) ? paper.questions : [];
  if (questions.length !== exam.count) {
    errors.push(id + ": " + questions.length + " سؤال، لكن exams.js بيقول " + exam.count + ".");
  }
  if (paper.count !== questions.length) errors.push(id + ": count في papers.js مش مطابق لعدد الأسئلة.");
  const seen = new Set();
  for (const q of questions) {
    if (!Number.isInteger(q.n) || q.n < 1) { errors.push(id + ": رقم سؤال غير صالح."); continue; }
    if (seen.has(q.n)) errors.push(id + ": رقم السؤال " + q.n + " مكرر.");
    seen.add(q.n);
    if (typeof q.text !== "string" || !q.text.trim()) errors.push(id + "، سؤال " + q.n + ": نص فاضي.");
    if (q.kind === "written") continue;
    if (!Array.isArray(q.options) || q.options.length < 2 || q.options.length > 6) {
      errors.push(id + "، سؤال " + q.n + ": عدد الاختيارات غلط.");
      continue;
    }
    if (q.options.some((o) => String(o == null ? "" : o).trim() === "")) {
      errors.push(id + "، سؤال " + q.n + ": فيه اختيار فاضي.");
    }
  }
}
for (const exam of data.exams || []) {
  if (!papers[exam.id]) errors.push(exam.id + ": مفيش ورقة في papers.js.");
}

/* 2) مفيش إجابة صح في أي ملف بيتحمّل في المتصفح */
const PUBLIC = ["papers.js", "questions.js", "app.js", "exam.js", "admin.js", "exams.js", "messages.js", "motion.js", "pwa.js", "code.gs", "code.txt", "code.html", "index.html", "exam.html", "admin.html", "messages.html"];
for (const file of PUBLIC) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) continue;
  const text = fs.readFileSync(full, "utf8");
  if (/["']correct["']\s*:/.test(text)) errors.push(file + ": فيه مفتاح اسمه correct.");
  if (/"answer"\s*:/.test(text)) errors.push(file + ": فيه مفتاح اسمه answer.");
}

/* 3) المقارنة مع السيرفر */
const endpoint = String(context.window.RESULTS_ENDPOINT || "").trim();
async function checkServer() {
  if (offline) { console.log("اتخطّت مقارنة السيرفر (--offline)."); return; }
  if (!endpoint) { errors.push("RESULTS_ENDPOINT فاضي في exams.js."); return; }
  const res = await fetch(endpoint + (endpoint.includes("?") ? "&" : "?") + "action=papers&t=" + Date.now());
  const body = await res.json();
  if (!body || !body.ok || !Array.isArray(body.exams)) {
    errors.push("السيرفر مرجّعش قايمة أوراق.");
    return;
  }
  const server = {};
  body.exams.forEach((e) => { server[e.id] = e; });
  for (const id of ids) {
    const mine = paperSig(papers[id].questions || [], papers[id].rev);
    const theirs = server[id];
    if (!theirs) { errors.push(id + ": مش موجود على السيرفر."); continue; }
    if (theirs.count !== (papers[id].questions || []).length) {
      errors.push(id + ": السيرفر عنده " + theirs.count + " سؤال والموقع عنده " + (papers[id].questions || []).length + ".");
    }
    if (theirs.sig !== mine) errors.push(id + ": بصمة الأسئلة مختلفة بين الموقع والسيرفر.");
  }
  for (const id of Object.keys(server)) {
    if (!papers[id]) errors.push(id + ": موجود على السيرفر ومش في الموقع.");
  }
  console.log("السيرفر: نسخة " + body.version + " — " + body.exams.length + " ورقة.");
}

checkServer()
  .catch((err) => errors.push("مقارنة السيرفر فشلت: " + (err && err.message ? err.message : err)))
  .then(() => {
    if (errors.length) {
      console.error(errors.map((e) => "- " + e).join("\n"));
      process.exit(1);
    }
    console.log("تمام: " + ids.length + " امتحان، مفيش إجابة صح في أي ملف، والسيرفر مطابق.");
  });
