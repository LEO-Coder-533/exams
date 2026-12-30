/* pwa.js — تسجيل الـservice worker، زرار التثبيت، وتنبيه «فيه تحديث».

   بيتحمل في كل صفحات الموقع (index / exam / admin). لو الصفحة فيها #pwa-install
   (الصفحة الرئيسية بس) بيظهر فيها زرار التثبيت أو تنبيه بالخطوات. */

(function () {
  "use strict";

  var HAD_CONTROLLER = !!navigator.serviceWorker.controller;
  var UPDATE_CHECK_EVERY = 15 * 60 * 1000;

  function store(key, value) {
    try {
      if (value === undefined) return window.localStorage.getItem(key);
      window.localStorage.setItem(key, value);
    } catch (error) {
      return null;
    }
  }

  /* ---------- تنبيه «فيه نسخة جديدة» ---------- */

  var toastEl = null;

  function dismissToast() {
    if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
    toastEl = null;
  }

  function showUpdateToast() {
    if (toastEl) return;

    /* في صفحة الامتحان مفيش زرار «تحديث»: إعادة التحميل وهو بيحل مش مقبولة،
       والنسخة الجديدة بتظهر أول ما يخرج من الامتحان. */
    var examEl = document.getElementById("exam");
    var onExam = !!examEl;

    toastEl = document.createElement("div");
    toastEl.className = "pwa-toast";
    toastEl.setAttribute("role", "status");

    var text = document.createElement("p");
    text.className = "pwa-toast-text";
    text.textContent = onExam
      ? "فيه نسخة جديدة من الموقع، وهتظهر أول ما تخرج من الامتحان."
      : "فيه نسخة جديدة من الموقع.";

    toastEl.appendChild(text);

    if (!onExam) {
      var reload = document.createElement("button");
      reload.type = "button";
      reload.className = "pwa-toast-btn";
      reload.textContent = "تحديث";
      reload.addEventListener("click", function () {
        window.location.reload();
      });
      toastEl.appendChild(reload);
    }

    var close = document.createElement("button");
    close.type = "button";
    close.className = "pwa-toast-x";
    close.setAttribute("aria-label", "إغلاق");
    close.textContent = "×";
    close.addEventListener("click", dismissToast);
    toastEl.appendChild(close);

    if (onExam) {
      /* جوه الصفحة فوق زراير السابق/التالي عشان ما يغطيش على حاجة. */
      toastEl.classList.add("pwa-toast-inline");
      var foot = document.getElementById("foot");
      /* قبل زراير السابق/التالي لو موجودة جوه نفس الصفحة، وإلا في آخرها. */
      if (foot && foot.parentNode === examEl) examEl.insertBefore(toastEl, foot);
      else examEl.appendChild(toastEl);
    } else {
      document.body.appendChild(toastEl);
    }
  }

  /* ---------- تسجيل الـservice worker ---------- */

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker
        /* نفس service worker بتاع الموقع (اللي بيغطي /exams/) — عشان اللوحة
           تتثبت كتطبيق وتفتح من غير نت زي تطبيق الطلبة. */
        .register("../sw.js", { scope: "../", updateViaCache: "none" })
        .then(function (registration) {
          var lastCheck = Date.now();
          document.addEventListener("visibilitychange", function () {
            if (document.visibilityState !== "visible") return;
            if (Date.now() - lastCheck < UPDATE_CHECK_EVERY) return;
            lastCheck = Date.now();
            registration.update().catch(function () {});
          });
        })
        .catch(function () {
          /* من غير service worker الموقع بيفضل شغال عادي. */
        });

      navigator.serviceWorker.addEventListener("controllerchange", function () {
        if (!HAD_CONTROLLER) {
          /* أول تثبيت: الصفحة دي نفسها اللي سجّلت الـworker، مفيش حاجة تتحدّث. */
          HAD_CONTROLLER = true;
          return;
        }
        showUpdateToast();
      });
    });
  }

  /* ---------- التثبيت على الشاشة الرئيسية ---------- */

  var installBox = document.getElementById("pwa-install");
  if (installBox) setUpInstall(installBox);

  function isStandalone() {
    if (navigator.standalone === true) return true;
    if (window.matchMedia("(display-mode: standalone)").matches) return true;
    if (window.matchMedia("(display-mode: fullscreen)").matches) return true;
    return false;
  }

  function setUpInstall(box) {
    if (isStandalone()) return;

    var deferred = null;
    var userAgent = navigator.userAgent || "";
    var isIOS = /iPhone|iPad|iPod/i.test(userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    var isAndroid = /Android/i.test(userAgent);
    var isChromium = /Chrome\/|CriOS\/|Edg\//i.test(userAgent) && !/Firefox|FxiOS/i.test(userAgent);
    var isMobile = isIOS || isAndroid || /Mobile/i.test(userAgent);

    window.addEventListener("beforeinstallprompt", function (event) {
      event.preventDefault();
      deferred = event;
      renderButton();
    });

    window.addEventListener("appinstalled", function () {
      deferred = null;
      box.hidden = true;
    });

    function renderButton() {
      box.textContent = "";
      box.hidden = false;

      var button = document.createElement("button");
      button.type = "button";
      button.className = "pwa-install-btn";
      button.textContent = "ثبّت التطبيق على الشاشة الرئيسية";
      button.addEventListener("click", function () {
        if (!deferred || button.disabled) return;
        var prompt = deferred;
        deferred = null;
        button.disabled = true;

        function failed() {
          button.disabled = false;
          renderHint();
        }

        try {
          var started = prompt.prompt();
          /* prompt() ممكن ترجع Promise في بعض المتصفحات. */
          if (started && typeof started.catch === "function") started.catch(failed);
        } catch (error) {
          failed();
          return;
        }

        var choice = prompt.userChoice;
        if (!choice || typeof choice.then !== "function") {
          failed();
          return;
        }
        choice.then(function (result) {
          button.disabled = false;
          if (result && result.outcome === "accepted") {
            box.hidden = true;
          } else {
            renderHint();
          }
        }, failed);
      });
      box.appendChild(button);
    }

    function renderHint() {
      if (store("exams.install-hint-off") === "1") return;
      box.textContent = "";
      box.hidden = false;

      var hint = document.createElement("p");
      hint.className = "pwa-install-hint";

      if (isIOS) {
        hint.innerHTML =
          "تثبيت على الشاشة الرئيسية: من <b>سفاري</b>، " +
          "زرار المشاركة وبعدها <b>إضافة إلى الشاشة الرئيسية</b>.";
      } else if (isChromium) {
        hint.innerHTML =
          "تثبيت على الشاشة الرئيسية: من قائمة <b>المتصفح</b> (التلات نقط اللي فوق) " +
          "اختار <b>إضافة إلى الشاشة الرئيسية</b>.";
      } else {
        hint.innerHTML =
          "تثبيت على الشاشة الرئيسية: افتح قائمة المتصفح واختار " +
          "<b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b>.";
      }

      var close = document.createElement("button");
      close.type = "button";
      close.className = "pwa-install-x";
      close.setAttribute("aria-label", "إغلاق التنبيه");
      close.textContent = "×";
      close.addEventListener("click", function () {
        box.hidden = true;
        store("exams.install-hint-off", "1");
      });

      box.appendChild(hint);
      box.appendChild(close);
    }

    /* لو المتصفح ما قالش إن التطبيق قابل للتثبيت (سفاري على الآيفون مثلًا)،
       بنوضّح الخطوات بدل ما الزرار يفضل مخفي. */
    if (isMobile) {
      window.setTimeout(function () {
        if (deferred || isStandalone()) return;
        renderHint();
      }, 2500);
    }
  }
})();
