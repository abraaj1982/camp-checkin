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
  // ---- the user file: the new permission editor (switches in sections, live summary, ready roles with undo), every change saved at once
  await p.waitForSelector('tr[data-user="actuser9"]', { timeout: 15000 });
  await p.click('tr[data-user="actuser9"] button.rowBtn'); await p.waitForSelector('.editBox .pe', { timeout: 10000 });
  const sum0 = await p.locator('.editBox .pe-sum').innerText();
  ok(/رئيس الأنشطة/.test(sum0) && /شاشة العرض/.test(sum0), 'the summary lists what he sees [' + sum0.replace(/\n/g, ' ').slice(0, 60) + ']');
  ok(await p.locator('.editBox .pe-sec').count() >= 8, 'permissions shown in sections');
  ok(!(await p.locator('.editBox input.pe-sw[value="team"], .editBox input.pe-sw[value="finance"]').count()), 'dead permissions are not shown');
  ok(await p.locator('.editBox #newBusBox, .editBox .pe-extra').first().isVisible() === false, 'no bus box while «تسجيل الحضور» is off');
  await p.locator('.editBox label.pe-row:has(input[value="actenter"])').click(); await p.waitForSelector('.editBox ~ * .saved.show, .saved.show', { timeout: 10000 }); await p.waitForFunction(() => /يسري فوراً/.test((document.querySelector('.saved') || {}).textContent || ''), null, { timeout: 10000 });
  ok(/سيرى 3/.test(await p.locator('.editBox .pe-sum').innerText()), 'switching one on updates the summary (3)');
  await p.click('.editBox details.pe-sec > summary:has-text("تطبيق دور جاهز")'); await p.locator('.editBox .pe-roles button', { hasText: 'مشرف باص' }).click(); await p.waitForTimeout(400);
  const busVis = await p.locator('.editBox .pe-extra .ticks').first().isVisible();
  ok(busVis && /بلا باص/.test(await p.locator('.editBox .pe-sum').innerText()), 'a bus role: the bus number appears, with a warning until it is chosen');
  ok(await p.locator('.editBox .pe-undo').isVisible(), 'an undo button after applying a role');
  { const bx = p.locator('.editBox .pe-extra .ticks').first().locator('label'); if (await bx.count() >= 2) { await bx.nth(0).click(); await p.waitForTimeout(150); await bx.nth(1).click(); await p.waitForTimeout(300);
    ok(/مسؤول عن 2 باصات/.test(await p.locator('.editBox .pe-sum').innerText()), 'two buses can be ticked for one supervisor'); await p.waitForFunction(() => /يسري فوراً/.test((document.querySelector('.saved') || {}).textContent || '') && !/جارٍ/.test(document.querySelector('.saved').textContent), null, { timeout: 10000 });
    ok(/باصات 1، 2/.test(await p.locator('tr[data-user="actuser9"] .pchips').innerText()), 'the row shows both buses'); } else ok(false, 'bus list has 2 buses'); }
  await p.waitForFunction(() => !/جارٍ الحفظ/.test((document.querySelector('.saved') || {}).textContent || ''), null, { timeout: 10000 });
  await p.click('.editBox .pe-undo'); await p.waitForTimeout(300);
  await p.waitForFunction(() => /يسري فوراً/.test((document.querySelector('.saved') || {}).textContent || '') && /أُعيدت/.test(document.querySelector('.saved').textContent), null, { timeout: 10000 });
  ok(/سيرى 3/.test(await p.locator('.editBox .pe-sum').innerText()), 'undo brings the previous permissions back');
  const chips = await p.locator('tr[data-user="actuser9"] .pchips').innerText();
  ok(/مشرف الأنشطة/.test(chips) && /رئيس الأنشطة/.test(chips) && !/تسجيل الحضور/.test(chips), 'the row under his name shows the saved permissions [' + chips.replace(/\n/g, ' ') + ']');
  await p.screenshot({ path: __dirname + '/results/hub_perm_editor.png', fullPage: true });
  ok(!errs.length, 'no page errors ' + errs.join('|'));
  await b.close(); await srv.close(); console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
