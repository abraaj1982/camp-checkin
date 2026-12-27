// =============================================================
// Activities and scoring (الأنشطة والنتائج).
// Flow: the activity supervisor ENTERS results on the spot -> sends them to the committee head -> the head REVIEWS and
// PUBLISHES -> only published results reach the big screen (feed). The media committee's own results are untouched.
//
// Every activity uses one of three entry types, so a supervisor learns three screens whatever the number of activities:
//   match  : who won (padel, the league, dodgeball); goals optional (tie-break)    -> win = 3 points in the table
//   places : order of arrival in a round (whisper, nest): 1st 3, 2nd 2, 3rd 1       -> sum of the rounds
//   number : one number per team (bridge kg, auction points, weakest-link riyals, factory balls), higher (or lower) wins
// The raw result becomes a PLACE inside the group, the place becomes points (100/85/70/60/50/40/...), so very different
// activities add up fairly. A team's activities score = average of its place points (out of 100) x the category weight
// (grades 7-9: x6 = up to 600 of 1000; grades 10-11: x5 = up to 500), all adjustable later in Settings.
// No student data anywhere here: teams are labels (A..F) inside a category and a group.
// =============================================================

const ACT_CATS_ = ['4-6', '7-9', '10-11']; // grades 4-6 come on Friday: tents and line-up of Friday and Saturday + other points, no competitions
const ACT_CAT_NAME_ = { '4-6': 'الصفوف 4–6', '7-9': 'الصفوف 7–9', '10-11': 'الصفوف 10–11' };
const ACT_TYPES_ = ['match', 'places', 'number'];
// The names are those of the participants' guide. The supervisor types one number for each team, whatever the activity counts.
// bonus: extra points outside the activities (fence, tent, assembly...): added AS THEY ARE to the team's total, not turned into a place.
// sum: every entry is added (with its reason, may be a deduction); without it the latest number replaces the earlier one.
const ACT_N_ = function(id, name, icon, com, cat, more) { return Object.assign({ id: id, name: name, icon: icon, com: com, cats: cat ? [cat] : ['7-9', '10-11'], type: 'number', unit: 'نقطة', high: true }, more || {}); };
const ACT_DEFAULTS_ = [
  ACT_N_('muscat', 'رواد أعمال مسقط', '💼', 'teens', '10-11', { day: 'الأربعاء' }),
  ACT_N_('quranplay', 'المسرحية القرآنية', '🎭', 'cultural', '7-9', { day: 'الخميس' }),
  ACT_N_('racket', 'لعبة المضرب', '🏸', 'sports', '7-9', { day: 'الخميس' }),
  ACT_N_('bowling', 'عنبر البولنج', '🎳', 'teens', '10-11', { day: 'الخميس' }),
  ACT_N_('khair', 'في الخير محملا', '💛', 'teens', '10-11', { day: 'الخميس' }),
  ACT_N_('answer', 'جاوب واحتفظ', '❓', 'cultural', '7-9', { day: 'الخميس' }),
  ACT_N_('harvest', 'حصاد الهمة', '🌾', 'sports', '7-9', { day: 'الخميس' }),
  ACT_N_('auction', 'مزاد الخير', '📦', 'teens', '10-11', { day: 'الخميس' }),
  ACT_N_('gates', 'تحدي البوابات الكروية', '🥅', 'teens', '10-11', { day: 'الخميس' }),
  ACT_N_('bridge', 'جسر التحمل', '🌉', 'cultural', '7-9', { day: 'الجمعة' }),
  ACT_N_('campball', 'كرة المخيم', '⚽', 'sports', '7-9', { day: 'الجمعة' }),
  ACT_N_('cover', 'خلف الغطاء', '🎁', 'cultural', '7-9', { day: 'الجمعة' }),
  ACT_N_('hands', 'يدًا بيد', '🤝', 'sports', '7-9', { day: 'الجمعة' }),
  ACT_N_('factory', 'المصنع', '🏭', 'cultural', '7-9', { day: 'السبت' }),
  ACT_N_('flyball', 'الكرة الطائشة', '🏐', 'sports', '7-9', { day: 'السبت' }),
  ACT_N_('x-tent-thu', 'تقييم الخيمة · الخميس', '⛺', 'tent', '', { bonus: true, tent: 'الخميس' }),
  ACT_N_('x-tent-fri', 'تقييم الخيمة · الجمعة', '⛺', 'tent', '', { bonus: true, cats: ACT_CATS_, tent: 'الجمعة' }),
  ACT_N_('x-tent-sat', 'تقييم الخيمة · السبت', '⛺', 'tent', '', { bonus: true, cats: ACT_CATS_, tent: 'السبت' }),
  ACT_N_('x-line-wed', 'حضور الطابور · الأربعاء', '⏰', 'all', '', { bonus: true }),
  ACT_N_('x-line-thu', 'حضور الطابور · الخميس', '⏰', 'all', '', { bonus: true }),
  ACT_N_('x-line-fri', 'حضور الطابور · الجمعة', '⏰', 'all', '', { bonus: true, cats: ACT_CATS_ }),
  ACT_N_('x-line-sat', 'حضور الطابور · السبت', '⏰', 'all', '', { bonus: true, cats: ACT_CATS_ }),
  ACT_N_('x-fence', 'تقييم السور', '🪵', 'all', '', { bonus: true }),
  ACT_N_('x-other', 'نقاط أخرى', '⭐', 'all', '', { bonus: true, cats: ACT_CATS_, sum: true })
];
// A team: its number, name and the colour of its caps (the camp's students sheet of 25 Dec). 7-9: group أ = teams 01-06, group ب = 07-12.
const ACT_TEAMS_DEFAULT_ = { '4-6': { 'أ': ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12', '13', '14'] }, '7-9': { 'أ': ['01', '02', '03', '04', '05', '06'], 'ب': ['07', '08', '09', '10', '11', '12'] }, '10-11': { 'أ': ['01', '02', '03', '04', '05', '06', '07'] } };
const ACT_CAP_ = { lg: ['رمادي فاتح', '#D9D9D9'], mar: ['خمري', '#800000'], roy: ['أزرق ملكي', '#2F5FD0'], navy: ['كحلي', '#1F2A5A'], lb: ['أزرق فاتح', '#ADD8E6'], bor: ['برتقالي فاقع', '#FF5F00'], blk: ['أسود', '#000000'], kha: ['كاكي', '#C2B090'],
  dg: ['أخضر غامق', '#006400'], lem: ['أصفر ليموني', '#FFF466'], red: ['أحمر', '#E00000'], gray: ['رمادي', '#808080'], or: ['برتقالي', '#FFA500'], sky: ['سماوي', '#5DADE2'], lgr: ['أخضر فاتح', '#90EE90'], yel: ['أصفر', '#FFD500'] };
const ACT_CAPS_BY_CAT_ = { '4-6': ['lg', 'mar', 'roy', 'navy', 'lb', 'bor', 'blk', 'kha', 'dg', 'lem', 'or', 'sky', 'lgr', 'yel'], '7-9': ['lg', 'mar', 'roy', 'navy', 'lb', 'bor', 'blk', 'kha', 'dg', 'lem', 'red', 'gray'], '10-11': ['lg', 'mar', 'roy', 'navy', 'or', 'sky', 'lgr'] };
const ACT_NAMES_ = { '4-6': ['خاتم الأنبياء', 'سيد الأوصياء', 'الكوثر', 'معز المؤمنين', 'سفينة النجاة', 'ذو الثفنات', 'الشاكر', 'الفاضل', 'الصابر', 'أنيس النفوس', 'المنتجب', 'الناصح', 'السراج', 'المؤمّل'],
  '7-9': ['الإحسان', 'كظم الغيظ', 'التقوى', 'الإيثار', 'المودة', 'الصدق', 'الحياء', 'العفو', 'الحِلم', 'التسامح', 'التواضع', 'حسن الذكر'],
  '10-11': ['جبل شمس', 'جبل سمحان', 'الجبل الأخضر', 'جبل حفيت', 'جبل الكور', 'جبل القرا', 'جبل مدر'] };
// [colour name, colour, team name]
function actCap_(cat, team) { const i = Number(team) - 1, k = (ACT_CAPS_BY_CAT_[cat] || [])[i]; return k ? ACT_CAP_[k].concat(ACT_NAMES_[cat][i]) : null; }
function actCaps_() { const out = {}; Object.keys(ACT_CAPS_BY_CAT_).forEach(function(cat) { out[cat] = {}; ACT_CAPS_BY_CAT_[cat].forEach(function(k, i) { const t = (i < 9 ? '0' : '') + (i + 1); out[cat][t] = actCap_(cat, t); }); }); return out; }
const ACT_PLACE_PTS_ = [100, 85, 70, 60, 50, 40, 30, 20, 10];
const ACT_ROUND_PTS_ = [3, 2, 1];
const ACT_WEIGHT_DEFAULT_ = { '4-6': 0, '7-9': 6, '10-11': 5 };
// Which staff committees see which activities (the others: everything). C07/C10 religious & cultural, C08 sports, C09 grades 10-11; com 'all' (the extra points): every activities supervisor; 'tent': the scouts' page and the head only.
// Tent evaluation (tents.html): the scouts grade every team 1-5 in each of these, once a day. The total goes straight into the team's score; the head sees it and can correct it.
const TENT_CRIT_ = ['نظافة الخيمة من الداخل', 'ترتيب الفرش والأغطية', 'ترتيب الحقائب والأغراض', 'ترتيب الأحذية', 'نظافة ما حول الخيمة'];
const TENT_GRADES_ = [[5, 'ممتاز'], [4, 'جيد جدًا'], [3, 'جيد'], [2, 'مقبول'], [1, 'ضعيف']];
const ACT_BONUS_MAX_ = 100; // one entry of extra points: a typing mistake (1000) is refused
const ACT_COMMITTEES_ = { sports: ['C08'], cultural: ['C07', 'C10'], teens: ['C09'] };

function actJsonSetting_(key, def) { try { const v = String(getSetting_(key) || ''); return v ? JSON.parse(v) : def; } catch (e) { return def; } }
function actList_() { return actJsonSetting_('ActList', ACT_DEFAULTS_); }
function actTeams_() { return actJsonSetting_('ActTeams', ACT_TEAMS_DEFAULT_); }
function actWeight_(cat) { const w = Number(getSetting_('ActWeight_' + cat)); return w > 0 ? w : ACT_WEIGHT_DEFAULT_[cat]; }
function actWeights_() { const o = {}; ACT_CATS_.forEach(function(c) { o[c] = actWeight_(c); }); return o; }
function actById_(id) { return actList_().filter(function(a) { return a.id === id; })[0] || null; }

// The two tabs make themselves the first time (nothing to run by hand).
function actSheet_(name, headers) {
  let sh = null;
  try { sh = getSheetByName_(name); } catch (e) {
    const ss = SpreadsheetApp.openById(SHEET_ID); sh = ss.insertSheet(name); sh.getRange(1, 1, 1, headers.length).setValues([headers]); SHEET_MEMO_[name] = sh;
  }
  return sh;
}
const ACT_ENTRY_HEADERS_ = ['Id', 'Time', 'Activity', 'Cat', 'Grp', 'Data', 'By', 'Status', 'ClientId'];
const ACT_PUB_HEADERS_ = ['Time', 'Key', 'Status', 'By', 'Note', 'Snapshot'];
function actEntriesSheet_() { return actSheet_('ActEntries', ACT_ENTRY_HEADERS_); }
function actPubSheet_() { return actSheet_('ActPublish', ACT_PUB_HEADERS_); }

// Google Sheets turns a typed "7-9" or "10-11" into a DATE (9 July, 11 October): read it back as the category.
// +12h lands on the same calendar day whatever the sheet's time zone is.
function actCatCell_(v) {
  if (Object.prototype.toString.call(v) !== '[object Date]') return String(v);
  const d = new Date(v.getTime() + 12 * 3600e3); const m = d.getUTCMonth() + 1, n = d.getUTCDate(); return Math.min(m, n) + '-' + Math.max(m, n); // day-first or month-first sheet: the same
}
function actReadEntries_() {
  const v = actEntriesSheet_().getDataRange().getValues(), h = v[0] || [], out = [];
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; };
    if (!g('Id')) continue;
    let d = {}; try { d = JSON.parse(String(g('Data') || '{}')); } catch (e) { d = {}; }
    out.push({ id: String(g('Id')), time: isoOf_(g('Time')), activity: String(g('Activity')), cat: actCatCell_(g('Cat')), grp: String(g('Grp')), data: d,
      by: String(g('By')), status: String(g('Status')), clientId: String(g('ClientId') || ''), _row: r + 1 });
  }
  return out;
}
// The latest decision per activity/category/group: draft (nothing yet) / submitted / returned / published.
function actReadPub_() {
  const v = actPubSheet_().getDataRange().getValues(), h = v[0] || [], last = {};
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; }, key = String(g('Key') || '');
    if (!key) continue;
    let snap = null; try { snap = g('Snapshot') ? JSON.parse(String(g('Snapshot'))) : null; } catch (e) { snap = null; }
    const prev = last[key];
    last[key] = { key: key, status: String(g('Status')), by: String(g('By')), at: isoOf_(g('Time')), note: String(g('Note') || ''),
      snapshot: snap || (prev && prev.snapshot) || null, publishedAt: String(g('Status')) === 'published' ? isoOf_(g('Time')) : (prev ? prev.publishedAt : '') };
  }
  return last;
}
const actKey_ = function(a, cat, grp) { return a + '|' + cat + '|' + grp; };

