// =============================================================
// Reception (secretariat desk):
//  1) A student who comes WITH his guardian (not by bus): record his arrival and the guardian's name.
//  2) New Student (separate screen, permission "addstudent", secretariat/admin only, never a bus supervisor): a student who is NOT in the
//     registration sheet is added by hand; he joins the normal lists, wristbands and reports.
// He is written in the Bus tab itself (Status = «إضافة · when · who»), so there is one list only. The "ExtraStudents" tab is still read, and is used
// only when the Bus tab has no Status column.
// =============================================================
const EXTRA_SHEET_ = 'ExtraStudents';

function extraSheet_() { return getSheetByName_(EXTRA_SHEET_); }
function readExtraStudents_() {
  let v; try { v = extraSheet_().getDataRange().getValues(); } catch (e) { return []; }
  const h = v[0] || [], out = [];
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; };
    if (!g('Id') || g('Active') === false) continue;
    out.push({ id: String(g('Id')).trim(), name: String(g('Name')).trim(), team: String(g('Team') || '').trim(), bus: String(g('Bus') || '').trim(), cls: String(g('Class') || '').trim(),
      photo: '', shirt: String(g('Shirt') || '').trim(), bags: Number(g('Bags')) || 0, foodAllergy: realValue_(g('FoodAllergy')), medical: realValue_(g('Medical')), trip: isYes_(g('Trip')), dob: dobText_(g('DOB')), age: ageFromDob_(g('DOB')), manual: true, withdrew: WITHDREW_RE_.test(String(g('Active'))) ? String(g('Active')).trim() : '', note: String(g('Note') || ''), addedAt: isoOf_(g('AddedAt')), addedBy: String(g('AddedBy') || ''), clientId: String(g('ClientId') || ''), _row: r + 1 });
  }
  return out;
}

function handleReceptionFind_(data) {
  return withAuth_(data, requirePerm_('reception'), function() {
    const q = String(data.q || '').trim().toLowerCase();
    if (q.length < 1) return { success: true, results: [] };
    const states = scanStates_().states;
    const res = readStudents_().students.filter(function(s) { return s.id.toLowerCase() === q || s.name.toLowerCase().indexOf(q) !== -1; }).slice(0, 12).map(function(s) {
      const st = states[s.id], o = publicStudent_(s, st, false); o.manual = !!(s.manual || s.added); o.arrival = st && st.state === 'boarded' ? (st.via === 'guardian' ? 'guardian' : 'bus') : ''; return o; });
    return { success: true, results: res };
  });
}

function cleanNote_(s, n) { return String(s || '').replace(/[()\n\r|]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n); } // free text (father, uncle Salim...): no brackets, so the stored line stays parseable
function guardianNote_(name, relation) { return 'ولي الأمر: ' + cleanNote_(name, 60) + (relation ? ' (' + relation + ')' : ''); }
function parseGuardian_(note) { const m = String(note || '').match(/^ولي الأمر: ([^(]*?)(?: \(([^)]*)\))?$/); return m ? { name: m[1], relation: m[2] || '' } : { name: '', relation: '' }; }

