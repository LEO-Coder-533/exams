/* بيبني صفحة المعلّم كملف واحد (HTML + CSS + JS جوّه) يفتح من على الجهاز
   من غير أي ملفات تانية جانبها.

   التشغيل:
     node scripts/build-teacher-app.js                      → /downloads/لوحة-المعلم.html
     node scripts/build-teacher-app.js --out /tmp/x.html    → مكان تاني
     node scripts/build-teacher-app.js --endpoint http://127.0.0.1:8791/exec
                                                            → نسخة للاختبار بس

   الملف اللي بيطلع بره الموقع، ومابيتنشرش على GitHub Pages. */

"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

function arg(name, fallback) {
  const i = process.argv.indexOf("--" + name);
  if (i < 0) return fallback;
  const value = process.argv[i + 1];
  return value && !value.startsWith("--") ? value : fallback;
}

const outPath = arg("out", "/downloads/لوحة-المعلم.html");

const html = fs.readFileSync(path.join(root, "admin.html"), "utf8");
const css = fs.readFileSync(path.join(root, "style.css"), "utf8");
const js = fs.readFileSync(path.join(root, "admin.js"), "utf8");
const exams = fs.readFileSync(path.join(root, "exams.js"), "utf8");

const endpointMatch = /window\.RESULTS_ENDPOINT\s*=\s*"([^"]*)"/.exec(exams);
if (!endpointMatch || !endpointMatch[1]) {
  console.error("مفيش RESULTS_ENDPOINT في exams.js — الملف مش هيقدر يقرا حاجة.");
  process.exit(1);
}
const endpoint = arg("endpoint", endpointMatch[1]);

/* بنشيل سطر ملفات الموقع، وبنحط الكود والستايل جوّه الصفحة. */
let page = html
  .replace(/<link rel="stylesheet" href="style\.css[^"]*" \/>/, "<style>\n" + css + "\n</style>")
  .replace(/<link rel="stylesheet" href="pwa\.css[^"]*" \/>\n?/, "")
  .replace(/\s*<script src="exams\.js[^"]*"><\/script>/, "")
  .replace(/\s*<script src="admin\.js[^"]*"><\/script>/, "")
  .replace(/\s*<script src="pwa\.js[^"]*"><\/script>/, "")
  /* لينك «كل المواد» بيودّي على الموقع؛ الملف ده مستقل، فبيتشال. */
  .replace(/<footer class="foot">[\s\S]*?<\/footer>/, '<footer class="foot"><span>الملف ده على جهازك لوحده — متبعتهوش لحد.</span></footer>');

if (/<script src=|<link rel="stylesheet"/.test(page)) {
  console.error("فيه ملف برّه لسه مربوط في الصفحة — البناء وقف.");
  process.exit(1);
}

const inline = [
  "<script>",
  "window.RESULTS_ENDPOINT = " + JSON.stringify(endpoint) + ";",
  "</script>",
  "<script>",
  js,
  "</script>"
].join("\n");

page = page.replace("</body>", inline + "\n</body>");

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, page, "utf8");

const kb = (Buffer.byteLength(page, "utf8") / 1024).toFixed(0);
console.log("اتبنى: " + outPath + " (" + kb + " كيلو)");
console.log("لينك السكريبت جوّاه: " + endpoint);
