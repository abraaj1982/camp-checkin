// =============================================================
// Village market (سوق المخيم) — an ADD-ON on its own: it only READS the published activity results.
// To cancel it: delete this file, market.html, its tile in hub.html and the four market* lines in Code.gs.
// =============================================================

// ---------------- Village market: points become coins, a team buys camp items with them ----------------
// Coins are never stored: balance = start + coins(published activity points) - purchases. A mistake is voided, not erased.
const MARKET_START_ = 26;
const MARKET_STEPS_ = [[0, 300, 20], [300, 600, 50], [600, 1000, 100]]; // a coin every 20 points, then every 50, then every 100
// key, icon, name, unit, price, later (1 = opens Thursday noon), stock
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
const MARKET_TEAMS_ = {
  '7-9|أ': ['الإحسان', 'كظم الغيظ', 'التقوى', 'الإيثار', 'المودة', 'الصدق'],
  '7-9|ب': ['الحياء', 'العفو', 'الحِلم', 'التسامح', 'التواضع', 'حسن الذكر'],
  '10-11|أ': ['جبل شمس', 'جبل سمحان', 'الجبل الأخضر', 'جبل حفيت', 'جبل الكور', 'جبل القرا', 'جبل مدر', 'جبل المِشط']
};
function marketTeams_() {
  const t = actTeams_(), out = {};
  Object.keys(MARKET_TEAMS_).forEach(function(k) { const p = k.split('|'); (out[p[0]] = out[p[0]] || {})[p[1]] = MARKET_TEAMS_[k].map(function(n, i) { return ((t[p[0]] || {})[p[1]] || [])[i] || 'ABCDEFGH'.charAt(i); }); });
  return out;
}
const MARKET_HEADERS_ = ['Id', 'Time', 'Team', 'Items', 'Total', 'By', 'Status', 'ClientId'];
const marketPerm_ = requireAnyPerm_(['market', 'actenter', 'actpublish']); // «market» alone = a seller who enters no points
function marketSheet_() { return actSheet_('MarketBuys', MARKET_HEADERS_); }
function marketCoins_(p) { return MARKET_STEPS_.reduce(function(s, x) { return s + Math.floor(Math.max(0, Math.min(p, x[1]) - x[0]) / x[2]); }, 0); }
function marketCfg_() { const c = actJsonSetting_('MarketCfg', {}); return { phase: c.phase || 'wed', items: c.items || {} }; }
function marketItems_(cfg) {
  return MARKET_ITEMS_.map(function(x) { const o = cfg.items[x[0]] || {};
    return { key: x[0], icon: x[1], name: x[2], unit: x[3], price: o.price === undefined ? x[4] : o.price, later: x[5] === 1, stock: o.stock === undefined ? x[6] : o.stock }; });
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
  const cfg = marketCfg_(), pub = actReadPub_(), buys = marketReadBuys_(), items = marketItems_(cfg), teams = marketTeams_(), sold = {}, groups = [];
  buys.forEach(function(b) { b.items.forEach(function(i) { sold[i[0]] = (sold[i[0]] || 0) + i[1]; }); });
  ACT_CATS_.forEach(function(cat) {
    const totals = actTotals_(cat, pub);
    Object.keys(teams[cat] || {}).forEach(function(grp) {
      groups.push({ cat: cat, grp: grp, name: ACT_CAT_NAME_[cat] + (Object.keys(teams[cat]).length > 1 ? ' · المجموعة ' + grp : ''), teams: teams[cat][grp].map(function(t, i) {
        const key = cat + '|' + grp + '|' + t, row = totals.filter(function(r) { return r.grp === grp && r.team === t; })[0];
        const points = row ? Math.max(0, row.pts.reduce(function(a, b) { return a + b; }, row.bonus || 0)) : 0, mine = buys.filter(function(b) { return b.team === key; }), has = {};
        let spent = 0; mine.forEach(function(b) { spent += b.total; b.items.forEach(function(x) { has[x[0]] = (has[x[0]] || 0) + x[1]; }); });
        return { key: key, letter: t, name: (MARKET_TEAMS_[cat + '|' + grp] || [])[i] || 'فريق ' + t, points: points, score: row ? row.score : 0, coins: marketCoins_(points), balance: MARKET_START_ + marketCoins_(points) - spent, has: has };
      }) });
    });
  });
  items.forEach(function(i) { i.left = Math.max(0, i.stock - (sold[i.key] || 0)); });
  return { phase: cfg.phase, start: MARKET_START_, items: items, groups: groups, buys: buys };
}
function handleMarketState_(data) {
  return withAuth_(data, marketPerm_, function(user) {
    const s = marketState_();
    s.buys = s.buys.slice(-40).reverse().map(function(b) { return { id: b.id, time: b.time, team: b.team, items: b.items, total: b.total, by: repUserName_(b.by), mine: sameUsername_(b.by, user.Username) }; });
    return Object.assign({ success: true, canManage: hasPerm_(user, 'actpublish') }, s);
  });
}
// Buy one item (data.item) or the starting kit (data.kit). Balance, stock and the rules are checked here, under the lock.
function handleMarketBuy_(data) {
  return withAuth_(data, marketPerm_, function(user) {
    const clientId = String(data.clientId || '').slice(0, 60), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (clientId && marketReadBuys_().some(function(b) { return b.clientId === clientId; })) return { success: true, repeated: true };
      const s = marketState_(), teamKey = String(data.team || '');
      let team = null; s.groups.forEach(function(g) { g.teams.forEach(function(t) { if (t.key === teamKey) team = t; }); });
      if (!team) return { success: false, code: 'NOT_FOUND', error: 'الفريق غير موجود' };
      const item = function(k) { return s.items.filter(function(i) { return i.key === k; })[0]; };
      const list = data.kit ? MARKET_KIT_ : [[String(data.item || ''), 1]];
      if (!list.every(function(x) { return item(x[0]); })) return { success: false, code: 'NOT_FOUND', error: 'الغرض غير موجود' };
      if (data.kit) { if (Object.keys(team.has).length) return { success: false, code: 'KIT_TAKEN', error: 'حقيبة البداية لفريق لم يشترِ بعد' }; }
      else {
        const it = item(list[0][0]);
        if (it.later && s.phase === 'wed') return { success: false, code: 'CLOSED', error: 'هذا الغرض يفتح يوم الخميس' };
        if (s.phase !== 'surplus') {
          if ((team.has[it.key] || 0) >= (it.key === 'rope' ? 2 : 1)) return { success: false, code: 'HAS_IT', error: 'أخذ الفريق هذا الغرض' };
          if (it.stock < 20 && s.items.some(function(i) { return i.stock < 20 && team.has[i.key]; })) return { success: false, code: 'RARE', error: 'لكل فريق غرض نادر واحد' };
        }
      }
      if (!list.every(function(x) { return item(x[0]).left >= x[1]; })) return { success: false, code: 'SOLD_OUT', error: 'نفدت الكمية' };
      const lines = list.map(function(x) { return [x[0], x[1], item(x[0]).price]; });
      const total = data.kit ? MARKET_START_ : lines[0][2]; // the kit costs exactly the starting coins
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
      if (!sameUsername_(b.by, user.Username) && !hasPerm_(user, 'actpublish')) return { success: false, code: 'FORBIDDEN', error: 'يلغيها من باعها أو رئيس الأنشطة' };
      setRowFields_(marketSheet_(), b._row, { Status: 'void' });
      writeAudit_(user.Username, 'MARKET_VOID', b.team, b.id);
      return { success: true };
    } finally { lock.releaseLock(); }
  });
}
// Head only: the phase (wed / open / surplus) and the price or quantity of an item.
function handleMarketSet_(data) {
  return withAuth_(data, requirePerm_('actpublish'), function(user) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const cfg = marketCfg_();
      if (data.phase !== undefined) { if (['wed', 'open', 'surplus'].indexOf(data.phase) === -1) return { success: false, error: 'Invalid phase' }; cfg.phase = data.phase; }
      if (data.item !== undefined) {
        const key = String(data.item), price = Number(data.price), stock = Number(data.stock);
        if (!MARKET_ITEMS_.some(function(x) { return x[0] === key; }) || !(price >= 0 && price <= 999) || !(stock >= 0 && stock <= 999) || price % 1 || stock % 1) return { success: false, error: 'اكتب سعرًا وكمية صحيحين' };
        cfg.items[key] = { price: price, stock: stock };
      }
      setSetting_('MarketCfg', JSON.stringify(cfg));
      writeAudit_(user.Username, 'MARKET_SET', String(data.item || 'phase'), data.item !== undefined ? data.price + ' / ' + data.stock : String(data.phase));
      return { success: true };
    } finally { lock.releaseLock(); }
  });
}
