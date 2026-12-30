/* بيحدّث صفحة «كود السكريبت» (code.html) وملف code.txt من code.gs.

   التشغيل: node scripts/build-code-page.js */

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const codePath = path.join(root, "code.gs");
const htmlPath = path.join(root, "code.html");
const txtPath = path.join(root, "code.txt");

const code = fs.readFileSync(codePath, "utf8");

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

const html = fs.readFileSync(htmlPath, "utf8");
const start = html.indexOf('<pre id="code">');
const end = html.indexOf("</pre>", start);
if (start < 0 || end < 0) {
  console.error("مفيش <pre id=\"code\"> في code.html.");
  process.exit(1);
}

const before = html.slice(0, start + '<pre id="code">'.length);
const after = html.slice(end);
const next = before + escapeHtml(code) + after;

fs.writeFileSync(htmlPath, next, "utf8");
fs.writeFileSync(txtPath, code, "utf8");

const version = /var SCRIPT_VERSION = '(\d+)'/.exec(code);
console.log("اتحدّثت code.html و code.txt — نسخة " + (version ? version[1] : "؟"));
