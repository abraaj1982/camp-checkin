// Shared header text for every screen (camp name + date), follows the page language.
// Edit the camp name/date here once and every screen updates.
(function () {
  var CAMP = { ar: { t: 'مخيم نشاط التدريس ١٣', s: '30 ديسمبر 2026 – 2 يناير 2027' }, en: { t: 'Teaching Activity Camp 13', s: '30 Dec 2026 – 2 Jan 2027' } };
  function paint() {
    var l = document.documentElement.lang === 'en' ? 'en' : 'ar';
    var a = document.getElementById('campT'), b = document.getElementById('campS');
    if (a) a.textContent = CAMP[l].t;
    if (b) b.textContent = CAMP[l].s;
  }
  new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', paint); else paint();
})();

// A screen without fast.js (bus supervisor, gate) saves things other screens show: their early copies are dropped when it opens.
if (!window.mkFast) { try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('mk_f_') === 0) sessionStorage.removeItem(k); }); } catch (e) {} }

// Signing out removes the student data a screen keeps on this phone for offline use (the bus roster, the leader's last data).
// Records not yet sent (the supervisor's queue) are kept, so nothing recorded without internet is lost.
window.mkWipeLocal = function () {
  try {
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var k = localStorage.key(i);
      if (k && ((k.indexOf('mk_sup_') === 0 && !/queue$/.test(k)) || k === 'mk_leader_cache_v2' || k === 'mk_tents_v1')) localStorage.removeItem(k);
    }
  } catch (e) { /* storage blocked: nothing to remove */ }
};

// Version stamp: every page shows its own build and the server's (known after the last sign-in / hub open), so it is clear at a glance
// that the NEW page and the NEW server are both live. If the server is older than the page, a warning says what to do.
// PAGE_BUILD must equal BUILD in server/Code.gs (a test checks it): change both whenever either side changes.
var PAGE_BUILD = '2026-12-29.1';
// Speed check: the last save shows «⏱ total (server)» in seconds under the page, so a slow step can be traced (phone/network vs server).
window.mkTiming = function (totalMs, serverMs) { try { window.__mkT = (totalMs / 1000).toFixed(1) + 's' + (serverMs ? ' (server ' + (serverMs / 1000).toFixed(1) + 's)' : ''); var e = document.getElementById('mkBuild'); if (e) window.mkShowBuild(); } catch (e) {} };
window.mkShowBuild = function () {
  try {
    var host = document.querySelector('.wrap'); if (!host) return;
    var old = document.getElementById('mkBuild'); if (old) old.remove();
    var sb = ''; try { sb = sessionStorage.getItem('mk_server_build') || ''; } catch (e) {}
    var d = document.createElement('div'); d.id = 'mkBuild';
    d.style.cssText = 'text-align:center;font-size:11.5px;color:var(--muted);padding:6px 12px 14px;direction:ltr';
    d.textContent = 'page ' + PAGE_BUILD + ' · server ' + (sb || '?') + (window.__mkT ? ' · ⏱ ' + window.__mkT : '');
    // The warning is for the people who maintain the system (admin / user management), not for a supervisor on a bus.
    var perms = []; try { perms = JSON.parse(sessionStorage.getItem('mukhayyam_permissions') || '[]'); } catch (e) {}
    var maint = perms.indexOf('*') !== -1 || perms.indexOf('manage') !== -1 || perms.indexOf('support') !== -1;
    var iso = function (v) { return '\u2066' + v + '\u2069'; }; // keep the version numbers left-to-right inside the Arabic sentence
    if (maint && sb && sb !== PAGE_BUILD) {
      var w = document.createElement('div'); w.style.cssText = 'margin:8px 16px 0;padding:10px 12px;border-radius:12px;background:var(--warnbg);color:var(--warn);font-size:13px;direction:rtl;text-align:right;line-height:1.7';
      w.textContent = sb < PAGE_BUILD ? 'نسخة الخادم ' + iso(sb) + ' أقدم من نسخة الصفحة ' + iso(PAGE_BUILD) + ': الصق آخر ملفات الخادم (Code.gs و Auth.gs) في Apps Script، ثم انشر New version، وسجّل الدخول من جديد.' : 'نسخة الصفحة ' + iso(PAGE_BUILD) + ' أقدم من الخادم ' + iso(sb) + ': حدّث الصفحة (Ctrl+Shift+R، وعلى الجوال أغلقها وافتحها).';
      d.appendChild(w);
    }
    host.appendChild(d);
  } catch (e) { /* never break a page for this */ }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.mkShowBuild); else window.mkShowBuild();

