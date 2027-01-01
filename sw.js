/* sw.js — service worker موقع امتحاناتي.
   الهدف: التطبيق يفتح من غير نت، والجديد (امتحان جديد، تعديل في صفحة) يوصل لوحده
   من غير ما حد يمسح الكاش.

   - الصفحات (HTML) والجافاسكريبت: نت الأول، والكاش بديل لو النت وقع أو اتأخر.
     يعني أي امتحان جديد أو تعديل بيظهر أول ما تفتح الموقع.
   - CSS والخطوط والأيقونات: من الكاش على طول وفي نفس الوقت بنجيب الأحدث في الخلفية
     (stale-while-revalidate) — أسرع فتح، والتحديث بيوصل في الفتحة اللي بعدها.
   - أي طلب على script.google.com (تسجيل النتايج) مابيتلمسش ومابيتخزنش خالص،
     حتى لو اتوجّه (redirect) لعنوان تاني.
   - الـworker بيتعامل مع ملفات الموقع نفسه بس (نفس الأصل وداخل نطاق /exams/)،
     والخطوط من جوجل بس.

   التثبيت بيفشل لو أي ملف أساسي ماتخزنش أو اتخزن بنوع محتوى غلط، فمفيش نسخة
   ناقصة بتاخد مكان القديمة.
   لما تغيّر قائمة SHELL، غيّر VERSION. */

"use strict";

var VERSION = "2027-01-01.1";
var CACHE = "exams-" + VERSION;
var NET_TIMEOUT = 5000;   /* طلب الشبكة */
var CACHE_TIMEOUT = 3000; /* قراءة من الكاش (عملية محلية) */

var SITE_ORIGIN = self.location.origin;
var SCOPE_PATH = new URL(self.registration.scope).pathname;

/* الخطوط بس مسموح نتعامل معها من بره الموقع. */
var FONT_HOSTS = ["fonts.googleapis.com", "fonts.gstatic.com"];

/* ملفات أساسية: لو واحد منها ماتخزنش، التثبيت يفشل والنسخة القديمة تفضل شغالة. */
var SHELL_REQUIRED = [
  "index.html",
  "exam.html",
  "style.css",
  "exam.css",
  "motion.css",
  "pwa.css",
  "exams.js",
  "papers.js",
  "app.js",
  "exam.js",
  "motion.js",
  "mascot.js",
  "pwa.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png"
];

/* ملفات مش أساسية للطالب: فشل تخزينها مايوقفش التثبيت. */
var SHELL_OPTIONAL = ["./", "admin.html", "admin.js", "messages.html", "messages.js", "icons/apple-touch-icon-180.png"];

/* ملفات بتتغير باستمرار: نت الأول دايمًا. */
var NETWORK_FIRST = [
  "",
  "index.html",
  "exam.html",
  "admin.html",
  "messages.html",
  "messages.js",
  "exams.js",
  "papers.js",
  "app.js",
  "exam.js",
  "admin.js",
  "motion.js",
  "mascot.js",
  "pwa.js"
];

/* أنواع المحتوى المتوقعة للملفات اللي بنتحقق منها. */
var EXPECTED_TYPES = {
  ".html": ["text/html"],
  ".css": ["text/css"],
  ".js": ["javascript", "ecmascript"]
};

/* ---------- حماية من سباق الكتابة ----------
   لو حصل طلبين لنفس الملف، الأحدث بس هو اللي بيقدر يكتب في الكاش،
   فالنسخة القديمة اللي خلصت متأخر ماترجعش الكاش خطوة لورا. */
var writeSeq = {};

function beginWrite(key) {
  writeSeq[key] = (writeSeq[key] || 0) + 1;
  return writeSeq[key];
}

function isLatestWrite(key, seq) {
  return writeSeq[key] === seq;
}

/* ---------- مفاتيح الكاش ---------- */

/* للصفحات: اسم الملف بس. صفحة الامتحان واحدة لكل الامتحانات (الامتحان نفسه
   بيتقرأ من الرابط بـexam.js)، فمش عايزين نسخة في الكاش لكل امتحان. */
function navigationKey(url) {
  var u = new URL(url);
  u.search = "";
  u.hash = "";
  return u.href;
}

/* للملفات: بنشيل ?v= بس (نسخة الملف) ونسيب أي باراميتر تاني زي ما هو. */
function assetKey(url) {
  var u = new URL(url);
  u.hash = "";
  if (u.searchParams.has("v")) u.searchParams.delete("v");
  var query = u.searchParams.toString();
  u.search = query ? "?" + query : "";
  return u.href;
}

function absolute(path) {
  return new URL(path, self.registration.scope).href;
}

/* نتايج الطلبة وسكريبت جوجل: ممنوع يتخزن أو يتلمس. */
function isPrivateHost(host) {
  return host === "script.google.com" || host === "script.googleusercontent.com" || host === "docs.google.com";
}