// ---- the table of one activity in one group, from its entries ----
function actStandings_(act, cat, grp, entries) {
  const teams = ((actTeams_()[cat] || {})[grp] || []).slice(), row = {};
  teams.forEach(function(t) { row[t] = { team: t, played: 0, won: 0, gf: 0, ga: 0, pts: 0, value: null, rounds: 0 }; });
  const mine = entries.filter(function(e) { return e.activity === act.id && e.cat === cat && e.grp === grp && e.status === 'ok'; });
  if (act.type === 'match') {
    mine.forEach(function(e) { const d = e.data, A = row[d.a], B = row[d.b]; if (!A || !B) return;
      A.played++; B.played++; A.gf += Number(d.ga) || 0; A.ga += Number(d.gb) || 0; B.gf += Number(d.gb) || 0; B.ga += Number(d.ga) || 0;
      if (d.winner === d.a) { A.won++; A.pts += 3; } else if (d.winner === d.b) { B.won++; B.pts += 3; } });
  } else if (act.type === 'places') {
    mine.forEach(function(e) { (e.data.order || []).forEach(function(t, i) { if (row[t]) { row[t].pts += ACT_ROUND_PTS_[i] || 0; row[t].rounds++; } }); });
  } else {
    mine.sort(function(x, y) { return x.time < y.time ? -1 : 1; }).forEach(function(e) { const r = row[e.data.team]; if (r && e.data.value !== '' && e.data.value !== null && isFinite(Number(e.data.value))) r.value = Number(e.data.value) + (act.sum ? r.value || 0 : 0); });
  }
  const score = function(r) { return act.type === 'number' ? r.value : r.pts; };
  const has = function(r) { return act.type === 'number' ? r.value !== null : (act.type === 'match' ? r.played > 0 : r.rounds > 0) || mine.length > 0; };
  const dir = act.type === 'number' && act.high === false ? 1 : -1;
  const list = teams.map(function(t) { return row[t]; });
  const ranked = list.filter(has).sort(function(x, y) { return dir * (score(x) - score(y)) || (act.type === 'match' ? ((y.gf - y.ga) - (x.gf - x.ga)) || (y.gf - x.gf) : 0); });
  // equal results share a place (and its points)
  ranked.forEach(function(r, i) { const p = ranked[i - 1]; r.place = (p && score(p) === score(r) && (act.type !== 'match' || (p.gf - p.ga === r.gf - r.ga && p.gf === r.gf))) ? p.place : i + 1; r.points = act.bonus ? r.value : ACT_PLACE_PTS_[r.place - 1] || 0; });
  list.filter(function(r) { return !has(r); }).forEach(function(r) { r.place = null; r.points = 0; ranked.push(r); });
  return { entries: mine.length, rows: ranked.map(function(r) { return { team: r.team, place: r.place, points: r.points, played: r.played, won: r.won, gf: r.gf, ga: r.ga, pts: r.pts, value: r.value, rounds: r.rounds }; }) };
}

