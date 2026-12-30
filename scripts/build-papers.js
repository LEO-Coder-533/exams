/* بيبني papers.js (اللي الموقع بيحمّله) من:
   - papers-meta.json: بيانات كل ورقة (عنوان، مادة، مقاطع، ملاحظات) — من غير أي إجابة.
   - ملف صفوف ورقة «أوراق» اللي في الشيت: الأسئلة والاختيارات والإجابة الصح.
   papers.js بيطلع من غير `correct` خالص، فمفيش مفتاح إجابات في المتصفح.

   التشغيل:
   1) tools google-sheets read-range --spreadsheet-id <id> --range "أوراق!A2:I800" \
        --include values --json > /tmp/papers-sheet.json
      tools workspace put --path /tmp/papers-sheet.json
   2) node scripts/build-papers.js /tmp/papers-sheet.json

   شكل الصف: [الامتحان، رقم، النص، الاختيارات(JSON)، الإجابة، المقطع، النوع، العنوان، المصدر] */

"use strict";
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const rowsPath = process.argv[2];
if (!rowsPath) {
  console.error("محتاج ملف صفوف الشيت: node scripts/build-papers.js /tmp/papers-sheet.json");
  process.exit(1);
}

const meta = JSON.parse(fs.readFileSync(path.join(root, "papers-meta.json"), "utf8"));
let rows = JSON.parse(fs.readFileSync(rowsPath, "utf8"));
if (rows && !Array.isArray(rows) && Array.isArray(rows.values)) rows = rows.values;

function hash32(str) {
  let h = 0x811c9dc5;
  for (let k = 0; k < str.length; k++) {
    h ^= str.charCodeAt(k);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let hex = h.toString(16);
  while (hex.length < 8) hex = "0" + hex;
  return hex;
}

const byExam = {};
const answersByExam = {};
rows.forEach((row) => {
  if (!Array.isArray(row) || !row.length) return;
  const id = String(row[0] == null ? "" : row[0]).trim();
  if (!id) return;
  const text = String(row[2] == null ? "" : row[2]).trim();
  if (!text) return;
  const n = Number(row[1]);
  if (!Number.isInteger(n) || n < 1) return;
  let options = [];
  try { options = JSON.parse(String(row[3] || "[]")) || []; } catch (e) { options = []; }
  if (!Array.isArray(options)) options = [];
  const kind = String(row[6] || "").trim() === "written" ? "written" : "mcq";
  const question = { n: n, text: text };
  if (kind === "written") question.kind = "written";
  else question.options = options.map((o) => String(o == null ? "" : o).trim());
  const passage = String(row[5] || "").trim();
  if (passage) question.passage = passage;
  const source = String(row[8] || "").trim();
  if (source) question.source = source;
  /* الإجابة الصح بتتحسب هنا لرقم إصدار المفتاح، ومابتتحفظش في papers.js. */
  const rawCorrect = row[4];
  const correct = kind === "written" || rawCorrect === "" || rawCorrect == null
    ? -1
    : Number(rawCorrect);
  (answersByExam[id] = answersByExam[id] || []).push({ n, correct });
  (byExam[id] = byExam[id] || []).push(question);
});

const out = {};
Object.keys(meta).forEach((id) => {
  const questions = byExam[id];
  if (!questions || !questions.length) {
    console.error("مفيش أسئلة في الشيت للامتحان: " + id);
    process.exit(1);
  }
  questions.sort((a, b) => a.n - b.n);
  const paper = Object.assign({}, meta[id]);
  /* إصدار مفتاح الإجابة: بيتغير لو أي إجابة صح اتعدلت في الشيت. السيرفر
     بيحسب نفس الرقم، والبصمة بتشيله، فالورقة القديمة تترفض. */
  const answers = (answersByExam[id] || []).slice().sort((a, b) => a.n - b.n);
  paper.rev = hash32(answers.map((a) => a.n + ":" + a.correct + ";").join(""));
  paper.count = questions.length;
  paper.questions = questions;
  out[id] = paper;
});

Object.keys(byExam).forEach((id) => {
  if (!meta[id]) console.error("امتحان في الشيت مش في papers-meta.json: " + id);
});

fs.writeFileSync(
  path.join(root, "papers.js"),
  "window.EXAM_PAPERS = " + JSON.stringify(out, null, 2) + ";\n",
  "utf8"
);

let qs = 0;
Object.keys(out).forEach((id) => { qs += out[id].questions.length; });
console.log("اتبنى papers.js: " + Object.keys(out).length + " امتحان، " + qs + " سؤال، من غير أي إجابة.");