function handleReceptionArrive_(data) {
  return withAuth_(data, requirePerm_('reception'), function(user) {
    const student = findStudent_(data.studentId);
    if (!student) return noStudent_(data.studentId);
    const name = cleanNote_(data.guardian, 60);
    if (name.length < 3) return { success: false, code: 'BAD_REQUEST', error: 'اكتب اسم ولي الأمر' };
    const relation = cleanNote_(data.relation, 40); // a free note: father, uncle, maternal uncle...
    const clientId = String(data.clientId || '').slice(0, 60);
    // The stage is CHOSEN on the screen (arrival or trip-return stages only; the student must belong to it). No stage sent = the old behaviour.
    const stages = readStages_(), want = String(data.stageId || '').trim();
    let stage = null;
    if (stages && want) {
      stage = stages.filter(function(y) { return y.id === want; })[0] || null;
      if (!stage || stage.dir !== 'in') return { success: false, code: 'NO_STAGE', error: 'اختر مرحلة وصول صحيحة' };
      if (!stageIncludes_(stage, student)) return { success: false, code: 'NOT_IN_STAGE', error: 'ليس ضمن مرحلة «' + stage.name + '»' };
    }
    const sheet0 = scansSheet_(); // C2: open the spreadsheet BEFORE taking the lock
    const iStage = stage ? scanHeaders_(sheet0).indexOf('StageId') : -1;
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sc = scanStates_();
      if (clientId && sc.clients[clientId]) return { success: true, repeated: true };
      const cur = sc.states[student.id];
      if (stage && cur && cur.state !== 'withdrawn') {
        const rec = stageRec_(sc, student.id, stage);
        if (rec || (cur.state === 'boarded' && cur.ord >= stage.order)) { const v = rec || cur; return { success: false, code: 'DUPLICATE', error: v.via === 'guardian' ? 'سُجّل دخوله مسبقاً مع ولي أمره' : 'سُجّل صعوده الباص مسبقاً', at: fmtTime_(v.at), via: v.via || 'bus', student: publicStudent_(student, cur, false) }; }
      }
      if (!stage && cur && cur.state === 'boarded') return { success: false, code: 'DUPLICATE', error: cur.via === 'guardian' ? 'سُجّل دخوله مسبقاً مع ولي أمره' : 'سُجّل صعوده الباص مسبقاً', at: fmtTime_(cur.at), via: cur.via || 'bus', student: publicStudent_(student, cur, false) };
      if (cur && cur.state === 'withdrawn') return { success: false, code: 'WITHDRAWN', error: 'الطالب خرج بإذن' };
      const row = [new Date(), student.id, 'board', student.bus, user.Username, 'guardian', clientId, guardianNote_(name, relation)];
      if (stage && iStage !== -1) { while (row.length < iStage) row.push(''); row[iStage] = stage.id; }
      appendSafe_(sheet0, row);
      writeAudit_(user.Username, 'RECEPTION_ARRIVAL', student.id, 'guardian' + (stage ? ' stage=' + stage.id : ''));
      return { success: true, student: publicStudent_(student, scanStates_().states[student.id], false) };
    } finally {
      unlock_(lock);
    }
  });
}

function handleReceptionUndo_(data) {
  return withAuth_(data, requirePerm_('reception'), function(user) {
    const student = findStudent_(data.studentId);
    if (!student) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    scansSheet_(); // C2: open the spreadsheet BEFORE taking the lock
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const cur = scanStates_().states[student.id];
      if (!cur || cur.state !== 'boarded' || cur.via !== 'guardian') return { success: false, code: 'NOTHING_TO_UNDO', error: 'لا يوجد دخول مع ولي أمر للتراجع عنه' };
      const sh = scansSheet_(), urow = [new Date(), student.id, 'undo', student.bus, user.Username, 'guardian', '', ''];
      if (cur.stage) { const iS = scanHeaders_(sh).indexOf('StageId'); if (iS !== -1) { while (urow.length < iS) urow.push(''); urow[iS] = cur.stage; } }
      appendSafe_(sh, urow);
      writeAudit_(user.Username, 'RECEPTION_UNDO', student.id, '');
      return { success: true };
    } finally {
      unlock_(lock);
    }
  });
}

function handleReceptionList_(data) {
  return withAuth_(data, requirePerm_('reception'), function() {
    const sc = scanStates_(), states = sc.states, byId = {}, students = readStudents_().students;
    students.forEach(function(s) { byId[s.id] = s; });
    const stages = readStages_(), out = { success: true };
    let sel = null;
    if (stages) {
      const inn = stages.filter(function(x) { return x.dir === 'in'; });
      out.stages = inn.map(stageBrief_);
      const want = String(data.stageId || '').trim(), open = openStages_(inn, Date.now());
      sel = inn.filter(function(x) { return x.id === want; })[0] || open[0] || inn[0] || null;
    }
    const arrivals = [];
    Object.keys(states).forEach(function(id) {
      const s = byId[id]; if (!s) return;
      const st = sel ? stageRec_(sc, id, sel) : (states[id].state === 'boarded' ? states[id] : null);
      if (!st || st.via !== 'guardian') return;
      const g = parseGuardian_(st.note);
      arrivals.push({ id: id, name: s.name, team: s.team, cls: s.cls, bus: s.bus, at: st.at.toISOString(), by: repUserName_(st.by), guardian: g.name, relation: g.relation });
    });
    arrivals.sort(function(a, b) { return a.at < b.at ? 1 : -1; });
    out.arrivals = arrivals;
    if (sel) { // the numbers of the chosen stage: by bus + direct = present; the rest are still missing (names only, never phones)
      const stt = stageStats_(sel, students, sc, true);
      out.stage = stageBrief_(sel);
      out.count = { expected: stt.expected, direct: arrivals.length, bus: Math.max(0, stt.done - arrivals.length), present: stt.done, pending: stt.remaining.length, withdrawn: stt.withdrawn };
      out.pending = stt.remaining.slice(0, 400);
    }
    return out;
  });
}