// ---- totals for a category: average place points of the PUBLISHED activities x weight + the PUBLISHED extra points as they are ----
function actTotals_(cat, pub) {
  const groups = actTeams_()[cat] || {}, w = actWeight_(cat), out = [];
  Object.keys(groups).forEach(function(grp) {
    const shown = actList_().filter(function(a) { return a.cats.indexOf(cat) !== -1; }).map(function(a) { const p = pub[actKey_(a.id, cat, grp)]; return p && p.snapshot && p.publishedAt && p.snapshot.rows.some(function(x) { return x.place; }) ? { snap: p.snapshot, name: a.name, bonus: !!a.bonus } : null; }).filter(Boolean),
      done = shown.filter(function(d) { return !d.bonus; }), extra = shown.filter(function(d) { return d.bonus; });
    groups[grp].forEach(function(t) {
      const of = function(d) { const r = d.snap.rows.filter(function(x) { return x.team === t; })[0]; return r ? r.points : 0; };
      const pts = done.map(of), bonus = extra.reduce(function(n, d) { return n + of(d); }, 0);
      const avg = pts.length ? pts.reduce(function(a, b) { return a + b; }, 0) / pts.length : 0;
      out.push({ team: t, grp: grp, label: (Object.keys(groups).length > 1 && !actCap_(cat, t) ? grp + '-' : '') + t, cap: actCap_(cat, t), avg: Math.round(avg * 10) / 10, score: Math.round(avg * w + bonus), bonus: bonus, max: 100 * w, done: pts.length, pts: pts, acts: done.map(function(d) { return d.name; }) });
    });
  });
  return out.sort(function(a, b) { return b.score - a.score; });
}