/* هل الاستجابة دي تصلح تتخزن؟ (بنتحقق كمان من العنوان النهائي بعد أي redirect) */
function isCacheable(response) {
  if (!response) return false;
  /* استجابة مبهمة (opaque) مابنعرفش حالتها ولا نوع محتواها ولا هل هي خطأ،
     فمش بنخزنها: نسخة مجهولة في الكاش أخطر من إن الملف مايتخزنش. */
  if (response.type === "opaque") return false;
  if (!response.ok) return false;
  try {
    if (isPrivateHost(new URL(response.url).hostname)) return false;
  } catch (error) {
    return false;
  }
  return true;
}

function offlinePage() {
  return new Response(
    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>مفيش نت — امتحاناتي</title>' +
      '<body style="margin:0;min-height:100dvh;display:grid;place-items:center;background:#f7f7f6;color:#14161a;' +
      'font-family:Cairo,system-ui,Tahoma,sans-serif;padding:24px;text-align:center">' +
      '<div><p style="font-size:20px;font-weight:800;margin:0 0 8px">مفيش نت دلوقتي</p>' +
      '<p style="font-size:14px;color:#626871;line-height:1.8;margin:0">الصفحة دي مش متخزنة على جهازك. ' +
      'جرّب تفتح الموقع تاني لما النت يرجع.</p></div></body></html>',
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

/* ملف مش موجود في الكاش والنت وقع: مبنرجعش HTML مكان جافاسكريبت أو CSS. */
function failedResponse() {
  return new Response("", { status: 504, statusText: "offline" });
}

function withTimeout(promise, ms) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () {
      reject(new Error("timeout"));
    }, ms);
    promise.then(
      function (value) {
        clearTimeout(timer);
        resolve(value);
      },
      function (error) {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

/* طلب شبكة بمهلة، وبنلغي الطلب نفسه (AbortController) عند انتهاء المهلة
   عشان مايفضلش ماسك الـworker أو يكتب في الكاش بعد ما الصفحة خدت ردّها. */
function limitedFetch(request, ms) {
  var controller = new AbortController();
  var timer = setTimeout(function () {
    try {
      controller.abort();
    } catch (error) {}
  }, ms);
  return fetch(request, { signal: controller.signal }).then(
    function (response) {
      clearTimeout(timer);
      return response;
    },
    function (error) {
      clearTimeout(timer);
      throw error;
    }
  );
}

/* ---------- التثبيت والتفعيل ---------- */

/* بنتأكد إن الملف الأساسي اتخزن فعلًا وبالنوع الصح، مش بس إن الطلب رجع 200. */
function verifyCached(cache, path) {
  return cache.match(absolute(path)).then(function (response) {
    if (!response) throw new Error("مش متخزن: " + path);
    var expected = EXPECTED_TYPES[path.slice(path.lastIndexOf("."))];
    if (!expected) return;
    var type = (response.headers.get("content-type") || "").toLowerCase();
    var ok = expected.some(function (part) {
      return type.indexOf(part) !== -1;
    });
    if (!ok) throw new Error("نوع محتوى غلط: " + path + " (" + type + ")");
  });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(function (cache) {
        /* الأساسي: أي فشل هنا يفشل التثبيت كله، ومايتنقلش لنسخة ناقصة. */
        return Promise.all(
          SHELL_REQUIRED.map(function (path) {
            /* cache: "reload" عشان ما ناخدش نسخة قديمة من كاش المتصفح نفسه. */
            return cache.add(new Request(path, { cache: "reload" }));
          })
        )
          .then(function () {
            return Promise.all(
              SHELL_REQUIRED.map(function (path) {
                return verifyCached(cache, path);
              })
            );
          })
          .then(function () {
            return Promise.all(
              SHELL_OPTIONAL.map(function (path) {
                return cache.add(new Request(path, { cache: "reload" })).catch(function () {});
              })
            );
          });
      })
      .then(function () {
        return self.skipWaiting();
      })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches
      .keys()
      .then(function (keys) {
        /* بنحذف النسخ القديمة بعد ما التثبيت نجح بس (activate مابيشتغلش لو install فشل). */
        return Promise.all(
          keys.map(function (key) {
            if (key !== CACHE && key.indexOf("exams-") === 0) return caches.delete(key);
            return null;
          })
        );
      })
      .then(function () {
        return self.clients.claim();
      })
  );
});

/* ---------- الطلبات ---------- */

self.addEventListener("fetch", function (event) {
  var request = event.request;

  /* البوست (تسجيل النتيجة) والباقي اللي مش GET مابيتدخلش فيه. */
  if (request.method !== "GET") return;

  var url;
  try {
    url = new URL(request.url);
  } catch (error) {
    return;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return;
  if (isPrivateHost(url.hostname)) return;

  var sameSite = url.origin === SITE_ORIGIN && url.pathname.indexOf(SCOPE_PATH) === 0;

  if (!sameSite) {
    /* بره الموقع: الخطوط بس، ومفيش أي حاجة تانية. */
    if (FONT_HOSTS.indexOf(url.hostname) !== -1 && /\.(css|woff2?)$/i.test(url.pathname)) {
      var fontJob = staleWhileRevalidate(event);
      event.waitUntil(fontJob.background.catch(function () {}));
      event.respondWith(fontJob.response);
    }
    return;
  }

  var isNavigation = request.mode === "navigate";
  var name = url.pathname.slice(url.pathname.lastIndexOf("/") + 1);

  var job = null;
  if (isNavigation || NETWORK_FIRST.indexOf(name) !== -1) {
    job = networkFirst(event, isNavigation);
  } else if (/\.(css|js|woff2?|ttf|png|jpe?g|svg|webp|webmanifest)$/i.test(url.pathname)) {
    job = staleWhileRevalidate(event);
  }
  if (!job) return;

  /* تسجيل العملية مع عمر الحدث من أول لحظة وفي نفس معالج fetch، قبل أي انتظار،
     عشان التحديث في الخلفية مايتقتلش بعد ما الصفحة تاخد ردّها. */
  event.waitUntil(job.background.catch(function () {}));
  event.respondWith(job.response);
});

/* نت الأول: بنجيب من الشبكة، وبنحدّث الكاش. لو الشبكة وقعت أو اتأخرت عن المهلة،
   بنرد من الكاش على طول — ومابنستناش الطلب الأصلي تاني. */
function networkFirst(event, isNavigation) {
  var request = event.request;
  var key = isNavigation ? navigationKey(request.url) : assetKey(request.url);
  var seq = beginWrite(key);

  /* الشبكة + الكتابة في الكاش. */
  var network = limitedFetch(request, NET_TIMEOUT).then(function (response) {
    if (!isCacheable(response) || !isLatestWrite(key, seq)) return response;
    return caches
      .open(CACHE)
      .then(function (cache) {
        return cache.put(key, response.clone());
      })
      .then(function () {
        return response;
      })
      .catch(function () {
        return response;
      });
  });

  /* اللي الصفحة بتستناه: الشبكة بمهلة، وبعدها الكاش. */
  var response = withTimeout(network, NET_TIMEOUT).catch(function () {
    /* البحث في الكاش عملية محلية، وبرضه محدودة بمهلة عشان الصفحة ماتعلّقش. */
    return withTimeout(caches.open(CACHE).then(function (cache) {
      return cache.match(key).then(function (hit) {
        if (hit) return hit;
        if (isNavigation) {
          /* الصفحة نفسها مش متخزنة: بنعرض هيكل التطبيق لو الطلب على الجذر
             أو على index.html، وإلا صفحة «مفيش نت». */
          var indexURL = absolute("index.html");
          if (key === indexURL || key === navigationKey(self.registration.scope)) {
            return cache.match(indexURL).then(function (shell) {
              return shell || offlinePage();
            });
          }
          return offlinePage();
        }
        return failedResponse();
      });
    }), CACHE_TIMEOUT).catch(function () {
      return isNavigation ? offlinePage() : failedResponse();
    });
  });

  /* الحدث عايش لحد ما الطلب يتلغي (5 ثواني) والكتابة المحلية في الكاش تخلص. */
  return { response: response, background: network };
}

/* من الكاش على طول، وتحديث في الخلفية للفتحة اللي بعدها. لو مفيش نسخة في الكاش
   والطلب اتأخر، بنفشل بعد المهلة بدل ما نعلّق الصفحة. */
function staleWhileRevalidate(event) {
  var request = event.request;
  var key = assetKey(request.url);
  var seq = beginWrite(key);

  /* طلب الشبكة بيبدأ فورًا وبالتوازي مع قراءة الكاش، فمابيستناش القراءة المحلية.
     ومحدود بـlimitedFetch (5 ثواني + إلغاء الطلب نفسه). */
  var update = limitedFetch(request, NET_TIMEOUT).then(function (response) {
    if (!isCacheable(response) || !isLatestWrite(key, seq)) return response;
    return caches
      .open(CACHE)
      .then(function (cache) {
        return cache.put(key, response.clone());
      })
      .then(function () {
        return response;
      })
      .catch(function () {
        return response;
      });
  });

  /* قراءة الكاش محلية ومحدودة بمهلة عشان الصفحة ماتعلّقش. */
  var cached = withTimeout(
    caches.open(CACHE).then(function (cache) {
      return cache.match(key);
    }),
    CACHE_TIMEOUT
  ).catch(function () {
    return null;
  });

  var response = cached.then(function (hit) {
    if (hit) return hit;
    return withTimeout(update, NET_TIMEOUT).catch(function () {
      return failedResponse();
    });
  });

  return { response: response, background: update };
}