// ---- New Student screen (permission 'addstudent'; a bus supervisor is refused even if the permission was ticked by mistake)
function requireAddStudent_(user) { return hasPerm_(user, 'addstudent') && !String(user.AssignedBus || '').trim(); }
function handleStudentAddList_(data) {
  return withAuth_(data, requireAddStudent_, function() {
    const r = readStudents_(), all = r.students;
    const bus = function(b) { return b === GUARDIAN_CELL_ ? 'guardian' : b; };
    // The phone, the birth date and the health notes are never sent back: only «written / empty», so the screen can say it.
    const added = all.concat(r.gone).filter(function(s) { return s.manual || s.added; }).map(function(s) {
      return { id: s.id, name: s.name, team: s.team, cls: s.cls, bus: bus(s.busGo), back: s.busBack === s.busGo ? '' : bus(s.busBack), shirt: s.shirt, trip: s.trip, note: s.note || '', tid: s.tid || '', addedAt: s.addedAt || '', addedBy: s.addedBy ? repUserName_(s.addedBy) : '',
        withdrew: !!s.withdrew, canEdit: !s.manual && !s.withdrew, has: { contact: !!s.hasContact, dob: !!s.dob, food: !!s.foodAllergy, medical: !!s.medical } };
    }).sort(function(a, b) { return a.addedAt < b.addedAt ? 1 : -1; });
    const uniq = function(f) { const m = {}; all.forEach(function(s) { const v = f(s); if (v && v !== GUARDIAN_CELL_) m[v] = 1; }); return Object.keys(m).sort(repNum_); };
    return { success: true, added: added, teams: uniq(function(s) { return s.team; }), buses: uniq(function(s) { return s.busGo; }), backs: uniq(function(s) { return s.busBack; }), classes: uniq(function(s) { return s.cls; }), hasBack: r.cols.back !== -1, inSheet: r.cols.status !== -1,
      cols: r.cols, names: STUDENT_HEADERS_ }; // the order and the names of the columns: a row copied from the sheet fills the form by itself
  });
}


