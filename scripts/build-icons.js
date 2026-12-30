/* بيبني أيقونات الموقع وتطبيق المعلم من لوجو 3ly (icons/logo-source.jpg).

   - أيقونات الموقع: خلفية بيضا، واللوجو في النص من غير أي شد أو قص.
   - أيقونات تطبيق المعلم: نفس اللوجو على أخضر الموقع (#047857) عشان التطبيقين
     مايتلخبطوش على شاشة الموبايل.
   - maskable: اللوجو أصغر (وسط المساحة الآمنة) عشان مايتقطعش لما النظام يقصّه.

   التشغيل: node scripts/build-icons.js  (محتاج بايثون فيه Pillow) */

"use strict";

const { execFileSync } = require("node:child_process");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const script = path.join(__dirname, "build-icons.py");
execFileSync("python3", [script, root], { stdio: "inherit" });
