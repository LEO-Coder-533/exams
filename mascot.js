/* mascot.js — الاستيك مان اللي على الموقع: وشّه بيتغيّر، وبينام لو سبت الصفحة،
   وبيحتفل لما التسليم يتم.

   ليه ملف لوحده؟ عشان كارت النتيجة (exam.html) وكارت المراجعة (index.html)
   وصفحة الأسئلة يستخدموا نفس الرسم ونفس دالة تغيير الوش. أي حركة جديدة بعد
   كده بتتبني فوق الوش ده، مش فوق رسم تاني.

   الاستخدام:
     var face = Stickman.create({ size: 56, face: "happy" });
     container.appendChild(face.el);
     face.set("sleepy");     // دالة واحدة بس هي اللي بتغيّر الوش
     face.celebrate();       // نقزة صغيرة (بتحترم تقليل الحركة)

     Stickman.resultMessage({ score: 12, total: 15, wrong: 3 })
     // => { face: "normal", text: "عاش، بس محتاج شوية مذاكرة" }

   الوشوش: normal (عادي) · happy (فرحان) · sleepy (نعسان) · surprised (مستغرب)
   رسمة الإيد: كل الخطوط مسارات منحنية شوية ونهاياتها مدوّرة، مفيش دايرة
   هندسية ولا تدرّجات، عشان تبان مرسومة مش illustration جاهز.

   حالتين للوش: "المطلوب" (desired) و"الظاهر" (shown). لو الصفحة مخفية،
   الظاهر بيفضل نعسان مهما اتطلب، والمطلوب بيتحفظ عشان يصحى عليه بعدين. */

