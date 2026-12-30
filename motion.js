/* motion.js — حاجتين بس، وبيستخدموا في الصفحتين:
   1) الهزّة الخفيفة (haptics) — في الأحداث المهمة بس: فتح الشيت، اختيار إجابة، التسليم.
   2) فتح وقفل الشيت بحركة — القفل بيستنى الحركة تخلص قبل ما يخفي العنصر.

   كل المدد والمنحنيات في motion.css، والجافاسكريبت بيقراها من هناك،
   فمفيش رقم مكتوب في مكانين.

   الهزّة: navigator.vibrate شغالة على أندرويد/كروم، ومش موجودة على آيفون (سفاري).
   عشان كده الدالة بتتأكد إنها موجودة الأول وبترجع بهدوء لو مش موجودة — الهزّة
   كمال، والموقع بيفضل شغال ١٠٠% من غيرها.

   لو الملف ده ماحملش لأي سبب، الصفحتين فيهم بديل بسيط (fallback) فمفيش كسر. */
(function () {
  "use strict";

  var reducedQuery = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;

  function reduced() {
    return !!(reducedQuery && reducedQuery.matches);
  }

  /* بيتنادى لما إعداد تقليل الحركة يتغيّر والحركة شغالة. */
  function onReducedChange(fn) {
    if (!reducedQuery) return;
    if (reducedQuery.addEventListener) reducedQuery.addEventListener("change", fn);
    else if (reducedQuery.addListener) reducedQuery.addListener(fn);
  }

  function offReducedChange(fn) {
    if (!reducedQuery) return;
    if (reducedQuery.removeEventListener) reducedQuery.removeEventListener("change", fn);
    else if (reducedQuery.removeListener) reducedQuery.removeListener(fn);
  }

  /* الهزّة: مدة بالملي ثانية، والافتراضي ١٢. */
  function haptic(ms) {
    try {
      if (navigator && typeof navigator.vibrate === "function") {
        navigator.vibrate(ms || 12);
      }
    } catch (e) {
      /* الهزّة كمال، مش أساس — أي رفض من المتصفح بيتجاهل. */
    }
  }

  /* مدة من متغير CSS، مع قيمة احتياطية لو المتغير مش موجود. */
  function duration(name, fallback) {
    try {
      var raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
      if (!raw) return fallback;
      var ms = raw.indexOf("ms") > -1 ? parseFloat(raw) : (raw.indexOf("s") > -1 ? parseFloat(raw) * 1000 : NaN);
      return ms > 0 ? ms : fallback;
    } catch (e) {
      return fallback;
    }
  }

  /* ---------- الشيت ---------- */

  function cardOf(sheet) {
    return sheet.querySelector(".sheet-card") || sheet;
  }

  function detach(sheet) {
    if (sheet.__motionEnd) {
      cardOf(sheet).removeEventListener("animationend", sheet.__motionEnd);
      sheet.__motionEnd = null;
    }
    if (sheet.__motionTimer) {
      clearTimeout(sheet.__motionTimer);
      sheet.__motionTimer = 0;
    }
  }

  /* القفل بيخلص هنا: العنصر يتخفي، ورد النداء بيتنفذ مرة واحدة بس. */
  function finishClose(sheet) {
    detach(sheet);
    sheet.classList.remove("is-closing");
    sheet.hidden = true;
    var done = sheet.__motionDone;
    sheet.__motionDone = null;
    if (typeof done === "function") done();
  }

  function openSheet(sheet, ms) {
    if (!sheet) return;
    /* لو الشيت كان بيتقفل: بنكمّل القفل الأول (عشان حالة الصفحة — القفل
       والتركيز — ماتفضلش معلقة)، وبعدها بنفتح من جديد. */
    if (sheet.classList.contains("is-closing")) finishClose(sheet);
    else detach(sheet);
    sheet.hidden = false;
    haptic(ms || 12);
  }

  function closeSheet(sheet, done) {
    if (!sheet || sheet.hidden || sheet.classList.contains("is-closing")) return;

    sheet.__motionDone = done;

    /* تقليل الحركة: مفيش حركة، نقفل على طول. */
    if (reduced()) {
      finishClose(sheet);
      return;
    }

    var card = cardOf(sheet);

    function onEnd(event) {
      if (event.target !== card) return; /* حركة عنصر جوه الشيت مش بتخصه */
      finishClose(sheet);
    }

    sheet.__motionEnd = onEnd;
    sheet.classList.add("is-closing");
    card.addEventListener("animationend", onEnd);

    /* احتياطي: لو حدث animationend ماجاش (تبويب في الخلفية، حركة متعطلة،
       متغير اتغيّر)، بنقفل بعد المدة + ٢٠ مللي. finishClose بيتأكد إن
       النداء مابيتكررش. */
    sheet.__motionTimer = setTimeout(function () {
      finishClose(sheet);
    }, duration("--dur-sheet-out", 220) + 20);
  }

  window.motion = {
    haptic: haptic,
    openSheet: openSheet,
    closeSheet: closeSheet,
    reduced: reduced,
    onReducedChange: onReducedChange,
    offReducedChange: offReducedChange,
    duration: duration
  };
})();