function actCanSee_(user, act) {
  if (hasPerm_(user, 'actpublish') || hasPerm_(user, 'manage')) return true;
  const mine = splitCsv_(user.Committees), codes = Object.keys(ACT_COMMITTEES_).reduce(function(l, k) { return l.concat(ACT_COMMITTEES_[k]); }, []);
  if (act.com === 'all') return true;
  if (act.com === 'tent') return false;
  if (!mine.some(function(c) { return codes.indexOf(c) !== -1; })) return true; // no activity committee set: sees everything
  return mine.some(function(c) { return (ACT_COMMITTEES_[act.com] || []).indexOf(c) !== -1; });
}
const actAnyPerm_ = requireAnyPerm_(['actenter', 'actpublish']);

// Everything the screen needs at once: activities, teams, progress and the state of each group.
function handleActConfig_(data) {
  return withAuth_(data, actAnyPerm_, function(user) {
    const pub = actReadPub_(), entries = actReadEntries_(), teams = actTeams_();
    const acts = actList_().filter(function(a) { return actCanSee_(user, a); }).map(function(a) {
      const groups = [];
      a.cats.forEach(function(cat) { Object.keys(teams[cat] || {}).forEach(function(grp) { const p = pub[actKey_(a.id, cat, grp)] || {};
        groups.push({ cat: cat, grp: grp, status: p.status || 'draft', note: p.note || '', at: p.at || '', publishedAt: p.publishedAt || '',
          entries: entries.filter(function(e) { return e.activity === a.id && e.cat === cat && e.grp === grp && e.status === 'ok'; }).length }); }); });
      return Object.assign({}, a, { groups: groups }, a.tent ? { crit: TENT_CRIT_ } : {});
    });
    return { success: true, activities: acts, teams: teams, caps: actCaps_(), cats: ACT_CAT_NAME_, placePts: ACT_PLACE_PTS_, roundPts: ACT_ROUND_PTS_,
      weights: actWeights_(), batch: true, canPublish: hasPerm_(user, 'actpublish') };
  });
}
// One activity in one group: its entries (newest first), the live table, its state, and (bridge) the budgets from the weakest link.
function handleActState_(data) {
  return withAuth_(data, actAnyPerm_, function(user) {
    const a = actById_(String(data.activity || '')), cat = String(data.cat || ''), grp = String(data.grp || '');
    if (!a || a.cats.indexOf(cat) === -1 || !((actTeams_()[cat] || {})[grp])) return { success: false, code: 'NOT_FOUND', error: 'النشاط غير موجود' };
    if (!actCanSee_(user, a)) return { success: false, code: 'FORBIDDEN', error: 'ليس من أنشطة لجنتك' };
    const entries = actReadEntries_(), p = actReadPub_()[actKey_(a.id, cat, grp)] || {};
    const out = { success: true, standings: actStandings_(a, cat, grp, entries), status: p.status || 'draft', note: p.note || '', publishedAt: p.publishedAt || '',
      entries: entries.filter(function(e) { return e.activity === a.id && e.cat === cat && e.grp === grp && e.status === 'ok'; }).reverse().slice(0, 80)
        .map(function(e) { return { id: e.id, time: e.time, data: e.data, by: repUserName_(e.by), clientId: e.clientId }; }) };
    if (a.budgetFrom) { const src = actById_(a.budgetFrom); if (src) { const s = actStandings_(src, cat, grp, entries); out.budget = {}; s.rows.forEach(function(r) { if (r.value !== null) out.budget[r.team] = r.value; }); out.budgetName = src.name; } }
    return out;
  });
}

