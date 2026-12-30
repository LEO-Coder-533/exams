/* صفحة الرسايل — الطالب بيبعت منها اقتراح أو سؤال أو بلاغ عن غلط في امتحان،
   والرسالة بتتكتب في ورقة «رسايل» في شيت النتايج، وبتظهر في لوحة المعلّم.

   مفيش أي بيانات محفوظة في الملف ده: الاسم ومعرّف الجهاز بيتقروا من المتصفح،
   والرسالة بتتبعت على طول للسكريبت.

   مهم: الفورم نفسه مكتوب في messages.html مش هنا. الملف ده بيظبطه بس (النوع،
   عدّاد الحروف، قايمة الامتحانات، الإرسال، وقسم «رسايلك»). السبب إن الصفحة كانت
   بتفضل فاضية تحت العنوان لما الملف ده مايجيش أو يتأخر — الصفحة دلوقتي بتبان
   كاملة من غير جافاسكريبت، والملف بيضيف الشغل بس. لو الصفحة اللي اتفتحت من
   الكاش نسخة قديمة مفيهاش الفورم، بنبنيه هنا من FORM_HTML عشان ماتفضلش فاضية. */

(function () {
  "use strict";

  var ENDPOINT = String(window.RESULTS_ENDPOINT || "").trim();

  var IDENTITY_KEY = "exams.identity";
  var DEVICE_KEY = "exams.deviceId";

  var MAX_NAME = 40;
  var MAX_MSG = 1000;
  var MIN_MSG = 3;

  /* الأنواع اللي السكريبت بيقبلها. أي حاجة تانية بتتكتب «رسالة» عنده. */
  var KINDS = ["اقتراح", "سؤال", "غلط في امتحان", "شكوى"];

  /* نفس ماركب الفورم اللي في messages.html — احتياطي بس. */
  var FORM_HTML =
    '<section class="admin-card" id="msg-card">' +
    '<h2 class="admin-title">رسالتك</h2>' +
    '<form class="admin-form" id="msg-form" novalidate>' +
    '<p class="admin-label">نوع الرسالة</p>' +
    '<div class="msg-kinds" id="msg-kinds" role="group" aria-label="نوع الرسالة">' +
    '<button type="button" class="msg-kind-btn" data-kind="اقتراح" aria-pressed="true">اقتراح</button>' +
    '<button type="button" class="msg-kind-btn" data-kind="سؤال" aria-pressed="false">سؤال</button>' +
    '<button type="button" class="msg-kind-btn" data-kind="غلط في امتحان" aria-pressed="false">غلط في امتحان</button>' +
    '<button type="button" class="msg-kind-btn" data-kind="شكوى" aria-pressed="false">شكوى</button>' +
    "</div>" +
    '<label class="admin-label" for="msg-name">اسمك</label>' +
    '<input class="admin-input" id="msg-name" type="text" maxlength="40" autocomplete="given-name" enterkeyhint="next" placeholder="اكتب اسمك هنا" />' +
    '<label class="admin-label" for="msg-exam">عن امتحان (اختياري)</label>' +
    '<select class="admin-input msg-select" id="msg-exam"><option value="">مش عن امتحان معيّن</option></select>' +
    '<label class="admin-label" for="msg-text">الرسالة</label>' +
    '<textarea class="admin-input msg-textarea" id="msg-text" maxlength="1000" rows="6" placeholder="اكتب رسالتك هنا"></textarea>' +
    '<p class="msg-counter" id="msg-counter">٠ / ١٠٠٠</p>' +
    '<p class="admin-error" id="msg-error" hidden></p>' +
    '<button class="sheet-start" id="msg-submit" type="submit">ابعت الرسالة</button>' +
    "</form>" +
    '<p class="admin-note">الرسالة بتوصل للمعلّم لوحده، ومحدش تاني بيشوفها. الاسم والامتحان اختياريين فيهم اللي بيساعد على الرد.</p>' +
    "</section>" +
    '<section class="admin-card" id="msg-mine" hidden>' +
    '<h2 class="admin-title">رسايلك</h2>' +
    '<p class="admin-text">رسايلك اللي بعتها من الجهاز ده، ورد المعلّم عليها.</p>' +
    '<p class="msg-empty" id="msg-mine-empty">لسه مبعتش رسالة من الجهاز ده.</p>' +
    '<ul class="msg-my-list" id="msg-mine-list"></ul>' +
    "</section>";

  var state = {
    kind: KINDS[0],
    sending: false
  };

  var screenEl = null;
  var noticeEl = null;
  var ledeEl = null;
  var cardEl = null;
  var formEl = null;
  var kindsEl = null;
  var nameEl = null;
  var examEl = null;
  var textEl = null;
  var counterEl = null;
  var errEl = null;
  var submitEl = null;
  var mineEl = null;
  var mineListEl = null;
  var mineEmptyEl = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function notice(text) {
    if (!noticeEl) return;
    if (!text) {
      noticeEl.hidden = true;
      noticeEl.textContent = "";
      return;
    }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  function ar(n) {
    return String(n).replace(/[0-9]/g, function (d) {
      return "٠١٢٣٤٥٦٧٨٩".charAt(Number(d));
    });
  }

  /* ---------- الاسم ومعرّف الجهاز ---------- */

  function readIdentity() {
    try {
      var saved = JSON.parse(localStorage.getItem(IDENTITY_KEY) || "null");
      if (!saved || typeof saved.name !== "string" || !saved.name.trim()) return null;
      return saved;
    } catch (e) {
      return null;
    }
  }

  function deviceId() {
    var id = "";
    try { id = localStorage.getItem(DEVICE_KEY) || ""; } catch (e) {}
    if (id && id.length >= 16) return id;
    id = "dev-" + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
    id = id.slice(0, 24);
    try { localStorage.setItem(DEVICE_KEY, id); } catch (e) {}
    return id;
  }

  /* نفس معرّف الطالب اللي بيتسجل بيه في النتايج لو الاسم محفوظ، وإلا معرّف الجهاز. */
  function senderId() {
    var identity = readIdentity();
    if (identity && typeof identity.studentId === "string" && identity.studentId.length >= 16) {
      return identity.studentId;
    }
    return deviceId();
  }

  /* ---------- قايمة الامتحانات (اختيارية) ---------- */

  function examOptions() {
    var data = window.EXAM_DATA;
    if (!data || !Array.isArray(data.exams) || !Array.isArray(data.subjects)) return [];
    var bySubject = {};
    var order = [];
    data.subjects.forEach(function (subject) {
      bySubject[subject.id] = { name: subject.name, exams: [] };
      order.push(subject.id);
    });
    data.exams.forEach(function (exam) {
      var group = bySubject[exam.subject];
      if (!group || !exam.title) return;
      group.exams.push({ id: exam.id, title: exam.title });
    });
    return order
      .map(function (id) { return bySubject[id]; })
      .filter(function (group) { return group.exams.length; });
  }

  function wantedExam() {
    var match = /[?&]exam=([^&]*)/.exec(window.location.search);
    if (!match) return "";
    try { return decodeURIComponent(match[1]); } catch (e) { return ""; }
  }

  /* ---------- عناصر الصفحة ---------- */

  function grab() {
    screenEl = document.getElementById("screen");
    noticeEl = document.getElementById("notice");
    ledeEl = document.getElementById("lede");
    cardEl = document.getElementById("msg-card");
    formEl = document.getElementById("msg-form");
    kindsEl = document.getElementById("msg-kinds");
    nameEl = document.getElementById("msg-name");
    examEl = document.getElementById("msg-exam");
    textEl = document.getElementById("msg-text");
    counterEl = document.getElementById("msg-counter");
    errEl = document.getElementById("msg-error");
    submitEl = document.getElementById("msg-submit");
    mineEl = document.getElementById("msg-mine");
    mineListEl = document.getElementById("msg-mine-list");
    mineEmptyEl = document.getElementById("msg-mine-empty");
  }

  /* ---------- الشاشة ---------- */

  function fillExams() {
    if (!examEl) return;
    var groups = examOptions();
    if (!groups.length || examEl.options.length > 1) return;
    var wanted = wantedExam();
    groups.forEach(function (group) {
      var optgroup = document.createElement("optgroup");
      optgroup.label = group.name;
      group.exams.forEach(function (item) {
        var option = el("option", null, item.title);
        option.value = item.title;
        if (wanted && (wanted === item.id || wanted === item.title)) option.selected = true;
        optgroup.appendChild(option);
      });
      examEl.appendChild(optgroup);
    });
  }

  function wireKinds() {
    if (!kindsEl) return;
    var buttons = kindsEl.querySelectorAll(".msg-kind-btn");
    Array.prototype.forEach.call(buttons, function (button) {
      var kind = button.getAttribute("data-kind") || (button.textContent || "").trim();
      button.setAttribute("aria-pressed", kind === state.kind ? "true" : "false");
      button.addEventListener("click", function () {
        state.kind = kind;
        Array.prototype.forEach.call(buttons, function (other) {
          other.setAttribute("aria-pressed", other === button ? "true" : "false");
        });
      });
    });
  }

  function updateCounter() {
    if (!counterEl || !textEl) return;
    counterEl.textContent = ar(textEl.value.length) + " / " + ar(MAX_MSG);
  }

  function showError(text) {
    if (!errEl) return;
    errEl.textContent = text;
    errEl.hidden = false;
  }

  function clearError() {
    if (!errEl) return;
    errEl.textContent = "";
    errEl.hidden = true;
  }

  function saveName(cleanName, identity) {
    if (identity && identity.name === cleanName) return;
    try {
      var saved = identity || {};
      if (typeof saved.studentId !== "string" || saved.studentId.length < 16) {
        saved.studentId = senderId();
      }
      saved.name = cleanName;
      localStorage.setItem(IDENTITY_KEY, JSON.stringify(saved));
    } catch (e) {}
  }

  function errorText(code) {
    if (code === "too_fast") return "بعتها قريب. استنى لحظة صغيرة قبل ما تبعت تاني.";
    if (code === "too_many") return "بعتّ رسايل كتير دلوقتي. جرّب تاني بعد شوية.";
    if (code === "short_message") return "الرسالة قصيرة أوي. اكتب سطر على الأقل.";
    if (code === "missing_name") return "اكتب اسمك الأول.";
    if (code === "busy") return "الاستقبال مشغول دلوقتي. جرّب تاني بعد لحظة.";
    if (code === "no_id") return "مش عارف أسجّل الجهاز. افتح الصفحة من المتصفح وجرّب تاني.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    if (code === "unknown_action") return "الاستقبال لسه مش متظبط. جرّب تاني بعد شوية.";
    return "الرسالة مابعتتش. جرّب تاني.";
  }

  function post(body) {
    return fetch(ENDPOINT, {
      method: "POST",
      /* نص عادي بدل application/json عشان مايحتاجش preflight. */
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    })
      .then(function (res) {
        if (!res.ok) throw new Error("http_" + res.status);
        return res.json();
      })
      .catch(function () { return { ok: false, error: "network" }; });
  }

  function onSubmit(event) {
    if (event) event.preventDefault();
    if (state.sending) return;

    var identity = readIdentity();
    var cleanName = nameEl.value.replace(/\s+/g, " ").trim().slice(0, MAX_NAME);
    var cleanText = textEl.value.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim().slice(0, MAX_MSG);

    if (!cleanName) {
      showError("اكتب اسمك الأول.");
      nameEl.focus();
      return;
    }
    if (cleanText.length < MIN_MSG) {
      showError("اكتب الرسالة الأول.");
      textEl.focus();
      return;
    }
    if (!ENDPOINT) {
      showError("الاستقبال لسه مش متظبط. جرّب تاني بعد شوية.");
      return;
    }

    clearError();
    state.sending = true;
    submitEl.disabled = true;
    submitEl.textContent = "بنبعت…";

    post({
      action: "msg",
      name: cleanName,
      kind: state.kind,
      exam: examEl ? String(examEl.value || "") : "",
      text: cleanText,
      studentId: senderId()
    }).then(function (res) {
      state.sending = false;
      submitEl.disabled = false;
      submitEl.textContent = "ابعت الرسالة";

      if (res && res.ok) {
        /* الاسم اللي كتبه بيتحفظ زي صفحة الامتحان، عشان مايكتبوش كل مرة. */
        saveName(cleanName, identity);
        renderDone(cleanName);
        return;
      }
      showError(errorText(res && res.error));
      textEl.focus();
    });
  }

  function renderDone(cleanName) {
    /* العنوان فوق ثابت («ابعت رسالة»)، فالسطر التحتي بيتشال عشان مايتكررش. */
    if (ledeEl) {
      ledeEl.textContent = "";
      ledeEl.hidden = true;
    }
    notice("");
    if (cardEl) cardEl.hidden = true;

    var card = el("section", "admin-card msg-done");
    card.id = "msg-done";
    var mark = el("div", "msg-done-mark", "✓");
    mark.setAttribute("aria-hidden", "true");
    card.appendChild(mark);
    card.appendChild(el("h2", "admin-title", "وصلت رسالتك"));
    card.appendChild(el("p", "admin-text", "الرسالة وصلت للمعلّم باسم " + cleanName + "، وهيشوفها في لوحة المعلّم."));

    var again = el("button", "sheet-start", "ابعت رسالة تانية");
    again.type = "button";
    again.addEventListener("click", function () {
      if (card.parentNode) card.parentNode.removeChild(card);
      if (cardEl) cardEl.hidden = false;
      textEl.value = "";
      updateCounter();
      clearError();
      textEl.focus();
    });
    card.appendChild(again);

    var back = el("a", "msg-back", "ارجع للمواد");
    back.href = "./";
    card.appendChild(back);

    if (mineEl && mineEl.parentNode) mineEl.parentNode.insertBefore(card, mineEl);
    else if (screenEl) screenEl.appendChild(card);

    showMine();
  }

  /* ---------- رسايل الطالب وردود المعلّم ---------- */

  function showMine() {
    if (!mineEl || !mineListEl) return;
    if (!ENDPOINT) {
      mineEl.hidden = true;
      return;
    }
    post({ action: "mine_msgs", studentId: senderId() }).then(function (res) {
      /* لو الطلب فشل مابنقولش «لسه مبعتش» لأن ده ممكن يكون غلط — بنسيب القسم مخفي. */
      if (!res || !res.ok || !Array.isArray(res.rows)) {
        mineEl.hidden = true;
        return;
      }

      mineListEl.textContent = "";
      if (!res.rows.length) {
        if (mineEmptyEl) mineEmptyEl.hidden = false;
        mineEl.hidden = false;
        return;
      }

      if (mineEmptyEl) mineEmptyEl.hidden = true;
      res.rows.forEach(function (row) {
        var item = el("li", "msg-my-item");

        var head = el("div", "msg-my-head");
        if (row.kind) head.appendChild(el("span", "msg-item-kind", row.kind));
        var time = el("span", "msg-item-time", row.at || "");
        time.setAttribute("dir", "ltr");
        head.appendChild(time);
        item.appendChild(head);

        if (row.exam) item.appendChild(el("p", "msg-item-exam", "الامتحان: " + row.exam));
        var text = el("p", "msg-item-text", row.text || "");
        text.setAttribute("dir", "auto");
        item.appendChild(text);

        if (row.reply) {
          var box = el("div", "msg-reply-block");
          box.appendChild(el("p", "msg-reply-label", "رد المعلّم"));
          var body = el("p", "msg-reply-text", row.reply);
          body.setAttribute("dir", "auto");
          box.appendChild(body);
          if (row.repliedAt) {
            var replied = el("span", "msg-reply-time", row.repliedAt);
            replied.setAttribute("dir", "ltr");
            box.appendChild(replied);
          }
          item.appendChild(box);
        } else {
          item.appendChild(el("p", "msg-pending", "لسه مفيش رد. الرد هيبان هنا أول ما المعلّم يرد."));
        }

        mineListEl.appendChild(item);
      });

      mineEl.hidden = false;
    });
  }

  /* ---------- التشغيل ---------- */

  function init() {
    grab();
    if (!screenEl) return;

    /* نسخة قديمة من الصفحة في الكاش مفيهاش الفورم: بنبنيه بدل ما تفضل فاضية. */
    if (!formEl) {
      screenEl.insertAdjacentHTML("beforeend", FORM_HTML);
      grab();
    }
    if (!formEl || !nameEl || !textEl || !submitEl) return;

    var identity = readIdentity();
    if (identity && !nameEl.value) nameEl.value = identity.name;

    fillExams();
    wireKinds();
    textEl.addEventListener("input", updateCounter);
    updateCounter();
    formEl.addEventListener("submit", onSubmit);
    formEl.addEventListener("keydown", function (event) {
      /* Enter في خانة الاسم ينقل للرسالة بدل ما يبعت. */
      if (event.key === "Enter" && event.target === nameEl) {
        event.preventDefault();
        textEl.focus();
      }
    });

    showMine();

    if (!nameEl.value) setTimeout(function () { nameEl.focus(); }, 60);
  }

  try {
    init();
  } catch (error) {
    /* الفورم مكتوب في الصفحة، فحتى لو حصل خطأ هنا بيبان — بس بنقول إن فيه مشكلة
       عشان مايفضلش يكتب رسالة وماتتبعتش. */
    notice("فيه مشكلة في الصفحة دي. حدّثها (اسحب لتحت) وجرّب تاني.");
  }
})();
