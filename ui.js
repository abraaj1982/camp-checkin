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

// Signing out removes the student data a screen keeps on this phone for offline use (the bus roster, the leader's last data).
// Records not yet sent (the supervisor's queue) are kept, so nothing recorded without internet is lost.
window.mkWipeLocal = function () {
  try {
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var k = localStorage.key(i);
      if (k && ((k.indexOf('mk_sup_') === 0 && !/queue$/.test(k)) || k === 'mk_leader_cache_v2')) localStorage.removeItem(k);
    }
  } catch (e) { /* storage blocked: nothing to remove */ }
};

// Version stamp: every page shows its own build and the server's (known after the last sign-in / hub open), so it is clear at a glance
// that the NEW page and the NEW server are both live. If the server is older than the page, a warning says what to do.
// PAGE_BUILD must equal BUILD in server/Code.gs (a test checks it): change both whenever either side changes.
var PAGE_BUILD = '2026-12-11.2';
window.mkShowBuild = function () {
  try {
    var host = document.querySelector('.wrap'); if (!host) return;
    var old = document.getElementById('mkBuild'); if (old) old.remove();
    var sb = ''; try { sb = sessionStorage.getItem('mk_server_build') || ''; } catch (e) {}
    var d = document.createElement('div'); d.id = 'mkBuild';
    d.style.cssText = 'text-align:center;font-size:11.5px;color:var(--muted);padding:6px 12px 14px;direction:ltr';
    d.textContent = 'page ' + PAGE_BUILD + ' · server ' + (sb || '?');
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
      var hdr = document.querySelector('.hdr'); if (!hdr) return;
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
      t.appendChild(h); t.appendChild(sub); d.appendChild(t);
      var mk = function (txt, gold, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = txt; b.style.cssText = 'border:0;border-radius:12px;padding:10px 18px;font:inherit;font-weight:800;cursor:pointer;' + (gold ? 'background:#EBBA4E;color:#372A25;font-size:16px' : 'background:transparent;color:#FBF3D7;border:1px solid rgba(251,243,215,.5)'); b.onclick = fn; d.appendChild(b); };
      if (prompt) mk(en ? 'Install' : 'تثبيت', true, function () { prompt.prompt(); prompt.userChoice.then(function () { d.remove(); prompt = null; }); });
      mk(en ? 'Later' : 'لاحقًا', false, function () { try { localStorage.setItem('mk_install_later2', String(Date.now())); } catch (e) {} d.remove(); });
      hdr.parentNode.insertBefore(d, hdr.nextSibling);
    } catch (e) { /* never break a page for this */ }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