// One result. Validated against the group's teams; it counts at once (no approval step).
function handleActAdd_(data) {
  return withAuth_(data, actAnyPerm_, function(user) {
    const a = actById_(String(data.activity || '')), cat = String(data.cat || ''), grp = String(data.grp || '');
    const teams = a && a.cats.indexOf(cat) !== -1 ? ((actTeams_()[cat] || {})[grp] || null) : null;
    if (!teams) return { success: false, code: 'NOT_FOUND', error: 'النشاط غير موجود' };
    if (!actCanSee_(user, a)) return { success: false, code: 'FORBIDDEN', error: 'ليس من أنشطة لجنتك' };
    const isT = function(t) { return teams.indexOf(String(t)) !== -1; }, d = data.data || {}, clean = {};
    const numOk = function(x) { const v = Number(x.value); return isT(x.team) && x.value !== '' && x.value !== null && isFinite(v) && Math.abs(v) <= 1e7 && !(a.bonus && (Math.abs(v) > ACT_BONUS_MAX_ || (v < 0 && !a.sum))); };
    let many = null;
    if (a.type === 'match') {
      if (!isT(d.a) || !isT(d.b) || d.a === d.b) return { success: false, code: 'BAD_TEAMS', error: 'اختر فريقين مختلفين' };
      if (d.winner !== d.a && d.winner !== d.b) return { success: false, code: 'NO_WINNER', error: 'اختر الفائز' };
      clean.a = String(d.a); clean.b = String(d.b); clean.winner = String(d.winner); clean.ga = Math.max(0, Math.min(99, Number(d.ga) || 0)); clean.gb = Math.max(0, Math.min(99, Number(d.gb) || 0));
      clean.round = String(d.round || '').slice(0, 10); clean.court = String(d.court || '').slice(0, 10);
    } else if (a.type === 'places') {
      const o = (Array.isArray(d.order) ? d.order : []).map(String);
      if (o.length < 2 || o.length > 6 || !o.every(isT) || new Set(o).size !== o.length) return { success: false, code: 'BAD_ORDER', error: 'اضغط على فريقين على الأقل بالترتيب' };
      clean.order = o; clean.round = String(d.round || '').slice(0, 10);
    } else if (Array.isArray(d.list) && !a.sum) { // all the teams of one screen in ONE request (one lock, one table)
      const seen = {};
      if (!d.list.length || d.list.length > 20 || !d.list.every(function(x) { const k = String((x || {}).team); if (seen[k] || !numOk(x || {})) return false; seen[k] = 1; return true; })) return { success: false, code: 'BAD_VALUE', error: a.bonus ? 'اكتب أرقامًا من 0 إلى ' + ACT_BONUS_MAX_ : 'اكتب أرقامًا صحيحة' };
      many = d.list.map(function(x) { return { team: String(x.team), value: Number(x.value) }; });
    } else {
      if (!numOk(d)) return { success: false, code: 'BAD_VALUE', error: a.bonus ? 'اكتب رقمًا من 0 إلى ' + ACT_BONUS_MAX_ : 'اكتب رقمًا صحيحًا' };
      const val = Number(d.value); clean.team = String(d.team); clean.value = val;
      if (a.sum) { clean.note = String(d.note || '').trim().slice(0, 80); if (clean.note.length < 2 || !val) return { success: false, code: 'NOTE_REQUIRED', error: 'اكتب النقاط والسبب' }; }
    }
    const clientId = String(data.clientId || '').slice(0, 60), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const all = actReadEntries_();
      if (clientId) { const dup = all.filter(function(e) { return e.clientId === clientId || e.clientId.indexOf(clientId + '#') === 0; })[0]; if (dup) return { success: true, repeated: true, id: dup.id }; }
      const id = newId_('A'), row = function(c, i, cid) { return [i, new Date(), a.id, cat, grp, JSON.stringify(c), user.Username, 'ok', cid]; };
      if (many) appendRows_(actEntriesSheet_(), many.map(function(c, n) { return row(c, id + '-' + n, clientId ? clientId + '#' + c.team : ''); }));
      else appendSafe_(actEntriesSheet_(), row(clean, id, clientId));
      actCountNow_(a, cat, grp, user); // there is no approval step: what is saved is on the screen
      return { success: true, id: id };
    } finally { unlock_(lock); }
  });
}
// Undo one result (a mistake). Its author, or the head. Kept in the sheet as «void» (nothing is erased).
function handleActVoid_(data) {
  return withAuth_(data, actAnyPerm_, function(user) {
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const all = actReadEntries_(), id = String(data.id || ''), cref = String(data.cref || '');
      const e = all.filter(function(x) { return (id && x.id === id) || (cref && x.clientId === cref); })[0];
      if (!e) return { success: false, code: 'NOT_FOUND', error: 'غير موجود' };
      if (e.status !== 'ok') return { success: false, code: 'ALREADY_VOID', error: 'أُلغيت مسبقًا' };
      const ea = actById_(e.activity); // any supervisor of this activity may undo a mistake (the audit log keeps who)
      if (!sameUsername_(e.by, user.Username) && !(ea && actCanSee_(user, ea))) return { success: false, code: 'FORBIDDEN', error: 'ليس من أنشطة لجنتك' };
      setRowFields_(actEntriesSheet_(), e._row, { Status: 'void' });
      writeAudit_(user.Username, 'ACT_VOID', e.activity + '|' + e.cat + '|' + e.grp, e.id);
      if (ea) actCountNow_(ea, e.cat, e.grp, user);
      return { success: true };
    } finally { unlock_(lock); }
  });
}
// Every save counts at once: the group's table is written as published (called under the lock).
function actCountNow_(a, cat, grp, user) {
  const s = actStandings_(a, cat, grp, actReadEntries_());
  appendSafe_(actPubSheet_(), [new Date(), actKey_(a.id, cat, grp), 'published', user.Username, '', JSON.stringify({ rows: s.rows })]);
  try { CacheService.getScriptCache().remove('act_feed_v2'); } catch (e) { /* ignore */ }
}
const tentPerm_ = requireAnyPerm_(['tenteval', 'actpublish']);
function handleTentState_(data) {
  return withAuth_(data, tentPerm_, function() {
    const teams = actTeams_(), days = actList_().filter(function(a) { return a.tent; }), groups = [], done = {};
    ACT_CATS_.forEach(function(cat) { const g = teams[cat] || {}; Object.keys(g).forEach(function(grp) {
      groups.push({ cat: cat, grp: grp, name: ACT_CAT_NAME_[cat] + (Object.keys(g).length > 1 ? ' · المجموعة ' + grp : ''), teams: g[grp].map(function(t, i) { return { team: t, cap: actCap_(cat, t) }; }) }); }); });
    // the latest evaluation of each team and day
    actReadEntries_().filter(function(e) { return e.status === 'ok' && days.some(function(d) { return d.id === e.activity; }); }).sort(function(x, y) { return x.time < y.time ? -1 : x.time > y.time ? 1 : 0; })
      .forEach(function(e) { done[actKey_(e.activity, e.cat, e.grp) + '|' + e.data.team] = { scores: e.data.scores || null, total: e.data.value, note: e.data.note || '', by: repUserName_(e.by), time: e.time }; });
    return { success: true, days: days.map(function(d) { return { id: d.id, name: d.tent, cats: d.cats }; }), criteria: TENT_CRIT_, grades: TENT_GRADES_, groups: groups, done: done };
  });
}
// One team, one day: a grade for every criterion. A second save for the same team replaces the first.
function handleTentSave_(data) {
  return withAuth_(data, tentPerm_, function(user) {
    const a = actById_(String(data.activity || '')), cat = String(data.cat || ''), grp = String(data.grp || ''), team = String(data.team || '');
    if (!a || !a.tent || a.cats.indexOf(cat) === -1 || ((actTeams_()[cat] || {})[grp] || []).indexOf(team) === -1) return { success: false, code: 'NOT_FOUND', error: 'الفريق غير موجود' };
    const sc = Array.isArray(data.scores) ? data.scores.map(Number) : [];
    if (sc.length !== TENT_CRIT_.length || !sc.every(function(n) { return TENT_GRADES_.some(function(g) { return g[0] === n; }); })) return { success: false, code: 'INCOMPLETE', error: 'اختر درجة لكل بند' };
    const clientId = String(data.clientId || '').slice(0, 60), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (clientId && actReadEntries_().some(function(e) { return e.clientId === clientId; })) return { success: true, repeated: true };
      const total = sc.reduce(function(x, y) { return x + y; }, 0);
      appendSafe_(actEntriesSheet_(), [newId_('A'), new Date(), a.id, cat, grp, JSON.stringify({ team: team, value: total, scores: sc, note: String(data.note || '').trim().slice(0, 120) }), user.Username, 'ok', clientId]);
      actCountNow_(a, cat, grp, user);
      return { success: true, total: total };
    } finally { unlock_(lock); }
  });
}
// Delete the evaluation of one team on one day (a mistake). The rows stay in the sheet as «void»; the team goes back to «not graded».
function handleTentDelete_(data) {
  return withAuth_(data, tentPerm_, function(user) {
    const a = actById_(String(data.activity || '')), cat = String(data.cat || ''), grp = String(data.grp || ''), team = String(data.team || '');
    if (!a || !a.tent || a.cats.indexOf(cat) === -1 || ((actTeams_()[cat] || {})[grp] || []).indexOf(team) === -1) return { success: false, code: 'NOT_FOUND', error: 'الفريق غير موجود' };
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const mine = actReadEntries_().filter(function(e) { return e.status === 'ok' && e.activity === a.id && e.cat === cat && e.grp === grp && String(e.data.team) === team; });
      mine.forEach(function(e) { setRowFields_(actEntriesSheet_(), e._row, { Status: 'void' }); });
      if (mine.length) { writeAudit_(user.Username, 'TENT_DELETE', a.id + '|' + cat + '|' + grp, team); actCountNow_(a, cat, grp, user); }
      return { success: true, removed: mine.length };
    } finally { unlock_(lock); }
  });
}
// The totals table (staff screen).
function handleActTotals_(data) {
  return withAuth_(data, actAnyPerm_, function() { const pub = actReadPub_(), totals = {}; ACT_CATS_.forEach(function(c) { totals[c] = actTotals_(c, pub); }); return { success: true, totals: totals, weights: actWeights_() }; });
}

