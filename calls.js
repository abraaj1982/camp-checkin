// Calls between the supervisors and the leader (the restaurant idea), shared by supervisor.html and leader.html.
//  - a supervisor calls the leader with one of 4 reasons (then waits a minute before calling again);
//  - the leader calls one bus or every supervisor with a short text, and sees who received it;
//  - an incoming call rings and shows a banner on top of the screen until «رأيته / تم»;
//  - «تفعيل التنبيهات»: the same call also reaches the LOCK SCREEN (sw.js shows it), even with the app closed.
// The open screen asks the server every 15 s (light: the server answers from its short memory).
(function () {
  var API = typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : '';
  var tok = function () { try { return sessionStorage.getItem('mukhayyam_token') || ''; } catch (e) { return ''; } };
  var perms = []; try { perms = JSON.parse(sessionStorage.getItem('mukhayyam_permissions') || '[]'); } catch (e) {}
  var has = function (k) { return perms.indexOf('*') !== -1 || perms.indexOf(k) !== -1; };
  var en = function () { return document.documentElement.lang === 'en'; };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var T = {
    ar: { callLeader: '📣 نداء القائد', callAny: '📣 نداء القائد أو رئيس اللجنة', toWho: 'إلى:', leader: 'القائد', head: 'رئيس اللجنة', urgent: '🆘 مساعدة عاجلة', supPh: 'اكتب رسالتك (مثال: نحتاج ماء في الباص)', sendMsg: 'إرسال', waitMsg: function (s) { return 'إرسال بعد ' + s + ' ث'; }, sentTo: function (w) { return 'أُرسل إلى ' + w + ' · بانتظار الرد…'; }, seenBy: function (n) { return '✓ رأى ندائك: ' + n; }, inbox: '📥 نداءات المشرفين إليك', none: 'لا نداءات الآن.', pick: 'اختر السبب:', send: 'إرسال النداء', sending: 'جارٍ الإرسال…', wait: function (s) { return '⏱ نادِ مجددًا بعد ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); },
      sent: 'أُرسل النداء · بانتظار القائد…', seen: function (n) { return '✓ القائد رأى ندائك (' + n + ')'; }, toSup: '📣 نداء للمشرفين', all: 'الكل', bus: function (b) { return 'باص ' + b; }, textPh: 'نص النداء (مثال: تجمّعوا عند البوابة)',
      got: function (a, b) { return 'استلم ' + a + ' من ' + b; }, notYet: function (n) { return 'لم يقرأ: ' + n; }, recent: 'آخر النداءات', incoming: '🔔 نداء', ago: function (s) { return s < 60 ? 'منذ ' + s + ' ثانية' : 'منذ ' + Math.round(s / 60) + ' دقيقة'; },
      fromLeader: '📣 نداء من القائد', seenBtn: 'رأيته ✓', doneBtn: 'تم ✓', callBtn: '📞 اتصال', busOf: function (b) { return ' (باص ' + b + ')'; },
      notif: '🔔 التنبيهات على هذا الجهاز', on: 'مفعّلة ✓ (تصلك والشاشة مقفلة)', enable: 'تفعيل التنبيهات', blocked: 'التنبيهات ممنوعة لهذا الموقع من إعدادات الجهاز. اسمح بها ثم أعد المحاولة.',
      install: 'لتصلك التنبيهات والشاشة مقفلة على الآيفون: ثبّت التطبيق أولًا (زر المشاركة ⬆︎ ← «إضافة إلى الشاشة الرئيسية»)، وافتحه من أيقونته، ثم فعّل التنبيهات.', nosupport: 'هذا الجهاز لا يدعم التنبيهات والشاشة مقفلة. النداءات تصلك والتطبيق مفتوح.', failed: 'تعذّر التفعيل. حاول مرة أخرى.' },
    en: { callLeader: '📣 Call the leader', callAny: '📣 Call the leader or the committee head', toWho: 'To:', leader: 'Leader', head: 'Committee head', urgent: '🆘 Urgent help', supPh: 'Write your message (e.g. we need water on the bus)', sendMsg: 'Send', waitMsg: function (s) { return 'Send in ' + s + ' s'; }, sentTo: function (w) { return 'Sent to ' + w + ' · waiting for a reply…'; }, seenBy: function (n) { return '✓ Seen by: ' + n; }, inbox: '📥 Supervisors calling you', none: 'No calls now.', pick: 'Choose the reason:', send: 'Send the call', sending: 'Sending…', wait: function (s) { return '⏱ Call again in ' + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); },
      sent: 'Call sent · waiting for the leader…', seen: function (n) { return '✓ The leader saw your call (' + n + ')'; }, toSup: '📣 Call the supervisors', all: 'All', bus: function (b) { return 'Bus ' + b; }, textPh: 'Call text (e.g. gather at the gate)',
      got: function (a, b) { return a + ' of ' + b + ' received'; }, notYet: function (n) { return 'Not read: ' + n; }, recent: 'Recent calls', incoming: '🔔 Call', ago: function (s) { return s < 60 ? s + ' s ago' : Math.round(s / 60) + ' min ago'; },
      fromLeader: '📣 Call from the leader', seenBtn: 'Seen ✓', doneBtn: 'Done ✓', callBtn: '📞 Call', busOf: function (b) { return ' (bus ' + b + ')'; },
      notif: '🔔 Notifications on this phone', on: 'On ✓ (they reach the lock screen)', enable: 'Turn on notifications', blocked: 'Notifications are blocked for this site in the phone settings. Allow them, then try again.',
      install: 'To get notifications on a locked iPhone: install the app first (Share ⬆︎ → «Add to Home Screen»), open it from its icon, then turn notifications on.', nosupport: 'This phone cannot show notifications on the lock screen. Calls reach you while the app is open.', failed: 'Could not turn it on. Try again.' }
  };
  var L = function () { return T[en() ? 'en' : 'ar']; };
  var REASONS = { help: '🆘 مساعدة عاجلة', med: '🚑 طبي عاجل', lost: '🔍 طالب مفقود', bus: '🚌 مشكلة في الباص' }; // only «help» is offered now; the others read older calls
  var REASONS_EN = { help: '🆘 Urgent help', med: '🚑 Medical, urgent', lost: '🔍 Missing student', bus: '🚌 Bus problem' };
  var fromSupC = function (c) { return c.to === 'leader' || c.to === 'head'; };
  var reasonTxt = function (k) { return (en() ? REASONS_EN : REASONS)[k] || ''; };
  async function call(body) { var r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ token: tok() }, body)) }); return r.json(); }

  // ---- sound: a bell, three times (the browser allows sound only after the person has tapped the page once)
  var ac = null; document.addEventListener('click', function () { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); } catch (e) {} });
  function ring() {
    try { var a = ac || (ac = new (window.AudioContext || window.webkitAudioContext)()); if (a.state === 'suspended') a.resume();
      [0, 0.35, 0.7].forEach(function (d) { [[1, 0.5], [2.76, 0.2]].forEach(function (p) { var o = a.createOscillator(), g = a.createGain(), t0 = a.currentTime + d; o.frequency.value = 988 * p[0]; g.gain.setValueAtTime(p[1], t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5); o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + 0.55); }); });
    } catch (e) {}
    try { navigator.vibrate && navigator.vibrate([300, 150, 300, 150, 300]); } catch (e) {}
  }

  var S = { mount: null, role: '', buses: function () { return []; }, data: null, pick: '', to: 'all', supTo: 'leader', busy: false, cdUntil: 0, cdTextUntil: 0, rung: {}, timer: null, msg: '' };

  // ---- the banner of an incoming call (above everything)
  function paintIncoming() {
    var box = document.getElementById('mkCallIn'), list = (S.data && S.data.incoming) || [];
    if (!list.length) { if (box) box.remove(); return; }
    if (!box) { box = document.createElement('div'); box.id = 'mkCallIn'; box.style.cssText = 'position:fixed;top:8px;left:8px;right:8px;z-index:95;max-width:560px;margin:0 auto;display:flex;flex-direction:column;gap:8px'; document.body.appendChild(box); }
    var l = L(), now = Date.now();
    box.innerHTML = list.slice(0, 3).map(function (c) {
      var fromLeader = !fromSupC(c), secs = Math.max(0, Math.round((now - new Date(c.at).getTime()) / 1000));
      var head = fromLeader ? l.fromLeader : esc(c.from) + (c.fromBus ? esc(l.busOf(c.fromBus)) : '') + (c.reason ? ': ' + esc(reasonTxt(c.reason)) : '');
      return '<div style="background:' + (fromLeader ? '#FBF3D7' : '#FBE3E0') + ';color:#2B1D14;border:3px solid ' + (fromLeader ? '#EBBA4E' : '#B3261E') + ';border-radius:18px;padding:12px 14px;box-shadow:0 12px 30px rgba(0,0,0,.35)">' +
        '<div style="font-weight:800;color:' + (fromLeader ? '#8A5A12' : '#B3261E') + ';font-size:13px">' + l.incoming + ' · ' + l.ago(secs) + '</div>' +
        '<div style="font-weight:800;font-size:18px;margin-top:2px;line-height:1.4">' + head + '</div>' + (c.text ? '<div style="font-size:15px;margin-top:2px">' + esc(c.text) + '</div>' : '') +
        '<div style="display:flex;gap:8px;margin-top:10px">' + (c.fromPhone ? '<a href="tel:' + esc(c.fromPhone) + '" style="flex:1;text-decoration:none;text-align:center;border-radius:12px;padding:11px;font-weight:800;background:#1F7A45;color:#fff">' + l.callBtn + '</a>' : '') +
        '<button type="button" data-ack="' + esc(c.id) + '" style="flex:1;border:0;border-radius:12px;padding:11px;font:inherit;font-weight:800;background:#372A25;color:#FBF3D7;cursor:pointer">' + (fromLeader ? l.doneBtn : l.seenBtn) + '</button></div></div>';
    }).join('');
  }
  document.addEventListener('click', async function (e) {
    var b = e.target.closest && e.target.closest('[data-ack]'); if (!b || !S.data) return;
    b.disabled = true; try { await call({ action: 'callAck', id: b.dataset.ack }); } catch (x) {}
    S.data.incoming = S.data.incoming.filter(function (c) { return c.id !== b.dataset.ack; }); paintIncoming(); poll();
  });

  // ---- the card in the page
  function paintCard() {
    if (!S.mount) return; var l = L(), d = S.data || {}, h = '';
    var left = Math.max(0, Math.ceil((S.cdUntil - Date.now()) / 1000));
    if (S.role === 'notify') { // gate / secretariat: one row «turn on notifications»; hidden once it is on
      var onAlready = false; try { onAlready = Notification.permission === 'granted' && localStorage.getItem('mk_push_on') === '1'; } catch (e) {}
      S.mount.innerHTML = onAlready && !S.msg ? '' : '<section class="card" style="border:2px solid #EBBA4E">' + notifRow().replace('margin-top:12px;padding-top:10px;border-top:1px dashed #D9C9A6', '') + (S.msg ? '<div style="margin-top:8px;font-size:13px;color:#B3261E">' + esc(S.msg) + '</div>' : '') + '</section>';
      return;
    }
    if (S.role === 'sup') {
      var hasHead = !!d.hasHead; if (!hasHead) S.supTo = 'leader';
      var whoName = function (to) { return to === 'head' ? l.head : l.leader; };
      var leftT = Math.max(0, Math.ceil((S.cdTextUntil - Date.now()) / 1000));
      var last = (d.mine || []).filter(fromSupC)[0];
      var lastOk = last && Date.now() - new Date(last.at).getTime() < 30 * 60000;
      var status = lastOk ? '<div style="margin-top:10px;border-radius:12px;padding:10px;font-weight:800;' + (last.seenCount ? 'background:#E3F1DE;color:#1F6B2E' : 'background:#FBF3D7;color:#8A5A12') + '">' + (last.seenCount ? esc(l.seenBy(last.seenNames.join('، '))) : esc(l.sentTo(whoName(last.to)))) + '<div style="font-weight:500;font-size:12.5px;margin-top:2px">' + esc([reasonTxt(last.reason), last.text].filter(String).join(' — ')) + '</div></div>' : '';
      var title = hasHead ? l.callAny : l.callLeader;
      if (!S.open) { // collapsed: one line (the scanning stays at the top of the screen)
        S.mount.innerHTML = '<section class="card" style="padding:10px 14px;border:2px solid #B3261E"><button type="button" data-open="1" style="width:100%;border:0;background:transparent;font:inherit;font-weight:800;font-size:16px;color:#B3261E;display:flex;justify-content:space-between;align-items:center;cursor:pointer;padding:4px 0">' + title + '<span style="font-size:13px;color:#7A6A5D">▾</span></button>' + status + '</section>';
        return;
      }
      h += '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:16px">' + title + '</b><button type="button" data-open="0" style="border:0;background:transparent;font:inherit;font-size:13px;color:#7A6A5D;cursor:pointer">▴</button></div>';
      if (hasHead) h += '<div style="display:flex;gap:6px;align-items:center;margin-top:8px"><span class="muted" style="font-size:13px">' + l.toWho + '</span>' + ['leader', 'head'].map(function (k) { var on = S.supTo === k;
        return '<button type="button" data-supto="' + k + '" style="border:1.5px solid ' + (on ? '#372A25' : '#D9C9A6') + ';border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;cursor:pointer;background:' + (on ? '#372A25' : '#FFFBF0') + ';color:' + (on ? '#EBBA4E' : '#372A25') + '">' + whoName(k) + '</button>'; }).join('') + '</div>';
      h += '<button type="button" data-send="1" style="width:100%;margin-top:10px;border:0;border-radius:14px;min-height:54px;font:inherit;font-weight:800;font-size:18px;background:' + (left > 0 ? '#D9C9A6' : '#B3261E') + ';color:#fff;cursor:pointer"' + (S.busy || left > 0 ? ' disabled' : '') + '>' + (left > 0 ? esc(l.wait(left)) : S.busy ? l.sending : l.urgent) + '</button>';
      h += '<textarea id="mkCallText" maxlength="150" rows="2" placeholder="' + esc(l.supPh) + '" style="width:100%;margin-top:10px;border:1.5px solid #D9C9A6;border-radius:12px;padding:10px;font:inherit;resize:vertical">' + esc(S.draft || '') + '</textarea>' +
        '<button type="button" data-ssend="1" style="width:100%;margin-top:8px;border:0;border-radius:12px;min-height:46px;font:inherit;font-weight:800;font-size:16px;background:#EBBA4E;color:#372A25;cursor:pointer"' + (S.busy || leftT > 0 ? ' disabled' : '') + '>' + (leftT > 0 ? esc(l.waitMsg(leftT)) : S.busy ? l.sending : l.sendMsg + ' ← ' + whoName(S.supTo)) + '</button>';
      h += status;
    } else if (S.role === 'inbox') { // the committee head on his home screen: what supervisors sent him
      var rec2 = (d.recent || []).filter(function (c) { return c.to === 'head'; }).slice(0, 5);
      h += '<b style="font-size:16px">' + l.inbox + '</b>' + (rec2.length ? rec2.map(function (c) {
        return '<div style="padding:7px 0;border-bottom:1px solid #EFE3C8;font-size:13.5px"><b>' + esc(c.from) + (c.fromBus ? esc(l.busOf(c.fromBus)) : '') + ':</b> ' + esc([reasonTxt(c.reason), c.text].filter(String).join(' — ')) + '<div style="font-size:12.5px;color:' + (c.seenCount ? '#1F6B2E' : '#8A5A12') + '">' + (c.seenCount ? '✓' : '…') + ' ' + esc(l.ago(Math.max(0, Math.round((Date.now() - new Date(c.at).getTime()) / 1000)))) + '</div></div>'; }).join('') : '<div class="muted" style="font-size:13px;margin-top:6px">' + l.none + '</div>');
    } else {
      var bs = S.buses();
      h += '<b style="font-size:16px">' + l.toSup + '</b><div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + ['all'].concat(bs.map(function (b) { return 'bus:' + b; })).map(function (t) {
        var on = S.to === t; return '<button type="button" data-to="' + esc(t) + '" style="border:1.5px solid ' + (on ? '#372A25' : '#D9C9A6') + ';border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;cursor:pointer;background:' + (on ? '#372A25' : '#FFFBF0') + ';color:' + (on ? '#EBBA4E' : '#372A25') + '">' + (t === 'all' ? l.all : esc(l.bus(t.slice(4)))) + '</button>'; }).join('') + '</div>' +
        '<textarea id="mkCallText" maxlength="150" rows="2" placeholder="' + esc(l.textPh) + '" style="width:100%;margin-top:8px;border:1.5px solid #D9C9A6;border-radius:12px;padding:10px;font:inherit;resize:vertical">' + esc(S.draft || '') + '</textarea>' +
        '<button type="button" data-lsend="1" style="width:100%;margin-top:8px;border:0;border-radius:12px;min-height:46px;font:inherit;font-weight:800;font-size:16px;background:#EBBA4E;color:#372A25;cursor:pointer"' + (S.busy || left > 0 ? ' disabled' : '') + '>' + (S.busy ? l.sending : l.send) + '</button>';
      var rec = (d.mine || []).slice(0, 4);
      if (rec.length) h += '<div style="margin-top:10px"><div class="muted" style="font-size:12.5px">' + l.recent + '</div>' + rec.map(function (c) {
        return '<div style="padding:7px 0;border-bottom:1px solid #EFE3C8;font-size:13.5px"><b>' + (c.to === 'all' ? l.all : esc(l.bus(c.to.slice(4)))) + ':</b> ' + esc(c.text) + '<div style="font-size:12.5px;color:' + (c.seenCount === c.total ? '#1F6B2E' : '#8A5A12') + '">' + l.got(c.seenCount, c.total) + (c.notSeen.length ? ' · ' + esc(l.notYet(c.notSeen.join('، '))) : '') + '</div></div>'; }).join('') + '</div>';
    }
    h += notifRow();
    if (S.msg) h += '<div style="margin-top:8px;font-size:13px;color:#B3261E">' + esc(S.msg) + '</div>';
    var ta = document.getElementById('mkCallText'); if (ta) S.draft = ta.value;
    var focused = document.activeElement && document.activeElement.id === 'mkCallText';
    S.mount.innerHTML = '<section class="card" style="border:2px solid ' + (S.role === 'sup' ? '#B3261E' : '#EBBA4E') + '">' + h + '</section>';
    if (focused) { var t2 = document.getElementById('mkCallText'); if (t2) { t2.focus(); t2.setSelectionRange(t2.value.length, t2.value.length); } }
  }
  // ---- «turn on notifications» (lock screen)
  var ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  var installed = function () { try { return window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; } catch (e) { return false; } };
  var pushOk = function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext; };
  function notifRow() {
    var l = L(), st;
    if (ios && !installed()) st = '<div class="muted" style="font-size:12.5px;margin-top:4px;line-height:1.7">' + l.install + '</div>';
    else if (!pushOk()) st = '<div class="muted" style="font-size:12.5px;margin-top:4px">' + l.nosupport + '</div>';
    else if (Notification.permission === 'denied') st = '<div style="font-size:12.5px;margin-top:4px;color:#B3261E">' + l.blocked + '</div>';
    else if (Notification.permission === 'granted' && localStorage.getItem('mk_push_on') === '1') st = '<div style="font-size:13px;margin-top:4px;color:#1F6B2E;font-weight:700">' + l.on + '</div>';
    else st = '<button type="button" data-push="1" style="margin-top:6px;border:0;border-radius:12px;padding:10px 16px;font:inherit;font-weight:800;background:#372A25;color:#FBF3D7;cursor:pointer">' + l.enable + '</button>';
    return '<div style="margin-top:12px;padding-top:10px;border-top:1px dashed #D9C9A6"><b style="font-size:14px">' + l.notif + '</b>' + st + '</div>';
  }
  var u2b = function (s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var bin = atob(s), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; };
  async function enablePush() {
    var l = L(), step = 'perm'; S.msg = '';
    try {
      if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) { step = 'support'; throw new Error(step); }
      var perm = await Notification.requestPermission(); if (perm !== 'granted') { S.msg = perm === 'denied' ? l.blocked : ''; return paintCard(); }
      step = 'worker'; var reg = await Promise.race([navigator.serviceWorker.ready, new Promise(function (_, rj) { setTimeout(function () { rj(new Error('worker')); }, 8000); })]);
      step = 'key'; var k = await call({ action: 'pushKey' }); if (!k.success) throw new Error(k.code || 'key');
      step = 'subscribe'; var sub = await reg.pushManager.getSubscription(); if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u2b(k.key) });
      var ua = navigator.userAgent, dev = (/iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'جهاز');
      step = 'save'; var r = await call({ action: 'pushSubscribe', endpoint: sub.endpoint, device: dev }); if (!r.success) throw new Error(r.code || 'sub');
      step = 'store'; var c = await caches.open('mk-push'); await c.put('mk-push-cfg', new Response(JSON.stringify({ api: API, sk: r.sk, endpoint: sub.endpoint })));
      localStorage.setItem('mk_push_on', '1');
    } catch (e) { S.msg = L().failed + ' (' + step + (e && e.name ? ' · ' + e.name : '') + ')'; }
    paintCard();
  }
  // ---- buttons of the card
  document.addEventListener('click', async function (e) {
    if (!S.mount || !e.target.closest) return;
    var t;
    if ((t = e.target.closest('[data-open]')) && S.mount.contains(t)) { S.open = t.dataset.open === '1'; return paintCard(); }
    if ((t = e.target.closest('[data-reason]')) && S.mount.contains(t)) { S.pick = S.pick === t.dataset.reason ? '' : t.dataset.reason; return paintCard(); }
    if ((t = e.target.closest('[data-to]')) && S.mount.contains(t)) { S.to = t.dataset.to; return paintCard(); }
    if ((t = e.target.closest('[data-supto]')) && S.mount.contains(t)) { S.supTo = t.dataset.supto; return paintCard(); }
    if ((t = e.target.closest('[data-push]')) && S.mount.contains(t)) return enablePush();
    if ((t = e.target.closest('[data-send]')) && S.mount.contains(t) && !S.busy && S.cdUntil <= Date.now()) { // 🆘 at once, no typing (anything written goes with it)
      var extra = ((document.getElementById('mkCallText') || {}).value || '').trim();
      S.busy = true; S.msg = ''; S.draft = extra; paintCard();
      try { var r = await call({ action: 'callSend', to: S.supTo, reason: 'help', text: extra });
        if (r.success) { S.draft = ''; var tu = document.getElementById('mkCallText'); if (tu) tu.value = ''; S.cdUntil = Date.now() + (r.cooldown || 60) * 1000; } else { S.msg = r.error || ''; if (r.wait) S.cdUntil = Date.now() + r.wait * 1000; } } catch (x) { S.msg = 'تعذّر الاتصال'; }
      S.busy = false; await poll(); return;
    }
    if ((t = e.target.closest('[data-ssend]')) && S.mount.contains(t) && !S.busy && S.cdTextUntil <= Date.now()) { // his own message
      var mt = ((document.getElementById('mkCallText') || {}).value || '').trim(); if (mt.length < 2) { S.msg = L().supPh; return paintCard(); }
      S.busy = true; S.msg = ''; S.draft = mt; paintCard();
      try { var r3 = await call({ action: 'callSend', to: S.supTo, text: mt });
        if (r3.success) { S.draft = ''; var tb = document.getElementById('mkCallText'); if (tb) tb.value = ''; S.cdTextUntil = Date.now() + (r3.cooldown || 15) * 1000; } else { S.msg = r3.error || ''; if (r3.wait) S.cdTextUntil = Date.now() + r3.wait * 1000; } } catch (x) { S.msg = 'تعذّر الاتصال'; }
      S.busy = false; await poll(); return;
    }
    if ((t = e.target.closest('[data-lsend]')) && S.mount.contains(t) && !S.busy) {
      var txt = (document.getElementById('mkCallText') || {}).value || ''; if (txt.trim().length < 2) { S.msg = L().textPh; return paintCard(); }
      S.busy = true; S.msg = ''; S.draft = txt; paintCard();
      try { var r2 = await call({ action: 'callSend', to: S.to, text: txt.trim() });
        if (r2.success) { S.draft = ''; var tx = document.getElementById('mkCallText'); if (tx) tx.value = ''; S.cdUntil = Date.now() + (r2.cooldown || 10) * 1000; } else S.msg = r2.error || ''; } catch (x) { S.msg = 'تعذّر الاتصال'; }
      S.busy = false; await poll();
    }
  });

  async function poll() {
    if (!tok() || document.hidden) return;
    try { var d = await call({ action: 'callsCheck' }); if (!d || !d.success) return; S.data = d;
      if (S.role === 'sup' && d.cooldown) S.cdUntil = Math.max(S.cdUntil, Date.now() + d.cooldown * 1000);
      if (S.role === 'sup' && d.cooldownText) S.cdTextUntil = Math.max(S.cdTextUntil, Date.now() + d.cooldownText * 1000);
      var fresh = (d.incoming || []).filter(function (c) { return !S.rung[c.id]; });
      (d.incoming || []).forEach(function (c) { var n = (S.rung[c.id] || 0); if (!n || n < 6) S.rung[c.id] = n + 1; });
      if (fresh.length || (d.incoming || []).some(function (c) { return S.rung[c.id] > 1 && S.rung[c.id] <= 6 && S.rung[c.id] % 2 === 0; })) ring(); // rings on arrival, then every ~30 s while not seen
    } catch (e) { /* offline: try again at the next turn */ }
    paintIncoming(); paintCard();
  }
  window.MKCalls = {
    start: function (o) {
      S.mount = o.mount || null; S.role = o.role; if (o.buses) S.buses = o.buses;
      if (!API || !tok()) return;
      if (S.role === 'inbox' && perms.indexOf('callsin') === -1) { if (S.mount) S.mount.innerHTML = ''; return; } // the home screen: only for a committee head
      if (S.role === 'notify') { paintCard(); return; } // gate / secretariat: only «turn on notifications» (alerts come by push), no polling
      paintCard(); poll();
      clearInterval(S.timer); S.timer = setInterval(poll, 15000);
      setInterval(function () { if (S.cdUntil > Date.now() || S.cdTextUntil > Date.now() || (S.data && S.data.incoming && S.data.incoming.length)) { paintCard(); paintIncoming(); } }, 1000);
      document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
    },
    poll: poll
  };
})();
// Starts by itself on a page that has <div id="mkCalls" data-role="sup|leader">. The leader page gives its bus list (window.mkCallBuses).
(function () {
  function go() { var m = document.getElementById('mkCalls'); if (!m || !window.MKCalls) return; window.MKCalls.start({ mount: m, role: m.dataset.role || 'sup', buses: function () { try { return window.mkCallBuses ? window.mkCallBuses() : []; } catch (e) { return []; } } }); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
})();