// «Refresh» button at the top of every screen that has the header tools (not on the login page or the big display).
// Mobile browsers have no Ctrl+Shift+R: this fetches the page and its two shared files again (bypassing the saved copy), then reloads.
window.mkAddRefresh = function () {
  try {
    var t = document.querySelector('.hdr .tools'); if (!t || document.getElementById('mkRefresh') || /login\.html$/.test(location.pathname)) return;
    var en = function () { return document.documentElement.lang === 'en'; };
    var b = document.createElement('button'); b.type = 'button'; b.className = 'tool'; b.id = 'mkRefresh'; b.textContent = en() ? 'Refresh' : 'تحديث';
    b.onclick = async function () {
      if (window.mkBeforeRefresh && window.mkBeforeRefresh() === false) return;
      b.disabled = true; b.textContent = '…';
      try { await Promise.all(['ui.js', 'theme.css', location.pathname].map(function (u) { return fetch(u, { cache: 'reload' }).catch(function () { return 0; }); })); } catch (e) { /* reload anyway */ }
      location.reload();
    };
    t.insertBefore(b, t.firstChild);
    new MutationObserver(function () { if (!b.disabled) b.textContent = en() ? 'Refresh' : 'تحديث'; }).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  } catch (e) { /* never break a page for this */ }
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', window.mkAddRefresh); else window.mkAddRefresh();

// ---- The platform as an app on the phone (home-screen icon, full screen). Registers the app's background worker (sw.js) and,
// on a phone where it is not installed yet, shows a small hint: Android gets an «تثبيت» button, iPhone gets the two taps to do.
(function () {
  try { if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('sw.js').catch(function () {}); } catch (e) { /* no app features: the site works as before */ }
  var ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua);
  var installed = function () { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
  var later = function () { try { return Date.now() - Number(localStorage.getItem('mk_install_later2') || 0) < 3 * 86400000; } catch (e) { return false; } };
  var prompt = null;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); prompt = e; show(); });
  window.addEventListener('appinstalled', function () { var b = document.getElementById('mkInstall'); if (b) b.remove(); });
  function show() {
    try {
      if (installed() || later() || !(ios || android) || document.getElementById('mkInstall')) return;
      var hdr = document.querySelector('.hdr') || document.querySelector('.lg-tools'); if (!hdr) return; // .lg-tools: the sign-in page, where the link first opens
      var en = document.documentElement.lang === 'en';
      var d = document.createElement('div'); d.id = 'mkInstall';
      d.style.cssText = 'margin:12px 0;padding:14px;border-radius:20px;background:linear-gradient(135deg,#372A25,#4A372F);color:#FBF3D7;border:2px solid #EBBA4E;box-shadow:0 6px 20px rgba(235,186,78,.35);display:flex;gap:12px;align-items:center;flex-wrap:wrap;line-height:1.6';
      var ic = document.createElement('img'); ic.src = 'brand/app/icon-192.png'; ic.alt = ''; ic.style.cssText = 'width:56px;height:56px;border-radius:14px;flex:none;box-shadow:0 2px 8px rgba(0,0,0,.4)';
      d.appendChild(ic);
      var t = document.createElement('div'); t.style.cssText = 'flex:1;min-width:180px';
      var h = document.createElement('div'); h.style.cssText = 'font-size:17px;font-weight:800;color:#EBBA4E'; h.textContent = en ? 'Install the camp app' : 'ثبّت تطبيق المخيم';
      var sub = document.createElement('div'); sub.style.cssText = 'font-size:13.5px;margin-top:2px';
      sub.textContent = ios ? (en ? 'Tap Share ⬆︎ at the bottom, then «Add to Home Screen». Needed for alerts on the lock screen.' : 'اضغط زر المشاركة ⬆︎ في الأسفل، ثم «إضافة إلى الشاشة الرئيسية». لازم لوصول التنبيهات والشاشة مقفلة.')
        : prompt ? (en ? 'One tap, and calls reach you even when the screen is locked.' : 'بضغطة واحدة، وتصلك النداءات حتى والشاشة مقفلة.')
        : (en ? 'Browser menu ⋮ then «Install app».' : 'من قائمة المتصفح ⋮ اختر «تثبيت التطبيق».');
      // Opened inside another app (WhatsApp and the like): installing does not work there, so say where to open it first.
      if (ios ? !/Safari\//.test(ua) : /; wv\)/.test(ua)) sub.textContent = en ? 'First open this link in ' + (ios ? 'Safari' : 'Chrome') + ' (not inside WhatsApp), then install.' : 'افتح الرابط أولًا في ' + (ios ? 'Safari' : 'Chrome') + ' (وليس من داخل واتساب)، ثم ثبّت التطبيق.';
      else if (document.querySelector('.lg-tools')) sub.textContent += en ? ' Then sign in from the new icon.' : ' ثم سجّل الدخول من الأيقونة الجديدة.';
      t.appendChild(h); t.appendChild(sub); d.appendChild(t);
      var mk = function (txt, gold, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.style.cssText = 'border:0;border-radius:12px;padding:10px 18px;font:inherit;font-weight:800;cursor:pointer;' + (gold ? 'background:#EBBA4E;color:#372A25;font-size:16px' : 'background:transparent;color:#FBF3D7;border:1px solid rgba(251,243,215,.5)'); b.onclick = fn; d.appendChild(b); };
      if (prompt) mk(en ? 'Install' : 'تثبيت', true, function () { prompt.prompt(); prompt.userChoice.then(function () { d.remove(); prompt = null; }); });
      mk(en ? 'Later' : 'لاحقًا', false, function () { try { localStorage.setItem('mk_install_later2', String(Date.now())); } catch (e) {} d.remove(); });
      hdr.parentNode.insertBefore(d, hdr.nextSibling);
    } catch (e) { /* never break a page for this */ }
  }
  // A permanent small link at the bottom of every screen (on a phone, when the app is not installed): the steps for THIS phone.
  function link() {
    try {
      if (installed() || !(ios || android) || document.getElementById('mkInstLink')) return;
      var host = document.querySelector('.wrap') || document.querySelector('.lg-form'); if (!host) return;
      var en = document.documentElement.lang === 'en';
      var a = document.createElement('div'); a.id = 'mkInstLink'; a.style.cssText = 'text-align:center;padding:4px 12px 0';
      var b = document.createElement('button'); b.type = 'button'; b.textContent = '📲 ' + (en ? 'Install the app' : 'ثبّت التطبيق');
      b.style.cssText = 'background:none;border:0;font:inherit;font-size:13.5px;font-weight:700;color:var(--muted);text-decoration:underline;cursor:pointer;padding:8px';
      b.onclick = function () {
        var o = document.createElement('div'); o.style.cssText = 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:16px';
        var c = document.createElement('div'); c.style.cssText = 'background:#FBF3D7;color:#372A25;border-radius:20px;padding:20px;max-width:420px;width:100%;line-height:1.9;font-size:15px';
        var steps = ios ? (en ? ['Open this page in Safari (not inside WhatsApp or another app).', 'Tap the Share button ⬆︎ at the bottom.', 'Choose «Add to Home Screen», then «Add».', 'Open the app from its new icon.'] : ['افتح هذه الصفحة في Safari (وليس من داخل واتساب أو تطبيق آخر).', 'اضغط زر المشاركة ⬆︎ في الأسفل.', 'اختر «إضافة إلى الشاشة الرئيسية» ثم «إضافة».', 'افتح التطبيق من الأيقونة الجديدة.'])
          : (en ? ['Open this page in Chrome.', 'Tap the menu ⋮ at the top right.', 'Choose «Install app» (or «Add to Home screen»).', 'Open the app from its new icon.'] : ['افتح هذه الصفحة في Chrome.', 'اضغط القائمة ⋮ أعلى الشاشة.', 'اختر «تثبيت التطبيق» (أو «إضافة إلى الشاشة الرئيسية»).', 'افتح التطبيق من الأيقونة الجديدة.']);
        var h = document.createElement('div'); h.style.cssText = 'font-size:18px;font-weight:800;margin-bottom:6px'; h.textContent = en ? 'Install the camp app' : 'تثبيت تطبيق المخيم';
        var ol = document.createElement('ol'); ol.style.cssText = 'margin:0;padding-' + (en ? 'left' : 'right') + ':22px';
        steps.forEach(function (x) { var li = document.createElement('li'); li.textContent = x; ol.appendChild(li); });
        var x = document.createElement('button'); x.type = 'button'; x.textContent = en ? 'Close' : 'إغلاق'; x.style.cssText = 'margin-top:14px;width:100%;border:0;border-radius:12px;padding:12px;font:inherit;font-weight:800;background:#372A25;color:#FBF3D7;cursor:pointer';
        x.onclick = function () { o.remove(); }; o.onclick = function (e) { if (e.target === o) o.remove(); };
        c.appendChild(h); c.appendChild(ol); c.appendChild(x); o.appendChild(c); document.body.appendChild(o);
      };
      a.appendChild(b); host.appendChild(a);
    } catch (e) { /* never break a page for this */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { show(); link(); }); else { show(); link(); }
})();

