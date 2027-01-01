// face.js — find a student by his face, for any screen (first used by custody.html). It only FINDS him: it never records anything.
// Everything runs on the phone (the library and the models are in lib/face, no outside service). The face in front of the camera is compared
// with the photos taken at the reception. The phone keeps the face numbers only (no names, no photos), and drops them when the photos are deleted.
// The account needs «checkin» or «counter» (the server refuses the photos to everybody else).
(function () {
  var DIR = 'lib/face', KEY = 'mk_faces_all', on = false, seq = 0, sess = 0, // seq: the camera · sess: one opening of the layer
     stream = null, facing = 'environment', O = null, timer = null;
  var P = {}, F = { epoch: '', map: {} }, names = {}, buf = [], gap = 0, miss = 0, busy = false, prog = { done: 0, total: 0, err: '' }, pick = null, camErr = '', libErr = false;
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
    o.onHit({ id: id, name: n.name || id, photo: photo }); if (!photo) try { O = o; var g = await photosOf([id]); if (g[id] && o.onPhoto) o.onPhoto(id, g[id]); } catch (e) {} }
  async function loop(my) {
    if (!on || my !== seq) return; var v = $('mkfV');
    if (!pick && v && v.videoWidth && window.faceapi && faceapi.nets.faceRecognitionNet.isLoaded) try {
      var r = await faceapi.detectSingleFace(v, opts(0.5)).withFaceLandmarks().withFaceDescriptor(); if (!on || my !== seq) return;
      $('mkfB').style.borderColor = r ? '#7FA85E' : '#EBBA4E';
      if (r) { gap = 0; if (!pick) vote(rank(r.descriptor)); } else { miss = 0; if (++gap >= 4) buf = []; }
      if (on) ui();
    } catch (e) {}
    timer = setTimeout(function () { loop(my); }, 220);
  }
  function ui() {
    if (!on) return; var m = $('mkfM'), r = $('mkfR'); if (!m) return;
    m.innerHTML = (camErr && !libErr ? '<div style="color:#F2B8B5;font-weight:700;margin-bottom:4px">' + esc(camErr) + '</div>' : '') + esc(libErr ? T('تعذّر تحميل قارئ الوجه. تأكد من الإنترنت ثم أغلق الكاميرا وافتحها من جديد.', 'The face reader could not load. Check the connection, then close the camera and open it again.') : ready() ? (camErr ? '' : T('وجّه الكاميرا إلى وجه الطالب. ', 'Point the camera at the student. ')) + T('الصور جاهزة: ', 'Photos ready: ') + prog.total
      : prog.err ? T('لا يوجد اتصال بالسيرفر. تُعاد المحاولة…', 'No answer from the server. Trying again…') : prog.total ? T('تجهيز صور الطلاب ' + prog.done + ' من ' + prog.total + ' (مرة واحدة لهذا الجهاز)', 'Preparing the photos ' + prog.done + ' of ' + prog.total + ' (once on this phone)') : T('جارٍ التحميل…', 'Loading…'))
      + (miss > 0 && !pick ? '<div style="color:#F2B8B5;font-weight:700;margin-top:4px">' + T('لم يُعرف هذا الوجه. قرّبه وحسّن الإضاءة، أو ابحث بالاسم.', 'Face not recognised. Come closer, more light, or search by name.') + '</div>' : '');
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
    close(); O = o; on = true; sess++; miss = 0; gap = 0; libErr = false; prog = { done: 0, total: 0, err: '' };
    var b = document.createElement('div'), B = 'width:auto;min-height:42px;padding:0 14px;'; b.id = 'mkface'; b.setAttribute('role', 'dialog');
    b.style.cssText = 'position:fixed;inset:0;z-index:80;background:#14100E;color:#fff;display:flex;flex-direction:column;align-items:center;gap:10px;padding:12px 14px;overflow:auto';
    b.innerHTML = '<div style="width:100%;max-width:440px;display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">☺ ' + T('قراءة الوجه', 'Face reading') + '</b><span style="display:flex;gap:8px"><button type="button" class="btn" id="mkfF" style="' + B + 'font-size:13px;background:#3A2F2A;color:#fff;border:1px solid #8B7B70">' + T('تبديل الكاميرا', 'Flip') + '</button><button type="button" class="btn" id="mkfX" style="' + B + 'background:#EBBA4E;color:#2B1D14">' + T('إغلاق', 'Close') + '</button></span></div>'
      + '<div id="mkfB" style="width:100%;max-width:440px;aspect-ratio:3/4;max-height:52vh;border-radius:18px;overflow:hidden;border:4px solid #EBBA4E;background:#000;flex:none"><video id="mkfV" autoplay playsinline muted style="width:100%;height:100%;object-fit:cover"></video></div><div id="mkfM" role="status" style="font-size:14.5px;text-align:center;max-width:440px;min-height:20px"></div><div id="mkfR" style="width:100%;max-width:440px"></div>';
    document.body.appendChild(b); b.appendChild(mkOwnCam(T('📱 كاميرا الجوال (إذا لم تظهر الصورة)', '📱 Phone camera (if no picture shows)'), still, function () { seq++; stopCam(); }, camera));
    $('mkfX').onclick = close; $('mkfF').onclick = function () { facing = facing === 'environment' ? 'user' : 'environment'; camera(); };
    $('mkfR').onclick = function (e) { var t = e.target.closest('[data-mkf]'); if (!t) return; var id = t.getAttribute('data-mkf'); if (id) return hit(id); pick = null; buf = []; miss = 1; ui(); };
    ui(); camera(); lib().then(function () { if (on) prepare(sess); }, function () { libErr = true; ui(); });
  }
  window.MKFace = { open: open, close: close };
})();
