// fast.js: a screen opened again shows what it showed last time AT ONCE, then refreshes from the server.
// Why: any request to Google takes about a second or more, however light it is, and the screens used to wait for it empty.
//  - kept in sessionStorage only: gone at sign-out and when the app is closed; at most 10 minutes old;
//  - any save, by any screen, drops all of it, so nobody sees the state before his own save;
//  - never used for the gate, exit permissions or searches: those always wait for the server;
//  - health data (medical, nutrition / allergies, the notes of a new student) is never kept on the phone;
//  - a small label says «updating», and says so clearly if the update did not arrive.
// Loaded before the page's own script (not deferred).
(function () {
  var MAX_MS = 10 * 60000, P = 'mk_f_', gen = 0, replay = false, failed = {}, chip = null, waiting = null;
  // requests that change nothing; every other action is treated as a save
  var READS = ' getMyAccess getCatalog listUsers busOptions bulletin pwHelpList pkList resetPreview checkStudentSheet staffActivity readiness leaderAll leaderSummary weather dayProgram roster lookup myCases trackPingCheck photoGet callsCheck pushPeek pushKey busStatus trackPing receptionList receptionFind medList medRoster medInfo medFind medClearList medStats actConfig actState actTotals tentState marketState custodySummary custodyFind withdrawList mediaList programList prayerList annStatus shirtStock shirtFind gateList gateCheck lostList lostImage studentAddList nutritionSummary reportOptions reportData stages busMoveFind feed printList moveList ';
  var KEEP = ' staffActivity readiness bulletin weather dayProgram receptionList actConfig actTotals tentState marketState custodySummary mediaList programList prayerList shirtStock lostList reportOptions stages busMoveFind ';
  var has = function (list, a) { return list.indexOf(' ' + a + ' ') !== -1; };
  // the end of the token is part of the key: another account never sees it
  var keyOf = function (body) { var b = {}, t = ''; try { t = String(sessionStorage.getItem('mukhayyam_token') || '').slice(-16); } catch (e) {} Object.keys(body).sort().forEach(function (k) { if (k !== 'token' && body[k] !== '' && body[k] !== undefined && body[k] !== null) b[k] = body[k]; }); return P + t + JSON.stringify(b); };
  var read = function (k) { try { var o = JSON.parse(sessionStorage.getItem(k) || 'null'); return o && Date.now() - o.at < MAX_MS ? o : null; } catch (e) { return null; } };
  function drop() { gen++; try { for (var i = sessionStorage.length - 1; i >= 0; i--) { var k = sessionStorage.key(i); if (k && k.indexOf(P) === 0) sessionStorage.removeItem(k); } } catch (e) {} }
  function label(text, warn) {
    if (!text) { if (chip) { chip.remove(); chip = null; } return; }
    if (!document.body) return;
    if (!chip) { chip = document.createElement('div'); chip.id = 'mkFresh'; chip.setAttribute('role', 'status'); document.body.appendChild(chip); }
    chip.style.cssText = 'position:fixed;top:calc(8px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:60;pointer-events:none;border-radius:999px;padding:5px 14px;font-size:12.5px;font-weight:700;white-space:nowrap;box-shadow:0 2px 8px rgba(0,0,0,.2);' + (warn ? 'background:#B3261E;color:#fff' : 'background:#FBF3D7;color:#6E4A10;border:1px solid #EBBA4E');
    chip.textContent = text;
  }
  var en = function () { return document.documentElement.lang === 'en'; };

  try { ['https://script.google.com', 'https://script.googleusercontent.com'].forEach(function (h) { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = h; l.crossOrigin = 'anonymous'; document.head.appendChild(l); }); } catch (e) {}

  var net = window.fetch;
  window.fetch = function (url, o) {
    if (!/script\.google\.com\/macros/.test(String(url)) || !o || typeof o.body !== 'string') return net.apply(window, arguments);
    var body; try { body = JSON.parse(o.body); } catch (e) { return net.apply(window, arguments); }
    var a = String(body.action || '');
    if (replay) { var hit = has(KEEP, a) && read(keyOf(body)); return hit ? Promise.resolve(new Response(hit.r, { status: 200 })) : Promise.reject(new Error('auth')); } // 'auth' = the pages stay silent
    var isRead = has(READS, a) && !(a === 'busStatus' && body.status);
    if (!isRead) drop();
    var g = gen, p = net.apply(window, arguments);
    if (!isRead) { p.then(drop, drop); try { window.dispatchEvent(new CustomEvent('mk-save', { detail: p })); } catch (e) {} return p; } // ui.js says «saving» and shows the answer
    if (!has(KEEP, a)) return p;
    return p.then(function (res) {
      try { res.clone().text().then(function (t) { try { var d = JSON.parse(t); if (!d || !d.success) return; failed[a] = false; if (waiting === null && chip) label(''); if (g !== gen) return; delete d.serverTime; sessionStorage.setItem(keyOf(body), JSON.stringify({ at: Date.now(), r: JSON.stringify(d) })); } catch (e) { /* full: the screen simply waits next time */ } }, function () {}); } catch (e) {}
      return res;
    }, function (e) { failed[a] = true; throw e; });
  };

  // load(): the page's own loading function. wants: the requests it makes; all of them must be at hand, or nothing is shown early.
  window.mkFast = async function (load, wants) {
    var list = wants.map(function (w) { return typeof w === 'string' ? { action: w } : w; }), hits = list.map(function (w) { return read(keyOf(w)); });
    var slow = 0, bad = function () { return list.some(function (w) { return failed[w.action]; }); };
    var early = hits.every(Boolean), at = early ? Math.min.apply(null, hits.map(function (h) { return h.at; })) : 0;
    if (early) { var p; replay = true; try { p = load(); } finally { replay = false; } try { await p; } catch (e) {} waiting = list; if (!window.mkFastQuiet) slow = setTimeout(function () { label(en() ? 'Updating…' : 'جارٍ التحديث…'); }, 5000); } // said only when it takes long
    list.forEach(function (w) { failed[w.action] = false; });
    try { var out = await load(); if (early && bad()) { await new Promise(function (r) { setTimeout(r, 3000); }); list.forEach(function (w) { failed[w.action] = false; }); out = await load(); } return out; } // a request lost on the way: once more, quietly
    finally {
      clearTimeout(slow);
      if (early) { waiting = null; var m = Math.max(1, Math.round((Date.now() - at) / 60000));
        if (bad()) label(en() ? 'Not updated: this is from ' + m + ' min ago' : 'لم يُحدَّث: هذه بيانات قبل ' + m + ' د', true); else label(''); }
    }
  };
})();