// ---- Names: a student is NEVER added twice, for any reason (no override). Two names clash when, after removing diacritics,
// tatweel and spelling variants (أإآ/ى/ة/ؤئ), they are equal, hold the same words in another order, or differ by one letter (typo).
function normNameKey_(s) {
  return String(s || '').toLowerCase().replace(/[\u0610-\u061A\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/[^\u0621-\u064Aa-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
}
function oneEditApart_(a, b) {
  if (a === b) return true; const la = a.length, lb = b.length; if (Math.abs(la - lb) > 1) return false;
  let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
  if (la === lb) return a.slice(i + 1) === b.slice(i + 1);
  return la < lb ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}
function nameClash_(all, name) {
  const k = normNameKey_(name); if (!k) return null; const tok = k.split(' ').sort().join(' ');
  return all.filter(function(s) { const o = normNameKey_(s.name); return o === k || o.split(' ').sort().join(' ') === tok || (k.length >= 8 && oneEditApart_(o, k)); })[0] || null;
}

// The fields of the form = the columns of the Bus tab. Returns { f: clean values } or { error }.
function studentForm_(data) {
  const bad = function(code, error) { return { error: { success: false, code: code, error: error } }; };
  const name = String(data.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name.length < 3) return bad('BAD_REQUEST', 'اكتب اسم الطالب كاملًا');
  const cls = String(data.cls || '').trim().slice(0, 10);
  if (!cls || gradeOf_(cls) === null) return bad('BAD_REQUEST', 'اختر الصف (تعتمد عليه المراحل)');
  let dob = ''; if (String(data.dob || '').trim()) { dob = dobText_(String(data.dob).trim()); if (!dob || ageFromDob_(dob) === '') return bad('BAD_DOB', 'تاريخ الميلاد غير صحيح'); }
  let contact = latinDigits_(data.contact || '').replace(/\D/g, '').replace(/^00/, ''); if (/^[279]\d{7}$/.test(contact)) contact = '968' + contact; // the sheet writes the phone with the country code
  if (String(data.contact || '').trim() && !/^\d{8,15}$/.test(contact)) return bad('BAD_PHONE', 'رقم ولي الأمر غير صحيح');
  const cell = function(v) { const t = String(v || '').trim().slice(0, 20); return t === 'guardian' ? GUARDIAN_CELL_ : t; };
  return { f: { name: name, cls: cls, team: String(data.team || '').trim().slice(0, 40), bus: cell(data.bus), back: cell(data.back), contact: contact, trip: isYes_(data.trip) ? 'نعم' : '', dob: dob,
    foodAllergy: cleanNote_(data.foodAllergy, 100), medical: cleanNote_(data.medical, 100), note: cleanNote_(data.note, 100), shirt: normSize_(data.shirt).slice(0, 8), tid: String(data.tid || '').trim().slice(0, 20) } };
}
// What must hold against the students already there (all = everybody, the withdrawn too). self = the number being edited.
function studentFormClash_(f, r, all, self) {
  const others = all.filter(function(s) { return s.id !== self; }), sheet = others.filter(function(s) { return !s.manual; });
  if (f.team && !all.some(function(s) { return s.team === f.team; })) return { success: false, code: 'BAD_REQUEST', error: 'فريق غير معروف' };
  if (f.bus && f.bus !== GUARDIAN_CELL_ && !sheet.some(function(s) { return s.busGo === f.bus; })) return { success: false, code: 'BAD_REQUEST', error: 'باص غير موجود' };
  if (f.back && f.back !== GUARDIAN_CELL_ && !sheet.some(function(s) { return s.busBack === f.back; })) return { success: false, code: 'BAD_REQUEST', error: 'باص الرجوع غير موجود' };
  if (f.back && r.cols.back === -1) return { success: false, code: 'NO_COLUMN', error: 'أضف عمود Return Bus في سجل الطلاب أولًا' };
  const t = f.tid.toLowerCase(), who = t && others.filter(function(s) { return s.id.toLowerCase() === t || String(s.tid || '').toLowerCase() === t; })[0];
  if (who) return { success: false, code: 'DUPLICATE_ID', error: 'رقم التدريس مستخدم لطالب آخر (رقم ' + who.id + ')' };
  const same = nameClash_(others, f.name); // no override: the student already exists, open him instead of adding him again
  if (same) return { success: false, code: same.withdrew ? 'WITHDREW' : 'DUPLICATE_NAME', error: same.withdrew ? 'هذا الطالب مسجّل «انسحب». يعيده الأدمن من شاشة «نقل باص / انسحاب».' : 'هذا الطالب مسجّل مسبقًا. لا يمكن إضافته مرة ثانية.', existing: { id: same.id, name: same.name, team: same.team, bus: same.bus, cls: same.cls } };
  return null;
}
function afterRosterChange_() {
  clearStudentsCache_(); // every screen sees it at once
  clearLeader_();
}

function handleStudentAdd_(data) {
  return withAuth_(data, requireAddStudent_, function(user) {
    const v = studentForm_(data); if (v.error) return v.error; const f = v.f;
    const own = latinDigits_(data.id || '').trim().toUpperCase(), bags = Math.max(0, Math.min(20, Math.floor(Number(data.bags) || 0)));
    if (own && !/^[A-Z0-9][A-Z0-9-]{0,19}$/.test(own)) return { success: false, code: 'BAD_ID', error: 'رقم الطالب: أرقام أو حروف إنجليزية فقط' };
    const clientId = String(data.clientId || '').slice(0, 60), cache = CacheService.getScriptCache();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const extra = readExtraStudents_();
      if (clientId) {
        const dup = extra.filter(function(x) { return x.clientId === clientId; })[0]; if (dup) return { success: true, repeated: true, id: dup.id, name: dup.name };
        const was = cache.get('sadd_' + clientId); if (was) return { success: true, repeated: true, id: was, name: f.name };
      }
      // Everything below uses a FRESH read made inside the lock (never the shared cache, which may be up to a minute old):
      // the registration sheet AND every hand-added student, so a number is never given twice.
      const now = readStudents_(true), all = now.students.concat(now.gone); // a withdrawn student keeps his number and his name
      const no = studentFormClash_(f, now, all, '') || busFull_(now, 'go', f.bus, f.cls, '') || (now.cols.back !== -1 && busFull_(now, 'back', f.back || f.bus, f.cls, '')); if (no) return no;
      const taken = {}; let n = 0;
      all.concat(extra).forEach(function(s) { taken[s.id.toUpperCase()] = s; if (s.tid) taken[String(s.tid).toUpperCase()] = s; const m = /^X(\d+)$/i.exec(s.id); if (m) n = Math.max(n, Number(m[1])); });
      if (own && taken[own]) return { success: false, code: 'DUPLICATE_ID', error: 'رقم الطالب مستخدم لطالب آخر (رقم ' + taken[own].id + ')' };
      let id = own || 'X' + (n + 1); while (!own && taken[id]) { n++; id = 'X' + (n + 1); }
      if (now.cols.status !== -1) { // in the Bus tab itself, under the last student: one list only
        const tag = 'إضافة · ' + Utilities.formatDate(new Date(), 'Asia/Muscat', 'yyyy-MM-dd HH:mm') + ' · ' + user.Username;
        writeBusRow_(studentsTab_(), 0, now.cols, Object.assign({ id: id, status: tag }, f));
        if (clientId) try { cache.put('sadd_' + clientId, id, 21600); } catch (e) { /* the name check still stops a second copy */ }
      } else { // a sheet without a Status column: the separate tab, as before
        appendSafe_(extraSheet_(), [id, f.name, f.cls, f.team, f.bus, f.shirt, f.note, new Date(), user.Username, true, clientId, f.trip, f.foodAllergy, f.medical, bags || '', f.dob]);
      }
      afterRosterChange_();
      writeAudit_(user.Username, 'STUDENT_ADDED', id, 'bus=' + f.bus);
      if (now.cols.status !== -1) syncReg_([id], f);
      return { success: true, id: id, name: f.name };
    } finally {
      unlock_(lock);
    }
  });
}
function studentsTab_() { return SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME); }
// Writes the given fields in their columns, as plain text like the rest of the tab. row 0 = a new row under the last one.
function writeBusRow_(sh, row, cols, f) {
  if (!row) { row = sh.getLastRow() + 1; if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 50); }
  Object.keys(f).forEach(function(k) { if (cols[k] === undefined || cols[k] === -1) return; const c = sh.getRange(row, cols[k] + 1); if (c.setNumberFormat) c.setNumberFormat('@'); c.setValue(cellSafe_(f[k])); });
}

