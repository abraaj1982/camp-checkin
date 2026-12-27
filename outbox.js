// outbox.js — saves feel instant: the screen updates at once and the request goes to the server in the background.
// Why: Google Apps Script needs 1-2 s for ANY request (measured: an empty request takes 1.1-1.9 s), so waiting on the
// server can never feel instant. Same idea as the bus supervisor's offline queue:
//  - each save is kept on the phone (localStorage, per account) until the server confirms it, then removed;
//  - sent one by one in order; no network = retried automatically (2 s, 4 s ... 30 s), also when the phone comes back online;
//  - every save carries a clientId, so a retry is never recorded twice;
//  - the server itself stumbled («Server error»: too busy, a lock, a Google hiccup) = also retried automatically, for about 2 minutes, then shown in red;
//  - a save the server REFUSES (not a network problem) is shown in red with «retry» / «discard»; nothing is lost silently;
//  - a small chip shows «⏳ sending (n)»; leaving the page while something is unsent asks first.
(function () {
  var en = function () { return document.documentElement.lang === 'en'; };
  var T = function () { return en() ? { sending: 'Sending', saved: 'Saved ✓', offline: 'No connection — will send automatically', noAnswer: 'the server did not respond, try again', busy: 'Server is busy — will send automatically', failed: 'Not saved', retry: 'Retry', drop: 'Discard', leave: 'Some saves are not sent yet.' }
    : { sending: 'جاري الإرسال', saved: 'حُفظ ✓', offline: 'لا يوجد اتصال — سيُرسل تلقائيًا', noAnswer: 'السيرفر لم يستجب، حاول مرة أخرى', busy: 'السيرفر مشغول — سيُرسل تلقائيًا', failed: 'لم يُحفظ', retry: 'إعادة المحاولة', drop: 'حذف', leave: 'توجد عمليات لم تُرسل بعد.' }; };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var who = function () { try { var t = sessionStorage.getItem('mukhayyam_token') || ''; var p = JSON.parse(atob(t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))); return String(p.sub || '').toLowerCase(); } catch (e) { return ''; } };
  var S = { key: '', items: [], api: null, ok: {}, onDone: null, onFail: null, onChange: null, busy: false, wait: 0, timer: null, chip: null, flash: 0, offline: false };
  function load() { try { S.items = JSON.parse(localStorage.getItem(S.key) || '[]'); } catch (e) { S.items = []; } }
  function save() { try { localStorage.setItem(S.key, JSON.stringify(S.items)); } catch (e) { /* storage full: the item is still in memory and will be sent */ } }
  function uid() { return crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(16).slice(2); }
  function changed() { paint(); if (S.onChange) try { S.onChange(); } catch (e) {} }
  function paint() {
    if (!S.chip) { S.chip = document.createElement('div'); S.chip.id = 'mkOutbox'; S.chip.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:50;display:flex;flex-direction:column;gap:6px;pointer-events:none'; document.body.appendChild(S.chip); }
    var l = T(), pend = S.items.filter(function (x) { return !x.failed; }), bad = S.items.filter(function (x) { return x.failed; }), h = '';
    bad.forEach(function (x) { h += '<div style="pointer-events:auto;background:#B3261E;color:#fff;border-radius:14px;padding:10px 12px;font-weight:700;box-shadow:0 4px 14px rgba(0,0,0,.25)">⚠ ' + l.failed + ': ' + esc(x.label || x.body.action) + (x.error ? ' — ' + esc(x.error) : '') +
      '<div style="display:flex;gap:8px;margin-top:8px"><button type="button" data-obretry="' + esc(x.id) + '" style="flex:1;border:0;border-radius:10px;padding:8px;font:inherit;font-weight:800;background:#fff;color:#B3261E">' + l.retry + '</button><button type="button" data-obdrop="' + esc(x.id) + '" style="flex:1;border:1px solid #fff;border-radius:10px;padding:8px;font:inherit;font-weight:800;background:transparent;color:#fff">' + l.drop + '</button></div></div>'; });
    if (pend.length) h += '<div style="align-self:center;background:#FBF3D7;color:#8A5A12;border:1px solid #EBBA4E;border-radius:999px;padding:6px 14px;font-weight:800;font-size:13.5px;box-shadow:0 2px 8px rgba(0,0,0,.15)">⏳ ' + (S.offline ? l.offline : pend[0].tries ? l.busy : l.sending) + ' (' + pend.length + ')</div>';
    else if (S.flash > Date.now()) h += '<div style="align-self:center;background:#E3F1DE;color:#1F6B2E;border-radius:999px;padding:6px 14px;font-weight:800;font-size:13.5px">' + l.saved + '</div>';
    S.chip.innerHTML = h;
  }
  async function flush() {
    if (S.busy || !S.api) return; clearTimeout(S.timer);
    var x = S.items.filter(function (i) { return !i.failed; })[0]; if (!x) return;
    S.busy = true; var r = null;
    try { r = await S.api(x.body); } catch (e) {
      S.busy = false; if (e && e.message === 'auth') return; // the page sends the user to log in; the item stays and is sent after
      S.offline = true; S.wait = Math.min(30000, (S.wait || 1000) * 2); paint(); S.timer = setTimeout(flush, S.wait); return;
    }
    S.busy = false; S.offline = false; S.wait = 0;
    // No reason given = not a refusal: try the same save again (same clientId, so never recorded twice). The order of the saves is kept.
    if (!r || (!r.success && !r.code && r.error === 'Server error')) {
      x.tries = (x.tries || 0) + 1;
      if (x.tries < 7) { save(); paint(); S.timer = setTimeout(flush, Math.min(30000, 2000 * Math.pow(2, x.tries - 1))); return; } // 2, 4, 8, 16, 30, 30 s
    }
    var done = r && (r.success || (S.ok[x.body.action] || []).indexOf(r.code) !== -1); // e.g. «already closed» after a retry = done
    if (done) { S.items = S.items.filter(function (i) { return i.id !== x.id; }); save(); S.flash = Date.now() + 1500; setTimeout(paint, 1600); if (S.onDone) try { S.onDone(x, r || {}); } catch (e) {} }
    else { x.failed = true; x.error = !r || r.error === 'Server error' ? T().noAnswer : r.error || ''; save(); if (S.onFail) try { S.onFail(x, r || {}); } catch (e) {} }
    changed(); flush();
  }
  window.MKOutbox = {
    // o: { name, api(body) -> response (throws on network), alreadyDone: { action: [codes] }, onDone(item, r), onFail(item, r), onChange() }
    init: function (o) {
      S.key = 'mk_outbox_' + o.name + '_' + who(); S.api = o.api; S.ok = o.alreadyDone || {}; S.onDone = o.onDone; S.onFail = o.onFail; S.onChange = o.onChange;
      load(); S.items.forEach(function (x) { if (x.failed) return; }); paint(); flush();
      window.addEventListener('online', function () { S.wait = 0; flush(); });
      document.addEventListener('visibilitychange', function () { if (!document.hidden) { S.wait = 0; flush(); } });
      window.addEventListener('beforeunload', function (e) { if (S.items.some(function (x) { return !x.failed; })) { e.preventDefault(); e.returnValue = T().leave; return T().leave; } });
      document.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-obretry],[data-obdrop]'); if (!b) return;
        var id = b.dataset.obretry || b.dataset.obdrop, x = S.items.find(function (i) { return i.id === id; }); if (!x) return;
        if (b.dataset.obretry) { x.failed = false; x.error = ''; x.tries = 0; } else S.items = S.items.filter(function (i) { return i.id !== id; });
        save(); changed(); flush();
      });
    },
    // body: the request (without the token); label: what the user sees if it fails; local: data the page needs to re-show it until confirmed
    add: function (body, label, local) { if (!body.clientId) body.clientId = uid(); body.clientTime = Date.now(); var x = { id: uid(), body: body, label: label || '', local: local || null, at: Date.now() }; S.items.push(x); save(); changed(); flush(); return x; },
    items: function () { return S.items.slice(); },
    pending: function () { return S.items.filter(function (x) { return !x.failed; }); },
    uid: uid
  };
})();
