// The hub's "add user" form against the REAL server code (emulator, fake data): the permission lists must load for every account type.
const { startServers } = require('./lib/servers');
const { chromium } = require('playwright');
let cat = 0, fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
(async () => {
  const srv = await startServers({ seed: { students: 40, buses: 2, supervisors: 2 } });
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 1400 } });
  await c.route('**/*', async r => { const url = r.request().url(); if (url.startsWith('https://script.google.com/')) { let a = ''; try { a = JSON.parse(r.request().postData() || '{}').action; } catch (e) {} if (a === 'getCatalog' && ++cat <= 2) return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: false, error: 'Server busy' }) }); const x = await (await fetch(srv.apiUrl, { method: 'POST', body: r.request().postData() || '{}' })).text(); return r.fulfill({ status: 200, contentType: 'application/json', body: x }); } if (/^http:\/\/127\.0\.0\.1/.test(url)) return r.continue(); return r.abort(); });
  await c.addInitScript(t => { sessionStorage.setItem('mukhayyam_token', t); sessionStorage.setItem('mukhayyam_permissions', JSON.stringify(['*'])); sessionStorage.setItem('mukhayyam_fullName', 'x'); sessionStorage.setItem('mukhayyam_username', 'Admin'); }, srv.s.tokens.admin);
  const p = await c.newPage(); const errs = []; p.on('pageerror', e => { errs.push(e.message); }); p.on('console', m => m.type() === 'error' && console.log('CONSOLE', m.text())); p.on('dialog', d => d.accept());
  await p.goto(srv.webUrl + '/hub.html#users'); await p.waitForSelector('#newUserBtn', { state: 'visible', timeout: 20000 });
  await p.click('#newUserBtn'); await p.waitForTimeout(300);
  const t0 = await p.locator('#newScreens').innerText(); ok(/جارٍ تحميل|تعذّر|^[^\n]/.test(t0) && t0.trim().length > 0, 'while the list loads (or fails) we say so, it is never blank [' + t0.trim().slice(0, 30) + ']');
  await p.waitForSelector('#newScreens label', { timeout: 15000 });
  ok(cat >= 3, 'the lists load by themselves after two failures (' + cat + ' tries)');
  for (const r of ['supervisor', 'activity_supervisor', 'activity_head', 'doctor']) {
    await p.selectOption('#newRole', r); await p.waitForTimeout(300);
    const n = await p.locator('#newScreens label').count();
    ok(n > 5, r + ': the screens list is full (' + n + ')');
    const bus = await p.locator('#newBusBox').isVisible(), comm = await p.locator('#newCommBox').isVisible();
    ok(bus === (r === 'supervisor') && comm === /^activity/.test(r), r + ': bus ' + bus + ', committee ' + comm);
  }
  ok(await p.locator('#newPassword').getAttribute('dir') === 'ltr', 'the password is typed left-to-right (the @ stays first)');
  await p.selectOption('#newRole', 'activity_head'); await p.fill('#newUsername', 'actuser9'); await p.fill('#newPassword', '@Test_2020'); await p.fill('#newFullName', 'Test Person');
  await p.click('form#createUserForm button[type=submit]'); await p.waitForTimeout(2500); console.log('MSG:', await p.locator('#createMsg').innerText()); await p.waitForSelector('.creds', { timeout: 8000 });
  ok((await p.locator('.creds bdi').allInnerTexts()).join(',') === 'actuser9,@Test_2020', 'the credentials card shows the username and the password, left-to-right');
  ok(await p.locator('.creds bdi').last().evaluate(e => getComputedStyle(e).direction) === 'ltr', 'the password cell is ltr');
  ok(!/🙈|🐵|🙉/.test(await p.locator('#togglePw, #newPasswordBox button').first().innerText().catch(() => '')), 'no monkey on the show/hide button');
  await p.screenshot({ path: __dirname + '/results/hub_users_form.png', fullPage: true });
  ok(!errs.length, 'no page errors ' + errs.join('|'));
  await b.close(); await srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
