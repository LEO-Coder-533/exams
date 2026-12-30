/* لوحة المعلّم — نتايج الطلبة ورسايلهم، الاتنين جوه الصفحة نفسها.
   مفيش أي بيانات محفوظة في ملفات الموقع، ومفيش كلمة سر هنا خالص:

   - الصفحة بتبعت كلمة السر للسكريبت (Apps Script)، والسكريبت هو اللي بيتحقق
     وبيرجّع توكن صالح ٦ ساعات.
   - التوكن بيتحفظ في sessionStorage (بيتمسح لما تقفل التاب)، والنتايج والرسايل
     بتتجاب بيه من غير ما كلمة السر تتحفظ في المتصفح.
   - أي حد يقرا الملف ده مش هيلاقي فيه كلمة سر ولا نتايج ولا رسايل. */

(function () {
  "use strict";

  /* نفس لينك النشر اللي في exams.js (window.RESULTS_ENDPOINT). */
  var ENDPOINT = String(window.RESULTS_ENDPOINT || "").trim();

  var TOKEN_KEY = "exams.adminToken";

  var screenEl = document.getElementById("screen");
  var noticeEl = document.getElementById("notice");
  var ledeEl = document.getElementById("lede");

  var state = {
    token: "",
    tab: "results",
    rows: [],
    count: 0,
    pending: 0,
    messages: [],
    msgCount: 0,
    query: "",
    updatedAt: ""
  };

  /* رقم إصدار الطلب: أي طلب قديم رجع بعد قفل/دخول جديد بيتجاهل. */
  var requestVersion = 0;

  var tbodyEl = null;
  var metaEl = null;
  var msgListEl = null;
  var bodyEl = null;
  var tabsEl = null;

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function get(key) {
    try { return sessionStorage.getItem(key); } catch (e) { return null; }
  }

  function set(key, value) {
    try {
      if (value) sessionStorage.setItem(key, value);
      else sessionStorage.removeItem(key);
      return true;
    } catch (e) {
      return false;
    }
  }

  function notice(text) {
    if (!text) { noticeEl.hidden = true; noticeEl.textContent = ""; return; }
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  function ar(n) {
    return String(n).replace(/[0-9]/g, function (d) {
      return "٠١٢٣٤٥٦٧٨٩".charAt(Number(d));
    });
  }

  /* ---------- الاتصال بالسكريبت ---------- */

  function post(body) {
    if (!ENDPOINT) return Promise.resolve({ ok: false, error: "no_endpoint" });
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

  function askLogin(password) {
    return post({ action: "adminLogin", password: password });
  }

  function askList(token) {
    return post({ action: "list", token: token });
  }

  function askMessages(token) {
    return post({ action: "messages", token: token });
  }

  function errorText(code) {
    if (code === "wrong_password") return "كلمة السر غلط. جرّب تاني.";
    if (code === "no_password_set") return "لسه مفيش كلمة سر متسجلة في السكريبت. المعلّم لازم يحطها في سطر TEACHER_PASSWORD وينشر نسخة جديدة.";
    if (code === "too_many") return "محاولات كتير غلط. استنى شوية وجرّب تاني.";
    if (code === "busy") return "السيرفر مشغول دلوقتي. استنى لحظة وجرّب تاني.";
    if (code === "no_endpoint") return "الصفحة مش متوصّلة بالسكريبت لسه (RESULTS_ENDPOINT فاضي في exams.js).";
    if (code === "unknown_action") return "السكريبت اللي منشور لسه النسخة القديمة. لازم تلزق كود النسخة ١٤ في Apps Script وتعمل Deploy من جديد.";
    if (code === "need_password") return "الجلسة خلصت. اكتب كلمة السر تاني.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    return "حصلت مشكلة. جرّب تاني.";
  }

  function replyError(code) {
    if (code === "short_message") return "اكتب الرد الأول.";
    if (code === "no_message") return "الرسالة دي مش موجودة في الشيت (ممكن تكون اتمسحت).";
    if (code === "busy") return "السيرفر مشغول دلوقتي. جرّب تاني بعد لحظة.";
    if (code === "network") return "مش عارف أوصل للسيرفر. اتأكد من النت وجرّب تاني.";
    if (code === "need_password" || code === "wrong_password" || code === "too_many" || code === "no_password_set") {
      return "الجلسة خلصت. اكتب كلمة السر تاني.";
    }
    return "الرد مابعتش. جرّب تاني.";
  }

  function isAuthError(code) {
    return code === "wrong_password" || code === "too_many" || code === "no_password_set" || code === "need_password";
  }

  /* ---------- البحث ---------- */

  /* بيتجاهل الهمزات والتشكيل والمد، عشان البحث يلاقي مهما كتب. */
  function fold(text) {
    return String(text == null ? "" : text)
      .toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه")
      .replace(/ؤ/g, "و")
      .replace(/ئ/g, "ي")
      .replace(/\s+/g, " ")
      .trim();
  }

  function filtered() {
    var q = fold(state.query);
    if (!q) return state.rows;
    var parts = q.split(" ").filter(function (w) { return w; });
    return state.rows.filter(function (row) {
      var hay = fold(row.name + " " + row.exam);
      for (var i = 0; i < parts.length; i++) {
        if (hay.indexOf(parts[i]) < 0) return false;
      }
      return true;
    });
  }

  /* ---------- الشاشة اللي بعد كلمة السر ---------- */

  function tabsBar() {
    var bar = el("div", "admin-tabs");
    bar.setAttribute("role", "tablist");
    [["results", "النتايج"], ["messages", "الرسايل"]].forEach(function (pair) {
      var button = el("button", "admin-tab", pair[1]);
      button.type = "button";
      button.setAttribute("role", "tab");
      button.setAttribute("data-tab", pair[0]);
      button.setAttribute("aria-selected", state.tab === pair[0] ? "true" : "false");
      button.addEventListener("click", function () {
        if (state.tab === pair[0]) return;
        state.tab = pair[0];
        renderTab();
      });
      if (pair[0] === "messages") {
        var badge = el("span", "admin-tab-badge", "");
        badge.setAttribute("data-badge", "messages");
        badge.hidden = true;
        button.appendChild(badge);
      }
      bar.appendChild(button);
    });
    return bar;
  }

  function paintTabs() {
    if (!tabsEl) return;
    var buttons = tabsEl.querySelectorAll("[data-tab]");
    Array.prototype.forEach.call(buttons, function (button) {
      button.setAttribute("aria-selected", button.getAttribute("data-tab") === state.tab ? "true" : "false");
    });
    var badge = tabsEl.querySelector("[data-badge=messages]");
    if (badge) {
      var count = state.msgCount || state.messages.length;
      badge.textContent = ar(count);
      badge.hidden = !count;
    }
  }

  function renderApp() {
    ledeEl.textContent = "نتايج الطلبة اللي وصلت الشيت، ورسايلهم.";
    notice("");
    screenEl.innerHTML = "";
    tbodyEl = null;
    metaEl = null;
    msgListEl = null;

    var card = el("section", "admin-card admin-card-wide");

    tabsEl = tabsBar();
    card.appendChild(tabsEl);

    var bar = el("div", "admin-toolbar");
    metaEl = el("p", "admin-meta-line", "");
    var refresh = el("button", "admin-refresh", "تحديث");
    refresh.type = "button";
    refresh.addEventListener("click", function () {
      if (refresh.disabled) return;
      refresh.disabled = true;
      refresh.textContent = "بنحدّث…";
      loadAll().catch(function () {}).then(function () {
        refresh.disabled = false;
        refresh.textContent = "تحديث";
      });
    });
    bar.appendChild(metaEl);
    bar.appendChild(refresh);
    card.appendChild(bar);

    bodyEl = el("div", "admin-tab-body");
    card.appendChild(bodyEl);

    var lock = el("button", "admin-lock", "اقفل الصفحة");
    lock.type = "button";
    lock.addEventListener("click", function () {
      var token = state.token;
      requestVersion++;          /* أي طلب لسه شغال بيتلغي */
      set(TOKEN_KEY, "");
      state.token = "";
      state.rows = [];
      state.count = 0;
      state.pending = 0;
      state.messages = [];
      state.msgCount = 0;
      state.query = "";
      renderLogin();
      /* بنبطّل التوكن على السيرفر كمان، مش بس في المتصفح. */
      if (token) post({ action: "logout", token: token }).catch(function () {});
    });
    card.appendChild(lock);

    card.appendChild(
      el(
        "p",
        "admin-note",
        "النتايج والرسايل بتتجاب من شيت النتائج كل مرة تدوس «تحديث». التصحيح اليدوي بيتعمل في الشيت زي الأول."
      )
    );

    screenEl.appendChild(card);

    renderTab();
    loadAll();
  }

  function renderTab() {
    if (!bodyEl) return;
    bodyEl.innerHTML = "";
    tbodyEl = null;
    msgListEl = null;
    if (state.tab === "messages") renderMessagesBody();
    else renderResultsBody();
    paintTabs();
    paintMeta();
  }

  /* ---------- تاب النتايج ---------- */

  function renderResultsBody() {
    var search = el("input", "admin-input admin-search");
    search.type = "search";
    search.placeholder = "ابحث بالاسم أو الامتحان";
    search.setAttribute("aria-label", "ابحث بالاسم أو الامتحان");
    search.autocomplete = "off";
    search.value = state.query;
    search.addEventListener("input", function () {
      state.query = search.value;
      renderRows();
    });
    bodyEl.appendChild(search);

    var wrap = el("div", "admin-tablewrap");
    var table = el("table", "admin-table");
    var thead = el("thead");
    var headRow = el("tr");
    [
      ["الاسم", "name"],
      ["الامتحان", "exam"],
      ["الدرجة", "score"],
      ["النسبة", "percent"],
      ["التاريخ", "at"],
      ["غلط", "wrong"]
    ].forEach(function (pair) {
      var th = el("th", null, pair[0]);
      th.scope = "col";
      th.setAttribute("data-col", pair[1]);
      headRow.appendChild(th);
    });
    thead.appendChild(headRow);
    table.appendChild(thead);

    tbodyEl = el("tbody");
    table.appendChild(tbodyEl);
    wrap.appendChild(table);
    bodyEl.appendChild(wrap);

    if (!state.rows.length) loading("بنجيب النتايج…");
    else renderRows();
  }

  function loading(text) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = "";
    var tr = el("tr", "admin-tr-state");
    var td = el("td", "admin-state", text);
    td.colSpan = 6;
    tr.appendChild(td);
    tbodyEl.appendChild(tr);
  }

  function stateRow(text, retry, keepMeta) {
    if (!tbodyEl) return;
    tbodyEl.innerHTML = "";
    var tr = el("tr", "admin-tr-state");
    var td = el("td", "admin-state", text);
    td.colSpan = 6;
    if (retry) {
      var btn = el("button", "admin-refresh admin-retry", "جرّب تاني");
      btn.type = "button";
      btn.addEventListener("click", function () {
        loading("بنجيب النتايج…");
        loadAll();
      });
      td.appendChild(document.createElement("br"));
      td.appendChild(btn);
    }
    tr.appendChild(td);
    tbodyEl.appendChild(tr);
    if (metaEl && !keepMeta) metaEl.textContent = "";
  }

  function paintMeta() {
    if (!metaEl) return;
    var text;
    if (state.tab === "messages") {
      var total = state.msgCount || state.messages.length;
      text = total ? ar(total) + (total === 1 ? " رسالة" : " رسالة") : "";
    } else {
      var shown = filtered().length;
      var count = state.count || state.rows.length;
      text = shown === count
        ? ar(count) + " نتيجة"
        : ar(shown) + " من " + ar(count);
      if (!count) text = "";
    }
    if (text && state.updatedAt) text += " · آخر تحديث " + state.updatedAt;
    metaEl.textContent = text;
  }

  function renderRows() {
    if (!tbodyEl) return;
    var rows = filtered();
    tbodyEl.innerHTML = "";

    if (!state.rows.length) {
      stateRow("لسه مفيش نتايج متسجلة في الشيت.");
      return;
    }

    if (!rows.length) {
      stateRow("مفيش نتيجة بالاسم أو الامتحان ده.", false, true);
      return;
    }

    var frag = document.createDocumentFragment();
    rows.forEach(function (row) {
      var tr = el("tr");

      var nameCell = el("td", "admin-cell-name");
      nameCell.setAttribute("data-label", "الاسم");
      nameCell.appendChild(el("span", "admin-strong", row.name || "—"));
      if (row.repeat === "مكررة") nameCell.appendChild(el("span", "admin-tag", "مكررة"));
      tr.appendChild(nameCell);

      var examCell = el("td", "admin-cell-exam");
      examCell.setAttribute("data-label", "الامتحان");
      examCell.appendChild(el("span", "admin-exam-name", row.exam || "—"));
      tr.appendChild(examCell);

      var scoreCell = el("td", "admin-cell-score");
      scoreCell.setAttribute("data-label", "الدرجة");
      if (row.score == null) {
        scoreCell.appendChild(el("span", "admin-dash", "—"));
      } else if (row.total == null) {
        scoreCell.appendChild(el("span", "admin-score-num", ar(row.score)));
      } else {
        scoreCell.appendChild(el("span", "admin-score-num", ar(row.score) + " من " + ar(row.total)));
      }
      tr.appendChild(scoreCell);

      var pctCell = el("td", "admin-cell-percent");
      pctCell.setAttribute("data-label", "النسبة");
      var pct = row.percent ? ar(row.percent).replace("%", "٪") : "";
      if (pct) {
        pctCell.appendChild(el("span", "admin-pct", pct));
      } else {
        pctCell.appendChild(el("span", "admin-dash", "—"));
      }
      tr.appendChild(pctCell);

      var dateCell = el("td", "admin-cell-date");
      dateCell.setAttribute("data-label", "التاريخ");
      dateCell.appendChild(el("bdi", null, row.at || "—"));
      tr.appendChild(dateCell);

      var wrongCell = el("td", "admin-cell-wrong");
      wrongCell.setAttribute("data-label", "غلط");
      if (row.wrongCount == null || row.wrongCount === 0) {
        wrongCell.appendChild(el("span", "admin-dash", "—"));
      } else {
        wrongCell.appendChild(el("span", "admin-wrong-count", ar(row.wrongCount)));
        if (row.wrong) {
          var nums = el("span", "admin-wrong-nums");
          nums.appendChild(el("bdi", null, ar(row.wrong)));
          wrongCell.appendChild(nums);
        }
      }
      tr.appendChild(wrongCell);

      frag.appendChild(tr);
    });
    tbodyEl.appendChild(frag);
    paintMeta();
  }

  /* ---------- تاب الرسايل ---------- */

  function renderMessagesBody() {
    msgListEl = el("ul", "msg-list");
    bodyEl.appendChild(msgListEl);
    renderMessages();
  }

  function renderMessages() {
    if (!msgListEl) return;
    msgListEl.innerHTML = "";

    if (!state.messages.length) {
      var empty = el(
        "li",
        "msg-empty",
        state.messagesError
          ? state.messagesError
          : "لسه مفيش رسايل من الطلبة. أي رسالة تتبعت من صفحة «ابعت رسالة» هتظهر هنا."
      );
      msgListEl.appendChild(empty);
      return;
    }

    state.messages.forEach(function (row) {
      var item = el("li", "msg-item");

      var head = el("div", "msg-item-head");
      head.appendChild(el("span", "msg-item-name", row.name || "طالب"));
      if (row.kind) head.appendChild(el("span", "msg-item-kind", row.kind));
      var time = el("time", "msg-item-time", row.at || "");
      /* التاريخ والوقت أرقام لاتينية: من غير dir=ltr الترتيب بيتقلب في صفحة عربية. */
      time.setAttribute("dir", "ltr");
      if (row.at) time.setAttribute("datetime", String(row.at).replace(" ", "T"));
      head.appendChild(time);
      item.appendChild(head);

      if (row.exam) item.appendChild(el("p", "msg-item-exam", "الامتحان: " + row.exam));
      var text = el("p", "msg-item-text", row.text || "");
      text.setAttribute("dir", "auto");
      item.appendChild(text);

      item.appendChild(replyBox(row));
      msgListEl.appendChild(item);
    });
  }

  /* خانة الرد: بتورّي الرد اللي اتبعت، وتحتها مكان الرد أو تعديله. */
  function replyBox(row) {
    var box = el("div", "msg-reply");

    if (row.reply) {
      var head = el("div", "msg-reply-head");
      head.appendChild(el("span", "msg-reply-label", "ردّك"));
      if (row.repliedAt) {
        var time = el("span", "msg-reply-time", row.repliedAt);
        time.setAttribute("dir", "ltr");
        head.appendChild(time);
      }
      box.appendChild(head);
      var shown = el("p", "msg-reply-text", row.reply);
      shown.setAttribute("dir", "auto");
      box.appendChild(shown);
    }

    var area = el("textarea", "admin-input msg-reply-input");
    area.rows = 2;
    area.maxLength = 1000;
    area.value = row.reply || "";
    area.placeholder = row.reply ? "عدّل ردك…" : "اكتب ردك هنا…";
    area.setAttribute("aria-label", "الرد على " + (row.name || "الطالب"));
    box.appendChild(area);

    var err = el("p", "admin-error", "");
    err.hidden = true;
    box.appendChild(err);

    var button = el("button", "admin-reply-btn", row.reply ? "عدّل الرد" : "ابعت الرد");
    button.type = "button";
    button.addEventListener("click", function () {
      if (button.disabled) return;
      var text = area.value.replace(/\s+$/, "").trim();
      if (!text) {
        err.textContent = "اكتب الرد الأول.";
        err.hidden = false;
        area.focus();
        return;
      }
      button.disabled = true;
      var label = button.textContent;
      button.textContent = "بنبعت…";
      err.hidden = true;

      post({ action: "reply", token: state.token, id: row.id || "", row: row.row || 0, text: text })
        .then(function (res) {
          button.disabled = false;
          if (!res || !res.ok) {
            var code = res && res.error;
            if (isAuthError(code)) {
              set(TOKEN_KEY, "");
              state.token = "";
              renderLogin(errorText(code));
              return;
            }
            button.textContent = label;
            err.textContent = replyError(code);
            err.hidden = false;
            return;
          }
          row.reply = text;
          row.repliedAt = res.at || "";
          renderMessages();
        });
    });
    box.appendChild(button);

    return box;
  }

  /* ---------- تحميل البيانات ---------- */

  function loadAll() {
    var version = ++requestVersion;
    var token = state.token;

    return Promise.all([askList(token), askMessages(token)]).then(function (results) {
      /* الجلسة اتقفلت أو اتغيرت والطلب ده بقى قديم — مفيش داعي نلمس الشاشة. */
      if (version !== requestVersion || token !== state.token) return;

      var list = results[0];
      var messages = results[1];

      var authCode = "";
      if (!list || !list.ok) {
        if (isAuthError(list && list.error)) authCode = list.error;
      }
      if (!messages || !messages.ok) {
        if (isAuthError(messages && messages.error)) authCode = messages.error;
      }
      if (authCode) {
        set(TOKEN_KEY, "");
        state.token = "";
        renderLogin(errorText(authCode));
        return;
      }

      if (list && list.ok) {
        state.rows = list.rows || [];
        state.count = Number(list.count || state.rows.length);
        state.pending = Number(list.pending || 0);
        state.updatedAt = clock();
      }

      /* السكريبت المنشور لسه مش فيه أكشن الرسايل (نسخة قديمة): النتايج تفضل
         شغالة، والرسايل تقول للمعلّم إنه محتاج ينشر النسخة الجديدة. */
      if (messages && messages.ok) {
        state.messages = messages.rows || [];
        state.msgCount = Number(messages.count || state.messages.length);
        state.messagesError = "";
      } else {
        state.messages = [];
        state.msgCount = 0;
        state.messagesError = messages && messages.error === "unknown_action"
          ? "الرسايل هتظهر هنا أول ما تتشغّل النسخة الجديدة من السكريبت (v13)."
          : errorText(messages && messages.error);
      }

      if (state.tab === "results") {
        if (list && list.ok) renderRows();
        else stateRow(errorText(list && list.error), true);
      } else {
        renderMessages();
      }
      paintTabs();
      paintMeta();
    });
  }

  function clock() {
    var d = new Date();
    return ar(("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2));
  }

  /* ---------- خط الدخول ----------

     الترانزيشن: خط أزرق واسع بيتولّد من نص حرف الكارت ويلف حواليه (يمين، تحت،
     شمال، فوق) لحد ما يقفل على نفسه. لما يقفل، الكارت بيسيب مكانه والتطبيق
     بيظهر. لو كلمة السر غلط، الخط بيرجع لورا ويختفي.

     كله عنصر SVG واحد + حركة على stroke-dashoffset: مفيش مكتبات، مفيش صور،
     مفيش فلتر، والحركة بتتقفل لوحدها. */

  var SVG_NS = "http://www.w3.org/2000/svg";
  var GATE_DRAW = 1400;    /* مدة رسم الخط */
  var GATE_HOLD = 150;     /* وقفة قصيرة بعد ما يقفل */
  var GATE_RETRACT = 320;  /* رجوع الخط لما كلمة السر تبقى غلط */
  var GATE_LEAVE = 220;    /* خروج الكارت */

  function gateVars(gate) {
    var cs = getComputedStyle(gate);
    function num(name, fallback) {
      var v = parseFloat(cs.getPropertyValue(name));
      return isNaN(v) ? fallback : v;
    }
    return {
      stroke: num("--gate-stroke", 28),
      gap: num("--gate-gap", 12),
      radius: num("--gate-radius", 32)
    };
  }

  /* مستطيل بزوايا دايرة حوالين الكارت، بيبدأ من نص الحرف العلوي. */
  function gatePathData(box, w, h) {
    var margin = box.stroke / 2 + 2;
    var x = margin - box.gap;
    var y = margin - box.gap;
    var pw = w + box.gap * 2;
    var ph = h + box.gap * 2;
    var r = Math.min(box.radius, pw / 2, ph / 2);
    var mid = x + pw / 2;
    var d = [
      "M" + mid + " " + y,
      "H" + (x + pw - r),
      "A" + r + " " + r + " 0 0 1 " + (x + pw) + " " + (y + r),
      "V" + (y + ph - r),
      "A" + r + " " + r + " 0 0 1 " + (x + pw - r) + " " + (y + ph),
      "H" + (x + r),
      "A" + r + " " + r + " 0 0 1 " + x + " " + (y + ph - r),
      "V" + (y + r),
      "A" + r + " " + r + " 0 0 1 " + (x + r) + " " + y,
      "H" + mid
    ];
    return { d: d.join(" "), margin: margin };
  }

  /* نسخة فاضية من الخط: بتستخدم لو الحركة مش متاحة أو إنشاؤها فشل. */
  function emptyLine() {
    return {
      play: function () { return Promise.resolve(); },
      retract: function () { return Promise.resolve(); },
      confirm: function () { return Promise.resolve(); },
      destroy: function () {}
    };
  }

  function startLine(gate, card) {
    var empty = emptyLine();
    if (!gate || !card || !card.offsetWidth || !document.createElementNS) return empty;

    /* تفضيل تقليل الحركة: من النظام مباشرة، ومن window.motion لو موجود.
       بيتحسب قبل أي إنشاء SVG، عشان أي استثناء هنا مايسيبش عنصر على الصفحة. */
    var calm = (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) ||
      (window.motion && window.motion.reduced ? window.motion.reduced() : false);

    var box = gateVars(gate);
    var geom = gatePathData(box, card.offsetWidth, card.offsetHeight);
    var w = card.offsetWidth + geom.margin * 2;
    var h = card.offsetHeight + geom.margin * 2;

    /* مكان الكارت جوّه الحاوية (ممكن يكون فيه هامش)، عشان الخط يفضل ماسك حرفه. */
    var cardBox = card.getBoundingClientRect();
    var gateBox = gate.getBoundingClientRect();
    var offX = cardBox.left - gateBox.left;
    var offY = cardBox.top - gateBox.top;

    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "admin-gate-line");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    svg.style.left = (offX - geom.margin) + "px";
    svg.style.top = (offY - geom.margin) + "px";
    svg.style.width = w + "px";
    svg.style.height = h + "px";

    function make(cls, width) {
      var node = document.createElementNS(SVG_NS, "path");
      node.setAttribute("class", cls);
      node.setAttribute("d", geom.d);
      node.setAttribute("fill", "none");
      node.setAttribute("stroke-width", String(width));
      node.setAttribute("stroke-linecap", "round");
      node.setAttribute("stroke-linejoin", "round");
      svg.appendChild(node);
      return node;
    }

    var main = make("admin-gate-path", box.stroke);
    var core = make("admin-gate-core", Math.max(4, Math.round(box.stroke * 0.2)));
    gate.appendChild(svg);

    var len = 0;
    try { len = main.getTotalLength(); } catch (e) { len = 0; }

    /* تفضيل تقليل الحركة: من النظام مباشرة، ومن window.motion لو موجود. */
    if (!len || calm || typeof main.animate !== "function") {
      /* من غير حركة الخط مايبانش خالص: بنشيل الـSVG فورًا، مش بنسيب
         إطار ثابت حوالين الكارت. */
      if (svg.parentNode) svg.parentNode.removeChild(svg);
      empty.destroy = function () {
        if (svg.parentNode) svg.parentNode.removeChild(svg);
      };
      return empty;
    }

    [main, core].forEach(function (node) {
      node.style.strokeDasharray = len + " " + (len + 2);
      node.style.strokeDashoffset = String(len);
    });

    var anims = [];

    function run(from, to, ms, easing) {
      /* حركة واحدة بس في الوقت الواحد: اللي قبلها بتتلغي. */
      anims.forEach(function (anim) { try { anim.cancel(); } catch (e) {} });
      anims = [];

      return new Promise(function (resolve) {
        var settled = false;
        var timer = 0;
        function finish() {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          resolve();
        }

        var first = null;
        [main, core].forEach(function (node) {
          try {
            var anim = node.animate(
              [{ strokeDashoffset: String(from) }, { strokeDashoffset: String(to) }],
              { duration: ms, easing: easing, fill: "both" }
            );
            anims.push(anim);
            if (!first) first = anim;
          } catch (e) {
            /* الحركة مش متاحة: بنكمّل من غيرها. */
          }
        });

        if (!first) { finish(); return; }
        if (first.finished && first.finished.then) first.finished.then(finish, finish);
        else first.addEventListener("finish", finish);

        /* احتياطي: لو حدث النهاية ماجاش (تاب في الخلفية، حركة متعطلة)،
           بنكمّل بعد المدة + ٨٠ مللي. */
        timer = setTimeout(finish, ms + 80);
      });
    }

    /* لو الشاشة اتغيّرت والمقاس مش مظبوط، الخط يختفي بدل ما يبان مايل.
       الدخول نفسه مابيتأثرش. */
    function onResize() {
      svg.style.opacity = "0";
      anims.forEach(function (anim) { try { anim.cancel(); } catch (e) {} });
      anims = [];
    }
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);

    function stop() {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("orientationchange", onResize);
      anims.forEach(function (anim) { try { anim.cancel(); } catch (e) {} });
      anims = [];
      if (svg.parentNode) svg.parentNode.removeChild(svg);
    }

    /* لما الدخول ينجح: الخط يقلب أخضر قبل ما يمشي، عشان الحركة تخلص بنفس
       لون النجاح في الموقع. */
    function confirmColor() {
      return new Promise(function (resolve) {
        var settled = false;
        var timer = 0;
        function finish() {
          if (settled) return;
          settled = true;
          if (timer) clearTimeout(timer);
          resolve();
        }

        var done = 0;
        function one() {
          done += 1;
          if (done === 2) finish();
        }

        [main, core].forEach(function (node, index) {
          var anim = node.animate(
            [
              { stroke: index ? "#7ea8ff" : "#1d4ed8" },
              { stroke: index ? "#9fd8c4" : "#047857" }
            ],
            { duration: 200, fill: "both" }
          );
          anims.push(anim);
          if (anim.finished && anim.finished.then) anim.finished.then(one, one);
          else anim.addEventListener("finish", one);
        });

        timer = setTimeout(finish, 260);
      });
    }

    /* مكان الخط الحالي، عشان الرجوع يبدأ من النقطة اللي وصلها مش من الأول. */
    function currentOffset() {
      try {
        var raw = getComputedStyle(main).strokeDashoffset;
        var value = parseFloat(raw);
        return isNaN(value) ? 0 : value;
      } catch (e) {
        return 0;
      }
    }

    return {
      play: function () { return run(len, 0, GATE_DRAW, "cubic-bezier(.45,.05,.3,1)"); },
      retract: function () {
        var from = currentOffset();
        return run(from, len, GATE_RETRACT, "cubic-bezier(.4,0,.6,1)");
      },
      confirm: confirmColor,
      destroy: stop
    };
  }

  /* ---------- شاشة كلمة السر ---------- */

  function renderLogin(message) {
    ledeEl.textContent = "اكتب كلمة السر عشان تدخل.";
    notice("");
    tbodyEl = null;
    metaEl = null;
    msgListEl = null;
    bodyEl = null;
    tabsEl = null;
    screenEl.innerHTML = "";

    var card = el("section", "admin-card");
    card.appendChild(el("h2", "admin-title", "دخول المعلّم"));

    var form = el("form", "admin-form");
    form.noValidate = true;

    var label = el("label", "admin-label", "كلمة السر");
    label.setAttribute("for", "admin-pass");

    var row = el("div", "admin-pass-row");
    var input = el("input", "admin-input admin-pass-input");
    input.id = "admin-pass";
    input.type = "password";
    input.autocomplete = "current-password";
    input.required = true;
    input.enterKeyHint = "go";
    input.setAttribute("aria-describedby", "admin-pass-error");

    var toggle = el("button", "admin-toggle", "إظهار");
    toggle.type = "button";
    toggle.setAttribute("aria-label", "إظهار كلمة السر");
    toggle.setAttribute("aria-pressed", "false");
    toggle.addEventListener("click", function () {
      var shown = input.type === "text";
      input.type = shown ? "password" : "text";
      toggle.textContent = shown ? "إظهار" : "إخفاء";
      toggle.setAttribute("aria-label", shown ? "إظهار كلمة السر" : "إخفاء كلمة السر");
      toggle.setAttribute("aria-pressed", shown ? "false" : "true");
      input.focus();
    });

    row.appendChild(input);
    row.appendChild(toggle);

    var err = el("p", "admin-error", message || "");
    err.id = "admin-pass-error";
    err.setAttribute("role", "alert");
    err.hidden = !message;

    var submit = el("button", "sheet-start", "دخول");
    submit.type = "submit";

    form.appendChild(label);
    form.appendChild(row);
    form.appendChild(err);
    form.appendChild(submit);

    var busy = false;
    var attemptId = 0;
    var shakeTimer = 0;
    var holdTimer = 0;
    var leaveTimer = 0;
    var liveLine = null;

    /* الشاشة اتقفلت أو اتغيّرت: أي محاولة قديمة بتتلغي، والخط والتايمرز بيتشالوا. */
    function teardown() {
      attemptId += 1;
      if (shakeTimer) { clearTimeout(shakeTimer); shakeTimer = 0; }
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = 0; }
      if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = 0; }
      if (liveLine) { liveLine.destroy(); liveLine = null; }
    }

    /* شاشة كلمة السر ترجع لحالتها الطبيعية. بتتنادى من الفشل ومن أي خطأ شبكة. */
    function restore(message) {
      busy = false;
      screenEl.removeAttribute("aria-busy");
      submit.disabled = false;
      submit.textContent = "دخول";
      input.readOnly = false;
      toggle.disabled = false;
      input.value = "";
      input.type = "password";
      toggle.textContent = "إظهار";
      toggle.setAttribute("aria-label", "إظهار كلمة السر");
      toggle.setAttribute("aria-pressed", "false");
      err.textContent = message || "";
      err.hidden = !message;
      gate.classList.add("is-shake");
      shakeTimer = setTimeout(function () { gate.classList.remove("is-shake"); }, 420);
      input.focus();
    }

    /* الخط بيرسم في نفس لحظة الطلب. لو الرد جه قبل ما يقفل، بنستنى الرسم يخلص
       عشان الحركة متتقطعش؛ ولو الرسم خلّص والرد لسه، الخط بينبض بهدوء.
       الدخول نفسه مش مربوط بالحركة: لو الحركة اتلغت أو اتشالت، الدخول بيكمل. */
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      var value = input.value;
      if (!value) {
        err.textContent = "اكتب كلمة السر الأول.";
        err.hidden = false;
        input.focus();
        return;
      }
      if (busy) return;
      busy = true;
      attemptId += 1;
      var attempt = attemptId;

      submit.disabled = true;
      submit.textContent = "بنتأكد...";
      err.hidden = true;
      notice("");
      input.readOnly = true;
      toggle.disabled = true;
      screenEl.setAttribute("aria-busy", "true");

      /* الحركة best-effort: أي فشل في إنشائها مايمنعش تسجيل الدخول. */
      var line = null;
      var drawn = Promise.resolve();
      try {
        line = startLine(gate, card);
        drawn = line.play() || Promise.resolve();
      } catch (e) {
        line = emptyLine();
        drawn = Promise.resolve();
      }
      liveLine = line;
      var settled = false;

      drawn.then(function () {
        if (!settled && attempt === attemptId) gate.classList.add("is-waiting");
      });

      function fail(code) {
        if (attempt !== attemptId) return;
        settled = true;
        gate.classList.remove("is-waiting");
        line.retract()
          .catch(function () {})
          .then(function () {
            if (attempt !== attemptId) return;
            line.destroy();
            liveLine = null;
            restore(errorText(code));
          });
      }

      askLogin(value)
        .then(function (res) {
          if (attempt !== attemptId) return;
          if (!res || !res.ok) {
            fail(res && res.error);
            return;
          }

          settled = true;
          gate.classList.remove("is-waiting");

          var token = String(res.token || "");
          if (!token) {
            /* رد سليم من غير توكن مش دخول. */
            fail("need_password");
            return;
          }

          /* التوكن يتخزن الأول، وبعدين الحالة تتغيّر. لو التخزين نفسه فشل
             (sessionStorage مقفول)، الجلسة بتكمل في الذاكرة لحد ما التاب
             يتقفل، وده نفس اللي مكتوب في ملاحظة الشاشة. */
          set(TOKEN_KEY, token);
          state.token = token;
          state.tab = "results";
          state.rows = [];
          state.count = 0;
          state.pending = 0;
          state.messages = [];
          state.msgCount = 0;
          state.messagesError = "";
          state.query = "";
          state.updatedAt = "";

          /* حرس وقت + مسار عرض واحد: لو أي خطوة في حركة النجاح اتعلّقت،
             لوحة المعلّم تظهر برضه، ومرة واحدة بس. */
          var rendered = false;
          function finishDashboard() {
            if (rendered || attempt !== attemptId) return;
            rendered = true;
            clearTimeout(watchdog);
            gate.classList.remove("is-waiting");
            if (liveLine) { liveLine.destroy(); liveLine = null; }
            screenEl.removeAttribute("aria-busy");
            renderApp();
            var title = document.querySelector(".hero h1");
            if (title) {
              title.setAttribute("tabindex", "-1");
              title.focus();
            }
            /* الشاشة دي خلصت: أي محاولة قديمة أو مؤقت قديم مابيأثرش تاني. */
            teardown();
          }

          var watchdog = setTimeout(finishDashboard, GATE_DRAW + GATE_HOLD + GATE_LEAVE + 1500);

          drawn
            .then(function () { return line.confirm(); })
            .then(function () {
              return new Promise(function (done) {
                holdTimer = setTimeout(function () { holdTimer = 0; done(); }, GATE_HOLD);
              });
            })
            .then(function () {
              if (attempt !== attemptId) return;
              gate.classList.add("is-leaving");
              return new Promise(function (done) {
                leaveTimer = setTimeout(function () { leaveTimer = 0; done(); }, GATE_LEAVE);
              });
            })
            .then(finishDashboard, finishDashboard);
        })
        .catch(function () {
          fail("network");
        });
    });

    card.appendChild(form);
    card.appendChild(
      el(
        "p",
        "admin-note",
        "الصفحة دي مش متوصّلة من الموقع، ومفيش فيها أسماء ولا درجات قبل الدخول. الجلسة بتفضل مفتوحة لحد ما تقفل التاب."
      )
    );

    var gate = el("div", "admin-gate");
    gate.appendChild(card);
    screenEl.appendChild(gate);
    setTimeout(function () { input.focus(); }, 60);
  }

  /* ---------- البداية ---------- */

  var saved = get(TOKEN_KEY);
  if (saved) {
    state.token = saved;
    renderApp();
  } else {
    renderLogin();
  }
})();