// Cap colour of a team «G7-9 Team 01» (from the camp management report): the desk hands the right cap on arrival.
var CAPS_ = { LG: ['رمادي فاتح', '#D9D9D9', 7], MA: ['خمري', '#800000', 9], RB: ['أزرق ملكي', '#2F5FD0', 15], NB: ['كحلي', '#1F2A5A', 14], LB: ['أزرق فاتح', '#ADD8E6', 5], BO: ['برتقالي فاقع', '#FF5F00', 13], BK: ['أسود', '#000000', 6], KH: ['كاكي', '#C3B091', 12], DG: ['أخضر غامق', '#006400', 3], LY: ['أصفر ليموني', '#FFF566', 4], OR: ['برتقالي', '#FFA500', 2], SB: ['سماوي', '#5DADE2', 8], LN: ['أخضر فاتح', '#90EE90', 11], YE: ['أصفر', '#FFD400', 16], RD: ['أحمر', '#E00000', 17], GR: ['رمادي', '#808080', 10] };
var TEAM_CAPS_ = { '4-6': 'LG MA RB NB LB BO BK KH DG LY OR SB LN YE', '7-9': 'LG MA RB NB LB BO BK KH DG LY RD GR', '10-11': 'LG MA RB NB OR SB LN YE' };
// The final sheet writes the team by its NAME: the order here is the team number (same order as the cap colours above).
var TEAM_NAMES_ = { '4-6': 'خاتم الأنبياء|سيد الأوصياء|الكوثر|معز المؤمنين|سفينة النجاة|ذو الثفنات|الشاكر|الفاضل|الصابر|أنيس النفوس|المنتجب|الناصح|السراج|المؤمل',
  '7-9': 'الإحسان|كظم الغيظ|التقوى|الإيثار|المودة|الصدق|الحياء|العفو|الحلم|التسامح|التواضع|حسن الذكر', '10-11': 'جبل شمس|جبل سمحان|الجبل الأخضر|جبل حفيت|جبل الكور|جبل القرا|جبل مدر' };
