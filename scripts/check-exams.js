#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const context = { window: {} };
vm.createContext(context);

for (const file of ["exams.js", "papers.js"]) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  vm.runInContext(source, context, { filename: file });
}

const data = context.window.EXAM_DATA;
const papers = context.window.EXAM_PAPERS;
const errors = [];

function report(message) {
  errors.push(message);
}

if (!data || !Array.isArray(data.subjects) || !Array.isArray(data.exams)) {
  console.error("ملف exams.js لازم يعرّف المواد والامتحانات.");
  process.exit(1);
}

const subjectIds = new Set();
for (const subject of data.subjects) {
  if (!subject.id || subjectIds.has(subject.id)) report(`معرّف مادة مكرر أو فارغ: ${subject.id || "(فارغ)"}`);
  subjectIds.add(subject.id);
}

const examIds = new Set();
for (const exam of data.exams) {
  if (!exam.id || examIds.has(exam.id)) {
    report(`معرّف امتحان مكرر أو فارغ: ${exam.id || "(فارغ)"}`);
    continue;
  }
  examIds.add(exam.id);

  if (!subjectIds.has(exam.subject)) report(`${exam.id}: المادة "${exam.subject}" غير موجودة في subjects.`);
  if (!Number.isInteger(exam.count) || exam.count < 1) report(`${exam.id}: count لازم يكون عددًا صحيحًا موجبًا.`);

  const paper = papers && papers[exam.id];
  if (!paper) {
    report(`${exam.id}: مفيش ورقة مقابلة في papers.js.`);
    continue;
  }
  if (paper.id !== exam.id) report(`${exam.id}: معرّف الورقة لا يطابق معرّف الامتحان.`);
  if (!Array.isArray(paper.questions)) {
    report(`${exam.id}: الورقة لازم تحتوي على مصفوفة questions.`);
    continue;
  }
  if (paper.questions.length !== exam.count) {
    report(`${exam.id}: العدد في exams.js هو ${exam.count}، لكن الورقة فيها ${paper.questions.length} سؤال.`);
  }
  if (paper.count !== exam.count) {
    report(`${exam.id}: count في papers.js (${paper.count}) لا يطابق exams.js (${exam.count}).`);
  }

  const questionNumbers = new Set();
  for (const question of paper.questions) {
    if (!question || !Number.isInteger(question.n) || question.n < 1) {
      report(`${exam.id}: رقم سؤال غير صالح.`);
      continue;
    }
    if (questionNumbers.has(question.n)) report(`${exam.id}: رقم السؤال ${question.n} مكرر.`);
    questionNumbers.add(question.n);

    if (typeof question.text !== "string" || !question.text.trim()) {
      report(`${exam.id}، سؤال ${question.n}: نص السؤال فارغ.`);
    }
    if (question.kind === "written") continue;
    if (!Array.isArray(question.options) || question.options.length < 2 || question.options.length > 6) {
      report(`${exam.id}، سؤال ${question.n}: لازم يحتوي من اختيارين إلى ستة اختيارات.`);
      continue;
    }
    if (question.options.some(option => String(option == null ? "" : option).trim() === "")) {
      report(`${exam.id}، سؤال ${question.n}: فيه اختيار فارغ.`);
    }
    if (!Number.isInteger(question.correct) || question.correct < 0 || question.correct >= question.options.length) {
      report(`${exam.id}، سؤال ${question.n}: رقم الإجابة الصحيحة خارج الاختيارات.`);
    }
  }
}

for (const paperId of Object.keys(papers || {})) {
  if (!examIds.has(paperId)) report(`${paperId}: ورقة موجودة في papers.js لكنها غير مسجلة في exams.js.`);
}

if (errors.length) {
  console.error(errors.map(error => `- ${error}`).join("\n"));
  process.exit(1);
}

console.log(`تمام: ${examIds.size} امتحان وورقة الأسئلة متطابقين.`);
