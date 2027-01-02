// face.js — find a student by his face, for any screen. It only FINDS him: it never records anything.
// A page: MKFace.use({ api: body => answer, onHit: f => open his card }), MKFace.button() where the search is, MKFace.box(id) inside his card
// (his photo, his phone and where he is now). onHit may return a text (shown as an error) or fail (the same student is offered again).
// Everything runs on the phone (the library and the models are in lib/face, no outside service). The face in front of the camera is compared
// with the photos taken at the reception. The phone keeps the face numbers only (no names, no photos), and drops them when the photos are deleted.
// The account needs «checkin» or «counter» (the server refuses the photos to everybody else).
(function () {
  var DIR = 'lib/face', KEY = 'mk_faces_all', on = false, seq = 0, sess = 0, // seq: the camera · sess: one opening of the layer
     stream = null, facing = 'environment', O = null, timer = null;
  var P = {}, F = { epoch: '', map: {} }, names = {}, buf = [], gap = 0, miss = 0, none = 0, busy = false, prog = { done: 0, total: 0, err: '' }, pick = null, camErr = '', libErr = false;
  try { var f0 = JSON.parse(localStorage.getItem(KEY) || 'null'); if (f0 && f0.map) F = f0; } catch (e) {}
  var en = function () { return document.documentElement.lang === 'en'; }, T = function (a, e) { return en() ? e : a; }, $ = function (i) { return document.getElementById(i); };
  var esc = function (s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var opts = function (th) { return new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: th }); };
  var libP = null;
  function lib() {
    if (!window.faceapi && !libP) libP = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = DIR + '/face-api.js'; s.onload = res; s.onerror = function () { libP = null; s.remove(); rej(new Error('lib')); }; document.head.appendChild(s); });
    return Promise.resolve(window.faceapi ? 0 : libP).then(async function () { var n = faceapi.nets; for (var k of ['tinyFaceDetector', 'faceLandmark68Net', 'faceRecognitionNet']) if (!n[k].isLoaded) await n[k].loadFromUri(DIR); });
  }
  async function descOf(el) { var all = await faceapi.detectAllFaces(el, opts(0.35)).withFaceLandmarks().withFaceDescriptors(), r = all.sort(function (a, b) { return b.detection.box.area - a.detection.box.area; })[0]; return r ? Array.from(r.descriptor, function (x) { return Math.round(x * 1e4) / 1e4; }) : 0; }
  async function photosOf(ids) { var g = await O.api({ action: 'photoGet', ids: ids }); if (!g || !g.success) throw new Error('photos'); Object.keys(g.photos || {}).forEach(function (i) { P[i] = g.photos[i]; }); return g.photos || {}; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(F)); } catch (e) { /* full: it stays in memory */ } }
  // This phone may already hold them: the face camera of the bus / trip screen keeps the same numbers.
  function seed() { try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i); if (!/^mk_sup_.*facesOther$/.test(k)) continue; var x = JSON.parse(localStorage.getItem(k)); if (!x || !x.map || String(x.epoch || '') !== F.epoch) continue;
    Object.keys(x.map).forEach(function (id) { var e = x.map[id]; if (names[id] && !F.map[id] && e.at === names[id].at && e.d !== undefined) F.map[id] = { at: e.at, d: e.d }; }); } } catch (e) {} }
  // The face numbers of every student with a photo: only the new ones are fetched, 15 at a time (the next 15 come while these are read).
  async function prepare(my) {
    if (busy) return; busy = true; var ok = false;
    try {
      var r = await O.api({ action: 'photoGet', list: true, bus: '-' }); if (!r || !r.success || !r.others) throw new Error('list');
      if (F.epoch !== String(r.epoch || '')) F = { epoch: String(r.epoch || ''), map: {} };
      names = {}; r.others.forEach(function (o) { names[o.id] = o; }); Object.keys(F.map).forEach(function (i) { if (!names[i]) delete F.map[i]; });
      seed(); var todo = r.others.filter(function (o) { return !F.map[o.id] || F.map[o.id].at !== o.at; }).sort(function (a, b) { return b.at - a.at; });
      prog = { done: r.others.length - todo.length, total: r.others.length, err: '' }; ui();
      var get = function (i) { var t = todo.slice(i, i + 15); if (!t.length) return null; var p = photosOf(t.map(function (o) { return o.id; })); p.catch(function () {}); return p; }, next = get(0);
      for (var i = 0; i < todo.length && on && my === sess; i += 15) {
        var g = await next; next = get(i + 15);
        for (var o of todo.slice(i, i + 15)) { if (!on || my !== sess) break; if (g[o.id]) { var im = new Image(); im.src = g[o.id]; var d = 0; try { await im.decode(); d = await descOf(im); } catch (e) {} F.map[o.id] = { at: o.at, d: d }; } prog.done++; ui(); }
        save();
      }
      ok = true;
    } catch (e) { prog.err = '1'; ui(); }
    busy = false;
    if (on && (!ok || my !== sess)) { await wait(ok ? 0 : 6000); if (on) prepare(sess); } // no answer: again after 6 s while the camera is open
  }
  var ready = function () { return prog.total > 0 && prog.done >= prog.total; };
  function rank(d) { return Object.keys(F.map).filter(function (i) { return F.map[i].d && names[i]; }).map(function (i) { return { id: i, d: faceapi.euclideanDistance(d, F.map[i].d) }; }).sort(function (a, b) { return a.d - b.d; }); }
  var clear = function (l) { return l[0] && l[0].d < (ready() ? 0.45 : 0.38) && (l[1] ? l[1].d : 9) - l[0].d > 0.05; }; // close, and clearly closer than the next student (stricter while photos are still missing: his brother may be one of them)
  // One look is never trusted: the same clear answer in 3 of the last 5. Otherwise, the nearest 3 are offered (only once every photo is ready).
  function vote(l) {
    buf.push(l.slice(0, 3)); if (buf.length > 5) buf.shift();
    var c = {}, best = ''; buf.forEach(function (x) { if (clear(x)) { c[x[0].id] = (c[x[0].id] || 0) + 1; if (!best || c[x[0].id] > c[best]) best = x[0].id; } });
    if (best && c[best] >= 3) return hit(best);
    if (buf.length < 5 || !ready() || (best && c[best] >= 2)) return;
    if (buf.filter(function (x) { return x[0] && x[0].d < 0.6; }).length >= 3) return offer([].concat.apply([], buf));
    miss++;
  }
  function offer(l) { var m = {}; l.forEach(function (x) { if (x.d < 0.62 && !(m[x.id] <= x.d)) m[x.id] = x.d; }); var ids = Object.keys(m).sort(function (a, b) { return m[a] - m[b]; }).slice(0, 3); if (!ids.length) return false; pick = ids; var miss1 = ids.filter(function (i) { return !P[i]; }); if (miss1.length) photosOf(miss1).then(ui, function () {}); ui(); return true; }
  async function hit(id) { var o = O, n = names[id] || {}, photo = P[id] || ''; close(); try { navigator.vibrate && navigator.vibrate(120); } catch (e) {}
    last = id; delete INFO[id]; openHit(o, { id: id, name: n.name || id, photo: photo }); if (!photo) try { O = o; var g = await photosOf([id]); if (g[id] && o.onPhoto) o.onPhoto(id, g[id]); paint(id); } catch (e) {} }
  async function loop(my) {
    if (!on || my !== seq) return; var v = $('mkfV');
    if (!pick && v && v.videoWidth && window.faceapi && faceapi.nets.faceRecognitionNet.isLoaded) try {
      var r = await mkSee(v); if (!on || my !== seq) return;
      $('mkfB').style.borderColor = r ? '#7FA85E' : '#EBBA4E';
      if (r) { gap = 0; none = 0; if (!pick) vote(rank(r.descriptor)); } else { miss = 0; none++; if (++gap >= 4) buf = []; }
      if (on) ui();
    } catch (e) {}
    timer = setTimeout(function () { loop(my); }, 220);
  }
  function ui() {
    if (!on) return; var m = $('mkfM'), r = $('mkfR'); if (!m) return;
    m.innerHTML = (camErr && !libErr ? '<div style="color:#F2B8B5;font-weight:700;margin-bottom:4px">' + esc(camErr) + '</div>' : '') + esc(libErr ? T('تعذّر تحميل قارئ الوجه. تأكد من الإنترنت ثم أغلق الكاميرا وافتحها من جديد.', 'The face reader could not load. Check the connection, then close the camera and open it again.') : ready() ? (camErr ? '' : T('وجّه الكاميرا إلى وجه الطالب. ', 'Point the camera at the student. ')) + T('الصور جاهزة: ', 'Photos ready: ') + prog.total
      : prog.err ? T('لا يوجد اتصال بالسيرفر. تُعاد المحاولة…', 'No answer from the server. Trying again…') : prog.total ? T('تجهيز صور الطلاب ' + prog.done + ' من ' + prog.total + ' (مرة واحدة لهذا الجهاز)', 'Preparing the photos ' + prog.done + ' of ' + prog.total + ' (once on this phone)') : T('جارٍ التحميل…', 'Loading…'))
      + (miss > 0 && !pick ? '<div style="color:#F2B8B5;font-weight:700;margin-top:4px">' + T('لم يُعرف هذا الوجه. قرّبه وحسّن الإضاءة، أو ابحث بالاسم.', 'Face not recognised. Come closer, more light, or search by name.') + '</div>' : '');
    if (ready() && !pick && !camErr && !libErr && none > 9) m.innerHTML += '<div style="color:#F2D49A;font-weight:700;margin-top:4px">' + T('لا يظهر وجه واضح. قرّب الجوال من وجهه، أو اضغط الزر بالأسفل وصوّره.', 'No clear face. Come closer, or press the button below and take his picture.') + '</div>';
    r.innerHTML = !pick ? '' : '<div style="background:#FFFBF0;color:#2B1D14;border-radius:18px;padding:12px;border:3px solid #EBBA4E"><b>' + T('من هو؟ اضغط على صورته', 'Who is he? Tap his photo') + '</b><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:8px">' + pick.map(function (i) { return '<button type="button" data-mkf="' + esc(i) + '" style="border:1px solid #D9CBB0;background:#fff;color:#2B1D14;border-radius:12px;padding:6px;font:inherit">' + (P[i] ? '<img src="' + esc(P[i]) + '" alt="" style="width:80px;height:100px;object-fit:cover;border-radius:10px">' : '') + '<div style="font-size:12.5px;font-weight:700;margin-top:4px">' + esc((names[i] || {}).name || i) + '</div></button>'; }).join('') + '</div><button type="button" class="btn alt full" data-mkf="" style="margin-top:10px;min-height:44px">' + T('ليس واحدًا منهم', 'None of them') + '</button></div>';
  }
  async function camera() {
    camErr = ''; stopCam(); var my = ++seq; loop(my);
    try { var s = await mkCam(function () { return $('mkfV'); }, facing, { width: { ideal: 960 }, height: { ideal: 1280 } }, function () { return my === seq && on && !!$('mkfV'); }); if (s) stream = s; }
    catch (e) { if (my !== seq || !on) return; camErr = /NotAllowed|Permission|denied/i.test(String(e && (e.name + ' ' + e.message))) ? T('الكاميرا ممنوعة على هذا الموقع. اسمح بها من إعدادات الجوال، أو استخدم «كاميرا الجوال» في الأسفل.', 'The camera is blocked for this site. Allow it in the phone settings, or use «Phone camera» below.') : T('الكاميرا لم تعمل. استخدم «كاميرا الجوال» في الأسفل.', 'The camera did not start. Use «Phone camera» below.'); ui(); }
  }
  function stopCam() { clearTimeout(timer); if (stream) { stream.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); stream = null; } }
  function close() { on = false; seq++; stopCam(); pick = null; buf = []; var b = $('mkface'); if (b) b.remove(); }
  async function still(im) { // one picture from the phone's own camera
    if (!im || !on) return; camera(); try { await lib(); var d = await descOf(im); while (on && !ready()) await wait(400); var l = d ? rank(d) : []; if (!on) return; if (clear(l)) return hit(l[0].id); if (offer(l)) return; } catch (e) {} miss = 1; ui();
  }
  function open(o) {
    close(); O = o; on = true; sess++; miss = 0; none = 0; gap = 0; libErr = false; prog = { done: 0, total: 0, err: '' };
    var b = document.createElement('div'), B = 'width:auto;min-height:42px;padding:0 14px;'; b.id = 'mkface'; b.setAttribute('role', 'dialog');
    b.style.cssText = 'position:fixed;inset:0;z-index:80;background:#14100E;color:#fff;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 14px;overflow:auto';
    b.innerHTML = '<div style="width:100%;max-width:440px;display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">☺ ' + T('قراءة الوجه', 'Face reading') + '</b><span style="display:flex;gap:8px"><button type="button" class="btn" id="mkfF" style="' + B + 'font-size:13px;background:#3A2F2A;color:#fff;border:1px solid #8B7B70">' + T('تبديل الكاميرا', 'Flip') + '</button><button type="button" class="btn" id="mkfX" style="' + B + 'background:#EBBA4E;color:#2B1D14">' + T('إغلاق', 'Close') + '</button></span></div>'
      + '<div id="mkfB" style="width:100%;max-width:440px;aspect-ratio:3/4;max-height:52vh;border-radius:18px;overflow:hidden;border:4px solid #EBBA4E;background:#000;flex:none"><video id="mkfV" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover"></video></div><div id="mkfM" role="status" style="font-size:14.5px;text-align:center;max-width:440px;min-height:20px"></div><div id="mkfR" style="width:100%;max-width:440px"></div>';
    document.body.appendChild(b); b.appendChild(mkOwnCam(T('📱 لم يُعرف؟ صوّره بكاميرا الجوال', '📱 Not recognised? Take his picture'), still, function () { seq++; stopCam(); }, camera));
    $('mkfX').onclick = close; $('mkfF').onclick = function () { facing = facing === 'environment' ? 'user' : 'environment'; camera(); };
    $('mkfR').onclick = function (e) { var t = e.target.closest('[data-mkf]'); if (!t) return; var id = t.getAttribute('data-mkf'); if (id) return hit(id); pick = null; buf = []; miss = 1; ui(); };
    ui(); camera(); lib().then(function () { if (on) prepare(sess); }, function () { libErr = true; ui(); });
  }
  // ---- the page's side
  var PAGE = null, last = '', INFO = {}, toastT = null;
  function can() { try { var p = JSON.parse(sessionStorage.getItem('mukhayyam_permissions') || '[]'); return p.indexOf('*') !== -1 || p.indexOf('checkin') !== -1 || p.indexOf('counter') !== -1; } catch (e) { return false; } }
  function button() { return can() ? '<button type="button" class="btn full" data-mkface="1" style="min-height:68px;width:100%;font-size:21px;font-weight:800;background:#1F7A45;color:#fff;margin-bottom:12px">☺ ' + T('قراءة الوجه', 'Read the face') + '</button>' : ''; }
  function toast(h, ms) { var t = $('mkfT'); clearTimeout(toastT); if (!h) { if (t) t.remove(); return; } if (!t) { t = document.createElement('div'); t.id = 'mkfT'; t.setAttribute('role', 'status'); t.style.cssText = 'position:fixed;left:12px;right:12px;bottom:16px;z-index:75;max-width:440px;margin:0 auto;background:#372A25;color:#fff;border-radius:16px;padding:12px 14px;font-weight:700;display:flex;gap:12px;align-items:center;box-shadow:0 6px 20px rgba(0,0,0,.35)'; document.body.appendChild(t); } t.innerHTML = h; if (ms) toastT = setTimeout(function () { toast(''); }, ms); }
  async function openHit(o, f) {
    var my = sess, pic = f.photo ? '<img src="' + esc(f.photo) + '" alt="" style="width:44px;height:55px;object-fit:cover;border-radius:10px;flex:none">' : '', r;
    toast(pic + '<span>' + esc(f.name) + '<br><small style="font-weight:500">⏳ ' + T('جارٍ فتح بطاقته…', 'Opening his card…') + '</small></span>');
    try { r = await o.onHit(f); } catch (e) { if (e && e.message === 'auth') return toast(''); r = T('تعذّر الاتصال.', 'Connection problem.'); }
    if (my !== sess) return; // the camera was opened again meanwhile
    if (typeof r === 'string' && r) { toast(pic + '<span style="flex:1">' + esc(f.name) + '<br>' + esc(r) + '</span><button type="button" class="btn" id="mkfA" style="width:auto;min-height:44px;padding:0 14px;background:#EBBA4E;color:#2B1D14">' + T('أعد المحاولة', 'Try again') + '</button>'); $('mkfA').onclick = function () { openHit(o, f); }; return; }
    toast(''); var b = boxOf(f.id); if (b) (b.closest('.card') || b.closest('section') || b).scrollIntoView({ block: 'start' });
  }
  var boxOf = function (id) { return Array.from(document.querySelectorAll('[data-mkfbox]')).filter(function (x) { return x.getAttribute('data-mkfbox') === id; })[0]; };
  function paint(id) { var b = boxOf(id); if (b) b.innerHTML = inner(id); }
  // The photos of these students, for a card opened by name too: asked once, 15 at a time, kept in this page only.
  var ASKED = {};
  async function pics(ids, api) {
    var l = ids.map(String).filter(function (i) { return !P[i] && !(Date.now() - ASKED[i] < 60000); }); l.forEach(function (i) { ASKED[i] = Date.now(); });
    for (var k = 0; k < l.length; k += 15) { var t = l.slice(k, k + 15), g = null; try { g = await api({ action: 'photoGet', ids: t }); } catch (e) {} if (!g || !g.success) { l.slice(k).forEach(function (i) { delete ASKED[i]; }); break; } Object.keys(g.photos || {}).forEach(function (i) { P[i] = g.photos[i]; }); }
    return P;
  }
  // The server's own record of him (the same answer the bus screen gets). Kept one minute; an old answer stays on the screen while the new one comes.
  async function load(id) { var x = INFO[id] = INFO[id] || {}; if (x.busy) return; x.busy = true; x.fail = false; x.t = Date.now();
    if (!P[id]) pics([id], PAGE.api).then(function () { if (P[id]) paint(id); });
    try { var r = await PAGE.api({ action: 'lookup', q: id }), h = r && r.success && r.results.filter(function (s) { return s.id === id; })[0]; if (h) x.s = h; else x.fail = true; } catch (e) { x.fail = true; } x.busy = false; paint(id); }
  function inner(id) {
    var x = INFO[id] || {}, s = x.s, p = s && s.counter ? s.counter.phone : null, B = function (bg, c, t) { return '<div class="mkfPh" style="padding:10px 12px;border-radius:14px;background:' + bg + ';color:' + c + ';font-weight:800;font-size:17px;text-align:center">' + t + '</div>'; };
    var W = !s ? '' : s.state === 'withdrawn' ? T('خرج باستئذان', 'Left with permission') : s.state === 'on_trip' ? T('في الرحلة الخارجية', 'On the external trip') : s.state === 'departed' ? T('غادر المخيم', 'Departed') : s.state === 'boarded' ? T('سُجّل حضوره', 'Recorded as present') : T('لا يوجد له تسجيل حضور', 'No arrival recorded');
    return (P[id] ? '<div style="display:flex;gap:12px;align-items:center;margin-bottom:8px"><img src="' + esc(P[id]) + '" alt="" style="width:88px;height:110px;object-fit:cover;border-radius:14px;flex:none"><span class="muted" style="font-size:13.5px">' + (last === id ? T('عُرف من وجهه. تأكد أن الصورة له.', 'Found by his face. Make sure the photo is his.') : T('صورته عند الوصول', 'His photo on arrival')) + '</span></div>' : '')
      + (s ? (p === true ? B('#FCE3BF', '#8A4B00', T('📱 عنده هاتف (استُلم عند الدخول)', '📱 Has a phone (handed in on arrival)')) : p === false ? B('#E3F1DE', '#1F6B2E', T('لا يوجد عنده هاتف', 'No phone')) : B('#F6D9D6', '#8C1D18', T('📱 الهاتف غير مسجَّل. اسأل الطالب', '📱 Phone not recorded. Ask the student'))) + '<div style="text-align:center;font-weight:700;font-size:14px;margin-top:6px">' + W + (s.at && s.state !== 'none' ? ' · ' + esc(s.at) : '') + '</div>'
        : x.fail ? B('#F6D9D6', '#8C1D18', T('تعذّر التحقق من الهاتف', 'Could not check the phone')) + '<button type="button" class="btn alt full" data-mkfre="' + esc(id) + '" style="margin-top:8px;min-height:44px;width:100%">' + T('أعد المحاولة', 'Try again') + '</button>' : B('#EFE6D2', '#5B4B40', T('⏳ جارٍ التحقق من الهاتف…', '⏳ Checking the phone…')));
  }
  function box(id) { id = String(id); if (!PAGE || !can()) return ''; var x = INFO[id]; if (!x || (!x.fail && Date.now() - x.t > 60000)) load(id); return '<div data-mkfbox="' + esc(id) + '" style="margin:10px 0">' + inner(id) + '</div>' + guard(id); }
  // Any screen where a student is looked up: the administrator marks him «goes home with his guardian» from his card (saved on the guardians' page after a press there).
  function guard(id) { var adm = false; try { adm = sessionStorage.getItem('mukhayyam_role') === 'admin'; } catch (e) {} if (!adm || !/^\d+$/.test(id) || /busmove/.test(location.pathname)) return ''; return '<a class="btn alt full gbtn" href="busmove.html#guardian-' + id + '" style="display:flex;justify-content:center;align-items:center;text-decoration:none;margin:10px 0;min-height:50px;font-weight:800">🚗 ' + T('يرجع مع ولي الأمر', 'Goes home with his guardian') + '</a>'; }
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-mkface],[data-mkfre]'); if (!b || !PAGE) return; var id = b.getAttribute('data-mkfre'); if (id) { load(id); paint(id); } else { toast(''); open(PAGE); } });
  window.MKFace = { open: open, close: close, can: can, use: function (o) { PAGE = o; }, button: button, box: box, pics: pics };
})();