function teamKey_(t) { return String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآ]/g, 'ا').replace(/\s+/g, ' ').trim(); }
function capOf(team) {
  var m = /(4-6|7-9|10-11)\D+?(\d{1,2})\s*$/.exec(String(team || ''));
  if (!m) { var k = teamKey_(team); if (k) Object.keys(TEAM_NAMES_).forEach(function (g) { var i = TEAM_NAMES_[g].split('|').map(teamKey_).indexOf(k); if (i !== -1) m = [0, g, i + 1]; }); }
  if (!m) return null;
  var c = CAPS_[TEAM_CAPS_[m[1]].split(' ')[Number(m[2]) - 1]]; if (!c) return null;
  var n = parseInt(c[1].slice(1), 16), light = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 150;
  return { name: c[0], color: c[1], ink: light ? '#2B1D14' : '#fff', photo: c[2] };
}

// ---- The answer to a touch is always SEEN. The screens write their message at the top of the page; a button lower down was pressed and
// nothing seemed to happen (30 December, direct arrival: the refusal was above the screen). When the message is out of sight, the same
// words are shown at the bottom of the screen for a few seconds, and «saving…» is said while a button waits for the server.
(function () {
  var box = null, hideT = 0, tapAt = 0, before = {};
  var alerts = function () { return Array.prototype.slice.call(document.querySelectorAll('.banner[role="alert"]')).filter(function (e) { return e.offsetParent !== null && e.textContent.trim(); }); };
  var seen = function (e) { var r = e.getBoundingClientRect(); return r.top > -8 && r.bottom < innerHeight + 8; };
  function show(text, cls, ms) {
    if (!document.body) return;
    if (!box) { box = document.createElement('div'); box.id = 'mkSay'; box.setAttribute('aria-hidden', 'true'); }
    if (!box.isConnected) document.body.appendChild(box);
    box.className = 'banner ' + cls;
    box.style.cssText = 'position:fixed;bottom:calc(18px + env(safe-area-inset-bottom));left:50%;transform:translateX(-50%);z-index:90;width:max-content;max-width:min(92vw,460px);margin:0;padding:14px 18px;border-radius:16px;font-size:16px;font-weight:800;text-align:center;line-height:1.6;box-shadow:0 6px 24px rgba(0,0,0,.45);pointer-events:none';
    box.textContent = text; clearTimeout(hideT); hideT = setTimeout(hide, ms);
  }
  function hide() { clearTimeout(hideT); if (box) box.remove(); }
  function tell(e) { var c = (e.className.match(/\b(ok|bad|warn|go|info)\b/) || ['warn'])[0]; show(e.textContent.trim(), c, c === 'ok' || c === 'go' ? 4000 : 8000); }
  document.addEventListener('click', function (e) { if (!(e.target.closest && e.target.closest('button,a,label,input'))) return; tapAt = Date.now(); before = {}; alerts().forEach(function (a) { before[a.textContent.trim()] = 1; }); hide(); }, true);
  // a message that was not there before the touch
  var wait = 0;
  function look() { wait = 0; if (Date.now() - tapAt > 20000) return; var n = alerts().filter(function (a) { return !before[a.textContent.trim()]; })[0]; if (!n) return; before[n.textContent.trim()] = 1; if (!seen(n)) tell(n); }
  function start() { new MutationObserver(function (m) { if (!wait && m.some(function (x) { return x.target !== box && !(x.addedNodes.length === 1 && x.addedNodes[0] === box); })) wait = setTimeout(look, 60); }).observe(document.body, { childList: true, subtree: true }); }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  // a save that a touch started: «saving…», then its answer, even when it is the same words as last time
  window.addEventListener('mk-save', function (e) {
    if (window.mkQuietSave || Date.now() - tapAt > 1500 || document.body.classList.contains('adminView')) return; // the users screen has its own line for this
    var tap = tapAt; show(document.documentElement.lang === 'en' ? 'Saving…' : 'جارٍ الحفظ…', 'warn', 45000);
    var end = function () { setTimeout(function () { if (tap !== tapAt) return; if (box && /^(Saving…|جارٍ الحفظ…)$/.test(box.textContent)) hide(); var a = alerts()[0]; if (a && !seen(a)) tell(a); }, 250); };
    e.detail.then(function (r) { return r.clone().text(); }).then(end, end);
  });
})();