(function (window, document) {
  "use strict";

  if (window.Stickman) return;

  var FACES = ["normal", "happy", "sleepy", "surprised"];
  var STYLE_ID = "stickman-style";
  var STYLE_OWNER = "stickman";
  var SLEEP_RESTORE_MS = 700; /* بيصحى بعد ما الطالب يرجع بكام مللي */
  var HOP_MS = 620;           /* نفس مدة الأنيميشن في CSS */
  var MIN_SIZE = 8;
  var MAX_SIZE = 400;
  var DEFAULT_SIZE = 56;

  /* ---------- الستايل ----------
     بيتحقن من هنا مرة واحدة، عشان الرسم يفضل ملف واحد ومحتاجش تعديل
     في style.css وexam.css الاتنين. */

  var CSS = [
    ".stk{display:inline-block;line-height:0;vertical-align:middle;color:inherit}",
    ".stk svg{display:block;width:100%;height:100%;overflow:visible;",
    "transform:rotate(-2deg);transform-origin:50% 62%}",
    ".stk .stk-line{fill:none;stroke:currentColor;stroke-width:2.1;",
    "stroke-linecap:round;stroke-linejoin:round}",
    ".stk .stk-line.thin{stroke-width:1.8}",
    ".stk .stk-dot{fill:currentColor;stroke:none}",
    ".stk .stk-face{opacity:0;transition:opacity .16s ease}",
    ".stk[data-face=\"normal\"] .stk-face[data-name=\"normal\"],",
    ".stk[data-face=\"happy\"] .stk-face[data-name=\"happy\"],",
    ".stk[data-face=\"sleepy\"] .stk-face[data-name=\"sleepy\"],",
    ".stk[data-face=\"surprised\"] .stk-face[data-name=\"surprised\"]{opacity:1}",
    /* نقزة الاحتفال */
    ".stk.is-hop svg{animation:stk-hop " + (HOP_MS / 1000) + "s cubic-bezier(.3,.9,.4,1) both}",
    "@keyframes stk-hop{0%{transform:rotate(-2deg) translateY(0) scale(1)}",
    "34%{transform:rotate(-2deg) translateY(-9px) scale(1.05)}",
    "68%{transform:rotate(-2deg) translateY(1px) scale(.985)}",
    "100%{transform:rotate(-2deg) translateY(0) scale(1)}}",
    /* صف الوش جنب كلام الكارت (كارت المراجعة) */
    ".stk-row{display:flex;align-items:flex-start;gap:12px}",
    ".stk-row>.stk{flex:none;margin-top:2px}",
    ".stk-row-text{flex:1 1 auto;min-width:0}",
    /* كارت النتيجة: الوش فوق الدرجة */
    ".stk-msg{display:flex;align-items:center;justify-content:center;gap:10px;",
    "margin:14px 0 0;text-align:start}",
    ".stk-msg>.stk{flex:none}",
    ".stk-msg-text{margin:0;min-width:0;font-size:15.5px;font-weight:700;",
    "line-height:1.5;color:var(--ink,#14161a);max-width:24ch}",
    /* سطر الماسكوت في كارت المراجعة */
    ".stk-say{margin:8px 0 0;font-size:13px;font-weight:700;line-height:1.6;",
    "color:var(--c,#047857)}",
    /* شريط الماسكوت في صفحة الأسئلة (تحت كارت السؤال، مش عند المؤقت) */
    ".stk-strip{display:flex;align-items:center;justify-content:center;gap:9px;",
    "margin:10px 4px 2px;color:var(--muted,#626871)}",
    ".stk-strip-text{margin:0;min-width:0;font-size:13px;font-weight:700;",
    "line-height:1.5;color:var(--muted,#626871)}",
    "@media (prefers-reduced-motion: reduce){",
    ".stk .stk-face{transition:none}",
    ".stk.is-hop svg{animation:none}}"
  ].join("");

  function injectStyle() {
    var existing = document.getElementById(STYLE_ID);
    if (existing && existing.getAttribute("data-owner") === STYLE_OWNER) return;
    /* لو حد تاني واخد نفس الـ id، منعملش id مكرر في الصفحة: بناخد اسم تاني. */
    var id = existing ? STYLE_ID + "-2" : STYLE_ID;
    var style = document.createElement("style");
    style.id = id;
    style.setAttribute("data-owner", STYLE_OWNER);
    style.appendChild(document.createTextNode(CSS));
    (document.head || document.documentElement).appendChild(style);
  }

  /* ---------- الرسم ----------
     viewBox 48×48: راس دايرة بإيد حرة، جسم وأربع أطراف، وبعدين وش لكل حالة.
     كل الوشوش في الـ DOM مرة واحدة، و CSS هي اللي بتظهر واحد بس،
     فتبديل الوش مش بيعيد بناء أي حاجة. */

  var BODY =
    '<g class="stk-body">' +
    '<path class="stk-line" d="M23.9 5.3c5.7-.4 10.3 3.8 10.4 9.5.1 6.2-4.3 10.9-10.1 11-6.1.1-10.7-4.2-10.7-10.2 0-5.9 4.5-10.2 10.4-10.3"/>' +
    '<path class="stk-line" d="M24 25.7c.3 4.1.4 8.1.3 12.1"/>' +
    '<path class="stk-line" d="M24.1 29.7c-2.4 1.3-4.5 2.4-6.6 3.9"/>' +
    '<path class="stk-line" d="M24.2 29.6c2.3 1.2 4.6 2.3 6.7 3.8"/>' +
    '<path class="stk-line" d="M24.3 37.8c-1.3 2.5-2.3 4.7-3.2 7.2"/>' +
    '<path class="stk-line" d="M24.3 37.8c1.4 2.4 2.5 4.6 3.4 7.1"/>' +
    "</g>";

  var FACES_SVG =
    /* عادي: عينين نقط، وبق خط صغير مايل */
    '<g class="stk-face" data-name="normal">' +
    '<circle class="stk-dot" cx="20.3" cy="14.6" r="1.3"/>' +
    '<circle class="stk-dot" cx="27.7" cy="14.5" r="1.3"/>' +
    '<path class="stk-line thin" d="M21.5 19.3c1.6.9 3.4.9 5-.1"/>' +
    "</g>" +
    /* فرحان: عينين مقفولين لفوق، وبق ضحكة كبيرة */
    '<g class="stk-face" data-name="happy">' +
    '<path class="stk-line thin" d="M18.6 15.3c.5-1.2 1.3-1.8 2.2-1.8.9 0 1.7.6 2.1 1.6"/>' +
    '<path class="stk-line thin" d="M25.7 15.2c.5-1.2 1.3-1.8 2.2-1.8.9 0 1.7.6 2.1 1.6"/>' +
    '<path class="stk-line thin" d="M19.9 18.6c1.3 2.5 6.9 2.6 8.2.1"/>' +
    "</g>" +
    /* نعسان: عينين مقفولين لتحت، وبق مفتوح شوية */
    '<g class="stk-face" data-name="sleepy">' +
    '<path class="stk-line thin" d="M18.8 14.5c.9 1 2.3 1 3.2.1"/>' +
    '<path class="stk-line thin" d="M25.9 14.4c.9 1 2.3 1 3.2.1"/>' +
    '<ellipse class="stk-line thin" cx="24" cy="19.6" rx="1.5" ry="1.8"/>' +
    "</g>" +
    /* مستغرب: عينين مفتوحين، وبق دايرة صغيرة */
    '<g class="stk-face" data-name="surprised">' +
    '<circle class="stk-line thin" cx="20.3" cy="14.4" r="1.8"/>' +
    '<circle class="stk-line thin" cx="27.7" cy="14.3" r="1.8"/>' +
    '<ellipse class="stk-line thin" cx="24" cy="19.9" rx="1.5" ry="2"/>' +
    "</g>";

  function markup() {
    return (
      '<svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">' +
      BODY +
      FACES_SVG +
      "</svg>"
    );
  }

  function isFace(name) {
    return FACES.indexOf(name) > -1;
  }

  function reducedMotion() {
    return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }

  function validSize(value) {
    var n = Number(value);
    if (!isFinite(n) || n < MIN_SIZE || n > MAX_SIZE) return DEFAULT_SIZE;
    return Math.round(n);
  }

  /* اسم كلاس اختياري من كود الموقع نفسه: حروف وأرقام وشرطة بس. */
  function safeClass(value) {
    var text = String(value == null ? "" : value);
    return /^[A-Za-z0-9_-]{1,40}$/.test(text) ? text : "";
  }

  /* ---------- الكلام ----------
     كل جملة الماسكوت في مكان واحد، عشان كارت النتيجة وكارت المراجعة
     يقولوا نفس الكلام على نفس الحالة. */

  var SAY = {
    waiting: "ثواني ودرجتك توصل…",
    perfect: "كلها صح! برافو عليك",
    high: "برافو! درجة حلوة كده",
    mid: "عاش، بس محتاج شوية مذاكرة",
    low: "ولا يهمك، بص على غلطك وجرّب تاني",
    celebrate: "تم التسليم!"
  };

  /* أرقام بس (أو نص رقمي جاي من السيرفر). true/false و[] و"  " مش درجات. */
  function num(value) {
    if (typeof value === "number") return isFinite(value) ? value : null;
    if (typeof value === "string") {
      var text = value.trim();
      if (!text || !/^-?\d+(\.\d+)?$/.test(text)) return null;
      var parsed = Number(text);
      return isFinite(parsed) ? parsed : null;
    }
    return null;
  }

  /* نتيجة المحاولة -> وش + جملة.
     عالي (٨٠٪ أو أكتر): فرحان + تهنئة · نص نص (٥٠–٧٩٪): عادي + كلمة تشجيع
     واطي: تشجيع بس، من غير لوم · صفر: مستغرب مع نفس التشجيع.
     الدرجة الناقصة أو الغريبة (مش رقم، أو أكبر من الكام) بتتعامل كـ«لسه مستنيين»،
     ومفيش تهنئة «كلها صح» إلا لما الدرجة نفسها تساوي الكام. */
  function resultMessage(state) {
    state = state || {};
    /* الترتيب: احتفال التسليم -> مستنيين الدرجة -> درجة غلط/مش موجودة -> النتيجة. */
    if (state.celebrate) return { face: "happy", text: SAY.celebrate };
    if (state.waiting) return { face: "sleepy", text: SAY.waiting };

    var total = num(state.total);
    var score = num(state.score);
    if (total == null || total <= 0 || score == null || score < 0 || score > total) {
      return { face: "sleepy", text: SAY.waiting };
    }

    var pct = score / total;
    if (score === total) return { face: "happy", text: SAY.perfect };
    if (pct >= 0.8) return { face: "happy", text: SAY.high };
    if (score === 0) return { face: "surprised", text: SAY.low };
    if (pct >= 0.5) return { face: "normal", text: SAY.mid };
    return { face: "normal", text: SAY.low };
  }

  /* ---------- النوم ----------
     الطالب ساب الصفحة (بدّل تاب أو قفل الموبايل) => كل ماسكوت ظاهر بينام.
     رجع => بيفضل نايم لحظة صغيرة وبعدين يصحى على آخر وش اتطلب منه. */

  var live = [];

  /* ماسكوت اتشال من الصفحة من غير destroy: بنشيله من القايمة لوحده. */
  function prune() {
    for (var i = live.length - 1; i >= 0; i--) {
      var it = live[i];
      var el = it && it.el;
      if (!el) continue;
      var gone = el.isConnected === false ||
        (typeof el.isConnected === "undefined" && !document.documentElement.contains(el));
      if (gone) it.destroy(); /* بينشاله من live وبيوقف مؤقتاته */
    }
  }

  var wakeTimer = 0;
  var wakeToken = 0;

  function sleepAll() {
    prune();
    /* أي مؤقت صحيان قديم بيتلغي: آخر رجوع هو اللي بيتحسب. */
    wakeToken++;
    if (wakeTimer) {
      window.clearTimeout(wakeTimer);
      wakeTimer = 0;
    }
    for (var i = 0; i < live.length; i++) live[i].sleep();
  }

  function wakeAll() {
    prune();
    var token = ++wakeToken;
    if (wakeTimer) window.clearTimeout(wakeTimer);
    wakeTimer = window.setTimeout(function () {
      /* الفحص قبل تصفير المقبض: نداء قديم مايضيّعش مقبض المؤقت الأحدث. */
      if (token !== wakeToken) return;
      wakeTimer = 0;
      if (document.hidden) return;
      for (var i = 0; i < live.length; i++) live[i].wake();
    }, SLEEP_RESTORE_MS);
  }

  if (document.addEventListener) {
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) sleepAll();
      else wakeAll();
    });
  }

  /* ---------- الإنشاء ---------- */

  function create(options) {
    options = options || {};
    injectStyle();

    var size = validSize(options.size);
    var extra = safeClass(options.className);
    var el = document.createElement("span");
    el.className = "stk" + (extra ? " " + extra : "");
    el.style.width = size + "px";
    el.style.height = size + "px";
    el.setAttribute("aria-hidden", "true");
    el.innerHTML = markup();

    var desired = isFace(options.face) ? options.face : "normal";
    var shown = null;
    var hopTimer = 0;
    var dead = false;

    function paint(face) {
      if (dead || face === shown) return;
      shown = face;
      el.setAttribute("data-face", face);
    }

    paint(document.hidden ? "sleepy" : desired);

    var api = {
      el: el,
      size: size,
      /* دالة تغيير الوش: أي تفاعل جديد بينده على دي، مش بيلمس الـ DOM بنفسه.
         الاسم الغلط بيترفض من غير ما يغيّر الوش الحالي. */
      set: function (name) {
        if (dead || !isFace(name)) return api;
        desired = name;
        if (!document.hidden) paint(name);
        return api;
      },
      /* الوش المطلوب (مش بالضرورة اللي على الشاشة وقت ما الصفحة مخفية). */
      get: function () {
        return desired;
      },
      /* الوش الظاهر فعلًا — بيفيد في الاختبارات والتشخيص. */
      shown: function () {
        return shown;
      },
      sleep: function () {
        if (dead) return api;
        paint("sleepy");
        return api;
      },
      wake: function () {
        if (dead || document.hidden) return api;
        paint(desired);
        return api;
      },
      /* نقزة احتفال صغيرة. لو الجهاز طالب تقليل حركة، مفيش نقزة. */
      celebrate: function () {
        if (dead || document.hidden || reducedMotion() || !el.classList) return api;
        if (hopTimer) window.clearTimeout(hopTimer);
        el.classList.remove("is-hop");
        void el.offsetWidth; /* إعادة تشغيل الأنيميشن لو اتنادى تاني */
        el.classList.add("is-hop");
        hopTimer = window.setTimeout(function () {
          hopTimer = 0;
          el.classList.remove("is-hop");
        }, HOP_MS + 80);
        return api;
      },
      mount: function (parent) {
        if (!dead && parent && (parent.nodeType === 1 || parent.nodeType === 11)) {
          parent.appendChild(el);
        }
        return api;
      },
      destroy: function () {
        if (dead) return api;
        dead = true;
        if (hopTimer) {
          window.clearTimeout(hopTimer);
          hopTimer = 0;
        }
        var i = live.indexOf(api);
        if (i > -1) live.splice(i, 1);
        if (el.parentNode) el.parentNode.removeChild(el);
        return api;
      }
    };

    live.push(api);
    return api;
  }

  var say = {};
  for (var key in SAY) {
    if (Object.prototype.hasOwnProperty.call(SAY, key)) say[key] = SAY[key];
  }

  window.Stickman = {
    FACES: FACES.slice(),
    SAY: say,
    isFace: isFace,
    resultMessage: resultMessage,
    create: create
  };
})(window, document);