// Correct a student who was ADDED BY HAND (the registered ones are corrected in the sheet). His number never changes: records and the QR use it.
// The phone, birth date and health notes come empty from the screen when they were not touched: empty = keep what is written.
const KEEP_IF_EMPTY_ = { contact: 'رقم ولي الأمر', dob: 'تاريخ الميلاد', foodAllergy: 'الحساسية', medical: 'الحالة الصحية' };
function handleStudentEdit_(data) {
  return withAuth_(data, requireAddStudent_, function(user) {
    const v = studentForm_(data); if (v.error) return v.error; const f = v.f, id = String(data.studentId || '').trim();
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const r = readStudents_(true), all = r.students.concat(r.gone), s = r.students.filter(function(x) { return x.id === id; })[0];
      if (!s) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
      if (!s.added || s.manual) return { success: false, code: 'NOT_ADDED', error: 'يُعدَّل من هنا المضافون يدويًا فقط. المسجّل من البداية تُعدَّل بياناته في سجل الطلاب' };
      const no = studentFormClash_(f, r, all, id); if (no) return no;
      const old = { name: s.name, cls: s.cls, team: s.team, bus: s.busGo, back: s.busBack === s.busGo ? '' : s.busBack, trip: s.trip ? 'نعم' : '', note: s.note, shirt: s.shirt, tid: s.tid }, ch = {};
      if (f.back === f.bus) f.back = '';
      Object.keys(old).forEach(function(k) { if (String(old[k] || '') !== f[k]) ch[k] = f[k]; });
      Object.keys(KEEP_IF_EMPTY_).forEach(function(k) { if (f[k]) ch[k] = f[k]; });
      if (!Object.keys(ch).length) return { success: true, repeated: true, id: id, name: s.name };
      if ((ch.bus !== undefined || ch.back !== undefined || ch.cls !== undefined) && scanStates_().states[id]) return { success: false, code: 'ARRIVED', error: 'سُجّل صعوده أو وصوله، فلا يتغير الباص أو الصف من هنا. الباص يغيّره الأدمن من شاشة «نقل باص / انسحاب»' };
      if (ch.bus !== undefined || ch.back !== undefined || ch.cls !== undefined) { const full = busFull_(r, 'go', f.bus, f.cls, id) || (r.cols.back !== -1 && busFull_(r, 'back', f.back || f.bus, f.cls, id)); if (full) return full; }
      const sh = studentsTab_();
      // the row is checked again right before writing: somebody may have sorted the sheet meanwhile
      if (String(sh.getRange(s._row, r.cols.id + 1, 1, 1).getValues()[0][0]).trim() !== id) return { success: false, code: 'RETRY', error: 'تغيّر ترتيب سجل الطلاب. حاول مرة أخرى' };
      writeBusRow_(sh, s._row, r.cols, ch);
      afterRosterChange_();
      writeAudit_(user.Username, 'STUDENT_EDITED', id, Object.keys(ch).join(',')); // which fields, never their content
      syncReg_([id], f);
      return { success: true, id: id, name: f.name };
    } finally { unlock_(lock); }
  });
}
