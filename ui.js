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
var PAGE_BUILD = '2026-12-10.2';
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
