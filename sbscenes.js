/* Scoreboard scenes (shared by scoreboard.html and the head's preview in activities.html).
   Input is the public feed: activities.totals[cat] = { name, max, w, rows:[{team,label,score,max,done,pts,acts,avg}] } and activities.latest[].
   Everything is drawn on a fixed 1600x900 stage; the page scales it. No personal data is ever used. */
(function () {
  const CSS = `
.sb{--bg:#2b201c;--ink:#FBF3D7;--mute:rgba(251,243,215,.62);--line:rgba(251,243,215,.12);--gold:#EBBA4E;--heat:235,186,78;--t0:#338ced;--t1:#e76624;--t2:#00a888;--t3:#d28e05;--t4:#e24d8b;--t5:#9887ef;--t6:#0aac23;--t7:#eb6263}
.sb.light{--bg:#FBF3D7;--ink:#372A25;--mute:rgba(55,42,37,.66);--line:rgba(55,42,37,.14);--gold:#a8740f;--heat:168,116,15;--t0:#257de0;--t1:#f47230;--t2:#00b894;--t3:#f2a600;--t4:#ee7fac;--t5:#6a4ce2;--t6:#008a17;--t7:#ec4647}
.sb{width:1600px;height:900px;background:var(--bg);color:var(--ink);position:relative;overflow:hidden;font-family:Tajawal,system-ui,sans-serif;font-variant-numeric:tabular-nums;direction:rtl}
.sb *{box-sizing:border-box;margin:0;padding:0}
.sb.bare{height:740px;background:transparent}.sb.bare .sc{inset:6px 40px}.sbwrap{position:absolute;inset:0;overflow:hidden}.sbwrap .sb{position:absolute;left:50%;top:50%;margin:-370px 0 0 -800px;transform-origin:center center}
.sb .hd{position:absolute;inset:40px 64px auto;display:flex;align-items:center;gap:22px;height:70px}.sb .hd img{height:64px}
.sb .hd .t{font:400 40px Lalezar,Tajawal}.sb .hd .s{font-size:19px;color:var(--mute);font-weight:700}.sb .hd .sp{margin-inline-start:auto;display:flex;gap:10px}
.sb .chip{padding:8px 20px;border:1px solid var(--line);border-radius:99px;font-weight:800;font-size:20px;color:var(--mute)}.sb .chip.on{background:var(--gold);color:var(--bg);border-color:var(--gold)}
.sb .sc{position:absolute;inset:140px 64px 70px;opacity:0;pointer-events:none;transition:opacity .6s}.sb .sc.on{opacity:1}
.sb .ttl{font:400 34px Lalezar,Tajawal;margin-bottom:6px}.sb .sub{color:var(--mute);font-size:19px;font-weight:700;margin-bottom:22px}
.sb .foot{position:absolute;inset:auto 0 0;height:46px;border-top:1px solid var(--line);display:flex;align-items:center;gap:16px;padding:0 64px;color:var(--mute);font-weight:700;font-size:18px}
.sb .dots{margin-inline-start:auto;display:flex;gap:8px}.sb .dots i{width:28px;height:4px;border-radius:2px;background:var(--line)}.sb .dots i.on{background:var(--gold)}
.sb .r{display:grid;grid-template-columns:54px 56px 190px 1fr 150px 290px;align-items:center;gap:20px;height:92px;border-bottom:1px solid var(--line);position:absolute;inset-inline:0;transition:top 1.1s cubic-bezier(.2,.8,.2,1)}
.sb .n{font:400 40px Lalezar;color:var(--mute);text-align:center}.sb .r.l .n{color:var(--gold)}
.sb .tile{width:56px;height:56px;border-radius:10px;display:grid;place-items:center;font:400 30px Lalezar;color:#fff}.sb .tile.y{color:#2b201c}
.sb .nm{font-weight:800;font-size:27px}.sb .nm .stars-row{display:block;margin-top:2px;min-height:24px}.sb .nm small{display:block;color:var(--mute);font-size:16px;font-weight:700}
.sb .stars{display:inline-flex;gap:3px;vertical-align:middle}.sb .stars svg{filter:drop-shadow(0 1px 2px rgba(0,0,0,.25));animation:sbstar .6s ease-out both}.sb .stars svg:nth-child(2){animation-delay:.12s}.sb .stars svg:nth-child(3){animation-delay:.24s}.sb .stars svg:nth-child(n+4){animation-delay:.36s}@keyframes sbstar{from{opacity:0;transform:scale(.2) rotate(-60deg)}}
.sb .trk{height:12px;background:color-mix(in srgb,var(--ink) 11%,transparent);border-radius:6px;position:relative}.sb .trk i{position:absolute;inset:0 0 0 auto;display:block;border-radius:6px;width:0;transition:width 1.4s cubic-bezier(.2,.8,.2,1)}
.sb .pt{font:400 54px Lalezar;text-align:left;direction:ltr;line-height:1}.sb .r.l .pt{color:var(--gold)}
.sb .gp{white-space:nowrap;font-weight:800;font-size:19px;color:var(--mute);display:flex;gap:10px;align-items:center}
.sb .d{font-size:16px;font-weight:800;padding:2px 9px;border-radius:99px}.sb .d.up{background:rgba(0,168,136,.2);color:#1fa388}.sb .d.dn{background:rgba(231,102,36,.2);color:#d9642a}
.sb svg{display:block;width:100%;direction:ltr}.sb svg text{fill:var(--mute);font:700 17px Tajawal}
.sb .ln{fill:none;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:2400;stroke-dashoffset:2400}.sb .on .ln{animation:sbdr 2.2s cubic-bezier(.3,.7,.2,1) forwards}
@keyframes sbdr{to{stroke-dashoffset:0}}
.sb .sbres{display:grid;grid-template-columns:1fr 440px;gap:48px}
.sb .rb{display:grid;grid-template-columns:44px 56px 1fr 140px;gap:18px;align-items:center;height:84px;border-bottom:1px solid var(--line)}
.sb .rb .n{font-size:36px}.sb .rb:first-child .n{color:var(--gold)}.sb .plus{font:400 40px Lalezar;color:var(--gold);direction:ltr;text-align:left}
.sb .sbcard{border:1px solid var(--line);border-radius:18px;padding:28px;background:color-mix(in srgb,var(--ink) 4%,transparent)}.sb .big{font:400 110px Lalezar;line-height:1;direction:ltr;text-align:right}
.sb .hm{display:grid;gap:6px;align-items:stretch}.sb .hm .h{color:var(--mute);font-weight:800;font-size:18px;text-align:center;padding:6px 0}
.sb .hm .c{height:74px;border-radius:10px;display:grid;place-items:center;font:400 32px Lalezar;opacity:0;animation:sbfi .5s forwards}@keyframes sbfi{to{opacity:1}}
.sb .hm .sbtm{display:flex;align-items:center;gap:14px;font-weight:800;font-size:24px}.sb .hm .sbtm .tile{width:44px;height:44px;font-size:24px;border-radius:9px}
.sb .hm .sbtot{display:grid;place-items:center;font:400 38px Lalezar;color:var(--gold)}
.sb .empty{display:grid;place-items:center;height:100%;font-size:32px;color:var(--mute)}
@media (prefers-reduced-motion:reduce){.sb *{animation-duration:.01s!important;transition-duration:.01s!important}}`;
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const colIdx = (t, i) => { const k = 'ABCDEFGH'.indexOf(String(t).toUpperCase()); return k >= 0 ? k : i % 8; };
  const COL = (t, i) => 'var(--t' + colIdx(t, i) + ')';
  // With cap colours the team wears them; the chart lines lift a very dark colour so it stays visible.
  const lum = h => { const n = parseInt(h.slice(1), 16); return (n >> 16) * .299 + (n >> 8 & 255) * .587 + (n & 255) * .114; };
  const TC = (r, i) => (r.cap ? r.cap[1] : COL(r.team, i));
  const LC = (r, i) => (r.cap && lum(r.cap[1]) < 45 ? '#7d7d86' : TC(r, i));
  const dk = (r, i) => (r.cap ? lum(r.cap[1]) > 150 : colIdx(r.team, i) === 3);
  const tile = (r, i) => `<div class="tile${dk(r, i) ? ' y' : ''}" style="background:${TC(r, i)}">${esc(r.team)}</div>`;
  const cum = (r, w) => (r.pts || []).map((_, i) => Math.round(r.pts.slice(0, i + 1).reduce((a, b) => a + b, 0) / (i + 1) * w));
  // A star for every published activity the team won (the top place points; teams sharing first place both get it).
  const STAR = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 2.5l2.9 6.2 6.6.8-4.9 4.6 1.3 6.6L12 17.4 6.1 20.7l1.3-6.6L2.5 9.5l6.6-.8z" fill="var(--gold)"/></svg>';
  function wins(r, rows) { let n = 0; (r.pts || []).forEach((v, i) => { const m = Math.max(...rows.map(x => (x.pts || [])[i] === undefined ? -1 : x.pts[i])); if (m > 0 && v === m) n++; }); return n; }
  const stars = (r, rows) => { const n = wins(r, rows); return n ? `<span class="stars" title="${n}">${STAR.repeat(Math.min(n, 9))}</span>` : ''; };
  const prev = {}; // last drawn order per category: the race slides from it to the new order
  function ranksAt(rows, w, i) { return rows.map(r => ({ l: r.label, v: cum(r, w)[i] === undefined ? -1 : cum(r, w)[i] })).sort((a, b) => b.v - a.v || (a.l < b.l ? -1 : 1)).map(x => x.l); }

  function race(T, key) {
    const rows = T.rows.slice(0, 8), rh = Math.min(94, Math.floor(540 / Math.max(1, rows.length))), w = T.w || 1, mx = Math.max(1, T.max, ...rows.map(r => r.score)), top = rows.length ? rows[0].score : 0, n = Math.max(0, ...rows.map(r => (r.pts || []).length));
    const before = n >= 2 ? ranksAt(rows, w, n - 2) : null, old = prev[key] || {};
    prev[key] = {}; rows.forEach((r, i) => { prev[key][r.label] = { i, s: r.score }; });
    return `<div class="ttl">الترتيب العام</div><div class="sub">${rows.some(r => r.bonus) ? 'مع النقاط الإضافية' : 'النقاط من ' + mx} ${n ? ` · بعد ${n} ${n === 1 ? 'نشاط' : 'أنشطة'} منشورة` : ''}</div><div style="position:relative;height:560px">` + rows.map((r, i) => {
      const was = before ? before.indexOf(r.label) : -1, dl = was < 0 ? 0 : was - i, o = old[r.label];
      return `<div class="r ${i ? '' : 'l'}" data-top="${i * rh}" style="height:${rh - 2}px;top:${o ? o.i * rh : i * rh}px"><div class="n">${i + 1}</div>${tile(r, i)}<div class="nm">${r.cap ? esc(r.cap[2]) : 'الفريق ' + esc(r.label)}<small>${n ? r.done + (r.done === 1 ? ' نشاط' : ' أنشطة') : ''}${r.bonus ? (n ? ' · ' : '') + 'إضافية <span style="direction:ltr;unicode-bidi:isolate">' + (r.bonus > 0 ? '+' : '') + r.bonus + '</span>' : ''}</small><span class="stars-row">${stars(r, rows)}</span></div><div class="trk"><i data-w="${Math.max(0, r.score) / mx * 100}" style="background:${TC(r, i)}"></i></div><div class="pt" data-n="${r.score}" data-f="${o ? o.s : 0}">0</div><div class="gp">${i ? `<span style="direction:ltr;unicode-bidi:isolate">${top - r.score}</span> نقطة خلف المتصدر` : 'المتصدر'}${dl > 0 ? `<span class="d up">▲ ${dl}</span>` : dl < 0 ? `<span class="d dn">▼ ${-dl}</span>` : ''}</div></div>`; }).join('') + '</div>';
  }
  function line(T) {
    const rows = T.rows.slice(0, 8), w = T.w || 1, n = Math.max(...rows.map(r => (r.pts || []).length)), acts = (rows.slice().sort((a, b) => (b.acts || []).length - (a.acts || []).length)[0] || {}).acts || [];
    const W = 1470, H = 470, x = i => W - 300 - i * (W - 560) / Math.max(1, n - 1), all = rows.flatMap(r => cum(r, w)), lo = Math.floor(Math.min(...all) / 100) * 100, hi = Math.max(lo + 100, Math.ceil(Math.max(...all) / 100) * 100), y = v => H - 30 - ((v - lo) / (hi - lo)) * (H - 60);
    let g = ''; for (let v = lo; v <= hi; v += 100) g += `<line x1="40" x2="${W - 250}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${W - 230}" y="${y(v) + 5}">${v}</text>`;
    acts.forEach((a, i) => g += `<text x="${x(i)}" y="${H + 10}" text-anchor="middle">${esc(a)}</text>`);
    const ends = rows.map((r, i) => ({ r, i, v: cum(r, w).slice(-1)[0] })).sort((p, q) => q.v - p.v); let ly = -1e9; ends.forEach(e => { e.y = Math.max(y(e.v), ly + 26); ly = e.y; });
    let L = ''; rows.forEach((r, k) => { const c = cum(r, w), e = ends.find(z => z.r === r), lead = rows[0] === r, last = c.length - 1;
      L += `<path class="ln" style="stroke:${LC(r, k)};${lead ? 'stroke-width:4.5' : 'opacity:.85'}" d="${c.map((v, i) => (i ? 'L' : 'M') + x(i) + ',' + y(v)).join(' ')}"/>` + c.map((v, i) => `<circle cx="${x(i)}" cy="${y(v)}" r="${i === last ? 7 : 4.5}" fill="${LC(r, k)}" stroke="var(--bg)" stroke-width="2"/>`).join('') +
        `<line x1="${x(last) - 12}" x2="${x(last) - 34}" y1="${y(c[last])}" y2="${e.y}" stroke="${LC(r, k)}" stroke-width="1.5" opacity=".6"/><text x="${x(last) - 42}" y="${e.y + 6}" text-anchor="end" style="fill:var(--ink);font-size:21px;font-weight:800">${esc(r.cap ? r.cap[2] : r.label)} · ${c[last]}</text>`; });
    return `<div class="ttl">مسار النقاط</div><div class="sub">المتوسط التراكمي بعد كل نشاط منشور — الأقدم إلى اليمين</div><svg viewBox="0 0 ${W} ${H + 30}" height="${H + 30}">${g}${L}</svg>`;
  }
  function bump(T) {
    const rows = T.rows.slice(0, 8), w = T.w || 1, n = Math.max(...rows.map(r => (r.pts || []).length)), acts = (rows.slice().sort((a, b) => (b.acts || []).length - (a.acts || []).length)[0] || {}).acts || [], m = rows.length;
    const W = 1470, H = 470, x = i => W - 300 - i * (W - 560) / Math.max(1, n - 1), y = k => 40 + k * (H - 90) / Math.max(1, m - 1);
    const ord = acts.map((_, i) => ranksAt(rows, w, i)); let g = '';
    for (let k = 0; k < m; k++) g += `<line x1="40" x2="${W - 250}" y1="${y(k)}" y2="${y(k)}" stroke="var(--line)"/><text x="${W - 230}" y="${y(k) + 6}">المركز ${k + 1}</text>`;
    acts.forEach((a, i) => g += `<text x="${x(i)}" y="${H + 10}" text-anchor="middle">${esc(a)}</text>`);
    let L = ''; rows.forEach((r, k) => { const pts = acts.map((_, i) => [x(i), y(ord[i].indexOf(r.label))]).filter(q => isFinite(q[1])); if (!pts.length) return; let d = 'M' + pts[0].join(',');
      for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], mid = (a[0] + b[0]) / 2; d += ` C${mid},${a[1]} ${mid},${b[1]} ${b[0]},${b[1]}`; }
      L += `<path class="ln" style="stroke:${LC(r, k)};stroke-width:7;opacity:.95" d="${d}"/>` + pts.map(q => `<circle cx="${q[0]}" cy="${q[1]}" r="16" fill="${LC(r, k)}" stroke="var(--bg)" stroke-width="3"/><text x="${q[0]}" y="${q[1] + 7}" text-anchor="middle" style="fill:${dk(r, k) ? '#2b201c' : '#fff'};font-weight:800;font-size:19px">${esc(String(r.team).slice(0, 2))}</text>`).join(''); });
    return `<div class="ttl">تغيّر المراكز</div><div class="sub">مركز كل فريق بعد كل نشاط — الأقدم إلى اليمين</div><svg viewBox="0 0 ${W} ${H + 30}" height="${H + 30}">${g}${L}</svg>`;
  }
  function last(T, G) {
    const rows = (G.rows || []).slice(0, 8), mx = Math.max(1, ...rows.map(r => r.points || 0)), lead = T && T.rows[0], gap = T && T.rows.length > 1 ? T.rows[0].score - T.rows[1].score : 0;
    return `<div class="sbres"><div><div class="ttl">نتيجة جديدة · ${esc(G.activity)}</div><div class="sub">${esc(G.cat)}${G.grp ? ' · المجموعة ' + esc(G.grp) : ''}</div>` + rows.map((r, i) => `<div class="rb"><div class="n">${r.place || i + 1}</div>${tile(r, i)}<div class="trk"><i data-w="${Math.max(0, r.points || 0) / mx * 100}" style="background:${TC(r, i)}"></i></div><div class="plus" style="direction:ltr">${(r.points || 0) < 0 ? '' : '+'}${r.points || 0}</div></div>`).join('') + `</div><div>` +
      (lead ? `<div class="sbcard"><div class="sub" style="margin:0">المتصدّر بعد هذه النتيجة</div><div class="big" style="color:var(--gold)" data-n="${lead.score}" data-f="0">0</div><div class="nm" style="font-size:30px;margin-top:6px">${lead.cap ? esc(lead.cap[2]) : 'الفريق ' + esc(lead.label)}</div></div><div class="sbcard" style="margin-top:20px"><div class="sub" style="margin:0 0 10px">الفارق بين الأول والثاني</div><div class="big" style="font-size:80px">${gap}</div></div>` : '') + `</div></div>`;
  }
  function heat(T) {
    const rows = T.rows.slice(0, 8), acts = (rows.slice().sort((a, b) => (b.acts || []).length - (a.acts || []).length)[0] || {}).acts || [], cols = acts.length;
    const all = rows.flatMap(r => r.pts || []), lo = Math.min(...all), hi = Math.max(lo + 1, ...all), cell = v => `background:rgba(var(--heat),${(.14 + (v - lo) / (hi - lo) * .78).toFixed(2)});color:${(v - lo) / (hi - lo) > .6 ? '#2b201c' : 'var(--ink)'}`;
    let h = `<div class="h"></div>` + acts.map(a => `<div class="h">${esc(a)}</div>`).join('') + (rows.some(r => r.bonus) ? `<div class="h">إضافية</div>` : '') + `<div class="h">المجموع</div>`;
    rows.forEach((r, k) => { h += `<div class="sbtm">${tile(r, k)}${r.cap ? esc(r.cap[2]) : 'الفريق ' + esc(r.label)}</div>` + acts.map((_, i) => r.pts && r.pts[i] !== undefined ? `<div class="c" style="${cell(r.pts[i])};animation-delay:${(i * .1 + k * .1).toFixed(2)}s">${r.pts[i]}</div>` : `<div class="c" style="color:var(--mute);animation-delay:${(i * .1 + k * .1).toFixed(2)}s">—</div>`).join('') + (rows.some(x => x.bonus) ? `<div class="c" style="direction:ltr">${r.bonus || 0}</div>` : '') + `<div class="sbtot">${r.score}</div>`; });
    return `<div class="ttl">خريطة النقاط</div><div class="sub">نقاط كل فريق في كل نشاط — الأغمق ذهبياً هو الأعلى</div><div class="hm" style="grid-template-columns:200px repeat(${cols + (rows.some(r => r.bonus) ? 1 : 0)},1fr) 130px">${h}</div>`;
  }

  // The list of scenes for one category (only the ones the data can support).
  function scenes(feed, catKey) {
    const A = feed && feed.activities, T = A && A.totals && A.totals[catKey]; if (!T || !T.rows || !T.rows.length) return [];
    const n = Math.max(0, ...T.rows.map(r => (r.pts || []).length)), out = [{ key: 'race', html: () => race(T, catKey) }];
    const G = (A.latest || []).filter(g => g.cat === T.name)[0];
    if (G) out.push({ key: 'last', html: () => last(T, G), fresh: G.at });
    if (n >= 2) { out.push({ key: 'line', html: () => line(T) }); out.push({ key: 'bump', html: () => bump(T) }); }
    if (n >= 1) out.push({ key: 'heat', html: () => heat(T) });
    return out;
  }
  function frame(inner, o) { // o: {theme, title, sub, cats:[names], cur, dots:[n,i], note}
    return `<div class="sb${o.theme === 'light' ? ' light' : ''}"><div class="hd"><img src="brand/symbol.png" alt=""><div><div class="t">لوحة نقاط الفرق</div><div class="s">${esc(o.sub || 'مخيم نشاط التدريس ١٣')}</div></div><div class="sp">${(o.cats || []).map((c, i) => `<span class="chip${i === o.cur ? ' on' : ''}">${esc(c)}</span>`).join('')}</div></div><div class="sc on" id="sbScene">${inner}</div><div class="foot"><span>${esc(o.note || '')}</span><div class="dots">${Array.from({ length: (o.dots || [0])[0] }, (_, i) => `<i class="${i === o.dots[1] ? 'on' : ''}"></i>`).join('')}</div></div></div>`;
  }
  // The scene on its own, without our header and footer: this is how it sits inside the camp display (dark or light, following the display).
  function bare(inner, tone) { return `<div class="sbwrap"><div class="sb bare${tone === 'light' ? ' light' : ''}"><div class="sc on">${inner}</div></div></div>`; }
  function fit(root) { root.querySelectorAll('.sbwrap').forEach(w => { const b = w.firstElementChild, k = Math.min(w.clientWidth / 1600, w.clientHeight / 740); b.style.transform = 'scale(' + k + ')'; }); }
  function count(el) { const to = +el.dataset.n, from = +el.dataset.f || 0, t0 = performance.now(); (function f(t) { const k = Math.min(1, (t - t0) / 1500), e = 1 - Math.pow(1 - k, 3); el.textContent = Math.round(from + (to - from) * e); if (k < 1) requestAnimationFrame(f); })(t0); }
  // Start the motion of a freshly drawn scene (bars grow, numbers count, rows slide, lines draw).
  function play(root) {
    root.querySelectorAll('[data-w]').forEach(e => { e.style.width = '0'; setTimeout(() => { e.style.width = e.dataset.w + '%'; }, 60); });
    root.querySelectorAll('[data-n]').forEach(count);
    root.querySelectorAll('.r[data-top]').forEach(e => { requestAnimationFrame(() => requestAnimationFrame(() => { e.style.top = e.dataset.top + 'px'; })); });
    root.querySelectorAll('.ln').forEach(e => { e.style.animation = 'none'; void e.getBoundingClientRect(); e.style.animation = ''; });
  }
  function injectCss() { if (document.getElementById('sbcss')) return; const s = document.createElement('style'); s.id = 'sbcss'; s.textContent = CSS; document.head.appendChild(s); }
  injectCss();
  function one(kind, T, G, key) { return kind === 'last' ? last(T, G) : race(T, key || 'pv'); } // a single scene (used by the head's preview)
  window.SB = { scenes, frame, bare, fit, play, one, esc };
})();