// For the big screen (public feed): PUBLISHED only, labels only. Cached a minute (the screens ask often).
function actFeed_() {
  const c = CacheService.getScriptCache();
  try { const hit = c.get('act_feed_v2'); if (hit) return JSON.parse(hit); } catch (e) { /* rebuild */ }
  let out = { totals: {}, latest: [] };
  try {
    const pub = actReadPub_(), teams = actTeams_();
    ACT_CATS_.forEach(function(cat) { const t = actTotals_(cat, pub); if (t.some(function(x) { return x.done > 0 || x.bonus; })) out.totals[cat] = { name: ACT_CAT_NAME_[cat], max: 100 * actWeight_(cat), w: actWeight_(cat), rows: t.slice(0, 14) }; });
    out.latest = Object.keys(pub).map(function(k) { return pub[k]; }).filter(function(p) { return p.status === 'published' && p.snapshot && p.snapshot.rows.some(function(x) { return x.place; }) && !(actById_(p.key.split('|')[0]) || {}).tent; }) // a tent grade joins the totals quietly
      .sort(function(x, y) { return x.publishedAt < y.publishedAt ? 1 : -1; }).slice(0, 4).map(function(p) {
        const parts = p.key.split('|'), a = actById_(parts[0]) || { name: parts[0], icon: '🏅' }, multi = Object.keys(teams[parts[1]] || {}).length > 1;
        return { activity: a.name, icon: a.icon, cat: ACT_CAT_NAME_[parts[1]] || parts[1], grp: multi ? parts[2] : '', at: p.publishedAt,
          rows: p.snapshot.rows.filter(function(r) { return r.place; }).slice(0, 6).map(function(r) { return { team: r.team, cap: actCap_(parts[1], r.team), place: r.place, points: r.points, value: r.value }; }), unit: a.unit || '' };
      });
  } catch (e) { out = { totals: {}, latest: [] }; }
  try { c.put('act_feed_v2', JSON.stringify(out), 60); } catch (e) { /* ignore */ }
  return out;
}
