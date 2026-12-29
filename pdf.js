// A report as a PDF file, made on the phone itself (no library, nothing is sent anywhere).
// Why: Safari on iPhone / iPad prints the web address, the date and the page number under every page, and a page cannot turn that off.
// How: the print styles are applied for a moment, the laid-out report is drawn on A4 pages, shown on the screen to read, then sent or printed by a button.
(function () {
  var W = 794, H = 1123, M = 36, SC = 2; // A4 at 96 dpi, the margin, the sharpness
  var IMGS = ['brand/logo-season.svg', 'brand/strip.png'], cache = {}, busy = false;
  function wanted() {
    var ua = navigator.userAgent;
    return (/iP(hone|ad|od)/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) && typeof File === 'function';
  }
  function load(src) {
    if (cache[src]) return cache[src].p;
    var i = new Image(), c = cache[src] = { img: i, ok: false };
    c.p = new Promise(function (done) { i.onload = function () { c.ok = true; done(); }; i.onerror = function () { delete cache[src]; done(); }; setTimeout(done, 2500); });
    i.src = src; return c.p;
  }
  function printCss() { // the rules inside «@media print» of the page, except the one that hides the screen
    var out = '';
    Array.from(document.styleSheets).forEach(function (s) {
      var rules; try { rules = s.cssRules; } catch (e) { return; }
      Array.from(rules).forEach(function (r) { if (r.media && /print/.test(r.media.mediaText)) Array.from(r.cssRules).forEach(function (x) { if (!/^body\s*>/.test(x.selectorText || '')) out += x.cssText + '\n'; }); });
    });
    return out;
  }
  function seen(c) { return c && c !== 'transparent' && !/,\s*0\)$/.test(c); }
  function box(g, x, y, w, h, r) { g.beginPath(); if (r && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  // Reads the laid-out report into a list of things to draw, each with its place.
  function read(root) {
    var o = root.getBoundingClientRect(), ops = [];
    (function walk(el) {
      var s = getComputedStyle(el), b = el.getBoundingClientRect(), x = b.left - o.left, y = b.top - o.top, w = b.width, h = b.height, rad = parseFloat(s.borderTopLeftRadius) || 0;
      if (s.display === 'none') return;
      var bg = s.backgroundColor; if (el !== root && seen(bg)) ops.push({ y: y, h: h, d: function (g, t) { g.fillStyle = bg; box(g, x, t, w, h, rad); g.fill(); } });
      var bw = ['Top', 'Right', 'Bottom', 'Left'].map(function (k) { return s['border' + k + 'Style'] === 'none' ? 0 : parseFloat(s['border' + k + 'Width']) || 0; });
      var bc = ['Top', 'Right', 'Bottom', 'Left'].map(function (k) { return s['border' + k + 'Color']; });
      if (rad && bw[0]) ops.push({ y: y, h: h, d: function (g, t) { g.strokeStyle = bc[0]; g.lineWidth = bw[0]; box(g, x + bw[0] / 2, t + bw[0] / 2, w - bw[0], h - bw[0], rad); g.stroke(); } });
      else if (bw.some(Boolean)) ops.push({ y: y, h: h, d: function (g, t) {
        [[x, t, w, bw[0]], [x + w - bw[1], t, bw[1], h], [x, t + h - bw[2], w, bw[2]], [x, t, bw[3], h]].forEach(function (r, i) { if (bw[i]) { g.fillStyle = bc[i]; g.fillRect(r[0], r[1], r[2], r[3]); } }); } });
      if (el.tagName === 'IMG') { var c = cache[el.getAttribute('src')]; if (c && c.ok) ops.push({ y: y, h: h, d: function (g, t) { g.drawImage(c.img, x, t, w, h); } }); }
      if (el.className === 'pr-ft' && cache[IMGS[1]] && cache[IMGS[1]].ok) { var im = cache[IMGS[1]].img; ops.push({ y: y, h: h, d: function (g, t) {
        var iw = im.naturalWidth * h / im.naturalHeight; g.save(); g.beginPath(); g.rect(x, t, w, h); g.clip(); for (var k = x + w / 2 - iw / 2 - Math.ceil(w / iw) * iw; k < x + w; k += iw) g.drawImage(im, k, t, iw, h); g.restore(); } }); }
      var font = s.fontWeight + ' ' + s.fontSize + ' ' + s.fontFamily, color = s.color, dir = s.direction;
      Array.from(el.childNodes).forEach(function (n) {
        if (n.nodeType === 1) return walk(n); if (n.nodeType !== 3) return;
        var re = /\S+/g, m, rg = document.createRange();
        while ((m = re.exec(n.data))) (function (word) { // word by word: the browser has already chosen the place of each one
          rg.setStart(n, m.index); rg.setEnd(n, m.index + word.length);
          var rs = Array.from(rg.getClientRects()).filter(function (r) { return r.width > 0; }); if (!rs.length) return;
          var l = Math.min.apply(0, rs.map(function (r) { return r.left; })) - o.left, r1 = Math.max.apply(0, rs.map(function (r) { return r.right; })) - o.left, top = rs[0].top - o.top, hh = rs[0].height;
          ops.push({ y: top, h: hh, d: function (g, t) { g.font = font; g.fillStyle = color; g.direction = dir; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
            var q = g.measureText(word), a = q.fontBoundingBoxAscent, de = q.fontBoundingBoxDescent; g.fillText(word, (l + r1) / 2, t + (a ? (hh - a - de) / 2 + a : hh * .78)); } });
        })(m[0]);
      });
    })(root);
    return ops;
  }
  // Where a page may end: above a part of the report, or above a table line when the part is longer than a page. Never right after a title.
  function breaks(root, total, room) {
    var o = root.getBoundingClientRect().top, at = [];
    var add = function (e) { var p = e.previousElementSibling; if (p && (p.tagName === 'H2' || p.className === 'nt')) return; at.push(e.getBoundingClientRect().top - o); };
    Array.from(root.children).forEach(function (k) {
      add(k); if (/\bkeep\b/.test(k.className) && k.getBoundingClientRect().height <= room) return;
      Array.from(k.querySelectorAll('tr')).forEach(function (r, i) { if (i > 1) at.push(r.getBoundingClientRect().top - o); });
    });
    var cut = [0], y = 0;
    while (total - y > room) { var best = 0; at.forEach(function (a) { if (a > y + 40 && a <= y + room && a > best) best = a; }); y = best || y + room; cut.push(y); }
    cut.push(total + 1); return cut;
  }
  function file(pages) { // the smallest PDF that holds one picture on each page
    var parts = [], len = 0, off = [], put = function (x) { var u = typeof x === 'string' ? Uint8Array.from(x, function (c) { return c.charCodeAt(0) & 255; }) : x; parts.push(u); len += u.length; };
    var obj = function (n, s) { off[n] = len; put(n + ' 0 obj\n' + s); };
    put('%PDF-1.4\n');
    obj(1, '<</Type/Catalog/Pages 2 0 R>>\nendobj\n');
    obj(2, '<</Type/Pages/Count ' + pages.length + '/Kids[' + pages.map(function (p, i) { return (3 + i * 3) + ' 0 R'; }).join(' ') + ']>>\nendobj\n');
    pages.forEach(function (j, i) {
      var n = 3 + i * 3, c = 'q 595 0 0 842 0 0 cm /I Do Q';
      obj(n, '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Resources<</XObject<</I ' + (n + 2) + ' 0 R>>>>/Contents ' + (n + 1) + ' 0 R>>\nendobj\n');
      obj(n + 1, '<</Length ' + c.length + '>>\nstream\n' + c + '\nendstream\nendobj\n');
      obj(n + 2, '<</Type/XObject/Subtype/Image/Width ' + W * SC + '/Height ' + H * SC + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + j.length + '>>\nstream\n'); put(j); put('\nendstream\nendobj\n');
    });
    var at = len, count = 3 + pages.length * 3;
    put('xref\n0 ' + count + '\n0000000000 65535 f \n'); for (var i = 1; i < count; i++) put(('0000000000' + off[i]).slice(-10) + ' 00000 n \n');
    put('trailer\n<</Size ' + count + '/Root 1 0 R>>\nstartxref\n' + at + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }
  function make(root, lang) {
    var css = document.createElement('style'), cls = root.className, old = root.getAttribute('style'), ops, cut;
    css.textContent = printCss(); document.head.appendChild(css); root.className = '';
    root.style.cssText = 'display:block;position:absolute;top:0;left:0;z-index:-1;visibility:hidden;padding:0;margin:0;-webkit-text-size-adjust:100%;text-size-adjust:100%;width:' + (W - 2 * M) + 'px';
    try { ops = read(root); cut = breaks(root, root.getBoundingClientRect().height, H - 2 * M); }
    finally { css.remove(); root.className = cls; if (old === null) root.removeAttribute('style'); else root.setAttribute('style', old); }
    var cv = document.createElement('canvas'), g, pages = [], n = cut.length - 1; cv.width = W * SC; cv.height = H * SC; g = cv.getContext('2d');
    for (var p = 0; p < n; p++) {
      g.setTransform(SC, 0, 0, SC, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.translate(M, M);
      ops.forEach(function (q) { if (q.y >= cut[p] - 1.5 && q.y < cut[p + 1] - 1.5) q.d(g, q.y - cut[p]); });
      if (n > 1) { g.font = '11px PlexArabic,sans-serif'; g.fillStyle = '#7A6A5E'; g.textAlign = 'center'; g.direction = lang === 'en' ? 'ltr' : 'rtl'; g.fillText(lang === 'en' ? 'Page ' + (p + 1) + ' of ' + n : 'صفحة ' + (p + 1) + ' من ' + n, (W - 2 * M) / 2, H - M - 14); }
      var bin = atob(cv.toDataURL('image/jpeg', .9).split(',')[1]), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); pages.push(u);
    }
    cv.width = cv.height = 0; // gives the memory back at once
    var out = file(pages); out.pages = pages; return out;
  }
  // First he READS the report on the whole screen; the share window opens only when he presses «send or print».
  function view(f, title, lang) {
    var en = lang === 'en', old = document.getElementById('mkPdfView'); if (old) old.remove();
    var el = function (tag, css, txt) { var e = document.createElement(tag); e.style.cssText = css; if (txt) e.textContent = txt; return e; };
    var btn = 'min-height:48px;border:0;border-radius:12px;font:700 16px Tajawal,sans-serif;cursor:pointer;padding:0 14px;text-decoration:none;display:flex;align-items:center;justify-content:center;';
    var urls = f.pages.map(function (j) { return URL.createObjectURL(new Blob([j], { type: 'image/jpeg' })); }), pdf = '';
    var d = el('div', 'position:fixed;inset:0;z-index:9999;display:flex;flex-direction:column;background:#5A4A42'); d.id = 'mkPdfView'; d.dir = en ? 'ltr' : 'rtl'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', title);
    var top = el('div', 'flex:none;display:flex;gap:8px;align-items:center;background:#372A25;color:#FBF3D7;padding:calc(8px + env(safe-area-inset-top)) 12px 8px');
    var name = el('div', 'flex:1;min-width:0;font:700 15px/1.4 Tajawal,sans-serif', title);
    var zoom = el('button', btn + 'background:#5A4A42;color:#fff;flex:none', en ? '🔍 Larger' : '🔍 تكبير'), x = el('button', btn + 'background:#5A4A42;color:#fff;flex:none', en ? '✕ Close' : '✕ إغلاق');
    var mid = el('div', 'flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:10px'), sheet = el('div', 'width:100%');
    urls.forEach(function (u, i) { var im = el('img', 'display:block;width:100%;height:auto;aspect-ratio:' + W + '/' + H + ';margin:0 0 10px;background:#fff'); im.src = u; im.alt = (en ? 'Page ' : 'صفحة ') + (i + 1); sheet.appendChild(im); });
    var low = el('div', 'flex:none;background:#372A25;padding:10px 12px calc(10px + env(safe-area-inset-bottom))');
    var can = navigator.canShare && navigator.canShare({ files: [f] }), go = el(can ? 'button' : 'a', btn + 'width:100%;box-sizing:border-box;background:#EBBA4E;color:#372A25', en ? '📤 Send or print' : '📤 إرسال أو طباعة');
    if (can) go.onclick = function () { navigator.share({ files: [f] }).catch(function () {}); }; // closed without sending: the report stays open
    else { pdf = go.href = URL.createObjectURL(f); go.target = '_blank'; }
    var big = false, was = document.documentElement.style.overflow;
    zoom.onclick = function () {
      var at = mid.scrollTop / mid.scrollHeight; big = !big; sheet.style.width = big ? '230%' : '100%';
      zoom.textContent = big ? (en ? '🔍 Smaller' : '🔍 تصغير') : (en ? '🔍 Larger' : '🔍 تكبير'); mid.scrollTop = at * mid.scrollHeight; mid.scrollLeft = 0; // the start of the line: right in Arabic, left in English
    };
    var key = function (e) { if (e.key === 'Escape') shut(); };
    var shut = function () { d.remove(); document.documentElement.style.overflow = was; document.removeEventListener('keydown', key); setTimeout(function () { urls.concat(pdf || []).forEach(function (u) { URL.revokeObjectURL(u); }); }, 60000); };
    x.onclick = shut; document.addEventListener('keydown', key);
    top.append(name, zoom, x); mid.appendChild(sheet); low.appendChild(go); d.append(top, mid, low); document.documentElement.style.overflow = 'hidden'; document.body.appendChild(d); x.focus({ preventScroll: true });
  }
  async function share(root, title, lang) {
    if (busy) return; busy = true;
    try {
      var fonts = document.fonts ? Promise.all(['400', '700'].map(function (w) { return document.fonts.load(w + ' 12px PlexArabic', 'اب 12'); })).catch(function () {}) : 0;
      await Promise.race([Promise.all(IMGS.map(load).concat(fonts)), new Promise(function (z) { setTimeout(z, 2500); })]);
      var name = String(title).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + ' ' + new Date(Date.now() + 4 * 3600000).toISOString().slice(0, 10) + '.pdf';
      var made = make(root, lang), f = new File([made], name, { type: 'application/pdf' }); f.pages = made.pages; view(f, String(title), lang);
    } catch (e) { window.print(); } // whatever happens, the report can still be printed the old way
    finally { busy = false; }
  }
  window.mkPdf = { wanted: wanted, share: share, make: make };
  if (wanted()) IMGS.forEach(load); // ready before the press
})();
