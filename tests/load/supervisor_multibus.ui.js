// A supervisor of TWO buses ("1,2") on the real supervisor screen (emulator, fake data): he picks one of his buses, sees only its students,
// can switch to the other, and never sees a third bus.
const { startServers } = require('./lib/servers');
const { chromium } = require('playwright');
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = await startServers({ seed: { students: 60, buses: 3, supervisors: 3 } });
  const call = async o => (await fetch(srv.apiUrl, { method: 'POST', body: JSON.stringify(o) })).json();
  const c0 = await call({ action: 'createUser', token: srv.s.tokens.admin, username: 'twobus', password: 'Tb-123456', fullName: 'Two Buses', role: 'supervisor', assignedBus: '1,2', permissions: ['checkin'] });
  ok(c0.success, 'account with buses 1 and 2 created ' + (c0.error || ''));
  const L = await call({ action: 'login', username: 'twobus', password: 'Tb-123456', deviceId: 'ui' });
  ok(L.success && L.assignedBus === '1,2', 'login carries both buses');
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 900 } });
  await c.route('**/*', async r => { const url = r.request().url(); if (url.startsWith('https://script.google.com/')) { const x = await (await fetch(srv.apiUrl, { method: 'POST', body: r.request().postData() })).text(); return r.fulfill({ status: 200, contentType: 'application/json', body: x }); } return r.continue(); });
  await c.addInitScript(d => { sessionStorage.setItem('mukhayyam_token', d.token); sessionStorage.setItem('mukhayyam_permissions', JSON.stringify(d.permissions)); sessionStorage.setItem('mukhayyam_fullName', d.fullName); sessionStorage.setItem('mukhayyam_role', d.role); sessionStorage.setItem('mukhayyam_assignedBus', d.assignedBus); }, L);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(srv.webUrl + '/supervisor.html');
  await p.waitForSelector('button.chip[onclick^="pickBus"]', { timeout: 20000 });
  const chips = await p.locator('button.chip[onclick^="pickBus"]').allInnerTexts();
  ok(chips.length === 2 && /1/.test(chips[0]) && /2/.test(chips[1]), 'he is asked to pick, only among his two buses [' + chips.join(' | ') + ']');
  await p.locator('button.chip[onclick^="pickBus"]').nth(1).click();
  await p.waitForFunction(() => /2/.test((document.querySelector('#app') || {}).innerText || '') && document.querySelectorAll('button.chip[onclick^="pickBus"]').length === 2, null, { timeout: 15000 });
  await p.waitForTimeout(1500);
  const roster = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /roster$/.test(k)) || 'null')); } catch (e) { return null; } });
  ok(roster && roster.bus === '2' && roster.students.length > 0 && roster.students.every(s => s.bus === '2'), 'bus 2 chosen: only its students (' + (roster ? roster.students.length : 0) + ')');
  ok(await p.locator('button.chip.on[onclick^="pickBus"]').count() === 1, 'the switch between his buses stays on the screen');
  await p.locator('button.chip[onclick^="pickBus"]').nth(0).click(); await p.waitForTimeout(2500);
  const r1 = await p.evaluate(() => { try { return JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k => /roster$/.test(k)) || 'null')); } catch (e) { return null; } });
  ok(r1 && r1.bus === '1' && r1.students.every(s => s.bus === '1'), 'switched to bus 1');
  const st = await call({ action: 'busState', token: L.token, bus: '3' });
  ok(st.success && st.bus === '', 'bus 3 (not his) is never served');
  await p.screenshot({ path: __dirname + '/results/supervisor_multibus.png' });
  ok(!errs.length, 'no page errors ' + errs.join('|'));
  await b.close(); await srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
