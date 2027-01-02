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

  var FACES = ["normal", "happy", "sleepy", "surprised", "focus"];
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
    ".stk[data-face=\"surprised\"] .stk-face[data-name=\"surprised\"],",
    ".stk[data-face=\"focus\"] .stk-face[data-name=\"focus\"]{opacity:1}",
    /* الرمشة: العين تختفي وطبقة العين المقفولة تظهر */
    ".stk .stk-eyes{transition:opacity .06s linear}",
    ".stk .stk-blink{opacity:0;transition:opacity .06s linear}",
    ".stk.is-blink .stk-eyes{opacity:0}",
    ".stk.is-blink .stk-blink{opacity:1}",
    /* نطة الدخول ٢ بكسل */
    ".stk.is-nod svg{animation:stk-nod .26s ease-out both}",
    "@keyframes stk-nod{0%{transform:rotate(-2deg) translateY(0)}",
    "50%{transform:rotate(-2deg) translateY(2px)}",
    "100%{transform:rotate(-2deg) translateY(0)}}",
    /* ميل الراس لما الطالب يغيّر إجابته */
    ".stk.is-tilt svg{animation:stk-tilt .9s ease-in-out both}",
    "@keyframes stk-tilt{0%,100%{transform:rotate(-2deg)}",
    "35%,65%{transform:rotate(3deg)}}",
    /* نظرة المؤقت في آخر ١٠ ثواني */
    ".stk.is-glance svg{animation:stk-glance .7s ease-in-out both}",
    "@keyframes stk-glance{0%,100%{transform:rotate(-2deg) translateX(0)}",
    "40%,60%{transform:rotate(-2deg) translateX(-1px)}}",
    /* نقزة الاحتفال */
    ".stk.is-hop svg{animation:stk-hop " + (HOP_MS / 1000) + "s cubic-bezier(.3,.9,.4,1) both}",
    "@keyframes stk-hop{0%{transform:rotate(-2deg) translateY(0) scale(1)}",
    "34%{transform:rotate(-2deg) translateY(-9px) scale(1.05)}",
    "68%{transform:rotate(-2deg) translateY(1px) scale(.985)}",
    "100%{transform:rotate(-2deg) translateY(0) scale(1)}}",
    /* صف الوش جنب كلام كارت المراجعة */
    ".stk-row{display:flex;align-items:flex-start;gap:12px}",
    ".stk-row>.stk{flex:none;margin-top:2px}",
    ".stk-row-text{flex:1 1 auto;min-width:0}",
    ".stk-say{margin:8px 0 0;font-size:13px;font-weight:700;line-height:1.6;",
    "color:var(--c,#047857)}",
    /* ---------- الماسكوت العايم ---------- */
    ".mst{position:fixed;z-index:20;display:block;margin:0;padding:0;border:0;",
    "transition:transform .18s ease;",
    "background:none;color:var(--ink,#14161a);touch-action:none;cursor:grab;",
    "-webkit-tap-highlight-color:transparent}",
    ".mst:active{cursor:grabbing}",
    ".mst.is-dragging{transition:none}",
    ".mst:focus-visible{outline:2px solid var(--c,#047857);outline-offset:3px;",
    "border-radius:14px}",
    ".mst[hidden]{display:none}",
    ".mst-bubble{position:fixed;z-index:21;width:max-content;",
    "max-width:min(240px,72vw);padding:10px 12px;background:#fff;",
    "border:1px solid var(--line,#e7e7e5);border-radius:14px;",
    "box-shadow:0 14px 30px -20px rgba(20,22,26,.6);font:inherit;",
    "font-size:13px;font-weight:700;line-height:1.6;color:var(--ink,#14161a);",
    "text-align:start}",
    ".mst-bubble[hidden]{display:none}",
    ".mst-line{margin:0}",
    ".mst-rename{margin:6px 0 0;padding:0;border:0;background:none;font:inherit;",
    "font-size:12px;font-weight:700;color:#047857;cursor:pointer;",
    "text-decoration:underline}",
    ".mst-form{display:flex;gap:6px;margin-top:8px}",
    ".mst-form[hidden]{display:none}",
    ".mst-input{flex:1 1 auto;min-width:0;height:34px;padding:0 8px;",
    "border:1px solid var(--line,#e7e7e5);border-radius:9px;font:inherit;",
    "font-size:13px;font-weight:600;color:inherit;background:#fcfcfc}",
    ".mst-form button{height:34px;padding:0 10px;border:0;border-radius:9px;",
    "background:#047857;color:#fff;font:inherit;font-size:12.5px;",
    "font-weight:700;cursor:pointer}",
    "@media (prefers-reduced-motion: reduce){",
    ".mst{transition:none}",
    ".stk .stk-face{transition:none}",
    ".stk .stk-eyes,.stk .stk-blink{transition:none}",
    ".stk.is-hop svg,.stk.is-nod svg,.stk.is-tilt svg,",
    ".stk.is-glance svg{animation:none}}"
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

  /* كل وش مقسوم نصين: عين (stk-eyes) وبق (stk-mouth)، عشان الرمشة تقفل
     العين لوحدها من غير ما تلمس البق. */
  function face(name, eyes, mouth) {
    return (
      '<g class="stk-face" data-name="' + name + '">' +
      '<g class="stk-eyes">' + eyes + "</g>" +
      '<g class="stk-mouth">' + mouth + "</g>" +
      "</g>"
    );
  }

  var FACES_SVG =
    /* عادي: عينين نقط، وبق خط صغير مايل */
    face("normal",
      '<circle class="stk-dot" cx="20.3" cy="14.6" r="1.3"/>' +
      '<circle class="stk-dot" cx="27.7" cy="14.5" r="1.3"/>',
      '<path class="stk-line thin" d="M21.5 19.3c1.6.9 3.4.9 5-.1"/>') +
    /* فرحان: عينين مقفولين لفوق، وبق ضحكة كبيرة */
    face("happy",
      '<path class="stk-line thin" d="M18.6 15.3c.5-1.2 1.3-1.8 2.2-1.8.9 0 1.7.6 2.1 1.6"/>' +
      '<path class="stk-line thin" d="M25.7 15.2c.5-1.2 1.3-1.8 2.2-1.8.9 0 1.7.6 2.1 1.6"/>',
      '<path class="stk-line thin" d="M19.9 18.6c1.3 2.5 6.9 2.6 8.2.1"/>') +
    /* نعسان: عينين مقفولين لتحت، وبق مفتوح شوية */
    face("sleepy",
      '<path class="stk-line thin" d="M18.8 14.5c.9 1 2.3 1 3.2.1"/>' +
      '<path class="stk-line thin" d="M25.9 14.4c.9 1 2.3 1 3.2.1"/>',
      '<ellipse class="stk-line thin" cx="24" cy="19.6" rx="1.5" ry="1.8"/>') +
    /* مستغرب: عينين مفتوحين، وبق دايرة صغيرة */
    face("surprised",
      '<circle class="stk-line thin" cx="20.3" cy="14.4" r="1.8"/>' +
      '<circle class="stk-line thin" cx="27.7" cy="14.3" r="1.8"/>',
      '<ellipse class="stk-line thin" cx="24" cy="19.9" rx="1.5" ry="2"/>') +
    /* مركّز: عينين مضيّقين وبق مستقيم — وش الطالب وهو شغال في الامتحان */
    face("focus",
      '<path class="stk-line thin" d="M18.9 14.9h3"/>' +
      '<path class="stk-line thin" d="M26 14.8h3"/>',
      '<path class="stk-line thin" d="M21.8 19.6h4.4"/>') +
    /* طبقة الرمشة: عين مقفولة بخط أفقي، بتظهر لحظة الرمش بس */
    '<g class="stk-blink" aria-hidden="true">' +
    '<path class="stk-line thin" d="M18.9 14.7h3"/>' +
    '<path class="stk-line thin" d="M26 14.6h3"/>' +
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
    var blinkTimer = 0;
    var animTimers = {};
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
      /* حركة قصيرة واحدة على الوش (كلاس في CSS + وقت بالمللي). */
      play: function (cls, ms) {
        if (dead || reducedMotion() || !el.classList) return api;
        /* مؤقت لكل حركة: لو نفس الحركة اتعادت، القديم بيتلغي عشان مايقطعش الجديدة. */
        if (animTimers[cls]) window.clearTimeout(animTimers[cls]);
        el.classList.remove(cls);
        void el.offsetWidth;
        el.classList.add(cls);
        animTimers[cls] = window.setTimeout(function () {
          animTimers[cls] = 0;
          el.classList.remove(cls);
        }, ms);
        return api;
      },
      /* نطة الدخول: ٢ بكسل مرة واحدة. */
      nod: function () {
        return api.play("is-nod", 280);
      },
      /* ميل الراس لما الطالب يغيّر إجابته. */
      tilt: function () {
        return api.play("is-tilt", HOP_MS + 300);
      },
      /* نظرة على الجنب في آخر ١٠ ثواني. */
      glance: function () {
        return api.play("is-glance", 720);
      },
      /* رمشة واحدة: العين تقفل ~١٢٠ مللي. */
      blink: function () {
        if (dead || reducedMotion() || !el.classList) return api;
        el.classList.add("is-blink");
        window.setTimeout(function () { el.classList.remove("is-blink"); }, 120);
        return api;
      },
      /* رمشة كل فترة (٥ ثواني مثلًا). */
      startBlink: function (everyMs) {
        if (dead || reducedMotion()) return api;
        api.stopBlink();
        /* أقل مدة مسموحة ثانية واحدة، عشان مايتعملش مؤقت بيشتغل بسرعة غلط. */
        var every = Math.max(1000, Number(everyMs) || 5000);
        blinkTimer = window.setInterval(function () { api.blink(); }, every);
        return api;
      },
      stopBlink: function () {
        if (blinkTimer) {
          window.clearInterval(blinkTimer);
          blinkTimer = 0;
        }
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
        if (blinkTimer) {
          window.clearInterval(blinkTimer);
          blinkTimer = 0;
        }
        for (var cls in animTimers) {
          if (animTimers[cls]) window.clearTimeout(animTimers[cls]);
        }
        animTimers = {};
        var i = live.indexOf(api);
        if (i > -1) live.splice(i, 1);
        if (el.parentNode) el.parentNode.removeChild(el);
        return api;
      }
    };

    live.push(api);
    return api;
  }

  /* ---------- الماسكوت العايم ----------
     كاراكتر واحد بيلف في الصفحة: بيتسحب بالصباع، وبيتحفظ مكانه، ويدوس عليه
     يفتح فقاعة كلام. اسمه محفوظ على الجهاز والطالب يقدر يغيّره من الفقاعة. */

  var STORE_KEY = "exams.mascot";
  var bubbleSeq = 0;
  var DEFAULT_NAME = "زكي";
  var NAME_MAX = 16;
  var EDGE = 10;        /* أقل مسافة بينه وبين حدود الشاشة */
  var TAP_SLOP = 6;     /* أقل حركة تعتبر سحب مش دوس */
  var BOTTOM_ROOM = 74; /* مساحة الفوتر في صفحة الامتحان */

  function readStore() {
    try {
      var saved = JSON.parse(window.localStorage.getItem(STORE_KEY) || "null");
      return saved && typeof saved === "object" ? saved : {};
    } catch (e) {
      return {};
    }
  }

  function writeStore(patch) {
    var all = readStore();
    for (var k in patch) {
      if (Object.prototype.hasOwnProperty.call(patch, k)) all[k] = patch[k];
    }
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(all));
      return true;
    } catch (e) {
      return false;
    }
  }

  function cleanName(value) {
    var text = String(value == null ? "" : value).replace(/\s+/g, " ").trim().slice(0, NAME_MAX);
    return text || DEFAULT_NAME;
  }

  function floating(options) {
    options = options || {};
    injectStyle();

    var size = validSize(options.size);
    var stored = readStore();
    var name = cleanName(stored.name);

    var face = create({ size: size, face: options.face || "normal" });

    var wrap = document.createElement("button");
    wrap.type = "button";
    wrap.className = "mst";
    wrap.style.width = size + "px";
    wrap.style.height = size + "px";
    wrap.appendChild(face.el);

    var bubble = document.createElement("div");
    bubble.className = "mst-bubble";
    bubble.id = "mst-bubble-" + (++bubbleSeq);
    bubble.hidden = true;
    bubble.setAttribute("role", "status");
    bubble.setAttribute("aria-live", "polite");

    var line = document.createElement("p");
    line.className = "mst-line";
    bubble.appendChild(line);

    var rename = document.createElement("button");
    rename.type = "button";
    rename.className = "mst-rename";
    rename.textContent = "غيّر الاسم";
    bubble.appendChild(rename);

    var form = document.createElement("form");
    form.className = "mst-form";
    form.hidden = true;
    var input = document.createElement("input");
    input.className = "mst-input";
    input.type = "text";
    input.maxLength = NAME_MAX;
    input.setAttribute("aria-label", "اسم الماسكوت");
    var save = document.createElement("button");
    save.type = "submit";
    save.textContent = "حفظ";
    form.appendChild(input);
    form.appendChild(save);
    bubble.appendChild(form);

    var pos = { x: null, y: null };
    var dragging = false;
    var moved = false;
    var startX = 0;
    var startY = 0;
    var originX = 0;
    var originY = 0;
    var hideTimer = 0;

    function bounds() {
      var w = window.innerWidth || 360;
      var h = window.innerHeight || 640;
      return { maxX: Math.max(EDGE, w - size - EDGE), maxY: Math.max(EDGE, h - size - EDGE) };
    }

    function clampPos(x, y) {
      var b = bounds();
      return { x: Math.min(Math.max(EDGE, x), b.maxX), y: Math.min(Math.max(EDGE, y), b.maxY) };
    }

    function place(x, y) {
      var next = clampPos(x, y);
      pos.x = next.x;
      pos.y = next.y;
      wrap.style.left = pos.x + "px";
      wrap.style.top = pos.y + "px";
      if (!bubble.hidden) placeBubble();
    }

    /* الفقاعة جنب الماسكوت (يمين أو شمال) عشان ما تغطّيش الكارت اللي فوقه،
       ولو مفيش مكان على الجناب بتروح فوقه أو تحته. */
    function placeBubble() {
      var rect = wrap.getBoundingClientRect();
      var vw = window.innerWidth || 360;
      var vh = window.innerHeight || 640;
      var bw = bubble.offsetWidth || 200;
      var bh = bubble.offsetHeight || 60;
      var left = rect.right + 8;
      if (left + bw > vw - EDGE) left = rect.left - bw - 8;
      var top = rect.top + rect.height / 2 - bh / 2;
      top = Math.min(Math.max(EDGE, top), Math.max(EDGE, vh - bh - EDGE));
      if (left < EDGE || left + bw > vw - EDGE) {
        left = rect.left + rect.width / 2 - bw / 2;
        left = Math.min(Math.max(EDGE, left), Math.max(EDGE, vw - bw - EDGE));
        top = rect.top - bh - 8;
        if (top < EDGE) top = rect.bottom + 8;
      }
      bubble.style.left = Math.round(left) + "px";
      bubble.style.top = Math.round(top) + "px";
    }

    function label() {
      wrap.setAttribute("aria-label", name + " — مساعدك في الموقع. دوس تفتح الكلام");
      wrap.setAttribute("aria-controls", bubble.id);
      wrap.setAttribute("aria-expanded", bubble.hidden ? "false" : "true");
    }

    function greet() {
      line.textContent = "أهلاً أنا " + name + "، مساعدك هنا";
    }

    function show() {
      if (!line.textContent) greet();
      bubble.hidden = false;
      wrap.setAttribute("aria-expanded", "true");
      placeBubble();
    }

    function hide() {
      bubble.hidden = true;
      form.hidden = true;
      wrap.setAttribute("aria-expanded", "false");
    }

    function toggle() {
      if (bubble.hidden) show();
      else hide();
    }

    function saveName(value) {
      name = cleanName(value);
      writeStore({ name: name });
      label();
      line.textContent = "تمام، اسمي " + name;
      form.hidden = true;
      placeBubble();
      try { wrap.focus(); } catch (e) {}
    }

    wrap.addEventListener("pointerdown", function (event) {
      if (event.button != null && event.button !== 0) return;
      dragging = true;
      wrap.classList.add("is-dragging");
      moved = false;
      startX = event.clientX;
      startY = event.clientY;
      originX = pos.x;
      originY = pos.y;
      if (wrap.setPointerCapture) {
        try { wrap.setPointerCapture(event.pointerId); } catch (e) {}
      }
    });

    wrap.addEventListener("pointermove", function (event) {
      if (!dragging) return;
      var dx = event.clientX - startX;
      var dy = event.clientY - startY;
      if (!moved && Math.abs(dx) + Math.abs(dy) > TAP_SLOP) moved = true;
      if (!moved) return;
      if (event.cancelable) event.preventDefault();
      place(originX + dx, originY + dy);
      /* جسمه يميل في اتجاه السحب كأنه بيتجر، بحد أقصى ١٢ درجة. */
      if (!reducedMotion()) {
        var lean = Math.max(-12, Math.min(12, dx / 6));
        wrap.style.transform = "rotate(" + lean.toFixed(1) + "deg)";
      }
    });

    function endDrag() {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove("is-dragging");
      wrap.style.transform = ""; /* يرجع عدل لما يسيب */

      if (moved) {
        writeStore({ x: pos.x, y: pos.y });
      } else {
        toggle();
      }
      moved = false;
    }

    wrap.addEventListener("pointerup", endDrag);
    /* المقاطعة أو فقدان اللمسة: بنحفظ المكان اللي وقف عنده عشان اللي على
       الشاشة واللي متحفظش يبقوا حاجة واحدة، ومنعملش دوسة. */
    wrap.addEventListener("pointercancel", function () {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove("is-dragging");
      wrap.style.transform = "";
      moved = false;
      writeStore({ x: pos.x, y: pos.y });
    });
    wrap.addEventListener("lostpointercapture", function () {
      if (!dragging) return;
      dragging = false;
      wrap.classList.remove("is-dragging");
      wrap.style.transform = "";
      moved = false;
      writeStore({ x: pos.x, y: pos.y });
    });

    wrap.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " " || event.key === "Spacebar") {
        event.preventDefault();
        toggle();
      } else if (event.key === "Escape") {
        hide();
      }
    });

    rename.addEventListener("click", function () {
      form.hidden = false;
      input.value = name;
      try { input.focus(); input.select(); } catch (e) {}
      placeBubble();
    });

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      saveName(input.value);
    });

    function onDocPointerDown(event) {
      if (bubble.hidden) return;
      if (wrap.contains(event.target) || bubble.contains(event.target)) return;
      hide();
    }

    function onViewportChange() {
      place(pos.x == null ? EDGE : pos.x, pos.y == null ? defaultY() : pos.y);
    }

    document.addEventListener("pointerdown", onDocPointerDown);
    window.addEventListener("resize", onViewportChange);
    if (window.visualViewport && window.visualViewport.addEventListener) {
      window.visualViewport.addEventListener("resize", onViewportChange);
    }

    function defaultY() {
      var h = window.innerHeight || 640;
      return h - size - EDGE - BOTTOM_ROOM;
    }

    function startPos() {
      var x = typeof stored.x === "number" ? stored.x : EDGE;
      var y = typeof stored.y === "number" ? stored.y : defaultY();
      place(x, y);
    }

    label();
    startPos();
    (document.body || document.documentElement).appendChild(wrap);
    (document.body || document.documentElement).appendChild(bubble);

    var api = {
      el: wrap,
      bubble: bubble,
      name: function () { return name; },
      setName: function (value) { saveName(value); return api; },
      setFace: function (faceName) { face.set(faceName); return api; },
      getFace: function () { return face.get(); },
      nod: function () { face.nod(); return api; },
      tilt: function () { face.tilt(); return api; },
      glance: function () { face.glance(); return api; },
      blink: function () { face.blink(); return api; },
      startBlink: function (ms) { face.startBlink(ms); return api; },
      stopBlink: function () { face.stopBlink(); return api; },
      /* سطر في الفقاعة. ms = 0 يعني يفضل لحد ما الطالب يقفلها. */
      say: function (text, opts) {
        opts = opts || {};
        if (opts.face) face.set(opts.face);
        if (text) line.textContent = String(text);
        if (hideTimer) { window.clearTimeout(hideTimer); hideTimer = 0; }
        show();
        if (opts.ms) {
          hideTimer = window.setTimeout(function () {
            hideTimer = 0;
            hide();
          }, opts.ms);
        }
        return api;
      },
      greet: function () { greet(); show(); return api; },
      open: function () { show(); return api; },
      close: function () { hide(); return api; },
      celebrate: function () { face.celebrate(); return api; },
      show: function () { wrap.hidden = false; return api; },
      hide: function () { hide(); wrap.hidden = true; return api; },
      sleep: function () { face.sleep(); return api; },
      wake: function () { face.wake(); return api; },
      destroy: function () {
        if (hideTimer) window.clearTimeout(hideTimer);
        document.removeEventListener("pointerdown", onDocPointerDown);
        window.removeEventListener("resize", onViewportChange);
        if (window.visualViewport && window.visualViewport.removeEventListener) {
          window.visualViewport.removeEventListener("resize", onViewportChange);
        }
        face.destroy();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (bubble.parentNode) bubble.parentNode.removeChild(bubble);
        return api;
      }
    };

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
    create: create,
    floating: floating
  };
})(window, document);
