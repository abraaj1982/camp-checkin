// =============================================================
// Village market (سوق المخيم) — an ADD-ON on its own: it only READS the published activity results.
// To cancel it: delete this file, market.html, its tile in hub.html and the four market* lines in Code.gs.
// =============================================================

// ---------------- Village market: points become coins, a team buys camp items with them ----------------
// Coins are never stored: balance = start + coins(published activity points) - purchases. A mistake is voided, not erased.
const MARKET_START_ = 26;
const MARKET_STEPS_ = [[0, 300, 20], [300, 600, 50], [600, 1000, 100]]; // a coin every 20 points, then every 50, then every 100
// key, icon, name, unit, price, later (1 = opens Thursday noon), the last number: under 20 = a rare item (one rare item for a team).
// The quantity is typed by the market supervisor in the app; until then the item is not sold. He can also add items of his own.
const MARKET_ITEMS_ = [
  ['wood', '🪵', 'أخشاب للسور', '4 أخشاب', 8, 0, 20],
  ['fan', '🌀', 'مروحة', 'قطعة', 7, 0, 20],
  ['shoe', '👟', 'رف أحذية', 'قطعة', 4, 0, 20],
  ['led', '💡', 'إضاءة LED', 'شريط', 4, 0, 20],
  ['ham', '🔨', 'مطرقة', 'قطعة', 3, 0, 20],
  ['grass', '🌿', 'عشب صناعي', 'متر مربع', 5, 0, 20],
  ['rope', '🪢', 'حبال', 'لفة 3 أمتار', 2, 0, 40],
  ['tis', '🧻', 'مناديل', 'علبة', 1, 0, 20],
  ['bin', '🗑️', 'سلة مهملات', 'قطعة', 2, 0, 20],
  ['chg', '🔋', 'شاحن متنقل', 'قطعة', 5, 0, 20],
  ['plant', '🌱', 'شتلات', 'شتلة', 3, 1, 20],
  ['box', '📦', 'صندوق تخزين', 'قطعة', 5, 1, 20],
  ['dish', '🍽️', 'رف صحون', 'قطعة', 4, 1, 20],
  ['palm', '🌴', 'سعف نخيل', '5 سعفات', 3, 1, 20],
  ['cloth', '🧵', 'أقمشة ملوّنة', 'متر', 3, 1, 20],
  ['clip', '📎', 'مشابك', '10 مشابك', 2, 1, 20],
  ['water', '💧', 'دبّة ماء', 'دبّة', 4, 1, 20],
  ['bug', '🦟', 'طارد حشرات', 'قطعة', 5, 1, 6],
  ['mic', '🎙️', 'ميكروفون', 'قطعة', 5, 1, 5],
  ['tri', '📱', 'مثبّت جوال', 'قطعة', 8, 1, 5],
  ['div', '⛺', 'فاصل داخلي', 'قطعة', 6, 1, 6],
  ['zip', '🔗', 'أربطة', '10 أربطة', 2, 1, 20],
  ['cut', '✂️', 'مقص', 'قطعة', 3, 1, 20],
  ['card', '📋', 'ورق مقوّى', 'لوحتان', 2, 1, 20],
  ['pen', '🖊️', 'أقلام', '5 أقلام', 2, 1, 20],
  ['mark', '🖍️', 'ماركرات', '4 ألوان', 3, 1, 20],
  ['paint', '🎨', 'صبغ', 'عبوة', 3, 1, 20],
  ['chair', '🪑', 'كرسي وطاولة', 'طقم', 6, 1, 6],
  ['uno', '🃏', 'أونو', 'علبة', 4, 1, 20],
  ['duel', '🏆', 'تحدي فريق آخر', 'بطاقة', 2, 1, 20]
];
const MARKET_KIT_ = [['wood', 1], ['rope', 2], ['ham', 1], ['led', 1], ['fan', 1]];
const MARKET_HEADERS_ = ['Id', 'Time', 'Team', 'Items', 'Total', 'By', 'Status', 'ClientId'];
const marketManage_ = requireAnyPerm_(['market', 'actpublish']); // the market supervisor and the head: items, prices, quantities, phase
const marketPerm_ = requireAnyPerm_(['market', 'actenter', 'actpublish']);
function marketSheet_() { return actSheet_('MarketBuys', MARKET_HEADERS_); }
function marketCoins_(p) { return MARKET_STEPS_.reduce(function(s, x) { return s + Math.floor(Math.max(0, Math.min(p, x[1]) - x[0]) / x[2]); }, 0); }
function marketNext_(p) { const x = MARKET_STEPS_.filter(function(s) { return p < s[1]; })[0]; return x ? x[2] - ((p - x[0]) % x[2]) : 0; } // points still needed for the next coin
function marketCfg_() { const c = actJsonSetting_('MarketCfg', {}); return { phase: c.phase || 'wed', items: c.items || {}, custom: c.custom || [] }; }
function marketItems_(cfg) {
  return MARKET_ITEMS_.concat(cfg.custom).map(function(x) { const o = cfg.items[x[0]] || {};
    return { key: x[0], icon: x[1], name: x[2], unit: x[3], price: o.price === undefined ? x[4] : o.price, later: x[5] === 1, rare: x[6] < 20, stock: o.stock === undefined ? null : o.stock, off: !!o.off }; });
}
function marketReadBuys_() {
  const v = marketSheet_().getDataRange().getValues(), h = v[0] || [], out = [];
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; };
    if (!g('Id') || String(g('Status')) !== 'ok') continue;
    let items = []; try { items = JSON.parse(String(g('Items') || '[]')); } catch (e) { items = []; }
    out.push({ id: String(g('Id')), time: isoOf_(g('Time')), team: String(g('Team')), items: items, total: Number(g('Total')) || 0, by: String(g('By')), clientId: String(g('ClientId') || ''), _row: r + 1 });
  }
  return out;
}
function marketState_() {
  const cfg = marketCfg_(), pub = actReadPub_(), buys = marketReadBuys_(), items = marketItems_(cfg), teams = actTeams_(), sold = {}, groups = [];
  buys.forEach(function(b) { b.items.forEach(function(i) { sold[i[0]] = (sold[i[0]] || 0) + i[1]; }); });
  ACT_CATS_.forEach(function(cat) {
    const totals = actTotals_(cat, pub);
    Object.keys(teams[cat] || {}).forEach(function(grp) {
      groups.push({ cat: cat, grp: grp, name: ACT_CAT_NAME_[cat] + (Object.keys(teams[cat]).length > 1 ? ' · المجموعة ' + grp : ''), teams: teams[cat][grp].map(function(t) {
        const key = cat + '|' + grp + '|' + t, row = totals.filter(function(r) { return r.grp === grp && r.team === t; })[0];
        const points = row ? Math.max(0, row.pts.reduce(function(a, b) { return a + b; }, row.bonus || 0)) : 0, mine = buys.filter(function(b) { return b.team === key; }), has = {};
        let spent = 0; mine.forEach(function(b) { spent += b.total; b.items.forEach(function(x) { has[x[0]] = (has[x[0]] || 0) + x[1]; }); });
        return { key: key, letter: t, name: (actCap_(cat, t) || [])[2] || 'فريق ' + t, cap: actCap_(cat, t), points: points, score: row ? row.score : 0, coins: marketCoins_(points), next: marketNext_(points), balance: MARKET_START_ + marketCoins_(points) - spent, has: has };
      }) });
    });
  });
  items.forEach(function(i) { i.sold = sold[i.key] || 0; i.left = Math.max(0, (i.stock || 0) - i.sold); });
  return { phase: cfg.phase, start: MARKET_START_, items: items, groups: groups, buys: buys };
}
function handleMarketState_(data) {
  return withAuth_(data, marketPerm_, function(user) {
    const s = marketState_();
    s.buys = s.buys.slice(-40).reverse().map(function(b) { return { id: b.id, time: b.time, team: b.team, items: b.items, total: b.total, by: repUserName_(b.by), mine: sameUsername_(b.by, user.Username) }; });
    return Object.assign({ success: true, canManage: hasPerm_(user, 'actpublish') || hasPerm_(user, 'market') }, s);
  });
}
// Sell a basket (data.cart = [[key, qty]]), one item (data.item) or the starting kit (data.kit), all or nothing. Balance, stock and the rules are checked here, under the lock.
function handleMarketBuy_(data) {
  return withAuth_(data, marketPerm_, function(user) {
    const clientId = String(data.clientId || '').slice(0, 60), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (clientId && marketReadBuys_().some(function(b) { return b.clientId === clientId; })) return { success: true, repeated: true };
      const s = marketState_(), teamKey = String(data.team || '');
      let team = null; s.groups.forEach(function(g) { g.teams.forEach(function(t) { if (t.key === teamKey) team = t; }); });
      if (!team) return { success: false, code: 'NOT_FOUND', error: 'الفريق غير موجود' };
      const item = function(k) { return s.items.filter(function(i) { return i.key === k && !i.off; })[0]; };
      const cart = Array.isArray(data.cart) ? data.cart.slice(0, 40).map(function(x) { return [String((x || [])[0] || ''), Number((x || [])[1])]; }) : null;
      if (cart && (!cart.length || cart.some(function(x, n) { return !(x[1] >= 1 && x[1] <= 99 && x[1] % 1 === 0) || cart.findIndex(function(y) { return y[0] === x[0]; }) !== n; }))) return { success: false, code: 'BAD_VALUE', error: 'السلة غير صحيحة' };
      const list = data.kit ? MARKET_KIT_ : cart || [[String(data.item || ''), 1]];
      if (!list.every(function(x) { return item(x[0]); })) return { success: false, code: 'NOT_FOUND', error: 'الغرض غير موجود' };
      if (data.kit) { if (Object.keys(team.has).length) return { success: false, code: 'KIT_TAKEN', error: 'حقيبة البداية لفريق لم يشترِ بعد' }; }
      else {
        if (s.phase === 'wed' && list.some(function(x) { return item(x[0]).later; })) return { success: false, code: 'CLOSED', error: 'هذا الغرض يفتح يوم الخميس' };
        if (s.phase !== 'surplus') {
          const twice = list.filter(function(x) { return (team.has[x[0]] || 0) + x[1] > (x[0] === 'rope' ? 2 : 1); })[0];
          if (twice) return { success: false, code: 'HAS_IT', error: 'أخذ الفريق هذا الغرض: ' + item(twice[0]).name };
          const rare = list.filter(function(x) { return item(x[0]).rare; }).length;
          if (rare && rare + (s.items.some(function(i) { return i.rare && team.has[i.key]; }) ? 1 : 0) > 1) return { success: false, code: 'RARE', error: 'لكل فريق غرض نادر واحد' };
        }
      }
      if (list.some(function(x) { return item(x[0]).stock === null; })) return { success: false, code: 'NO_QTY', error: 'لم يحدد مشرف السوق الكمية بعد' };
      if (!list.every(function(x) { return item(x[0]).left >= x[1]; })) return { success: false, code: 'SOLD_OUT', error: 'نفدت الكمية' };
      const lines = list.map(function(x) { return [x[0], x[1], item(x[0]).price]; });
      const total = data.kit ? MARKET_START_ : lines.reduce(function(n, l) { return n + l[1] * l[2]; }, 0); // the kit costs exactly the starting coins
      if (total > team.balance) return { success: false, code: 'NO_COINS', error: 'الرصيد لا يكفي، ينقصه ' + (total - team.balance) };
      appendSafe_(marketSheet_(), [newId_('M'), new Date(), teamKey, JSON.stringify(lines), total, user.Username, 'ok', clientId]);
      return { success: true, balance: team.balance - total };
    } finally { lock.releaseLock(); }
  });
}
// Undo a purchase (a mistake): whoever sold it, or the head. The row stays as «void».
function handleMarketVoid_(data) {
  return withAuth_(data, marketPerm_, function(user) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const b = marketReadBuys_().filter(function(x) { return x.id === String(data.id || ''); })[0];
      if (!b) return { success: false, code: 'NOT_FOUND', error: 'غير موجود' };
      if (!sameUsername_(b.by, user.Username) && !hasPerm_(user, 'actpublish') && !hasPerm_(user, 'market')) return { success: false, code: 'FORBIDDEN', error: 'يلغيها من باعها أو مشرف السوق' };
      setRowFields_(marketSheet_(), b._row, { Status: 'void' });
      writeAudit_(user.Username, 'MARKET_VOID', b.team, b.id);
      return { success: true };
    } finally { lock.releaseLock(); }
  });
}
// Market supervisor / head: the phase (wed / open / surplus), a new item (add), prices and quantities (list), hide or show an item (off).
function handleMarketSet_(data) {
  return withAuth_(data, marketManage_, function(user) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const cfg = marketCfg_(), all = marketItems_(cfg), bad = { success: false, code: 'BAD_VALUE', error: 'اكتب سعرًا وكمية صحيحين (من 0 إلى 999)' };
      const num = function(v) { return String(v === undefined || v === null ? '' : v).trim() !== '' && Number(v) >= 0 && Number(v) <= 999 && Number(v) % 1 === 0; };
      const has = function(k) { return all.some(function(i) { return i.key === k; }); };
      const put = function(k, o) { cfg.items[k] = Object.assign(cfg.items[k] || {}, o); };
      let note = '';
      if (data.phase !== undefined) { if (['wed', 'open', 'surplus'].indexOf(data.phase) === -1) return { success: false, error: 'Invalid phase' }; cfg.phase = data.phase; note = 'phase ' + data.phase; }
      if (data.add) {
        const tx = function(v, n) { return String(v || '').replace(/[<>&"]/g, '').trim().slice(0, n); }, name = tx(data.add.name, 30);
        if (name.length < 2) return { success: false, code: 'NAME', error: 'اكتب اسم الأداة' };
        if (!num(data.add.price) || !num(data.add.stock)) return bad;
        if (all.some(function(i) { return i.name === name && !i.off; })) return { success: false, code: 'EXISTS', error: 'هذه الأداة موجودة في القائمة' };
        if (cfg.custom.length >= 60) return { success: false, error: 'وصلت القائمة إلى الحد الأعلى' };
        const key = newId_('i').replace(/[^A-Za-z0-9]/g, '');
        cfg.custom.push([key, tx(data.add.icon, 4) || '🧰', name, tx(data.add.unit, 20) || 'قطعة', Number(data.add.price), 0, 999]);
        put(key, { price: Number(data.add.price), stock: Number(data.add.stock) }); note = 'add ' + name + ' ' + data.add.price + ' / ' + data.add.stock;
      }
      if (data.list) {
        if (!Array.isArray(data.list) || !data.list.length || data.list.length > 100) return bad;
        for (let i = 0; i < data.list.length; i++) { const x = data.list[i] || {}; if (!has(String(x.key)) || !num(x.price) || !(x.stock === '' || num(x.stock))) return bad; }
        data.list.forEach(function(x) { put(String(x.key), { price: Number(x.price) }); if (x.stock === '') delete cfg.items[x.key].stock; else cfg.items[x.key].stock = Number(x.stock); });
        note = data.list.map(function(x) { return x.key + ' ' + x.price + '/' + x.stock; }).join(', ').slice(0, 400);
      }
      if (data.off) { if (!has(String(data.off.key))) return { success: false, code: 'NOT_FOUND', error: 'الأداة غير موجودة' }; put(String(data.off.key), { off: !!data.off.off }); note = (data.off.off ? 'hide ' : 'show ') + data.off.key; }
      if (!note) return bad;
      setSetting_('MarketCfg', JSON.stringify(cfg));
      writeAudit_(user.Username, 'MARKET_SET', 'market', note);
      return { success: true };
    } finally { lock.releaseLock(); }
  });
}
