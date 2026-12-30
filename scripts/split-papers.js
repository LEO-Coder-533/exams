/* ميجريشن مرة واحدة: بياخد papers.js اللي فيه الإجابات الصح ويطلع منه حاجتين:
   - /tmp/papers-sheet-rows.json  صفوف ورقة «أوراق» اللي بتتحط في الشيت (فيها الإجابة).
   - papers-meta.json             بيانات الورقة من غير أي إجابة (بتفضل في الريبو).
   وبعد كده papers.js بيتولد من papers-meta.json + الشيت بـ scripts/build-papers.js.
   التشغيل: node scripts/split-papers.js [ملف papers.js] */

"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const srcPath = process.argv[2] || path.join(root, "papers.js");
const outRows = process.argv[3] || "/tmp/papers-sheet-rows.json";
const outMeta = path.join(root, "papers-meta.json");

const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(srcPath, "utf8"), ctx);
const papers = ctx.window.EXAM_PAPERS || {};

const META_FIELDS = ["id", "subject", "subjectId", "title", "subtitle", "count", "countWord", "passages", "passageFixed", "notice", "source"];
const rows = [];
const meta = {};

Object.keys(papers).forEach((id) => {
  const paper = papers[id];
  const questions = Array.isArray(paper.questions) ? paper.questions : [];
  const m = {};
  META_FIELDS.forEach((k) => { if (paper[k] !== undefined) m[k] = paper[k]; });
  meta[id] = m;
  questions.forEach((q, i) => {
    const kind = q.kind === "written" ? "written" : "mcq";
    rows.push([
      id,
      q.n,
      q.text,
      JSON.stringify(q.options || []),
      kind === "written" ? "" : q.correct,
      q.passage || "",
      kind,
      i === 0 ? paper.title || "" : "",
      q.source || ""
    ]);
  });
});

fs.writeFileSync(outRows, JSON.stringify(rows), "utf8");
fs.writeFileSync(outMeta, JSON.stringify(meta, null, 2) + "\n", "utf8");
const cells = rows.reduce((n, r) => n + r.length, 0);
console.log("صفوف:", rows.length, "خلايا:", cells, "امتحانات:", Object.keys(meta).length);
console.log("أكبر خلية:", Math.max(...rows.map((r) => String(r[3]).length)));
console.log("حجم الصفوف:", (fs.statSync(outRows).size / 1024).toFixed(0) + "KB", "| حجم الميتا:", (fs.statSync(outMeta).size / 1024).toFixed(0) + "KB");