// ---- The live camera. On an iPhone (above all when the site is opened from its home-screen icon) the camera can be ON while the video stays
// empty (a known fault of the iPhone browser: WebKit 252465, 179363). So: play() is called, the first picture is waited for, and if none comes
// the camera is stopped and opened again in a NEW video element. Still nothing: an error «noframes», and the screen offers the phone's own camera.
// getV: the video element; alive: false once the layer was closed or another start was made. Returns the stream, or null when it was closed meanwhile.
window.mkCam = async function (getV, facing, size, alive) {
  var stop = function (s) { s.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); };
  var frames = function (v, ms) { return new Promise(function (res) { var t0 = Date.now(), seen = false; if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(function () { seen = true; });
    (function look() { if (!alive() || (v.videoWidth > 0 && (seen || (!v.requestVideoFrameCallback && v.currentTime > 0)))) return res(true); if (Date.now() - t0 > ms) return res(false); if (v.paused) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } setTimeout(look, 120); })(); }); };
  for (var i = 0; i < 3; i++) {
    var s = await navigator.mediaDevices.getUserMedia({ video: i ? { facingMode: facing } : Object.assign({ facingMode: facing }, size), audio: false });
    if (!alive()) { stop(s); return null; }
    var v = getV();
    if (i) { var n = v.cloneNode(false); v.srcObject = null; v.replaceWith(n); v = n; }
    v.muted = true; v.playsInline = true; v.autoplay = true; v.setAttribute('playsinline', ''); v.style.transform = facing === 'user' ? 'scaleX(-1)' : '';
    v.srcObject = s; try { var p = v.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
    var ok = await frames(v, i ? 3000 : 2500);
    if (!alive()) { stop(s); return null; }
    if (ok) return s;
    stop(s); v.srcObject = null; await new Promise(function (r) { setTimeout(r, 400); });
    if (!alive()) return null;
  }
  throw new Error('noframes');
};
// One look of the face reader at the live camera. Light behind the student or a small face hides him from the reader, so when nothing is seen the same
// picture is tried brighter, then closer (the picture laid over itself: the iPhone has no canvas filter). The view that saw a face is kept for the next look.
// Only SEEING a face is easier here: who he is stays with the page (its distances and its votes). r.part: his face's share of the camera's width.
var seeC = null, seeK = 0, SEE = [[1, 0], [1, 1], [0.7, 1], [0.7, 0]];
window.mkSee = async function (v) {
  seeC = seeC || document.createElement('canvas');
  for (var t = 0; t < 2; t++) {
    var W = v.videoWidth || v.width, H = v.videoHeight || v.height, z = SEE[seeK][0], w = W * z, h = H * z, g = seeC.getContext('2d'); if (!w || !h) return null;
    var k = Math.min(1, 640 / Math.max(w, h)); seeC.width = Math.round(w * k); seeC.height = Math.round(h * k);
    for (var i = 0; i <= SEE[seeK][1]; i++) { g.globalCompositeOperation = i ? 'screen' : 'source-over'; g.drawImage(v, (W - w) / 2, (H - h) / 2, w, h, 0, 0, seeC.width, seeC.height); }
    var r = await faceapi.detectSingleFace(seeC, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.35 })).withFaceLandmarks().withFaceDescriptor();
    if (r) { r.part = r.detection ? r.detection.box.width / seeC.width * z : 1; return r; }
    seeK = (seeK + 1) % SEE.length;
  }
  return null;
};
// The phone's own camera (no live video needed): always there as the second way. fn receives the picture as an <img>.
window.mkOwnCam = function (text, fn, before, back) {
  var l = document.createElement('label'); l.className = 'btn'; l.id = 'ownCam'; l.style.cssText = 'width:min(78vw,340px);min-height:48px;background:#3A2F2A;color:#fff;border:1px solid #8B7B70;box-sizing:border-box;font-size:15px';
  l.textContent = text; var f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.setAttribute('capture', 'environment'); f.style.cssText = 'position:absolute;width:1px;height:1px;opacity:0;pointer-events:none';
  l.addEventListener('click', function () { if (before) before(); });
  f.addEventListener('cancel', function () { if (back) back(); }); // closed without a picture: the live camera again
  f.onchange = function () {  var x = f.files && f.files[0]; if (!x) return; var u = URL.createObjectURL(x), im = new Image(); im.onload = function () { try { fn(im); } finally { setTimeout(function () { URL.revokeObjectURL(u); }, 5000); } }; im.onerror = function () { URL.revokeObjectURL(u); fn(null); }; im.src = u; };
  l.appendChild(f); return l;
};
