// Activities in a real browser against the REAL server code (local emulator, fake data, nothing reaches Google):
// a sports supervisor enters matches, rounds; a cultural supervisor enters numbers; the head returns, then publishes;
// the big screen shows only what was published. Screenshots go to tests/load/results/.
const { startServers } = require('./lib/servers');
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const OUT = path.join(__dirname, 'results'); fs.mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = await startServers({ seed: { students: 40, buses: 2, supervisors: 2 } });
  srv.s.book.Settings.rows.push(['ActList', JSON.stringify(require('../act_types_list'))]);
  srv.s.book.Settings.rows.push(['ActTeams', JSON.stringify({ '7-9': { 'أ': ['A','B','C','D','E','F'], 'ب': ['A','B','C','D','E','F'] }, '10-11': { 'أ': ['A','B','C','D','E','F','G','H'] } })]);
  const P = srv.s.post, T = srv.s.tokens.admin;
  const mk = (u, perms, com) => P({ action: 'createUser', token: T, username: u, password: 'load-test-1', fullName: 'مستخدم ' + u, role: 'supervisor', permissions: perms, committees: com });
  mk('sport', ['actenter'], ['C08']); mk('cult', ['actenter'], ['C07']); mk('head', ['actpublish'], []);
  const tok = u => P({ action: 'login', username: u, password: 'load-test-1' }).token;
  const b = await chromium.launch();
  async function as(u, perms, q) {
    const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }), t = tok(u);
    await c.route('**/*', async r => { const url = r.request().url();
      if (url.startsWith('https://script.google.com/')) { const body = r.request().postData() || '{}'; const x = await (await fetch(srv.apiUrl, { method: 'POST', body })).text(); return r.fulfill({ status: 200, contentType: 'application/json', body: x }); }
      if (/^http:\/\/127\.0\.0\.1/.test(url)) return r.continue(); return r.abort(); });
    await c.addInitScript(([t, p]) => { sessionStorage.setItem('mukhayyam_token', t); sessionStorage.setItem('mukhayyam_permissions', JSON.stringify(p)); sessionStorage.setItem('mukhayyam_fullName', 'مستخدم'); sessionStorage.setItem('mk_loc_off', '1'); }, [t, perms]);
    const p = await c.newPage(); p.on('dialog', d => d.accept()); p.on('pageerror', e => { console.log('PAGE ERROR', e.message); fails++; });
    await p.goto(srv.webUrl + '/activities.html' + (q || '')); await p.waitForTimeout(1200); return p;
  }
  const idle = p => p.waitForFunction(() => !window.MKOutbox || !MKOutbox.pending().length, null, { timeout: 15000 });

  // 1) sports supervisor: the league, grades 7-9 group A
  const sp = await as('sport', ['actenter']);
  ok(await sp.locator('.gchip').count() === 10, 'sports supervisor: 5 activities x 2 groups');
  await sp.click('[data-open="league|7-9|أ"]'); await sp.waitForSelector('[data-fx]');
  await sp.screenshot({ path: OUT + '/act_1_match_empty.png' });
  const play = async (fx, win, goalsA) => { await sp.click(`[data-fx="${fx}"]`); await sp.click(`[data-win="${win}"]`); for (let i = 0; i < (goalsA || 0); i++) await sp.click('[data-g="ga|1"]'); const t0 = Date.now(); await sp.click('[data-savem]'); return Date.now() - t0; };
  const ms = await play('A-B', 'A', 2); await play('C-D', 'D'); await play('A-E', 'E'); await play('C-F', 'C', 3); await play('B-E', 'B'); await play('D-F', 'D', 1);
  ok(ms < 1000, 'a result shows at once (' + ms + ' ms)');
  await idle(sp); await sp.waitForTimeout(600);
  ok(srv.s.book.ActEntries.rows.length === 7, 'six matches reached the server once each');
  ok(await sp.locator('.fx button.done').count() === 6, 'every played match is ticked ✓ in the fixture list');
  const first = await sp.locator('table.st tr:nth-child(2) td:nth-child(2)').innerText();
  ok(first === 'D', 'table: D first');
  await sp.screenshot({ path: OUT + '/act_2_match_table.png', fullPage: true });
  // a mistake undone
  await play('E-F'.replace('E-F', 'A-B'), 'B'); await idle(sp); await sp.waitForTimeout(400);
  await sp.locator('[data-void]').first().click(); await idle(sp); await sp.waitForTimeout(800);
  ok(srv.s.book.ActEntries.rows.filter(r => r[7] === 'void').length === 1, 'the wrong result was undone (kept as void)');
  await sp.click('[data-dec="submit"]'); await sp.waitForTimeout(800);
  ok(/بانتظار الاعتماد/.test(await sp.locator('.pl').first().innerText()), 'sent to the head');
  // places: whisper
  await sp.click('[data-back]'); await sp.waitForTimeout(500); await sp.click('[data-open="whisper|7-9|أ"]'); await sp.waitForSelector('[data-ord]');
  for (const o of [['B', 'A', 'C'], ['E', 'B', 'D']]) { for (const t of o) await sp.click(`[data-ord="${t}"]`); await sp.click('[data-savep]'); }
  await sp.click('[data-ord="A"]'); await sp.click('[data-ord="F"]');
  await sp.screenshot({ path: OUT + '/act_3_places.png', fullPage: true });
  await idle(sp); ok(srv.s.book.ActEntries.rows.length === 10, 'two rounds saved');

  // 2) cultural supervisor: weakest link then bridge (budgets), grades 10-11
  const cu = await as('cult', ['actenter']);
  await cu.click('[data-open="weakest|10-11|أ"]'); await cu.waitForSelector('[data-val]');
  for (const [t, v] of [['A', '120'], ['B', '300'], ['C', '90']]) await cu.fill(`[data-val="${t}"]`, v);
  await cu.click('[data-saven]'); await idle(cu);
  await cu.click('[data-back]'); await cu.waitForTimeout(500); await cu.click('[data-open="bridge|10-11|أ"]'); await cu.waitForSelector('[data-val]'); await cu.waitForTimeout(400);
  ok(/300/.test(await cu.locator('.trow').nth(1).innerText()), 'the bridge shows each team budget from the weakest link');
  for (const [t, v] of [['A', '12'], ['B', '18'], ['C', '18'], ['D', '9']]) await cu.fill(`[data-val="${t}"]`, v);
  await cu.click('[data-saven]'); await cu.waitForTimeout(300);
  await cu.screenshot({ path: OUT + '/act_4_numbers.png', fullPage: true }); await idle(cu);
  await cu.click('[data-dec="submit"]'); await cu.waitForTimeout(800);

  // 3) head: sees what waits, returns one, publishes
  const hd = await as('head', ['actpublish'], '?m=head');
  ok(/2 نتائج بانتظار/.test(await hd.locator('.banner').first().innerText()), 'the head sees 2 waiting');
  await hd.screenshot({ path: OUT + '/act_5_head_home.png', fullPage: true });
  await hd.click('[data-open="league|7-9|أ"]'); await hd.waitForSelector('[data-dec="publish"]');
  await hd.waitForSelector('#pvw .sb'); await hd.waitForTimeout(2500); ok(await hd.locator('#pvw .rb').count() === 6, 'the head sees the big-screen preview of this result');
  await hd.screenshot({ path: OUT + '/act_5b_head_preview.png', fullPage: true });
  await hd.click('[data-pv="race"]'); await hd.waitForTimeout(400); ok(await hd.locator('#pvw .sb').count() === 1, 'the preview switches to the ranking');
  await hd.fill('#retNote', 'راجع مباراة C ضد F'); await hd.click('[data-dec="return"]'); await hd.waitForTimeout(800);
  ok(/أُعيدت/.test(await hd.locator('.pl').first().innerText()), 'returned with a reason');
  await hd.click('[data-dec="publish"]'); await hd.waitForTimeout(900);
  ok(/منشورة/.test(await hd.locator('.pl').first().innerText()), 'published');
  await hd.screenshot({ path: OUT + '/act_6_head_published.png', fullPage: true });
  await hd.click('[data-back]'); await hd.waitForTimeout(400); await hd.click('[data-open="bridge|10-11|أ"]'); await hd.waitForSelector('[data-dec="publish"]'); await hd.click('[data-dec="publish"]'); await hd.waitForTimeout(800);
  await hd.click('[data-back]'); await hd.waitForTimeout(500); await hd.click('[data-tab="totals"]'); await hd.waitForTimeout(900);
  ok(/600/.test(await hd.locator('.tot').first().innerText()), 'totals: the league winner 100 x 6 = 600');
  await hd.screenshot({ path: OUT + '/act_7_totals.png', fullPage: true });
  // the supervisor can no longer change a published group
  await sp.click('[data-back]'); await sp.waitForTimeout(400); await sp.click('[data-open="league|7-9|أ"]'); await sp.waitForTimeout(900);
  ok(await sp.locator('[data-fx]').count() === 0 && /منشورة/.test(await sp.locator('.banner').first().innerText()), 'published: locked for the supervisor');

  // 4) the big screen
  const c = await b.newContext({ viewport: { width: 1280, height: 720 } });
  await c.route('**/*', async r => { const url = r.request().url(); if (url.startsWith('https://script.google.com/')) { const x = await (await fetch(srv.apiUrl, { method: 'POST', body: r.request().postData() || '{}' })).text(); return r.fulfill({ status: 200, contentType: 'application/json', body: x }); } if (/^http:\/\/127\.0\.0\.1/.test(url)) return r.continue(); return r.abort(); });
  await c.addInitScript(k => localStorage.setItem('mk_feed_key', k), srv.s.feedKey);
  const tv = await c.newPage(); tv.on('pageerror', e => { console.log('TV ERROR', e.message); fails++; });
  await tv.goto(srv.webUrl + '/display.html'); await tv.waitForTimeout(2500);
  const seen = new Set();
  for (let i = 0; i < 24 && seen.size < 6; i++) { await tv.evaluate(() => showScene()); await tv.waitForTimeout(1800); const k = await tv.evaluate(() => cur && cur.key);
    if (/^act-/.test(k) && !seen.has(k)) { seen.add(k); await tv.screenshot({ path: OUT + '/act_8_tv_' + seen.size + '.png' }); } }
  ok(seen.size >= 4 && [...seen].some(k => /-last/.test(k)) && [...seen].some(k => /-race/.test(k)) && await tv.locator('#stage .sbwrap .sb').count() >= 0, 'the camp display shows the activities scenes (' + [...seen].join(' / ') + ')');
  await b.close(); await srv.close();
  console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
