// ============================================================
// MUKHAYYAM — Platform API (v2)
// - Every data read/write requires a valid token (no public endpoints).
// - Students are read by COLUMN NAME from the active student sheet.
// - Attendance, bags and bus status are stored in the MAIN sheet
//   (tabs: Scans, Bags, BusLive) so swapping the student sheet never loses logs.
// ============================================================
const SHEET_ID = 'PUT_YOUR_MAIN_SHEET_ID_HERE'; // المعرّف بين /d/ و /edit في رابط شيت المنصة الرئيسي
const SHEET_NAME = 'Bus';
const API_VERSION = '2.0.0';
// The build stamp: change it EVERY time a server file changes, together with PAGE_BUILD in ui.js. The pages show both and warn when the server is older than the page.
const BUILD = '2026-12-29.1';
const UNDO_WINDOW_MS = 2 * 60 * 1000; // a bus supervisor may correct only his LAST record, within 2 minutes
const MAX_BAGS = 20;
const BUS_STATUSES = ['boarding', 'departed', 'onway', 'arrived'];

function getStudentSpreadsheetId_() {
  const id = getSetting_('ActiveStudentSheetId');
  return id || SHEET_ID;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

// Public GET: health check only. All student data requires a token via POST.
function doGet() {
  return json_({ ok: true, service: 'mukhayyam', version: API_VERSION, build: BUILD });
}

const ACTIONS_ = {
  login: function(d) { return handleLogin_(d); },
  pkRegOptions: function(d) { return handlePkRegOptions_(d); },
  pkRegister: function(d) { return handlePkRegister_(d); },
  pkLoginOptions: function(d) { return handlePkLoginOptions_(d); },
  pkLogin: function(d) { const r = handlePkLogin_(d); if (!r.success) notePkFail_(r.code, d); return r; },
  pkList: function(d) { return handlePkList_(d); },
  pkRevoke: function(d) { return handlePkRevoke_(d); },
  callSend: function(d) { return handleCallSend_(d); },
  callAck: function(d) { return handleCallAck_(d); },
  callsCheck: function(d) { return handleCallsCheck_(d); },
  pushKey: function(d) { return handlePushKey_(d); },
  pushSubscribe: function(d) { return handlePushSubscribe_(d); },
  pushPeek: function(d) { return handlePushPeek_(d); },
  createUser: function(d) { return handleCreateUser_(d); },
  readiness: function(d) { return handleReadiness_(d); },
  staffActivity: function(d) { return handleStaffActivity_(d); },
  listUsers: function(d) { return handleListUsers_(d); },
  resetPassword: function(d) { return handleResetPassword_(d); },
  pwHelpRequest: function(d) { return handlePwHelpRequest_(d); },
  pwHelpList: function(d) { return handlePwHelpList_(d); },
  pwHelpDone: function(d) { return handlePwHelpDone_(d); },
  unlockAccount: function(d) { return handleUnlockAccount_(d); },
  setUserActive: function(d) { return handleSetUserActive_(d); },
  updateUserProfile: function(d) { return handleUpdateUserProfile_(d); },
  getMyAccess: function(d) { return handleGetMyAccess_(d); },
  getCatalog: function(d) { return handleGetCatalog_(d); },
  updateUserAccess: function(d) { return handleUpdateUserAccess_(d); },
  checkStudentSheet: function(d) { return withAuth_(d, requireAnyPerm_(['manage', 'support']), function() { return { success: true, report: checkStudentSheet_() }; }); },
  roster: function(d) { return handleRoster_(d); },
  lookup: function(d) { return handleLookup_(d); },
  scan: function(d) { return handleScan_(d); },
  counter: function(d) { return handleCounter_(d); },
  excuse: function(d) { return handleExcuse_(d); },
  busOptions: function(d) { return handleBusOptions_(d); },
  photoSave: function(d) { return handlePhotoSave_(d); },
  photoGet: function(d) { return handlePhotoGet_(d); },
  photosDeleteAll: function(d) { return handlePhotosDeleteAll_(d); },
  resetPreview: function(d) { return handleResetPreview_(d); },
  resetEventData: function(d) { return handleResetEventData_(d); },
  setResetPin: function(d) { return handleSetResetPin_(d); },
  tempExit: function(d) { return handleTempExit_(d); },
  busMoveFind: function(d) { return handleBusMoveFind_(d); },
  busMove: function(d) { return handleBusMove_(d); },
  arrivalDay: function(d) { return handleArrivalDay_(d); },
  moveList: function(d) { return handleMoveList_(d); },
  moveStudents: function(d) { return handleMoveStudents_(d); },
  studentStatus: function(d) { return handleStudentStatus_(d); },
  busState: function(d) { return handleBusState_(d); },
  busStatus: function(d) { return handleBusStatus_(d); },
  markArrived: function(d) { return handleMarkArrived_(d); },
  bag: function(d) { return handleBag_(d); },
  busLive: function(d) { return handleBusLive_(d); },
  trackPing: function(d) { return handleTrackPing_(d); },
  trackPingCheck: function(d) { return handleTrackPingCheck_(d); },
  leaderSummary: function(d) { return handleLeaderSummary_(d); },
  leaderAll: function(d) { return handleLeaderAll_(d); },
  weather: function(d) { return handleWeather_(d); },
  dayProgram: function(d) { return handleDayProgram_(d); },
  setCampLocation: function(d) { return handleSetCampLocation_(d); },
  printList: function(d) { return handlePrintList_(d); },
  createCase: function(d) { return handleCreateCase_(d); },
  listCases: function(d) { return handleListCases_(d); },
  updateCase: function(d) { return handleUpdateCase_(d); },
  myCases: function(d) { return handleMyCases_(d); },
  history: function(d) { return handleHistory_(d); },
  custodyFind: function(d) { return handleCustodyFind_(tidQ_(d)); },
  custodyRecord: function(d) { return handleCustodyRecord_(d); },
  custodySummary: function(d) { return handleCustodySummary_(d); },
  withdrawStart: function(d) { return handleWithdrawStart_(d); },
  actConfig: function(d) { return handleActConfig_(d); },
  actState: function(d) { return handleActState_(d); },
  actAdd: function(d) { return handleActAdd_(d); },
  actVoid: function(d) { return handleActVoid_(d); },
  actTotals: function(d) { return handleActTotals_(d); },
  tentState: function(d) { return handleTentState_(d); },
  tentSave: function(d) { return handleTentSave_(d); },
  tentDelete: function(d) { return handleTentDelete_(d); },
  directory: function(d) { return handleDirectory_(d); },
  marketState: function(d) { return handleMarketState_(d); },
  marketBuy: function(d) { return handleMarketBuy_(d); },
  marketVoid: function(d) { return handleMarketVoid_(d); },
  marketSet: function(d) { return handleMarketSet_(d); },
  medClearCreate: function(d) { return handleMedClearCreate_(d); },
  medClearList: function(d) { return handleMedClearList_(d); },
  medClearApprove: function(d) { return handleMedClearApprove_(d); },
  medClearReturn: function(d) { return handleMedClearReturn_(d); },
  withdrawClose: function(d) { return handleWithdrawClose_(d); },
  withdrawCancel: function(d) { return handleWithdrawCancel_(d); },
  withdrawReopen: function(d) { return handleWithdrawReopen_(d); },
  gateList: function(d) { return handleGateList_(d); },
  gateCheck: function(d) { return handleGateCheck_(tidQ_(d)); },
  gateConfirm: function(d) { return handleGateConfirm_(d); },
  withdrawList: function(d) { return handleWithdrawList_(d); },
  medFind: function(d) { return handleMedFind_(tidQ_(d)); },
  medInfo: function(d) { return handleMedInfo_(d); },
  medRoster: function(d) { return handleMedRoster_(d); },
  medOpen: function(d) { return handleMedOpen_(d); },
  medUpdate: function(d) { return handleMedUpdate_(d); },
  medClose: function(d) { return handleMedClose_(d); },
  medList: function(d) { return handleMedList_(d); },
  medStats: function(d) { return handleMedStats_(d); },
  nutritionSummary: function(d) { return handleNutritionSummary_(d); },
  nutritionAck: function(d) { return handleNutritionAck_(d); },
  prayerList: function(d) { return handlePrayerList_(d); },
  prayerSave: function(d) { return handlePrayerSave_(d); },
  displayTheme: function(d) { return handleDisplayTheme_(d); },
  programList: function(d) { return handleProgramList_(d); },
  programImport: function(d) { return handleProgramImport_(d); },
  programReview: function(d) { return handleProgramReview_(d); },
  teamsSave: function(d) { return handleTeamsSave_(d); },
  roundSave: function(d) { return handleRoundSave_(d); },
  receptionFind: function(d) { return handleReceptionFind_(tidQ_(d)); },
  receptionArrive: function(d) { return handleReceptionArrive_(d); },
  receptionUndo: function(d) { return handleReceptionUndo_(d); },
  receptionList: function(d) { return handleReceptionList_(d); },
  studentAdd: function(d) { return handleStudentAdd_(d); },
  studentEdit: function(d) { return handleStudentEdit_(d); },
  studentAddList: function(d) { return handleStudentAddList_(d); },
  reportOptions: function(d) { return handleReportOptions_(d); },
  reportData: function(d) { return handleReportData_(d); },
  shirtStock: function(d) { return handleShirtStock_(d); },
  shirtFind: function(d) { return handleShirtFind_(tidQ_(d)); },
  shirtGive: function(d) { return handleShirtGive_(d); },
  shirtUndo: function(d) { return handleShirtUndo_(d); },
  shirtStockSet: function(d) { return handleShirtStockSet_(d); },
  shirtAddStaff: function(d) { return handleShirtAddStaff_(d); },
  nutritionSetStaff: function(d) { return handleNutritionSetStaff_(d); },
  mediaList: function(d) { return handleMediaList_(d); },
  annSave: function(d) { return handleAnnSave_(d); },
  annStatus: function(d) { return handleAnnStatus_(d); },
  resSave: function(d) { return handleResSave_(d); },
  resStatus: function(d) { return handleResStatus_(d); },
  resSaveBatch: function(d) { return handleResSaveBatch_(d); },
  lostAdd: function(d) { return handleLostAdd_(d); },
  lostList: function(d) { return handleLostList_(d); },
  lostReturn: function(d) { return handleLostReturn_(d); },
  lostFlash: function(d) { return handleLostFlash_(d); },
  lostImage: function(d) { return handleLostImage_(d); },
  bulletin: function(d) { return handleBulletin_(d); },
  stages: function(d) { return handleStages_(d); },
  feed: function(d) { return handleFeed_(d); },
  feedKeyCreate: function(d) { return handleFeedKeyCreate_(d); }
};

function doPost(e) {
  const startedMs_ = Date.now();
  REQ_ = {};
  try {
    if (!e || !e.postData || !e.postData.contents || e.postData.contents.length > 200000) {
      return json_({ success: false, error: 'Bad request' });
    }
    const data = JSON.parse(e.postData.contents);
    const fn = Object.prototype.hasOwnProperty.call(ACTIONS_, data.action) ? ACTIONS_[data.action] : null;
    if (!fn) return json_({ success: false, error: 'Invalid action' });
    // A record made on a phone BEFORE the rehearsal data was reset (kept offline, sent later) is refused, so the rehearsal never comes back.
    if (data.clientTime) { const resetAt = Number(getSetting_('DataResetAt')) || 0; if (resetAt && Number(data.clientTime) < resetAt) return json_({ success: false, code: 'BEFORE_RESET', error: 'سُجّل قبل إعادة ضبط البيانات، فلم يُحفظ' }); }
    const out = fn(data);
    if (AFTER_NOTIFY_.length) { try { flushNotify_(); } catch (e) { /* a notification never breaks the action */ } }
    if (data.timing === true && out && typeof out === 'object') out.serverMs = Date.now() - startedMs_; // only when asked (the load test page): the time the SERVER spent, apart from the network
    if (['leaderSummary', 'leaderAll', 'weather', 'trackPingCheck', 'lostImage', 'lostList', 'feed', 'callsCheck', 'pushPeek', 'pushKey', 'staffActivity', 'readiness', 'dayProgram', 'marketState', 'tentState',
      'actConfig', 'actState', 'actTotals', 'actAdd', 'actVoid', 'tentSave', 'tentDelete', 'directory', 'moveList', 'marketBuy', 'getMyAccess', 'bulletin', 'roster', 'lookup', 'myCases', 'medClearList', 'pwHelpList', 'busOptions', 'programList', 'receptionList'] /* they change nothing the leader sees */.indexOf(data.action) === -1) clearLeader_();
    if (['createUser', 'updateUserAccess', 'setUserActive', 'updateUserProfile'].indexOf(data.action) !== -1) { try { CacheService.getScriptCache().remove('counter_on'); } catch (e) { /* ignore */ } }
    return json_(out);
  } catch (error) {
    Logger.log('doPost error: ' + error + '\n' + (error && error.stack));
    noteServerError_(); // counted for the leader screen («server health»)
    return json_({ success: false, error: 'Server error' }); // never leak internals
  } finally { REQ_ = null; }
}

// Unique record id: time + random suffix (two records created in the same millisecond never collide).
function newId_(prefix) {
  return prefix + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 46656).toString(36).toUpperCase().padStart(3, '0');
}

// Authorize, then run. `fn(user)` returns the response object.
function withAuth_(data, checkFn, fn) {
  const auth = authorize_(data.token, checkFn);
  if (!auth.ok) return { success: false, error: 'غير مصرَّح: ' + auth.reason, code: auth.reason };
  return fn(auth.user);
}

// ---------------- Students: read by COLUMN NAME ----------------
const STUDENT_HEADERS_ = {
  id: ['student id', 'studentid', 'id', 'رقم الطالب', 'الرقم'],
  name: ['name', 'student name', 'الاسم', 'اسم الطالب'],
  team: ['team name', 'team', 'الفريق'],
  bus: ['bus number', 'bus', 'الباص', 'رقم الباص'],
  back: ['return bus', 'باص الرجوع', 'باص العودة'], // the bus he goes HOME with; no such column = the same bus both ways
  tid: ['رقم التدريس', 'teaching id'],
  contact: ['contact number', 'contact', 'phone', 'رقم التواصل', 'هاتف ولي الأمر'],
  cls: ['class', 'grade', 'الصف'],
  photo: ['photo url', 'photo', 'الصورة'],
  shirt: ['shirt size', 'shirt', 'size', 'مقاس القميص', 'المقاس'],
  bags: ['bags', 'bag count', 'عدد الحقائب'],
  foodAllergy: ['food allergy', 'food allergies', 'allergy', 'الحساسية الغذائية', 'حساسية الطعام'],
  medical: ['medical notes', 'medical', 'health', 'chronic', 'ملاحظات طبية', 'الحالة الصحية'],
  age: ['age', 'العمر', 'age (years)'],
  dob: ['date of birth', 'dob', 'birth date', 'birthdate', 'birthday', 'تاريخ الميلاد', 'تاريخ الولادة'],
  trip: ['trip', 'external trip', 'رحلة', 'الرحلة', 'رحلة خارجية', 'الرحلة الخارجية'],
  note: ['notes', 'note', 'ملاحظات', 'ملاحظة'], // read only for students added by hand
  arrive: ['arrival day', 'يوم الوصول'], // «الجمعة» / «الأربعاء»: he arrives with the other group (empty = by his class)
  status: ['status', 'الحالة'] // «انسحب» = he withdrew before the camp: kept in the sheet, counted nowhere
};
const STUDENT_REQUIRED_ = ['id', 'name', 'bus'];

function findStudentColumns_(headerRow) {
  const norm = headerRow.map(function(h) { return String(h).trim().toLowerCase(); });
  const cols = {};
  Object.keys(STUDENT_HEADERS_).forEach(function(key) {
    cols[key] = -1;
    for (let i = 0; i < norm.length; i++) {
      if (STUDENT_HEADERS_[key].indexOf(norm[i]) !== -1) { cols[key] = i; break; }
    }
  });
  if (cols.dob === -1) { for (let i = 0; i < norm.length; i++) { if (/birth|ميلاد|ولادة/.test(norm[i])) { cols.dob = i; break; } } } // any header that mentions a birth date
  return cols;
}

// Parents often write "لا يوجد" / "no" / "-" in health fields: treat these as empty.
function realValue_(v) {
  const t = String(v === undefined || v === null ? '' : v).trim();
  const k = t.replace(/[.\-–—_\s\/]/g, '').toLowerCase();
  return /^(|لا|لايوجد|لاتوجد|لاشيء|لاشي|ليس|ليسلديه|ليسلديهحساسية|لايعاني|سليم|none|no|non|na|nil|nothing|0)$/.test(k) ? '' : t;
}

// Birth date: a real date, or text like 2012-05-17 / 17/05/2012 / ١٧-٥-٢٠١٢ -> {y,m,d} or null. Unreadable = null.
function parseDob_(v) {
  let y, m, d;
  if (v instanceof Date) { if (isNaN(v.getTime())) return null; y = v.getFullYear(); m = v.getMonth() + 1; d = v.getDate(); }
  else {
    const s = latinDigits_(String(v === undefined || v === null ? '' : v)).trim(); let x;
    if ((x = /^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})/.exec(s))) { y = +x[1]; m = +x[2]; d = +x[3]; }
    else if ((x = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/.exec(s))) { y = +x[3]; d = +x[1]; m = +x[2]; if (m > 12 && d <= 12) { const k = d; d = m; m = k; } } // day first (month first only when the first part cannot be a month)
    else return null;
  }
  return m >= 1 && m <= 12 && d >= 1 && d <= 31 && y > 1900 ? { y: y, m: m, d: d } : null;
}
// Age in whole years (Muscat today). Unlikely ages (< 3 or > 30) = ''.
function ageFromDob_(v, nowMs) {
  const b = parseDob_(v); if (!b) return '';
  const n = new Date((nowMs || Date.now()) + 4 * 3600000), ny = n.getUTCFullYear(), nm = n.getUTCMonth() + 1, nd = n.getUTCDate();
  let age = ny - b.y; if (nm < b.m || (nm === b.m && nd < b.d)) age--;
  return age >= 3 && age <= 30 ? String(age) : '';
}
function dobText_(v) { const b = parseDob_(v); return b ? b.y + '-' + (b.m < 10 ? '0' : '') + b.m + '-' + (b.d < 10 ? '0' : '') + b.d : ''; }
// fresh=true skips the cache (used inside the lock when a new student number is chosen).
// «ولي الأمر» in the Bus column = he comes and leaves with his guardian: no bus on purpose (an EMPTY cell is still reported as a mistake).
const WITH_GUARDIAN_RE_ = /ولي|أهل|اهل|guardian|parent/i;
// Every screen reads s.bus = the bus that matters NOW: the arrival bus until the day of the departures, then the return bus.
const GUARDIAN_CELL_ = 'ولي الأمر';
function busLeg_() {
  const set = String(getSetting_('BusLeg') || '').trim().toLowerCase(); // 'go' / 'back' in Settings forces it (for a rehearsal); empty = by the date
  if (set === 'go' || set === 'back') return set;
  const out = (readStages_() || []).filter(function(x) { return x.dir === 'out' && !x.tripOnly && x.startMs; }).map(function(x) { return x.startMs; });
  if (!out.length) return 'go';
  const first = Math.min.apply(null, out), day = Math.floor((first + MUSCAT_MS_) / 86400000) * 86400000 - MUSCAT_MS_; // from midnight (Muscat) of that day
  return Date.now() >= day ? 'back' : 'go';
}
// Withdrew before the camp (the Status column says «انسحب», written by the administrator's screen or by hand in the sheet):
// r.students = who is really coming, so every count, list and report leaves him out; r.gone = the withdrawn, for the administrator's screen.
const WITHDREW_ = 'انسحب', WITHDREW_RE_ = /^\s*(انسح|منسحب|withdr)/i;
// «إضافة» typed in the Status column of a row added to the sheet by hand: he counts like everybody and is listed as «added» on the leader screen.
const ADDED_RE_ = /^\s*([إاأ]ضاف|[أا]ضيف|مضاف|added)/i;
// The «new student» screen writes him in the Bus tab itself, with «إضافة · 2026-12-27 14:05 · username» in Status. If he withdraws later that text is
// kept at the end of the Status, in square brackets, so he stays on the «added» list too and comes back as he was.
function addTag_(status) { const t = String(status || '').trim(), m = /\[([^\]]*)\]\s*$/.exec(t); return ADDED_RE_.test(t) ? t : (WITHDREW_RE_.test(t) && m && ADDED_RE_.test(m[1]) ? m[1].trim() : ''); }
function goneStudent_(id) {
  const key = String(id === undefined || id === null ? '' : id).trim().toLowerCase(); if (!key) return null;
  return readStudents_().gone.filter(function(s) { return s.id.toLowerCase() === key || (s.tid && s.tid.toLowerCase() === key); })[0] || null;
}
// The answer when a scanned number is not on the list: unknown, or a withdrawn student who is standing there after all.
function noStudent_(id) {
  return goneStudent_(id) ? { success: false, code: 'NOT_FOUND', withdrew: true, error: 'مسجّل «انسحب». إن كان حاضرًا فأبلغ الإدارة لإعادته' } : { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
}
function readStudents_(fresh) {
  const r = readStudentRows_(fresh), leg = busLeg_();
  r.leg = leg;
  r.gone = r.students.filter(function(s) { return s.withdrew; }); r.students = r.students.filter(function(s) { return !s.withdrew; });
  r.students.concat(r.gone).forEach(function(s) {
    s.busGo = s.bus; if (s.busBack === undefined) s.busBack = s.bus;
    const cell = leg === 'back' ? s.busBack : s.busGo;
    s.byGuardian = cell === GUARDIAN_CELL_; s.bus = s.byGuardian ? '' : cell;
  });
  return r;
}
function dayOf_(v) { const t = String(v === undefined || v === null ? '' : v); return /جمع|fri/i.test(t) ? 'fri' : /[أا]ربعا|wed/i.test(t) ? 'wed' : ''; }
// The grade that decides his ARRIVAL: moved to Friday he travels as grades 4-6, moved to Wednesday as 7-11. His class itself does not change.
function arriveGrade_(s) { return s.day === 'fri' ? 6 : s.day === 'wed' ? 7 : gradeOf_(s.cls); }
function busCell_(v) { const t = String(v === undefined || v === null ? '' : v).trim(); return WITH_GUARDIAN_RE_.test(t) ? GUARDIAN_CELL_ : t; }
// The sheet as it is (cached): bus / busBack hold a number, «ولي الأمر» or ''.
function readStudentRows_(fresh) {
  const cache = CacheService.getScriptCache();
  if (!fresh) { const hit = (REQ_ && REQ_.students) || cache.get('students_v2'); if (hit) { try { const got = JSON.parse(hit); if (REQ_) REQ_.students = hit; return got; } catch (e) { /* fall through */ } } }
  const startedAt = Date.now();
  const sheet = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME);
  if (!sheet) throw new Error('تبويب Bus غير موجود في كشف الطلاب');
  const data = sheet.getDataRange().getValues();
  const cols = findStudentColumns_(data[0] || []);
  const missing = STUDENT_REQUIRED_.filter(function(k) { return cols[k] === -1; });
  if (missing.length > 0) throw new Error('أعمدة ناقصة في تبويب Bus: ' + missing.join(', '));
  const cell = function(row, key) { return cols[key] === -1 ? '' : row[cols[key]]; };
  const students = []; let noId = 0;
  for (let i = 1; i < data.length; i++) {
    if (!data[i][cols.id] && String(data[i][cols.name] || '').trim()) noId++; // a name without a number cannot be scanned or counted: said on the leader screen
    if (!data[i][cols.id] || !data[i][cols.name]) continue;
    students.push({
      id: String(cell(data[i], 'id')).trim(),
      name: String(cell(data[i], 'name')).trim(),
      team: String(cell(data[i], 'team') || '').trim(),
      bus: busCell_(cell(data[i], 'bus')),
      busBack: cols.back === -1 ? undefined : (busCell_(cell(data[i], 'back')) || busCell_(cell(data[i], 'bus'))), // an empty cell = the same bus
      tid: String(cell(data[i], 'tid') || '').trim(),
      cls: String(cell(data[i], 'cls') || '').trim(),
      photo: String(cell(data[i], 'photo') || '').trim(),
      shirt: String(cell(data[i], 'shirt') || '').trim(),
      bags: Number(cell(data[i], 'bags')) || 0,
      foodAllergy: realValue_(cell(data[i], 'foodAllergy')),
      medical: realValue_(cell(data[i], 'medical')),
      dob: cols.dob !== -1 ? dobText_(cell(data[i], 'dob')) : '', // only the doctor's screen (medInfo) ever sends this
      age: cols.dob !== -1 && cell(data[i], 'dob') !== '' ? ageFromDob_(cell(data[i], 'dob')) : String(cell(data[i], 'age') === undefined || cell(data[i], 'age') === null ? '' : cell(data[i], 'age')).trim().slice(0, 4), // the birth date itself is never sent anywhere, only the age
      trip: isYes_(cell(data[i], 'trip')),
      day: dayOf_(cell(data[i], 'arrive')),
      withdrew: WITHDREW_RE_.test(String(cell(data[i], 'status') || '')) ? String(cell(data[i], 'status')).replace(/\s*\[[^\]]*\]\s*$/, '').trim() : '',
      _row: i + 1
    });
    const tag = addTag_(cell(data[i], 'status'));
    if (tag) { // added by hand: when and by whom (written by the screen; a row typed in the sheet may have neither)
      const s = students[students.length - 1], p = tag.split(' · '), w = /^(\d{4}-\d\d-\d\d) (\d\d:\d\d)$/.exec(p[1] || '');
      s.added = true; s.addTag = tag; s.addedAt = w ? w[1] + 'T' + w[2] + ':00+04:00' : ''; s.addedBy = w ? String(p[2] || '').trim() : ''; s.note = String(cell(data[i], 'note') || '').trim(); s.hasContact = !!String(cell(data[i], 'contact') || '').trim();
    }
  }
  readExtraStudents_().forEach(function(x) { if (!students.some(function(s) { return s.id === x.id; })) students.push(x); }); // students added by hand
  const result = { students: students, cols: cols, noId: noId };
  try {
    // A student added while we were reading must not be hidden by our older copy (see clearStudentsCache_):
    // cache it, THEN check, so whichever order the two run in, a stale copy is always removed.
    const text = JSON.stringify(result); if (REQ_) REQ_.students = text;
    cache.put('students_v2', text, 180); // the student list rarely changes; every app-made change clears it (see clearStudentsCache_), a manual edit in the sheet shows within 3 minutes
    if ((Number(cache.get('students_cleared_at')) || 0) >= startedAt) cache.remove('students_v2');
  } catch (e) { /* too large: skip cache */ }
  return result;
}
function clearStudentsCache_() {
  if (REQ_) REQ_.students = null;
  try { const cache = CacheService.getScriptCache(); cache.put('students_cleared_at', String(Date.now()), 600); cache.remove('students_v2'); } catch (e) { /* ignore */ }
}

// A scanned teaching number (the QR of the participants' guide) becomes the student's own number before the gate / shirts search.
function tidQ_(d) { if (/^s\d+$/i.test(String(d.q || '').trim())) { const s = findStudent_(d.q); if (s) d.q = s.id; } return d; }
function findStudent_(id) {
  const key = String(id === undefined || id === null ? '' : id).trim();
  if (!key || key.length > 40) return null;
  const all = readStudents_().students, low = key.toLowerCase(); // the QR printed on the participants' guide holds the teaching number (S0123)
  return all.find(function(s) { return s.id === key; }) || all.find(function(s) { return s.tid && String(s.tid).trim().toLowerCase() === low; }) || null;
}

// A supervisor looks after one bus or several: AssignedBus holds "3" or "3,7".
function userBuses_(user) { return String((user && user.AssignedBus) || '').split(',').map(function(b) { return b.trim(); }).filter(function(b) { return b !== ''; }); }
function hasBus_(user, bus) { return userBuses_(user).indexOf(String(bus === undefined || bus === null ? '' : bus).trim()) !== -1; }
// The bus a request works on. One bus: always his own. Several: the one his screen picked, only among his. allbuses: any picked bus.
function workBus_(user, data) {
  const mine = userBuses_(user), want = data && data.bus ? String(data.bus).trim().slice(0, 10) : '';
  if (hasPerm_(user, 'allbuses')) return want || (mine.length === 1 ? mine[0] : '');
  if (mine.length <= 1) return mine[0] || '';
  return mine.indexOf(want) !== -1 ? want : '';
}
function busSupervisorName_(bus) {
  const rows = readUsersCached_();
  const u = rows.find(function(r) { return r.Active === true && hasBus_(r, bus); });
  return u ? u.FullName : '';
}

// A user may RECORD for a student only if allowed on every bus, or the student is on the user's own bus.
// The methods a bus / trip scan may carry: '' (older pages and API callers), the three ways of finding the student on the supervisor
// screen, the face screen, and 'undo'. Anything else, «guardian» first of all, is refused (V-02).
const SCAN_METHODS_ = ['', 'qr', 'num', 'name', 'face', 'undo'];
function canRecordFor_(user, student) {
  if (hasPerm_(user, 'allbuses')) return true;
  return hasPerm_(user, 'checkin') && String(student.bus || '').trim() !== '' && hasBus_(user, student.bus);
}

// ---------------- Scans (attendance log) ----------------
function scansSheet_() { return getSheetByName_('Scans'); }

// Current state per student, derived from the append-only log.
// Movements ('board' = in the camp, 'exit' = left: on the trip or went home) are ordered by their STAGE, not by the
// moment they reached the server: a trip-exit queued offline and sent after the trip came back must not put the student
// back "on the trip". Rows without a stage (before stages existed, guardian arrivals) take the stage running at that time.
// Withdrawal (guardian took him, approved by the secretariat) is a layer on top: 'readmit' removes it.
function scanStates_() {
  const data = scansSheet_().getDataRange().getValues();
  const h = data[0] || [];
  const ix = function(n) { return h.indexOf(n); };
  const iT = ix('Time'), iS = ix('StudentID'), iA = ix('Action'), iB = ix('Bus'), iU = ix('Supervisor'), iC = ix('ClientId'), iM = ix('Method'), iN = ix('Notes'), iG = ix('StageId');
  const stages = readStages_() || [], byId = {};
  stages.forEach(function(x) { byId[x.id] = x; });
  const started = stages.filter(function(x) { return x.startMs; });
  const orderAt = function(t) { let o = 0; started.forEach(function(x) { if (x.startMs <= t && x.order > o) o = x.order; }); return o; };
  const hist = {}, wd = {}, clients = {}, ctr = {}, outs = {}, moved = {}, exc = {};
  for (let r = 1; r < data.length; r++) {
    const id = String(data[r][iS]).trim();
    if (!id) continue;
    const act = String(data[r][iA]);
    const when = data[r][iT] instanceof Date ? data[r][iT] : new Date(data[r][iT]);
    if (iC !== -1 && data[r][iC]) clients[String(data[r][iC])] = { id: id, act: act };
    if (act === 'board' || act === 'exit') {
      delete exc[id]; // he is on the move again: the permission is over
      const sid = iG !== -1 ? String(data[r][iG] || '').trim() : '', stg = byId[sid] || null;
      const viaG = act === 'board' && iM !== -1 && String(data[r][iM]) === 'guardian';
      addMove_(hist, id, { state: act === 'board' ? 'boarded' : (stg && stg.tripOnly ? 'on_trip' : 'departed'), at: when, by: data[r][iU], bus: String(data[r][iB]),
        via: viaG ? 'guardian' : '', note: viaG && iN !== -1 ? String(data[r][iN]) : '', stage: stg ? stg.id : '', anyBus: !!(stg && stg.anyBus),
        ord: stg ? stg.order : orderAt(when.getTime()), seq: r });
    }
    else if (act === 'withdraw') wd[id] = { state: 'withdrawn', at: when, by: data[r][iU], bus: String(data[r][iB]) };
    else if (act === 'readmit') delete wd[id]; // back to what he was before the withdrawal
    else if (act === 'undo') { if (hist[id]) hist[id].pop(); }
    // Reception before the bus (the first supervisor) and the temporary exit from the bus: kept apart from the movements,
    // so they never change who counts as "on the bus" (counts, stages, reports stay exactly as before).
    else if (act === 'counter') delete exc[id], ctr[id] = { at: when, by: String(data[r][iU]), phone: iM === -1 || String(data[r][iM]) !== 'nophone' };
    else if (act === 'counter_undo') delete ctr[id], delete exc[id];
    else if (act === 'excused') exc[id] = { at: when, reason: iM === -1 ? '' : String(data[r][iM]) }; // asked to step away after reception, before boarding
    else if (act === 'excused_back') delete exc[id];
    else if (act === 'tempout') outs[id] = { at: when, by: String(data[r][iU]), reason: iM === -1 ? '' : String(data[r][iM]) };
    else if (act === 'tempback') delete outs[id];
    else if (act === 'busmove') moved[id] = String(data[r][iN] || ''); // the last change of bus, shown on his card
  }
  const states = {};
  Object.keys(hist).forEach(function(id) { stateOf_(states, hist, wd, id); });
  Object.keys(wd).forEach(function(id) { stateOf_(states, hist, wd, id); });
  Object.keys(outs).forEach(function(id) { if (!states[id] || states[id].state !== 'boarded') delete outs[id]; }); // only someone on the bus can be "out for a moment"
  return { states: states, clients: clients, hist: hist, wd: wd, counter: ctr, out: outs, moved: moved, exc: exc };
}
// Keep each student's movements sorted by (stage order, arrival order); the last one is where he is now.
function addMove_(hist, id, rec) {
  const list = hist[id] || (hist[id] = []);
  let k = list.length;
  while (k > 0 && list[k - 1].ord > rec.ord) k--;
  list.splice(k, 0, rec);
}
function stateOf_(states, hist, wd, id) {
  const list = hist[id] || [], top = list.length ? list[list.length - 1] : null;
  if (wd[id]) states[id] = Object.assign({}, wd[id], { prev: top });
  else if (top) states[id] = top;
  else delete states[id];
  return states[id];
}
const MOVE_STATES_ = ['boarded', 'on_trip', 'departed'];

function fmtTime_(d) { return Utilities.formatDate(d, 'Asia/Muscat', 'HH:mm'); }

// Bus numbers are used again: «bus 1» carries 7-11 on Wednesday and 4-6 on Friday. The students of a bus are therefore the ones of the
// group that is travelling: the given stage (a scan), else the running bus stage by the clock. No Stages tab = everybody with that number.
const BUS_STAGE_LEAD_MS_ = 3 * 3600 * 1000;
// The bus stage of this moment (never a trip): it takes over 3 hours before it starts, but not before the stage before it has ended,
// and stays until the next one takes over. fromMs = when it took over (0 for the first).
function busStage_(ms) {
  const list = (readStages_() || []).filter(function(x) { return x.grades && !x.tripOnly && x.startMs; }).sort(function(a, b) { return a.startMs - b.startMs; });
  let cur = null;
  list.forEach(function(x, i) {
    const from = i ? Math.min(x.startMs, Math.max(list[i - 1].endMs, x.startMs - BUS_STAGE_LEAD_MS_)) : 0;
    if (!i || ms >= from) cur = { stage: x, fromMs: from };
  });
  return cur;
}
function stageNow_(stage) { if (stage && stage.grades && !stage.tripOnly) return stage; const c = busStage_(Date.now()); return c && c.stage; }
// Is he on the bus of this journey? On the way home «boarded» only means he came to the camp on another day: he is on the bus once his EXIT is recorded.
function aboard_(st, stage) { return !!st && st.state === (stage && stage.dir === 'out' ? 'departed' : 'boarded'); }
function groupNow_(students, stage) {
  stage = stageNow_(stage);
  return stage ? students.filter(function(s) { return stageIncludes_(stage, s); }) : students;
}
function busMates_(bus, students, stage) { return groupNow_(students.filter(function(s) { return s.bus === String(bus); }), stage); }
// Every bus of the sheet with the number of its students in the group travelling now.
function busTotals_(students) {
  const t = {}; students.forEach(function(s) { if (s.bus) t[s.bus] = 0; });
  groupNow_(students).forEach(function(s) { if (s.bus) t[s.bus]++; });
  return t;
}
function busCounts_(bus, students, states, stage) {
  stage = stageNow_(stage);
  const mine = busMates_(bus, students, stage), home = !!stage && stage.dir === 'out';
  const missing = [], boarded = [];
  mine.forEach(function(s) {
    const st = states[s.id];
    if (aboard_(st, stage)) boarded.push(s);
    else if (!st || (home && st.state !== 'withdrawn')) missing.push(s); // arrival: left (trip / home / withdrawn) is not "missing". Going home: everyone not on the bus yet, except who left with his guardian
  });
  return { total: mine.length, boarded: boarded.length, missing: missing };
}

// Reception before the bus: { phone: true|false, at: 'HH:mm' } or null. Temporary exit: 'HH:mm' since when, or ''.
function counterView_(sc, id) {
  const c = sc.counter && sc.counter[id]; const e = sc.exc && sc.exc[id];
  return c ? { phone: c.phone, at: fmtTime_(c.at), ts: c.at.getTime(), excused: e ? { reason: e.reason, at: fmtTime_(e.at), ts: e.at.getTime() } : null } : null; }
function outExtra_(o, sc, id) { const x = sc.out && sc.out[id]; if (x) { o.outWhy = x.reason; o.outTs = x.at.getTime(); } }
function outView_(sc, id) { const o = sc.out && sc.out[id]; return o ? fmtTime_(o.at) : ''; }
// Boarding the bus TO the camp (an arrival stage, not a trip) needs the reception step first. No Stages tab = the old behaviour (not needed).
function needsCounter_(stage) { return !!(stage && stage.dir === 'in' && !stage.tripOnly) && counterInUse_(); }
// The check at the bus door starts only once the camp HAS a reception supervisor: an active account (not the admin) holding «counter».
// No such account = exactly the old behaviour. Kept 60 s in the cache; cleared when a user's access changes.
function counterInUse_() {
  const cache = CacheService.getScriptCache();
  try { const hit = cache.get('counter_on'); if (hit) return hit === '1'; } catch (e) { /* read it */ }
  let on = false;
  try { on = readSheetAsObjects_(USERS_SHEET).rows.some(function(r) { return r.Active === true && r.Role !== 'admin' && splitCsv_(r.Permissions).indexOf('counter') !== -1; }); } catch (e) { on = false; }
  try { cache.put('counter_on', on ? '1' : '0', 60); } catch (e) { /* ignore */ }
  return on;
}
function overrideOk_(user, data) { const why = String(data.overrideReason || '').trim().slice(0, 80); return data.override === true && why && hasPerm_(user, 'override') ? why : ''; }

function publicStudent_(s, st, withSup) {
  const out = { id: s.id, name: s.name, team: s.team, cls: s.cls, bus: s.bus, tid: s.tid || '', guardian: !!s.byGuardian,
    back: s.bus !== s.busBack && !(s.byGuardian && s.busBack === GUARDIAN_CELL_) ? s.busBack : '', // the return bus, only when it is different from the one shown
    state: st ? st.state : 'none', at: st && st.at ? fmtTime_(st.at) : '', via: st && st.via ? st.via : '' };
  if (withSup) out.supervisor = busSupervisorName_(s.bus);
  return out;
}

// All students of the caller's bus (or every bus with the allbuses permission).
function handleRoster_(data) {
  return withAuth_(data, requireAnyPerm_(['checkin', 'counter']), function(user) { return buildRoster_(user, data); });
}
// The roster of the caller's bus. Also used by the login (so a supervisor's screen needs no second request right after he signs in).
function buildRoster_(user, data) {
  if (data.pending !== undefined) noteQueue_(user, data); // what this phone still has to send (server health)
  {
    const students = readStudents_().students;
    const all = hasPerm_(user, 'allbuses'), myBuses = userBuses_(user), multi = !all && myBuses.length > 1;
    const bus = workBus_(user, data);
    const busList = function() { const t = busTotals_(students); return Object.keys(t).sort(function(a, b) { return Number(a) - Number(b) || (a < b ? -1 : 1); }).map(function(b) { return { bus: b, total: t[b] }; }); };
    // The reception supervisor sees EVERY student (a student comes to any desk), with who has already been received. No bus needed.
    if (data.mode === 'counter' && hasPerm_(user, 'counter')) {
      const sc0 = scanStates_(), states0 = sc0.states;
      const pids0 = photoIds_(), now0 = {}; groupNow_(students).forEach(function(s) { now0[s.id] = true; });
      const list0 = students.map(function(s) { const o = publicStudent_(s, states0[s.id], false); o.photo = s.photo; o.counter = counterView_(sc0, s.id); o.moved = sc0.moved[s.id] || ''; o.out = outView_(sc0, s.id); outExtra_(o, sc0, s.id); o.hasPhoto = !!pids0[s.id]; o.later = !now0[s.id]; return o; }); // later: his group is not the one travelling now
      return { success: true, desk: true, students: list0, total: list0.length, boarded: list0.filter(function(x) { return x.state === 'boarded'; }).length, buses: busList(), counterOn: counterInUse_(), photoEpoch: photoEpoch_() };
    }
    if (bus && !students.some(function(s) { return s.bus === bus; })) return { success: true, busMissing: true, bus: bus, students: [], total: 0, boarded: 0, counterOn: counterInUse_() }; // his bus is not in the student sheet: say so instead of an empty list
    if (!bus) { // the admin / a general supervisor without a bus of his own: he picks the bus to look at (and record for)
      if (all) return { success: true, needBus: true, buses: busList() };
      if (multi) return { success: true, needBus: true, buses: busList().filter(function(b) { return myBuses.indexOf(String(b.bus)) !== -1; }) };
      return { success: false, error: 'حسابك غير مرتبط بباص. يُرجى التواصل مع السكرتارية لتعيين باص لك' };
    }
    const sc = scanStates_(), states = sc.states;
    const stages = readStages_(), nowMs = Date.now(), open = stages ? openStages_(stages, nowMs) : [];
    const pids = photoIds_();
    const list = students.filter(function(s) { return s.bus === bus; }).map(function(s) {
      const o = publicStudent_(s, states[s.id], false); o.photo = s.photo; o.bagsExpected = s.bags; o.counter = counterView_(sc, s.id); o.moved = sc.moved[s.id] || ''; o.out = outView_(sc, s.id); outExtra_(o, sc, s.id); o.hasPhoto = !!pids[s.id];
      if (stages) { o.inStage = open.some(function(x) { return stageIncludes_(x, s); }); o.stageDone = open.some(function(x) { return !!stageRec_(sc, s.id, x); }); o.stagesOk = stagesOf_(stages, s); o.stagesDone = stages.filter(function(x) { return !!stageRec_(sc, s.id, x); }).map(function(x) { return x.id; }); }
      return o;
    });
    const c = busCounts_(bus, students, states);
    const out = { success: true, bus: bus, students: list, total: c.total, boarded: c.boarded, lastRound: null, counterOn: counterInUse_(), photoEpoch: photoEpoch_() }; if (all) out.buses = busList(); else if (multi) out.buses = busList().filter(function(b) { return myBuses.indexOf(String(b.bus)) !== -1; }); // (the round check is switched off: its tab is no longer read here, one Sheets call less)
    // What the supervisor is doing NOW, from the clock: the stages open at this moment (movement, who is accepted, his share) and the next one.
    if (stages) {
      out.stages = true;
      out.allStages = stages.map(stageBrief_); // the stages the supervisor can choose from (the clock only suggests one)
      out.mineByStage = {}; stages.forEach(function(x) { out.mineByStage[x.id] = stageMine_(x, user, students, sc); });
      out.openStages = open.map(function(x) { return Object.assign(stageBrief_(x), { mine: stageMine_(x, user, students, sc) }); });
      out.stage = out.openStages[0] || null; if (out.stage) out.mine = out.stage.mine;
      const n = nextStageAfter_(stages, nowMs); out.next = n ? stageBrief_(n) : null;
    }
    return out;
  }
}

// View-only search across ALL buses (never records anything).
function handleLookup_(data) {
  return withAuth_(data, requireAnyPerm_(['checkin', 'counter']), function() {
    const q = String(data.q === undefined ? '' : data.q).trim().toLowerCase();
    if (q.length < 1 || q.length > 60) return { success: true, results: [] };
    const students = readStudents_().students;
    const sc = scanStates_(), states = sc.states, stages = readStages_(), pids = photoIds_();
    const res = students.filter(function(s) { return s.id.toLowerCase() === q || s.id.indexOf(q) === 0 || String(s.tid || '').toLowerCase() === q || (q.length >= 2 && s.name.toLowerCase().indexOf(q) !== -1); })
      .slice(0, 8).map(function(s) { const o = publicStudent_(s, states[s.id], true); if (stages) o.stagesOk = stagesOf_(stages, s); o.counter = counterView_(sc, s.id); o.moved = sc.moved[s.id] || ''; o.out = outView_(sc, s.id); outExtra_(o, sc, s.id); o.hasPhoto = !!pids[s.id]; return o; });
    return { success: true, results: res, withdrew: !res.length && !!goneStudent_(q) };
  });
}

function handleScan_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const action = String(data.op); // sub-operation (data.action is the API route)
    if (['board', 'undo', 'withdraw'].indexOf(action) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid scan action' };
    // "Left with permission" is approved by the secretariat (custody screen), never by a bus supervisor's scan.
    if (action === 'withdraw' && !hasPerm_(user, 'custody')) return { success: false, code: 'FORBIDDEN', error: 'الخروج بإذن تعتمده السكرتارية من شاشة الاستئذان' };
    // Security (V-02): the recording method comes from the client, so it is checked against a fixed list. «guardian» is NEVER accepted
    // here: an arrival with the guardian is recorded only by the reception screen (receptionArrive, permission «reception»), which writes
    // its own row. Otherwise a crafted request could skip the reception-before-bus check and be counted as «came with his guardian».
    const method = String(data.method || '').trim().slice(0, 20);
    if (SCAN_METHODS_.indexOf(method) === -1) {
      writeAudit_(user.Username, 'SCAN_METHOD_REFUSED', String(data.studentId || '').slice(0, 30), 'method=' + method.replace(/[^\w-]/g, '').slice(0, 20));
      return { success: false, code: 'BAD_METHOD', error: 'طريقة تسجيل غير مقبولة' };
    }
    const student = findStudent_(data.studentId);
    if (!student) return noStudent_(data.studentId);
    // Stages: once the Stages tab exists, a scan records the movement of the stage that is open NOW for this student (by date + time).
    const stages = readStages_(), atMs = scanTime_(data), want = String(data.stageId || '').trim();
    let stage = null, late = false;
    if (stages && action === 'board') {
      if (want) { // the supervisor CHOSE the stage (the organisers tell him which): no clock check; only "does this student belong to it?"
        const x = stages.filter(function(y) { return y.id === want; })[0];
        if (!x) return { success: false, code: 'NO_STAGE', error: 'مرحلة غير معروفة', student: publicStudent_(student, scanStates_().states[student.id], false) };
        if (!stageIncludes_(x, student)) return { success: false, code: 'NOT_IN_STAGE', error: 'ليس ضمن مرحلة «' + x.name + '»', student: publicStudent_(student, scanStates_().states[student.id], false), stage: stageBrief_(x) };
        stage = x;
      } else { // no stage sent (an old phone page): the stage open now by the clock, as before
        const pick = stageForStudent_(stages, student, atMs);
        if (!pick.ok) return { success: false, code: pick.code, error: pick.error, student: publicStudent_(student, scanStates_().states[student.id], false), stage: pick.stage ? stageBrief_(pick.stage) : null };
        stage = pick.stage; late = atMs > stage.endMs;
      }
    }
    // Scope comes from the SHEET's bus for this student, never from the client. Trip stages: any trip bus (the bus he really took is recorded).
    const anyBus = !!(stage && stage.anyBus);
    if (action !== 'undo' && !anyBus && !canRecordFor_(user, student)) {
      return { success: false, code: 'OTHER_BUS', error: 'هذا الطالب ليس في باصك', student: publicStudent_(student, scanStates_().states[student.id], true) };
    }
    const recBus = anyBus ? (hasPerm_(user, 'allbuses') && data.bus ? String(data.bus).slice(0, 10) : (workBus_(user, data) || student.bus)) : student.bus;
    const clientId = String(data.clientId || '').slice(0, 60);
    const sheet = scansSheet_(); // C2: open the spreadsheet BEFORE taking the lock (opening costs ~0.4 s; the lock is shared by every write)
    const iStage = stage ? scanHeaders_(sheet).indexOf('StageId') : -1;
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sc = scanStates_();
      if (clientId && sc.clients[clientId]) { // retry of an already-applied request: idempotent
        const c0 = busCounts_(student.bus, readStudents_().students, sc.states, stage);
        return { success: true, repeated: true, student: publicStudent_(student, sc.states[student.id], false), boarded: c0.boarded, total: c0.total, stage: stage ? stageBrief_(stage) : null };
      }
      const cur = sc.states[student.id];
      if (action === 'undo' && !canRecordFor_(user, student) && !(cur && cur.anyBus && cur.by === user.Username)) {
        return { success: false, code: 'OTHER_BUS', error: 'هذا الطالب ليس في باصك', student: publicStudent_(student, cur, true) };
      }
      let warn = '', overrideNote = '';
      if (action === 'board') {
        if (cur && cur.state === 'withdrawn') return { success: false, code: 'WITHDRAWN', error: 'الطالب خرج بإذن', student: publicStudent_(student, cur, false) };
        // The bus door checks the reception step (phone received + passport handed). Only a holder of «override» may let him on, with a reason.
        if (needsCounter_(stage) && !sc.counter[student.id] && !(cur && cur.state === 'boarded')) { // no exception by method (V-02): only «override» with a reason
          const why = overrideOk_(user, data);
          if (!why) return { success: false, code: 'NO_COUNTER', error: 'لم يمرّ على نقطة الاستلام', student: publicStudent_(student, cur, false) };
          overrideNote = 'تجاوز الاستلام: ' + why;
        }
        if (!stage || stage.dir === 'in') {
          // Same stage twice = duplicate. Already "in" from an EARLIER stage (e.g. his trip-exit, scanned offline, has not reached us yet):
          // recorded anyway, so the late exit, filed under its older stage, can never put him back "on the trip".
          if (cur && cur.state === 'boarded' && (!stage || cur.stage === stage.id || cur.ord >= stage.order)) return { success: false, code: 'DUPLICATE', error: 'مسجَّل صعوده مسبقاً', at: fmtTime_(cur.at), student: publicStudent_(student, cur, false) };
          if (cur && cur.state === 'boarded') warn = 'ALREADY_IN';
        } else {
          if (cur && cur.stage === stage.id) return { success: false, code: 'DUPLICATE', error: 'مسجَّل خروجه مسبقاً', at: fmtTime_(cur.at), student: publicStudent_(student, cur, false) };
          if (cur && cur.state !== 'boarded' && cur.ord >= stage.order) return { success: false, code: 'DUPLICATE', error: 'مسجَّل خروجه مسبقاً', at: fmtTime_(cur.at), student: publicStudent_(student, cur, false) };
          if (!cur || cur.state !== 'boarded') warn = 'NO_ARRIVAL'; // recorded anyway: he is leaving now; the secretariat sees it
        }
      }
      if (action === 'undo') {
        if (!cur || MOVE_STATES_.indexOf(cur.state) === -1) return { success: false, code: 'NOTHING_TO_UNDO', error: 'لا يوجد تسجيل للتراجع عنه' };
        if (!hasPerm_(user, 'undo')) { // only holders of the 'undo' permission may undo any student at any time
          if (Date.now() - cur.at.getTime() > UNDO_WINDOW_MS) return { success: false, code: 'UNDO_EXPIRED', error: 'انتهت مهلة التراجع. اطلب من المشرف العام' };
          let lastMine = 0;
          Object.keys(sc.states).forEach(function(k) { const x = sc.states[k]; if (MOVE_STATES_.indexOf(x.state) !== -1 && x.by === user.Username && x.at.getTime() > lastMine) lastMine = x.at.getTime(); });
          if (cur.by !== user.Username || cur.at.getTime() !== lastMine) return { success: false, code: 'NOT_LAST', error: 'يمكنك التراجع عن آخر تسجيل لك فقط. اطلب من المشرف العام' };
        }
      }
      if (action === 'withdraw' && cur && cur.state === 'withdrawn') return { success: false, code: 'ALREADY_WITHDRAWN', error: 'خرج مسبقاً' };
      const now = new Date();
      let notes = String(data.notes || '').slice(0, 200);
      if (late) notes = (notes ? notes + ' · ' : '') + 'وصل بعد انتهاء نافذة المرحلة (مسح بلا إنترنت)';
      if (overrideNote) { notes = (notes ? notes + ' · ' : '') + overrideNote; writeAudit_(user.Username, 'COUNTER_OVERRIDE', student.id, overrideNote); }
      const act = action === 'board' && stage && stage.dir === 'out' ? 'exit' : action;
      const stageId = stage ? stage.id : (action === 'undo' && cur && cur.stage ? cur.stage : '');
      const row = [now, student.id, act, recBus, user.Username, method, clientId, notes];
      const iG = stage ? iStage : (stageId ? scanHeaders_(sheet).indexOf('StageId') : -1);
      if (stageId && iG !== -1) { while (row.length < iG) row.push(''); row[iG] = stageId; }
      appendSafe_(sheet, row);
      if (action === 'undo') writeAudit_(user.Username, 'SCAN_UNDO', student.id, 'bus=' + student.bus + (stageId ? ' stage=' + stageId : ''));
      // C3: the new state comes from the row we just wrote, by the SAME rules as scanStates_ (no second full read of the log inside the lock).
      if (action === 'board') {
        const viaG = false; // a bus scan is never «with the guardian» (only the reception screen records that)
        addMove_(sc.hist, student.id, { state: act === 'board' ? 'boarded' : (stage.tripOnly ? 'on_trip' : 'departed'), at: now, by: user.Username, bus: String(recBus),
          via: viaG ? 'guardian' : '', note: viaG ? notes : '', stage: stage ? stage.id : '', anyBus: anyBus, ord: stage ? stage.order : orderNow_(stages), seq: Infinity });
      } else if (action === 'withdraw') sc.wd[student.id] = { state: 'withdrawn', at: now, by: user.Username, bus: String(student.bus) };
      else if (action === 'undo' && sc.hist[student.id]) sc.hist[student.id].pop();
      const st = stateOf_(sc.states, sc.hist, sc.wd, student.id);
      const students = readStudents_().students, c = busCounts_(student.bus, students, sc.states, stage);
      const out = { success: true, student: publicStudent_(student, st, false), boarded: c.boarded, total: c.total };
      if (stage) { out.stage = stageBrief_(stage); out.mine = stageMine_(stage, user, students, sc); }
      if (warn) out.warn = warn;
      return out;
    } finally {
      unlock_(lock);
    }
  });
}

// ---------------- Stages (مراحل المخيم): each stage has a DATE and a time window; the scan follows the clock ----------------
// For every scan the server asks: which stage is open NOW for THIS student? Found -> its movement (in / out) is recorded;
// not found -> the scan is refused and the supervisor is told why. Nobody starts or ends a stage by hand.
// Times are Muscat time (UTC+4, no daylight saving). A window may be edited in the Stages tab (applies within a minute).
// The Stages tab is created (with the camp's six stages) by SETUP_createStages. No tab = the old behaviour (no stages).
const STAGES_HEADERS_ = ['StageId', 'Order', 'Name', 'Direction', 'Grades', 'TripOnly', 'AnyBus', 'Day', 'Date', 'From', 'To'];
// Text cells start with ' so Sheets keeps them as typed ("7-11" would otherwise become a date, "14:00" a time).
const STAGES_SEED_ = [
  ['S1', 1, 'وصول 7-11', 'in', "'7-11", false, false, 'الأربعاء 30/12', "'2026-12-30", "'14:00", "'20:00"],
  ['S2', 2, 'وصول 4-6', 'in', "'4-6", false, false, 'الجمعة 1/1', "'2027-01-01", "'07:00", "'11:00"],
  ['S3', 3, 'خروج الرحلة', 'out', '', true, true, 'الجمعة 1/1', "'2027-01-01", "'08:00", "'13:00"],
  ['S4', 4, 'مغادرة 4-6', 'out', "'4-6", false, false, 'السبت 2/1', "'2027-01-02", "'09:30", "'12:00"],
  ['S5', 5, 'عودة الرحلة', 'in', '', true, true, 'السبت 2/1', "'2027-01-02", "'11:00", "'16:00"],
  ['S6', 6, 'مغادرة 7-11', 'out', "'7-11", false, false, 'السبت 2/1', "'2027-01-02", "'17:30", "'21:00"]
];
const STAGE_GRACE_MS_ = 15 * 60 * 1000; // a scan made offline may reach us after the window closed: accepted for 15 more minutes
const MUSCAT_MS_ = 4 * 3600 * 1000;

function isYes_(v) { return v === true || /^(نعم|ن|yes|y|true|1|✓|✔|x)$/i.test(String(v === undefined || v === null ? '' : v).trim()); }
function latinDigits_(t) { return String(t).replace(/[٠-٩]/g, function(d) { return String(d.charCodeAt(0) - 0x0660); }).replace(/[۰-۹]/g, function(d) { return String(d.charCodeAt(0) - 0x06F0); }); }
const GRADE_WORDS_ = [['الحادي عشر', 11], ['الثاني عشر', 12], ['الرابع', 4], ['الخامس', 5], ['السادس', 6], ['السابع', 7], ['الثامن', 8], ['التاسع', 9], ['العاشر', 10]];
function gradeOf_(cls) {
  const t = latinDigits_(cls === undefined || cls === null ? '' : cls), m = /\d+/.exec(t);
  if (m) return Number(m[0]);
  for (let i = 0; i < GRADE_WORDS_.length; i++) if (t.indexOf(GRADE_WORDS_[i][0]) !== -1) return GRADE_WORDS_[i][1];
  return null;
}
// "7-11" -> [7..11]; "4,5,6" -> [4,5,6]; empty -> null (every grade). A cell Sheets turned into a date (7-11 -> 11 July) is read back.
function parseGrades_(v) {
  if (v instanceof Date) v = (v.getMonth() + 1) + '-' + v.getDate();
  const t = latinDigits_(v === undefined || v === null ? '' : v).trim().replace(/^'/, ''); // a text-marking apostrophe, if one shows up
  if (!t) return null;
  const r = /^(\d+)\s*[-–]\s*(\d+)$/.exec(t);
  if (r) { const out = []; for (let g = Number(r[1]); g <= Number(r[2]); g++) out.push(g); return out; }
  const list = (t.match(/\d+/g) || []).map(Number);
  return list.length ? list : null;
}
function gradesText_(g) { return !g ? '' : g.length > 2 && g[g.length - 1] - g[0] === g.length - 1 ? g[0] + '-' + g[g.length - 1] : g.join('، '); }
// Date cell: text "2026-12-30" (or 2026/12/30), or a real date if Sheets converted it. Time cell: text "14:00", or a real time.
function parseStageDate_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : { y: v.getFullYear(), m: v.getMonth() + 1, d: v.getDate() };
  const m = /^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/.exec(latinDigits_(v === undefined || v === null ? '' : v).trim().replace(/^'/, ''));
  return m ? { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) } : null;
}
function parseStageTime_(v) {
  if (v instanceof Date) return isNaN(v.getTime()) ? null : v.getHours() * 60 + v.getMinutes();
  if (typeof v === 'number' && v >= 0 && v < 1) return Math.round(v * 1440);
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec(latinDigits_(v === undefined || v === null ? '' : v).trim().replace(/^'/, ''));
  return m && Number(m[1]) < 24 && Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
}
function hhmm_(min) { return ('0' + Math.floor(min / 60)).slice(-2) + ':' + ('0' + (min % 60)).slice(-2); }

function stagesSheetOrNull_() { try { return getSheetByName_('Stages'); } catch (e) { return null; } }
// The windows are cached 60 s (a time edited in the sheet applies within a minute). The cache holds only the windows:
// whether a stage is "now" is always computed from the clock, never cached.
function readStages_() {
  const cache = CacheService.getScriptCache();
  try { const hit = (REQ_ && REQ_.stages) || cache.get('stages_v2'); if (hit) { const o = JSON.parse(hit); if (REQ_) REQ_.stages = hit; return o.list || null; } } catch (e) { /* fall through */ }
  const sh = stagesSheetOrNull_();
  let list = null;
  if (sh) {
    const v = sh.getDataRange().getValues(), h = v[0] || [];
    const g = function(r, n) { const i = h.indexOf(n); return i === -1 ? '' : v[r][i]; };
    list = [];
    for (let r = 1; r < v.length; r++) {
      const id = String(g(r, 'StageId')).trim();
      if (!id) continue;
      const dt = parseStageDate_(g(r, 'Date')), f = parseStageTime_(g(r, 'From')), t = parseStageTime_(g(r, 'To'));
      let startMs = 0, endMs = 0;
      if (dt && f !== null && t !== null) {
        startMs = Date.UTC(dt.y, dt.m - 1, dt.d, 0, f) - MUSCAT_MS_; endMs = Date.UTC(dt.y, dt.m - 1, dt.d, 0, t) - MUSCAT_MS_;
        if (endMs <= startMs) endMs += 86400000; // "22:00 – 02:00" runs past midnight
      }
      list.push({ id: id, order: Number(g(r, 'Order')) || r, name: String(g(r, 'Name')).trim() || id, dir: String(g(r, 'Direction')).trim().toLowerCase() === 'out' ? 'out' : 'in',
        grades: parseGrades_(g(r, 'Grades')), tripOnly: isYes_(g(r, 'TripOnly')), anyBus: isYes_(g(r, 'AnyBus')),
        day: String(g(r, 'Day')).trim(), from: f === null ? '' : hhmm_(f), to: t === null ? '' : hhmm_(t), startMs: startMs, endMs: endMs });
    }
    list.sort(function(a, b) { return a.order - b.order; });
    if (!list.length) list = null; // an empty tab = no stages
  }
  try { cache.put('stages_v2', JSON.stringify({ list: list }), 60); } catch (e) { /* ignore */ }
  return list;
}
function clearStagesCache_() { if (REQ_) REQ_.stages = null; try { CacheService.getScriptCache().remove('stages_v2'); } catch (e) { /* ignore */ } }
function stageStatusAt_(x, ms) { return !x.startMs ? 'none' : ms < x.startMs ? 'next' : ms <= x.endMs ? 'live' : 'done'; }
// Stages open for scanning at that moment (the window plus the 15-minute grace for scans made offline).
function openStages_(stages, ms) { return (stages || []).filter(function(x) { return x.startMs && ms >= x.startMs && ms <= x.endMs + STAGE_GRACE_MS_; }); }
// The ids of the stages that include this student (the phone combines them with the clock).
function stagesOf_(stages, s) { return (stages || []).filter(function(x) { return stageIncludes_(x, s); }).map(function(x) { return x.id; }); }
function nextStageAfter_(stages, ms) { return (stages || []).filter(function(x) { return x.startMs > ms; }).sort(function(a, b) { return a.startMs - b.startMs; })[0] || null; }
function orderNow_(stages) { let o = 0; const t = Date.now(); (stages || []).forEach(function(x) { if (x.startMs && x.startMs <= t && x.order > o) o = x.order; }); return o; }
// When the scan was made: the phone's clock if it sent one and it is believable (not in the future, not older than 6 h), else now.
function scanTime_(data) { const now = Date.now(), c = Number(data.clientTime) || 0; return c && c <= now + 120000 && c >= now - 6 * 3600000 ? c : now; }
function stageIncludes_(stage, s) {
  if (stage.tripOnly && !s.trip) return false;
  // A student whose class cannot be read (an empty or odd cell in the sheet) is NOT turned away at the bus: he is accepted in the grade stages
  // and the sheet check lists him until the cell is fixed.
  const g = stage.dir === 'in' && !stage.tripOnly ? arriveGrade_(s) : gradeOf_(s.cls); // the way home stays by his class
  if (stage.grades && g !== null && stage.grades.indexOf(g) === -1) return false;
  return true;
}
function stageWho_(stage) {
  if (stage.tripOnly) return 'المسجّلون في الرحلة فقط' + (stage.grades ? ' (' + gradesText_(stage.grades) + ')' : '');
  return stage.grades ? 'الصفوف ' + gradesText_(stage.grades) : 'كل الطلاب';
}
function stageBrief_(x) {
  return { id: x.id, order: x.order, name: x.name, dir: x.dir, who: stageWho_(x), tripOnly: x.tripOnly, anyBus: x.anyBus, day: x.day, from: x.from, to: x.to,
    time: x.from && x.to ? x.from + ' – ' + x.to : '', status: stageStatusAt_(x, Date.now()), startMs: x.startMs, endMs: x.endMs };
}
// Which stage a scan belongs to: the one open at that moment that includes this student.
function stageForStudent_(stages, student, ms) {
  const open = openStages_(stages, ms), mine = open.filter(function(x) { return stageIncludes_(x, student); });
  if (mine.length) { mine.sort(function(a, b) { return b.startMs - a.startMs; }); return { ok: true, stage: mine[0] }; }
  if (open.length) return { ok: false, code: 'NOT_IN_STAGE', error: 'ليس ضمن مرحلة «' + open.map(function(x) { return x.name; }).join('» و«') + '» الجارية الآن', stage: open[0] };
  const nxt = (stages || []).filter(function(x) { return x.startMs > ms && stageIncludes_(x, student); }).sort(function(a, b) { return a.startMs - b.startMs; })[0] || null;
  return { ok: false, code: 'NO_STAGE', error: 'لا توجد مرحلة لهذا الطالب الآن' + (nxt ? '. القادمة: ' + nxt.name + ' · ' + nxt.day + ' ' + nxt.from : ''), stage: nxt };
}
// The student's record in this stage (still standing, i.e. not undone), even if a later stage moved him again.
function stageRec_(sc, id, stage) { const l = sc.hist[id] || []; for (let i = l.length - 1; i >= 0; i--) if (l[i].stage === stage.id) return l[i]; return null; }
// The supervisor's own share of the stage: his bus (or, on a trip stage, everyone he scanned + all trip students).
function stageMine_(stage, user, students, sc) {
  const buses = userBuses_(user);
  const everyBus = stage.anyBus || (!buses.length && hasPerm_(user, 'allbuses'));
  const mine = students.filter(function(s) { return stageIncludes_(stage, s) && (everyBus || buses.indexOf(s.bus) !== -1); });
  const done = mine.filter(function(s) { return stageRec_(sc, s.id, stage); });
  const byMe = stage.anyBus ? students.filter(function(s) { const x = stageRec_(sc, s.id, stage); return x && buses.indexOf(String(x.bus)) !== -1; }).length : done.length;
  return { total: mine.length, done: done.length, onMyBus: byMe };
}
// Per-stage numbers for the secretariat. Names only when asked (never phones).
function stageStats_(stage, students, sc, withNames) {
  const inc = students.filter(function(s) { return stageIncludes_(stage, s); });
  const perBus = {};
  let done = 0, withdrawn = 0;
  const remaining = [];
  inc.forEach(function(s) {
    const st = sc.states[s.id], moved = stageRec_(sc, s.id, stage);
    const b = moved && stage.anyBus ? String(moved.bus) : s.bus;
    const x = perBus[b] || (perBus[b] = { bus: b, total: 0, done: 0 });
    if (!stage.anyBus || !moved) x.total++;
    if (moved) { done++; x.done++; if (stage.anyBus) x.total++; }
    else if (st && st.state === 'withdrawn') withdrawn++;
    else if (withNames) remaining.push({ id: s.id, name: s.name, team: s.team, cls: s.cls, bus: s.bus });
  });
  const out = { expected: inc.length, done: done, withdrawn: withdrawn, perBus: Object.keys(perBus).sort().map(function(k) { return perBus[k]; }) };
  if (withNames) out.remaining = remaining;
  return out;
}
// The secretariat board (view only): every stage with its state by the clock, its numbers, and the names still missing in the running ones.
function handleStages_(data) {
  return withAuth_(data, requireAnyPerm_(['stages', 'manage', 'dashboard']), function() {
    const stages = readStages_();
    if (!stages) return { success: true, enabled: false, stages: [] };
    const students = readStudents_().students, sc = scanStates_();
    const list = stages.map(function(x) {
      const o = stageBrief_(x);
      Object.assign(o, stageStats_(x, students, sc, o.status === 'live'));
      return o;
    });
    return { success: true, enabled: true, stages: list, serverTime: new Date().toISOString() };
  });
}
// Scans tab header, so the StageId lands in its own column wherever it is.
function scanHeaders_(sheet) { return sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(String); }

function handleBusState_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const bus = workBus_(user, data);
    const students = readStudents_().students;
    const states = scanStates_().states;
    const c = busCounts_(bus, students, states);
    return { success: true, bus: bus, total: c.total, boarded: c.boarded,
      missing: c.missing.map(function(s) { return { id: s.id, name: s.name, team: s.team }; }) };
  });
}

// ---------------- Bus status + location (BusLive: one row per bus) ----------------
function busLiveSheet_() { return getSheetByName_('BusLive'); }
// Was this position / status written before the group travelling now took over? Then it says nothing about its bus.
function oldTrip_(updatedAt) {
  const t = updatedAt instanceof Date ? updatedAt.getTime() : new Date(updatedAt || NaN).getTime(), c = busStage_(Date.now());
  return !!(c && c.fromMs && t < c.fromMs);
}

const CAMP_RADIUS_M = 400;
const BUS_DEPART_FROM_ORIGIN_M = 500; // safety net: the bus is this far from where it gathered (two good fixes in a row) = it left
const BUS_GPS_MAX_ACC = 100;           // a position whose error radius is larger than this (m) is ignored for these decisions
const BUS_NEAR_READY = 10;             // 'about to leave' (orange) when this many students or fewer are still missing
function campLocation_() {
  const lat = Number(getSetting_('CampLat')), lng = Number(getSetting_('CampLng'));
  return (isFinite(lat) && isFinite(lng) && (lat !== 0 || lng !== 0) && getSetting_('CampLat') !== null) ? { lat: lat, lng: lng } : null;
}
function handleSetCampLocation_(data) {
  return withAuth_(data, requirePerm_('manage'), function(user) {
    const lat = Number(data.lat), lng = Number(data.lng);
    if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return { success: false, error: 'موقع غير صالح' };
    setSetting_('CampLat', lat); setSetting_('CampLng', lng);
    writeAudit_(user.Username, 'CAMP_LOCATION_SET', '', lat + ',' + lng);
    return { success: true, camp: { lat: lat, lng: lng } };
  });
}

function distMeters_(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * rad / 2) * Math.sin((lat2 - lat1) * rad / 2) +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin((lng2 - lng1) * rad / 2) * Math.sin((lng2 - lng1) * rad / 2);
  return 2 * R * Math.asin(Math.sqrt(a));
}

// The admin's fallback when the automatic arrival did not show (no location on the supervisor's phone).
function handleMarkArrived_(data) {
  return withAuth_(data, function(u) { return u.Role === 'admin'; }, function(user) {
    const bus = String(data.bus || '').trim();
    if (!bus || !readStudents_().students.some(function(s) { return s.bus === bus; })) return { success: false, code: 'BAD_REQUEST', error: 'Invalid bus' };
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = busLiveSheet_(), vals = sheet.getDataRange().getValues(), h = vals[0];
      let row = -1;
      for (let r = 1; r < vals.length; r++) if (String(vals[r][h.indexOf('Bus')]) === bus) { row = r + 1; break; }
      if (row === -1) appendSafe_(sheet, h.map(function(n) { return n === 'Bus' ? bus : n === 'Status' ? 'arrived' : n === 'UpdatedAt' ? new Date() : ''; }));
      else {
        if (oldTrip_(vals[row - 1][h.indexOf('UpdatedAt')])) sheet.getRange(row, h.indexOf('UpdatedAt') + 1).setValue(new Date());
        sheet.getRange(row, h.indexOf('Status') + 1).setValue('arrived');
      }
      writeAudit_(user.Username, 'BUS_ARRIVED_MANUAL', bus, '');
      return { success: true };
    } finally { unlock_(lock); }
  });
}

function handleBusStatus_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const bus = workBus_(user, data);
    if (!bus) return { success: false, error: 'حسابك غير مرتبط بباص. يُرجى التواصل مع السكرتارية لتعيين باص لك' };
    const status = data.status ? String(data.status) : '';
    if (status && BUS_STATUSES.indexOf(status) === -1) return { success: false, error: 'Invalid status' };
    const lat = Number(data.lat), lng = Number(data.lng);
    const hasGeo = isFinite(lat) && isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && data.lat !== undefined && data.lat !== null;
    const students = readStudents_().students;
    const sc0 = scanStates_(), c = busCounts_(bus, students, sc0.states);
    if (status === 'departed' && data.leftBehind) writeAudit_(user.Username, 'DEPART_LEFT_BEHIND', bus, String(data.leftBehind).slice(0, 300));
    // «The bus is leaving» is refused while a student of this bus is out for a moment (only «override», with a reason, lets it go).
    if (status === 'departed') {
      const outNames = busMates_(bus, students).filter(function(s) { return sc0.out[s.id]; }).map(function(s) { return s.name; });
      if (outNames.length) {
        const why = overrideOk_(user, data);
        if (!why) return { success: false, code: 'STUDENT_OUT', error: 'طالب خارج الباص: ' + outNames.join('، '), names: outNames };
        writeAudit_(user.Username, 'DEPART_OVERRIDE', bus, why + ' · ' + outNames.join('، '));
      }
    }
    let trip = null;
    const lock = LockService.getScriptLock();
    // The automatic check (no button pressed) gives way when others are saving: the phone sends the next one by itself.
    // It used to queue with the boarding records, slow them down and fail after 10 s.
    if (status) lock.waitLock(10000);
    else if (!lock.tryLock(1500)) return { success: true, busy: true, boarded: c.boarded, total: c.total, missing: c.missing.length };
    try {
      const sheet = busLiveSheet_();
      const vals = sheet.getDataRange().getValues();
      const h = vals[0];
      let row = -1;
      for (let r = 1; r < vals.length; r++) if (String(vals[r][h.indexOf('Bus')]) === bus) { row = r + 1; break; }
      const at = function(n) { const k = h.indexOf(n); return row === -1 || k === -1 ? '' : vals[row - 1][k]; };
      let prev = row === -1 ? {} : {
        Status: at('Status'), Supervisor: at('Supervisor'), UpdatedAt: at('UpdatedAt'), Lat: at('Lat'), Lng: at('Lng'), Accuracy: at('Accuracy'),
        DepartedAt: at('DepartedAt'), DepartMissing: at('DepartMissing'), DepartAuto: at('DepartAuto'), OriginLat: at('OriginLat'), OriginLng: at('OriginLng')
      };
      if (oldTrip_(prev.UpdatedAt)) prev = { UpdatedAt: prev.UpdatedAt, Supervisor: prev.Supervisor }; // the row is about another group (Wednesday's bus 1, now Friday): a new trip starts
      // Speed is only shown to the leader; it no longer decides anything (a computer or a weak signal made the position jump and the bus "moved").
      let speed = '';
      if (hasGeo && row !== -1 && prev.Lat !== '' && prev.Lng !== '') {
        const pu = prev.UpdatedAt, dt = (Date.now() - (pu instanceof Date ? pu.getTime() : new Date(pu).getTime())) / 1000;
        if (dt >= 5 && dt <= 600) speed = Math.round(distMeters_(Number(prev.Lat), Number(prev.Lng), lat, lng) / dt * 10) / 10;
      }
      const camp = campLocation_();
      const acc = Number(data.acc), goodGeo = hasGeo && !(acc > BUS_GPS_MAX_ACC); // a weak fix (large error radius) never decides anything
      let newStatus = String(prev.Status || 'boarding'), departedAt = prev.DepartedAt, departMissing = prev.DepartMissing, departAuto = prev.DepartAuto;
      let originLat = prev.OriginLat, originLng = prev.OriginLng;
      // 1) The supervisor's own button: the bus is moving (he counted the students and the bags). Also starts a NEW trip after an arrival.
      if (status === 'departed') {
        if (newStatus === 'boarding' || newStatus === 'arrived') {
          departedAt = new Date(); departMissing = c.missing.length; departAuto = false; newStatus = 'departed';
          if (prev.Status === 'arrived') { originLat = goodGeo ? lat : (prev.Lat || ''); originLng = goodGeo ? lng : (prev.Lng || ''); } // a new trip starts where the bus is now
        } else { departAuto = false; } // already moving (seen by GPS): the supervisor confirms it
      } else if (status === 'boarding') { // "undo": pressed by mistake
        newStatus = 'boarding'; departedAt = ''; departMissing = ''; departAuto = ''; originLat = ''; originLng = '';
      } else if (status) { newStatus = status; }
      // 2) Safety net if he forgets the button: the bus is more than 500 m away from where it gathered, on two good fixes in a row.
      if (goodGeo && newStatus === 'boarding') {
        if (originLat === '' || originLat === undefined || !isFinite(Number(originLat))) { originLat = lat; originLng = lng; }
        else {
          const dNow = distMeters_(Number(originLat), Number(originLng), lat, lng);
          const dPrev = prev.Lat === '' || prev.Lat === undefined || Number(prev.Accuracy) > BUS_GPS_MAX_ACC ? 0 : distMeters_(Number(originLat), Number(originLng), Number(prev.Lat), Number(prev.Lng));
          if (dNow > BUS_DEPART_FROM_ORIGIN_M && dPrev > BUS_DEPART_FROM_ORIGIN_M) { newStatus = 'departed'; departedAt = new Date(); departMissing = c.missing.length; departAuto = true; }
        }
      }
      // 3) Arrived automatically when the bus is inside the camp area (camp location is set by the leader on the map).
      //    Not for a trip that STARTED at the camp (the way home): it would "arrive" the moment it leaves.
      const startedAtCamp = !!camp && originLat !== '' && originLat !== undefined && isFinite(Number(originLat)) && distMeters_(camp.lat, camp.lng, Number(originLat), Number(originLng)) <= CAMP_RADIUS_M;
      if (hasGeo && camp && !startedAtCamp && distMeters_(camp.lat, camp.lng, lat, lng) <= CAMP_RADIUS_M) newStatus = 'arrived';
      const rec = {
        Bus: bus, Status: newStatus,
        Lat: hasGeo ? lat : (prev.Lat || ''), Lng: hasGeo ? lng : (prev.Lng || ''), Accuracy: hasGeo ? (Number(data.acc) || '') : (prev.Accuracy || ''),
        UpdatedAt: new Date(), Supervisor: user.FullName, Boarded: c.boarded, Total: c.total, Speed: speed,
        DepartedAt: departedAt === undefined ? '' : departedAt, DepartMissing: departMissing === undefined ? '' : departMissing, DepartAuto: departAuto === undefined ? '' : departAuto,
        OriginLat: originLat === undefined ? '' : originLat, OriginLng: originLng === undefined ? '' : originLng
      };
      // A check-in WITHOUT a position (a computer, or a phone with location off) only refreshes the counts: it must not change the
      // supervisor's name or the "last seen" time, or it would hide a bus that is not really being tracked and overwrite a colleague's row.
      if (!hasGeo && row !== -1 && !status) { rec.Supervisor = prev.Supervisor; rec.UpdatedAt = prev.UpdatedAt; rec.Speed = ''; }
      if (!departedAt && (newStatus === 'departed' || newStatus === 'onway') && h.indexOf('DepartedAt') === -1) departedAt = rec.UpdatedAt; // the sheet has no DepartedAt column yet (SETUP_createTabs not run): the last update is when he pressed
      trip = { status: newStatus, departedAt: departedAt instanceof Date ? departedAt.toISOString() : (departedAt ? String(departedAt) : ''), auto: departAuto === true, missing: departMissing === '' || departMissing === undefined ? null : Number(departMissing) };
      const out = h.map(function(n) { return rec.hasOwnProperty(n) ? rec[n] : ''; });
      // Just looking (no position, no button) at a bus that has no row yet: nothing to write (a row without a position would look like a lost signal).
      if (!(row === -1 && !hasGeo && !status)) { if (row === -1) appendSafe_(sheet, out); else sheet.getRange(row, 1, 1, out.length).setValues([out.map(cellSafe_)]); }
      if (status === 'departed') writeAudit_(user.Username, 'BUS_DEPARTED', bus, 'boarded=' + c.boarded + '/' + c.total + ' missing=' + c.missing.length);
      if (hasGeo) { try { CacheService.getScriptCache().remove('trackping_' + bus); } catch (e) { /* ignore */ } } // tracking is on: the leader's request is answered
    } finally {
      unlock_(lock);
    }
    return { success: true, boarded: c.boarded, total: c.total, missing: c.missing.length, trip: trip };
  });
}

// The leader asks a bus supervisor to switch tracking on. Kept 15 minutes in the cache (no sheet write);
// it disappears as soon as that bus sends a position.
function handleTrackPing_(data) {
  return withAuth_(data, requirePerm_('dashboard'), function(user) {
    const bus = String(data.bus || '').trim().slice(0, 10);
    if (!bus) return { success: false, error: 'Invalid request' };
    CacheService.getScriptCache().put('trackping_' + bus, JSON.stringify({ at: new Date().toISOString(), by: user.FullName || user.Username }), 900);
    writeAudit_(user.Username, 'TRACK_PING', bus, '');
    return { success: true };
  });
}
function handleTrackPingCheck_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const bus = workBus_(user, data);
    let ping = null;
    if (bus) { try { const v = CacheService.getScriptCache().get('trackping_' + bus); if (v) ping = JSON.parse(v); } catch (e) { ping = null; } }
    return { success: true, ping: ping };
  });
}

function liveBuses_() {
  const vals = busLiveSheet_().getDataRange().getValues();
  const h = vals[0];
  const now = Date.now();
  const buses = [];
  for (let r = 1; r < vals.length; r++) {
    const g = function(n) { return vals[r][h.indexOf(n)]; };
    if (!g('Bus') || oldTrip_(g('UpdatedAt'))) continue;
    const upd = g('UpdatedAt') instanceof Date ? g('UpdatedAt') : new Date(g('UpdatedAt'));
    buses.push({ bus: String(g('Bus')), status: g('Status'), lat: g('Lat') === '' ? null : Number(g('Lat')), lng: g('Lng') === '' ? null : Number(g('Lng')),
      ageSec: Math.max(0, Math.round((now - upd.getTime()) / 1000)), supervisor: g('Supervisor'), boarded: Number(g('Boarded')) || 0, total: Number(g('Total')) || 0,
      speed: h.indexOf('Speed') === -1 || g('Speed') === '' ? null : Number(g('Speed')),
      departedAt: h.indexOf('DepartedAt') === -1 || !g('DepartedAt') ? '' : (g('DepartedAt') instanceof Date ? g('DepartedAt').toISOString() : String(g('DepartedAt'))),
      departAuto: h.indexOf('DepartAuto') !== -1 && g('DepartAuto') === true, departMissing: h.indexOf('DepartMissing') === -1 || g('DepartMissing') === '' ? null : Number(g('DepartMissing')) });
  }
  return buses;
}
function handleBusLive_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'livemap']), function() {
    return { success: true, buses: liveBuses_() };
  });
}

// Everything else the leader sees: names still missing per bus, supervisors' phones, headcount per team,
// committees in NUMBERS only (no medical details), the next event and the latest activity.
function leaderExtra_() {
  const all = readStudents_(), students = all.students;
  // «المنسحبون»: the same list the administrator sees (when and why are in the Status text); never phone numbers
  const brief = function(s) { return { id: s.id, name: s.name, cls: s.cls, team: s.team, bus: /^\d+$/.test(String(s.busGo || '')) ? String(s.busGo) : '' }; };
  const goneList = all.gone.map(function(s) { const o = brief(s); o.note = s.withdrew; return o; });
  // registered + added by hand - withdrew = coming (an added student who withdrew is in both lists, so the sum is always right)
  const addedList = students.concat(all.gone).filter(function(s) { return s.manual || s.added; }).map(function(s) { const o = brief(s); o.at = s.addedAt || ''; o.by = s.addedBy ? repUserName_(s.addedBy) : ''; return o; }).sort(function(a, b) { return a.at < b.at ? 1 : -1; });
  const sc = scanStates_();
  const byId = {}; students.forEach(function(s) { byId[s.id] = s; });
  const buses = {}; groupNow_(students).forEach(function(s) { buses[s.bus] = true; });
  const missingByBus = {};
  Object.keys(buses).forEach(function(b) {
    missingByBus[b] = busCounts_(b, students, sc.states).missing.map(function(s) { return { id: s.id, name: s.name, team: s.team, cls: s.cls }; });
  });
  const users = readUsersCached_().filter(function(u) { return u.Active === true && String(u.AssignedBus || '').trim() !== ''; });
  const supervisors = {};
  users.forEach(function(u) { userBuses_(u).forEach(function(b) { (supervisors[b] = supervisors[b] || []).push({ name: u.FullName, phone: String(u.Phone || '').trim() }); }); });
  const byTeam = {};
  students.forEach(function(s) {
    const t = s.team || '—', x = byTeam[t] || (byTeam[t] = { team: t, total: 0, present: 0 });
    x.total++; const st = sc.states[s.id]; if (st && st.state === 'boarded') x.present++;
  });
  const committees = {};
  try { const med = readMedCases_(); committees.medOpen = med.filter(function(m) { return m.status === 'open'; }).length; committees.medUrgent = med.filter(function(m) { return m.status === 'open' && m.severity === 'urgent'; }).length; committees.medToday = med.filter(function(m) { return String(m.openedAt).slice(0, 10) === new Date().toISOString().slice(0, 10); }).length; } catch (e) { /* tab missing */ }
  try { const cs = custodyStates_().states; let ph = 0, bg = 0; Object.keys(cs).forEach(function(k) { if (cs[k].phone) ph++; bg += cs[k].bags; }); committees.phones = ph; committees.bags = bg; } catch (e) { /* tab missing */ }
  try { committees.withdrawOpen = readWithdrawals_().filter(function(w) { return w.status === 'open'; }).length; } catch (e) { /* tab missing */ }
  // Numbers only for the leader's charts: clinic visits per day (Muscat date, no names, no details) and the progress of each stage.
  let medByDay = [];
  try { const m = {}; readMedCases_().forEach(function(c) { const d = new Date(c.openedAt); if (isNaN(d)) return; const k = new Date(d.getTime() + 4 * 3600000).toISOString().slice(0, 10); m[k] = (m[k] || 0) + 1; }); medByDay = Object.keys(m).sort().map(function(k) { return { day: k, count: m[k] }; }); } catch (e) { /* tab missing */ }
  let stageBars = [];
  try { const stg = readStages_(); if (stg) stageBars = stg.map(function(x) { const b = stageBrief_(x), s2 = stageStats_(x, students, sc, false); return { id: b.id, name: b.name, status: b.status, expected: s2.expected, done: s2.done }; }); } catch (e) { /* no stages */ }
  let present = 0; Object.keys(sc.states).forEach(function(k) { if (sc.states[k].state === 'boarded') present++; });
  committees.meals = present + users.length;
  let nextEvent = null;
  try {
    const now = new Date().toISOString();
    const ev = publicAnnouncements_(['public', 'staff']).filter(function(a) { return a.kind === 'event' && a.startsAt && a.startsAt > now; }).sort(function(a, b) { return a.startsAt < b.startsAt ? -1 : 1; })[0];
    if (ev) nextEvent = { title: ev.title, startsAt: ev.startsAt, body: ev.body };
  } catch (e) { /* tab missing */ }
  let withdrawals = [];
  try {
    withdrawals = readWithdrawals_().filter(function(w) { return w.status === 'open' || w.status === 'closed'; })
      .sort(function(a, b) { return a.time < b.time ? 1 : -1; }).slice(0, 15).map(function(w) {
        const st = byId[w.studentId] || {};
        return { name: st.name || w.studentId, team: st.team || '', bus: st.bus || '', guardian: w.guardian, status: w.status, time: w.status === 'closed' && w.closedAt ? w.closedAt : w.time, by: w.status === 'closed' ? w.closedBy : w.by };
      });
  } catch (e) { /* tab missing */ }
  const feed = [];
  const sv = scansSheet_().getDataRange().getValues(), sh = sv[0];
  for (let r = sv.length - 1; r >= 1 && feed.length < 12; r--) {
    const id = String(sv[r][sh.indexOf('StudentID')]), t = sv[r][sh.indexOf('Time')];
    feed.push({ time: t instanceof Date ? t.toISOString() : String(t), action: String(sv[r][sh.indexOf('Action')]), bus: String(sv[r][sh.indexOf('Bus')]), name: byId[id] ? byId[id].name : id, by: String(sv[r][sh.indexOf('Supervisor')]), via: sh.indexOf('Method') !== -1 && String(sv[r][sh.indexOf('Method')]) === 'guardian' ? 'guardian' : '' });
  }
  let rounds = {}; try { rounds = latestRounds_(); } catch (e) { /* tab missing */ }
  // «مع ولي الأمر»: who is expected to come with his guardian (or did), and whether he has arrived. Names only, never phones.
  const inStages = (readStages_() || []).filter(function(x) { return x.dir === 'in' && !x.tripOnly; }), guardians = [];
  students.forEach(function(s) {
    const own = s.busGo === GUARDIAN_CELL_, cur = sc.states[s.id];
    let rec = null;
    inStages.forEach(function(x) { if (!rec && stageIncludes_(x, s)) rec = stageRec_(sc, s.id, x); });
    if (!inStages.length && cur && cur.state === 'boarded') rec = cur;
    if (!own && !(rec && rec.via === 'guardian')) return;
    const n = gradeOf_(s.cls);
    guardians.push({ id: s.id, name: s.name, cls: s.cls, team: s.team, young: n !== null && n <= 6, at: rec && rec.at ? rec.at.toISOString() : '' });
  });
  return { guardians: guardians, rounds: rounds, medByDay: medByDay, stageBars: stageBars, missingByBus: missingByBus, supervisors: supervisors, byTeam: Object.keys(byTeam).sort().map(function(k) { return byTeam[k]; }), committees: committees, nextEvent: nextEvent, feed: feed, present: present, withdrawals: withdrawals, gone: goneList, added: addedList, registered: students.length + goneList.length - addedList.length, coming: students.length, noId: all.noId || 0 };
}

// ---------------- Weather (the leader's card) ----------------
// Daily forecast from the free Open-Meteo service for the camp location (Barka unless the camp point was set). Cached 3 h; if the service is down
// the last good copy is served (marked old); the card never blocks the screen. The OFFICIAL Oman Met bulletin is a link on the card.
const WEATHER_TTL_ = 10800;
function fetchWeather_() {
  const c = campLocation_(), lat = c ? c.lat : 23.68, lng = c ? c.lng : 57.89;
  const res = UrlFetchApp.fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lng + '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max&timezone=Asia%2FMuscat&forecast_days=16', { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('weather ' + res.getResponseCode());
  const d = JSON.parse(res.getContentText()).daily;
  if (!d || !d.time) throw new Error('weather: unexpected answer');
  const n = function(v) { return v === null || v === undefined ? 0 : Math.round(Number(v) * 10) / 10; };
  return { at: new Date().toISOString(), days: d.time.map(function(day, i) { return { date: day, code: d.weather_code[i], tmax: Math.round(n(d.temperature_2m_max[i])), tmin: Math.round(n(d.temperature_2m_min[i])), rain: Math.round(n(d.precipitation_probability_max[i])), mm: n(d.precipitation_sum[i]), wind: Math.round(n(d.wind_speed_10m_max[i])) }; }) };
}
function weatherCached_() {
  const cache = CacheService.getScriptCache();
  try { const hit = cache.get('weather_v1'); if (hit) return JSON.parse(hit); } catch (e) { /* refetch */ }
  const props = PropertiesService.getScriptProperties();
  try {
    const w = fetchWeather_(); const txt = JSON.stringify(w);
    try { cache.put('weather_v1', txt, WEATHER_TTL_); } catch (e) { /* ignore */ }
    try { props.setProperty('WeatherLast', txt); } catch (e) { /* ignore */ }
    return w;
  } catch (err) {
    try { const old = JSON.parse(props.getProperty('WeatherLast') || 'null'); if (old) { old.old = true; try { cache.put('weather_v1', JSON.stringify(old), 600); } catch (e) { /* ignore */ } return old; } } catch (e) { /* none */ }
    return null;
  }
}
// The camp programme (no student data) for the leader's «today» card: the same Program tab the display screen reads.
function handleDayProgram_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'stats']), function() { return { success: true, program: readProgram_() }; });
}
function handleWeather_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'stats']), function() { const w = weatherCached_(); return { success: true, weather: w }; });
}
// Run ONCE from the editor: it asks Google to allow the script to contact the weather service (needed once), and shows the answer in the log.
function ADMIN_testWeather() { const w = fetchWeather_(); Logger.log('الطقس يعمل: ' + w.days.length + ' يومًا. أول يوم: ' + JSON.stringify(w.days[0])); }

// The heavy half of the leader screen (names, lists, counts). Any write made in the app clears it at once (clearLeader_), so it may be kept for minutes;
// keepWarm_ prepares it every 5 minutes, so the first person who opens the screen does not wait for it. Bus positions and the alerts are NOT in it.
function leaderExtraCached_(fresh) {
  const cache = CacheService.getScriptCache(), startedAt = Date.now();
  if (!fresh) try { const hit = cache.get('leader_x1'); if (hit) return JSON.parse(hit); } catch (e) { /* make it again */ }
  const ex = leaderExtra_();
  try { cache.put('leader_x1', JSON.stringify(ex), 330); if ((Number(cache.get('leader_cleared_at')) || 0) >= startedAt) cache.remove('leader_x1'); } catch (e) { /* too large: skip */ } // something was saved while we were reading
  return ex;
}
function clearLeader_() { try { const c = CacheService.getScriptCache(); c.put('leader_cleared_at', String(Date.now()), 600); c.removeAll(['leader_v1', 'leader_x1']); } catch (e) { /* they renew themselves */ } }

// ONE round trip for the whole leader screen (summary + buses + cases): authorises once instead of three times.
function handleLeaderAll_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'stats', 'livemap']), function(user) {
    return readOnce_(function() {
    const out = { success: true };
    if (hasPerm_(user, 'dashboard') || hasPerm_(user, 'stats')) out.summary = leaderSummaryCached_();
    if (hasPerm_(user, 'dashboard') || hasPerm_(user, 'livemap')) out.buses = liveBuses_();
    if (hasPerm_(user, 'dashboard') || hasPerm_(user, 'stats') || hasPerm_(user, 'manage')) out.cases = casesForList_();
    out.camp = campLocation_();
    if (hasPerm_(user, 'dashboard')) {
      out.extra = leaderExtraCached_(false);
    }
    out.canSetCamp = hasPerm_(user, 'manage');
    out.canMarkArrived = user.Role === 'admin';
    if (hasPerm_(user, 'dashboard')) out.health = serverHealth_();
    return out;
    });
  });
}

// ---------------- Bags (airport idea: load / unload counts) ----------------
function bagsSheet_() { return getSheetByName_('Bags'); }

function handleBag_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const mode = String(data.mode);
    if (['load', 'unload'].indexOf(mode) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid mode' };
    const count = Math.floor(Number(data.count));
    if (!isFinite(count) || count < 0 || count > MAX_BAGS) return { success: false, code: 'BAD_REQUEST', error: 'عدد غير صالح' };
    const student = findStudent_(data.studentId);
    if (!student) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    if (!canRecordFor_(user, student)) return { success: false, code: 'OTHER_BUS', error: 'هذا الطالب ليس في باصك' };
    const clientId = String(data.clientId || '').slice(0, 60);
    bagsSheet_(); // C2: open the spreadsheet BEFORE taking the lock
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = bagsSheet_();
      const vals = sheet.getDataRange().getValues();
      const h = vals[0];
      const iC = h.indexOf('ClientId');
      if (clientId) for (let r = 1; r < vals.length; r++) if (String(vals[r][iC]) === clientId) return { success: true, repeated: true };
      appendSafe_(sheet, [new Date(), student.id, student.bus, mode, count, student.bags, user.Username, clientId]);
    } finally {
      unlock_(lock);
    }
    return { success: true, expected: student.bags, mismatch: student.bags > 0 && mode === 'load' && count < student.bags };
  });
}

// ---------------- Reception before the bus (the first supervisor) ----------------
// He confirms the student arrived, takes his phone (or «no phone») and hands him the camp passport. Any student may come to any desk.
function handleCounter_(data) {
  return withAuth_(data, requirePerm_('counter'), function(user) {
    const op = String(data.op);
    if (['arrive', 'undo'].indexOf(op) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid request' };
    const student = findStudent_(data.studentId);
    if (!student) return noStudent_(data.studentId);
    const clientId = String(data.clientId || '').slice(0, 60);
    const sheet = scansSheet_();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sc = scanStates_(), stNow = sc.states[student.id], cur = sc.counter[student.id];
      if (clientId && sc.clients[clientId]) return { success: true, repeated: true, counter: counterView_(sc, student.id), bus: student.bus };
      if (op === 'arrive') {
        if (stNow && stNow.state === 'withdrawn') return { success: false, code: 'WITHDRAWN', error: 'الطالب خرج بإذن' };
        if (cur) return { success: false, code: 'DUPLICATE', error: 'استُلم مسبقاً', at: fmtTime_(cur.at), counter: counterView_(sc, student.id), bus: student.bus };
        if (data.passport !== true) return { success: false, code: 'BAD_REQUEST', error: 'أكّد تسليم جواز المخيم' };
        const now = new Date(), phone = data.phone === 'no' ? 'nophone' : 'phone';
        appendSafe_(sheet, [now, student.id, 'counter', student.bus, user.Username, phone, clientId, 'passport']);
        return { success: true, counter: { phone: phone === 'phone', at: fmtTime_(now) }, bus: student.bus };
      }
      if (!cur) return { success: false, code: 'NOTHING_TO_UNDO', error: 'لا يوجد استلام للتراجع عنه' };
      if (stNow && stNow.state === 'boarded' && stNow.via !== 'guardian') return { success: false, code: 'ALREADY_BOARDED', error: 'صعد الباص، لا يمكن إلغاء استلامه' };
      if (!hasPerm_(user, 'undo') && (cur.by !== user.Username || Date.now() - cur.at.getTime() > UNDO_WINDOW_MS)) return { success: false, code: 'UNDO_EXPIRED', error: 'التراجع خلال دقيقتين ومن نفس المشرف فقط. اطلب من المشرف العام' };
      appendSafe_(sheet, [new Date(), student.id, 'counter_undo', student.bus, user.Username, 'undo', clientId, '']);
      writeAudit_(user.Username, 'COUNTER_UNDO', student.id, '');
      return { success: true, counter: null, bus: student.bus };
    } finally {
      unlock_(lock);
    }
  });
}

// Why a student stepped away: 'toilet', 'guardian', 'other' or a few words typed by the supervisor (no markup characters).
function cleanReason_(v) { return String(v || '').replace(/[<>&"'`]/g, '').trim().slice(0, 40); }

// Between reception and boarding: the student asked to step away (washroom, his guardian). Recorded so nobody has to guess where he is.
function handleExcuse_(data) {
  return withAuth_(data, requireAnyPerm_(['checkin', 'counter']), function(user) {
    const op = String(data.op), reason = cleanReason_(data.reason);
    if (['go', 'back'].indexOf(op) === -1 || (op === 'go' && !reason)) return { success: false, code: 'BAD_REQUEST', error: 'Invalid request' };
    const student = findStudent_(data.studentId);
    if (!student) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    const clientId = String(data.clientId || '').slice(0, 60), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sc = scanStates_(), stNow = sc.states[student.id];
      if (clientId && sc.clients[clientId]) return { success: true, repeated: true };
      if (!sc.counter[student.id]) return { success: false, code: 'NO_COUNTER', error: 'لم يمر على نقطة الاستلام' };
      if (stNow && (stNow.state === 'boarded' || stNow.state === 'withdrawn')) return { success: false, code: 'ALREADY_BOARDED', error: 'الطالب في الباص' };
      appendSafe_(scansSheet_(), [new Date(), student.id, op === 'go' ? 'excused' : 'excused_back', student.bus, user.Username, op === 'go' ? reason : 'back', clientId, '']);
      return { success: true };
    } finally { unlock_(lock); }
  });
}

// Temporary exit from the bus (any reason) and the return. The student stays counted on the bus; «The bus is leaving» waits for him.
function handleTempExit_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const op = String(data.op);
    if (['out', 'back'].indexOf(op) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid request' };
    const student = findStudent_(data.studentId);
    if (!student) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    if (!canRecordFor_(user, student)) return { success: false, code: 'OTHER_BUS', error: 'هذا الطالب ليس في باصك' };
    const clientId = String(data.clientId || '').slice(0, 60);
    const sheet = scansSheet_();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sc = scanStates_(), cur = sc.states[student.id];
      if (clientId && sc.clients[clientId]) return { success: true, repeated: true, out: outView_(sc, student.id) };
      if (op === 'out') {
        if (!cur || cur.state !== 'boarded' || cur.via === 'guardian') return { success: false, code: 'NOT_BOARDED', error: 'الطالب ليس مسجَّلًا في الباص' };
        if (sc.out[student.id]) return { success: true, already: true, out: outView_(sc, student.id) };
      } else if (!sc.out[student.id]) return { success: true, already: true, out: '' };
      const now = new Date();
      appendSafe_(sheet, [now, student.id, op === 'out' ? 'tempout' : 'tempback', student.bus, user.Username, op === 'out' && cleanReason_(data.reason) || 'temp', clientId, '']);
      return { success: true, out: op === 'out' ? fmtTime_(now) : '' };
    } finally {
      unlock_(lock);
    }
  });
}

// Why a face sign-in was refused, for the administrator (AuditLog). No name is known yet; each reason at most once a minute.
function notePkFail_(code, d) {
  try {
    const c = CacheService.getScriptCache(), k = 'pkfail_' + String(code || '').slice(0, 30); if (c.get(k)) return; c.put(k, '1', 60);
    writeAudit_('-', 'PASSKEY_REFUSED', String(code || ''), String(d.deviceInfo || '').replace(/[^\w .·-]/g, '').slice(0, 40));
  } catch (e) { /* never blocks a sign-in */ }
}

// ---------------- Student photos taken at the reception point ----------------
// The faces are compared on the supervisor's phone only: no face data on the server. A supervisor may ask for the photos of the other
// buses too (owner's decision, 28 Dec), so that a student at the wrong bus is recognised and sent to his own; his phone does not store them.
// One row per student in the «Photos» tab: StudentID | Time | By | Image (a small JPEG as a data URL, about 10 KB).
// Photos live in the private sheet only, never in the repository; «delete all» wipes them and tells every phone to drop its copies.
const PHOTO_MAX_ = 45000;
const PHOTO_RE_ = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/;
function photosSheet_() {
  try { return getSheetByName_('Photos'); } catch (e) { /* created below */ }
  const ss = SpreadsheetApp.openById(SHEET_ID);
  let sh = ss.getSheetByName('Photos');
  if (!sh) { sh = ss.insertSheet('Photos'); sh.getRange(1, 1, 1, 4).setValues([['StudentID', 'Time', 'By', 'Image']]); }
  SHEET_MEMO_['Photos'] = sh;
  return sh;
}
// Which students have a photo, and on which row: the ID column only (cheap), kept 60 s.
function photoIds_(fresh) {
  const cache = CacheService.getScriptCache();
  if (!fresh) { try { const hit = cache.get('photo_ids'); if (hit) return JSON.parse(hit); } catch (e) { /* read it */ } }
  const sh = photosSheet_(), n = sh.getLastRow(), out = {};
  if (n >= 2) sh.getRange(2, 1, n - 1, 1).getValues().forEach(function(r, i) { const id = String(r[0] === undefined || r[0] === null ? '' : r[0]).trim(); if (id) out[id] = i + 2; });
  try { cache.put('photo_ids', JSON.stringify(out), 60); } catch (e) { /* ignore */ }
  return out;
}
function photoEpoch_() { return String(getSetting_('PhotosEpoch') || ''); }

function handlePhotoSave_(data) {
  return withAuth_(data, requirePerm_('counter'), function(user) {
    const student = findStudent_(data.studentId);
    if (!student) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    const img = String(data.image || '');
    if (img.length > PHOTO_MAX_ || !PHOTO_RE_.test(img)) return { success: false, code: 'BAD_IMAGE', error: 'الصورة غير صالحة أو كبيرة' };
    const sh = photosSheet_();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const row = photoIds_(true)[student.id];
      if (row) sh.getRange(row, 2, 1, 3).setValues([[new Date(), user.Username, img]]); // a new photo replaces the old one
      else appendSafe_(sh, [student.id, new Date(), user.Username, img]);
      try { CacheService.getScriptCache().remove('photo_ids'); } catch (e) { /* ignore */ }
      return { success: true };
    } finally {
      unlock_(lock);
    }
  });
}

// Up to 15 photos per call. A bus supervisor gets only the students of HIS bus; reception / all-buses accounts get any.
function handlePhotoGet_(data) {
  return withAuth_(data, requireAnyPerm_(['checkin', 'counter']), function(user) {
    const want = (Array.isArray(data.ids) ? data.ids : []).map(String).slice(0, 15);
    if (data.list === true) { // who has a photo in the OTHER buses, and when it was taken (the phone asks only for the new ones)
      const shL = photosSheet_(), n = shL.getLastRow(), at = {}, mine = workBus_(user, data);
      if (n >= 2) shL.getRange(2, 1, n - 1, 2).getValues().forEach(function(r) { const id = String(r[0] === undefined || r[0] === null ? '' : r[0]).trim(), t = new Date(r[1]).getTime(); if (id) at[id] = t || 1; });
      return { success: true, epoch: photoEpoch_(), others: readStudents_().students.filter(function(s) { return at[s.id] && (!mine || s.bus !== mine); }).map(function(s) { return { id: s.id, name: s.name, team: s.team, bus: s.bus, at: at[s.id] }; }) };
    }
    const ids = photoIds_(), out = {};
    if (!want.length || !Object.keys(ids).length) return { success: true, photos: out, epoch: photoEpoch_() };
    const sh = photosSheet_();
    want.forEach(function(id) {
      const row = ids[id]; if (!row) return;
      const v = String(sh.getRange(row, 4, 1, 1).getValues()[0][0] || '');
      if (PHOTO_RE_.test(v)) out[id] = v;
    });
    return { success: true, photos: out, epoch: photoEpoch_() };
  });
}

// After the camp: wipes every photo (the cells are emptied) and changes the epoch, so every phone drops its copies at its next refresh.
function handlePhotosDeleteAll_(data) {
  return withAuth_(data, requirePerm_('manage'), function(user) {
    const sh = photosSheet_();
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const n = sh.getLastRow(), count = Object.keys(photoIds_(true)).length;
      if (n >= 2) { const blank = []; for (let i = 0; i < n - 1; i++) blank.push(['', '', '', '']); sh.getRange(2, 1, n - 1, 4).setValues(blank); }
      try { CacheService.getScriptCache().remove('photo_ids'); } catch (e) { /* ignore */ }
      setSetting_('PhotosEpoch', String(Date.now()));
      writeAudit_(user.Username, 'PHOTOS_DELETED', '', count + ' photos');
      return { success: true, deleted: count };
    } finally {
      unlock_(lock);
    }
  });
}

// ---------------- Reset after the rehearsals (admin only) ----------------
// Clears the records of what HAPPENED (scans, photos, buses, cases...), keeps what was SET UP (students, users, settings, stages,
// program, committees, shirt stock) and the audit log. A copy of the whole platform sheet is made first (its photos are emptied).
// Everyone is signed out, and records made on a phone before the reset are refused when they arrive (see doPost).
const RESET_TABS_ = [
  ['Scans', 'الوصول والاستلام والصعود والخروج المؤقت'], ['Photos', 'صور الطلاب'], ['BusLive', 'حالة الباصات ومواقعها'], ['Rounds', 'جولات التحقق'],
  ['Bags', 'الحقائب'], ['Cases', 'البلاغات'], ['MedicalCases', 'الحالات الطبية'], ['MedClearances', 'إذن الطبيب'], ['Withdrawals', 'الانسحابات'],
  ['Custody', 'الأمانات'], ['LostItems', 'المفقودات'], ['Announcements', 'الإعلانات'], ['Results', 'النتائج'], ['ShirtLog', 'سجل توزيع القمصان'], ['Calls', 'النداءات'],
  ['ActEntries', 'نتائج الأنشطة المُدخلة'], ['ActPublish', 'نتائج الأنشطة المنشورة'], ['MarketBuys', 'مشتريات سوق المخيم'], ['ExtraStudents', 'الطلاب المضافون يدويًا']
];
// The reset is protected by its own secret number (6-12 digits), set from the app by the admin. Only a salted hash is stored; it can never be read back.
// 5 wrong tries lock the reset for 15 minutes.
function resetPinState_() { try { const v = getSetting_('ResetPin'); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function resetPinCheck_(pin) { // '' = ok, else the refusal code
  const c = CacheService.getScriptCache();
  if ((Number(c.get('rpin_fail')) || 0) >= 5) return 'PIN_LOCKED';
  const st = resetPinState_(); if (!st) return 'NO_PIN';
  if (verifyPassword_(String(pin || ''), st.s, st.h)) { c.remove('rpin_fail'); return ''; }
  c.put('rpin_fail', String((Number(c.get('rpin_fail')) || 0) + 1), 900);
  return 'BAD_PIN';
}
const RESET_PIN_MSG_ = { NO_PIN: 'لم يُعيَّن رمز إعادة الضبط بعد. عيّنه أولًا.', BAD_PIN: 'رمز إعادة الضبط غير صحيح', PIN_LOCKED: 'محاولات خاطئة كثيرة. حاول بعد ١٥ دقيقة.' };
function handleSetResetPin_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const nw = String(data.newPin || '');
    if (!/^\d{6,12}$/.test(nw)) return { success: false, code: 'BAD_FORMAT', error: 'الرمز أرقام فقط، من ٦ إلى ١٢ رقمًا' };
    if (resetPinState_()) { const bad = resetPinCheck_(data.oldPin); if (bad) { writeAudit_(user.Username, 'RESET_PIN_CHANGE_REFUSED', '', bad); return { success: false, code: bad, error: RESET_PIN_MSG_[bad] }; } }
    const h = hashPassword_(nw);
    setSetting_('ResetPin', JSON.stringify({ s: h.saltB64, h: h.hashHex }));
    writeAudit_(user.Username, 'RESET_PIN_SET', '', '');
    return { success: true };
  });
}
const isAdmin_ = function(u) { return u && u.Role === 'admin'; };
function resetCounts_() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  return RESET_TABS_.map(function(t) { const sh = ss.getSheetByName(t[0]); return { tab: t[0], label: t[1], rows: sh ? Math.max(0, sh.getLastRow() - 1) : 0, exists: !!sh }; }).filter(function(x) { return x.exists; });
}
function handleResetPreview_(data) {
  return withAuth_(data, isAdmin_, function() {
    const at = Number(getSetting_('DataResetAt')) || 0;
    return { success: true, tabs: resetCounts_().map(function(x) { return { tab: x.tab, label: x.label, rows: x.rows }; }), lastResetAt: at ? new Date(at).toISOString() : '', hasPin: !!resetPinState_() };
  });
}
function handleResetEventData_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const badPin = resetPinCheck_(data.pin);
    if (badPin) { writeAudit_(user.Username, 'RESET_REFUSED', '', badPin); return { success: false, code: badPin, error: RESET_PIN_MSG_[badPin] }; }
    const known = RESET_TABS_.map(function(t) { return t[0]; });
    const want = (Array.isArray(data.tabs) ? data.tabs : known).map(String).filter(function(t) { return known.indexOf(t) !== -1; });
    if (!want.length) return { success: false, code: 'NOTHING', error: 'لم تختر أي بيانات' };
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      const ss = SpreadsheetApp.openById(SHEET_ID), stamp = new Date();
      // 1) the archive copy first: if it cannot be made, nothing is deleted
      const name = 'MUKHAYYAM أرشيف قبل إعادة الضبط ' + Utilities.formatDate(stamp, 'Asia/Muscat', 'yyyy-MM-dd HH:mm');
      let copy;
      try { copy = ss.copy(name); } catch (e) { return { success: false, code: 'BACKUP_FAILED', error: 'تعذّر إنشاء النسخة الاحتياطية، فلم يُمسح شيء' }; }
      emptyCopyPhotos_(copy);
      // 2) the records (headers stay)
      const counts = {};
      want.forEach(function(t) {
        const sh = ss.getSheetByName(t); if (!sh) return;
        const n = sh.getLastRow(); counts[t] = Math.max(0, n - 1);
        if (n >= 2) sh.getRange(2, 1, n - 1, Math.max(1, sh.getLastColumn())).clearContent();
      });
      // 3) the reset moment (old offline records are refused after it) + every phone drops its photos
      setSetting_('DataResetAt', String(stamp.getTime()));
      if (want.indexOf('Photos') !== -1) setSetting_('PhotosEpoch', String(stamp.getTime()));
      // 4) everyone signs in again
      let signedOut = 0;
      if (data.signOutAll !== false) {
        const us = getSheetByName_(USERS_SHEET), uv = us.getDataRange().getValues(), ie = uv[0].indexOf('TokenEpoch');
        if (ie !== -1 && uv.length > 1) { const col = uv.slice(1).map(function(r) { return [(Number(r[ie]) || 0) + 1]; }); us.getRange(2, ie + 1, col.length, 1).setValues(col); signedOut = col.length; }
        clearUsersCache_();
      }
      // 5) the server's short memories
      try { CacheService.getScriptCache().removeAll(['leader_v1', 'leader_x1', 'counter_on', 'photo_ids', 'lost_v1', 'calls_v1', 'act_feed_v2']); } catch (e) { /* ignore */ }
      clearStudentsCache_();
      writeAudit_(user.Username, 'RESET_EVENT_DATA', '', JSON.stringify(counts) + ' · archive: ' + name);
      return { success: true, counts: counts, archive: name, archiveUrl: copy.getUrl ? copy.getUrl() : '', signedOut: signedOut };
    } finally {
      unlock_(lock);
    }
  });
}

function emptyCopyPhotos_(copy) { // copies of the sheet never keep the students' photos
  try { const cp = copy.getSheetByName('Photos'); if (cp && cp.getLastRow() >= 2) cp.getRange(2, 1, cp.getLastRow() - 1, Math.max(1, cp.getLastColumn())).clearContent(); } catch (e) { /* ignore */ }
}

// ---------------- Server health (leader screen): errors in the last 10 minutes, records stuck on phones, last nightly backup ----------------
const HEALTH_MIN_ = 10;
function cacheGetMany_(c, keys) { if (!keys.length) return {}; if (c.getAll) return c.getAll(keys) || {}; const o = {}; keys.forEach(function(k) { const v = c.get(k); if (v !== null && v !== undefined) o[k] = v; }); return o; }
function noteServerError_() { try { const c = CacheService.getScriptCache(), k = 'err_' + Math.floor(Date.now() / 60000); c.put(k, String((Number(c.get(k)) || 0) + 1), 900); } catch (e) { /* ignore */ } }
// The phone says, with each list refresh, how many records it still has to send and since how many minutes.
function noteQueue_(user, data) {
  const n = Math.max(0, Math.floor(Number(data.pending) || 0)), mins = Math.max(0, Math.floor(Number(data.pendingMins) || 0));
  try {
    const c = CacheService.getScriptCache(); let idx = []; try { idx = JSON.parse(c.get('q_index') || '[]'); } catch (e) { idx = []; }
    const k = 'q_' + user.Username, known = idx.indexOf(user.Username) !== -1;
    if (n > 0) { c.put(k, JSON.stringify({ name: user.FullName || user.Username, bus: String(user.AssignedBus || ''), n: n, mins: mins, at: Date.now() }), 900); if (!known) { idx.push(user.Username); c.put('q_index', JSON.stringify(idx.slice(-80)), 21600); } }
    else if (known) c.remove(k);
  } catch (e) { /* ignore */ }
}
function serverHealth_() {
  const c = CacheService.getScriptCache(), now = Date.now(), m = Math.floor(now / 60000), keys = [];
  for (let i = 0; i < HEALTH_MIN_; i++) keys.push('err_' + (m - i));
  let errors = 0; const got = cacheGetMany_(c, keys); Object.keys(got).forEach(function(k) { errors += Number(got[k]) || 0; });
  let idx = []; try { idx = JSON.parse(c.get('q_index') || '[]'); } catch (e) { idx = []; }
  const stuck = [], q = cacheGetMany_(c, idx.map(function(u) { return 'q_' + u; }));
  Object.keys(q).forEach(function(k) { try { const x = JSON.parse(q[k]); if (now - x.at < 10 * 60000 && x.mins >= 3) stuck.push({ name: x.name, bus: x.bus, n: x.n, mins: x.mins }); } catch (e) { /* ignore */ } });
  let backup = null; try { const b = getSetting_('LastBackup'); if (b) backup = JSON.parse(b); } catch (e) { backup = null; }
  return { errors: errors, level: errors >= 10 ? 'bad' : errors >= 3 ? 'warn' : 'ok', stuck: stuck, backup: backup };
}

// ---------------- Nightly backup during the camp ----------------
// Run SETUP_nightlyBackup ONCE from the editor: every night at 02:00 (Muscat) a full copy of the platform sheet (without photos)
// is saved in Google Drive, only from the night before the camp until the night after it. BACKUP_now makes one at once (to try it).
function SETUP_nightlyBackup() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'nightlyBackup') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('nightlyBackup').timeBased().atHour(2).everyDays(1).inTimezone('Asia/Muscat').create();
  Logger.log('تم: نسخة احتياطية كل ليلة الساعة 2 فجرًا خلال أيام المخيم فقط.');
}
function nightlyBackup() { try { autoCloseCamp_(); } catch (e) { Logger.log('autoClose: ' + e); } return backupNow_(false); } // the same nightly run also closes the camp on its date
function BACKUP_now() { const r = backupNow_(true); Logger.log(JSON.stringify(r)); return r; }
function backupNow_(force) {
  const now = new Date(), start = new Date(String(getSetting_('CampStart') || '2026-12-30') + 'T00:00:00+04:00').getTime(), days = Number(getSetting_('CampDays')) || 4;
  if (!force && (isNaN(start) || now.getTime() < start - 86400000 || now.getTime() > start + (days + 1) * 86400000)) return { skipped: true };
  const name = 'MUKHAYYAM نسخة ليلية ' + Utilities.formatDate(now, 'Asia/Muscat', 'yyyy-MM-dd HH:mm');
  let res;
  try {
    const copy = SpreadsheetApp.openById(SHEET_ID).copy(name); emptyCopyPhotos_(copy);
    res = { ok: true, at: now.toISOString(), name: name };
    writeAudit_('system', 'NIGHTLY_BACKUP', '', name);
  } catch (e) {
    res = { ok: false, at: now.toISOString(), name: name, error: String((e && e.message) || e).slice(0, 120) };
    try { writeAudit_('system', 'NIGHTLY_BACKUP_FAILED', '', res.error); } catch (e2) { /* ignore */ }
  }
  try { setSetting_('LastBackup', JSON.stringify(res)); } catch (e) { /* ignore */ }
  return res;
}

// ---------------- Leader summary (read-only) ----------------
function leaderSummaryCached_() {
  // The leader screen polls every 15 s: serve a 10 s cache (any write action clears it, see doPost).
  const cache = CacheService.getScriptCache();
  try { const hit = cache.get('leader_v1'); if (hit) return JSON.parse(hit); } catch (e) { /* recompute */ }
  const out = computeLeaderSummary_();
  try { cache.put('leader_v1', JSON.stringify(out), 10); } catch (e) { /* ignore */ }
  return out;
}
function handleLeaderSummary_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'stats']), function() { return leaderSummaryCached_(); });
}
function computeLeaderSummary_() {
  return (function() {
    const students = readStudents_().students;
    const sc = scanStates_();
    const buses = {};
    groupNow_(students).forEach(function(s) { if (s.bus) buses[s.bus] = true; }); // a student with no bus (came with his guardian) is not a "bus"
    const perBus = Object.keys(buses).sort().map(function(b) {
      const c = busCounts_(b, students, sc.states), mates = busMates_(b, students), stg = stageNow_();
      let withGuardian = 0; mates.forEach(function(s) { const x = sc.states[s.id]; if (aboard_(x, stg) && x.via === 'guardian') withGuardian++; }); // came with the guardian, not on the bus (already counted in boarded)
      let out = 0, counted = 0; mates.forEach(function(s) { if (sc.out[s.id]) out++; if (sc.counter[s.id]) counted++; });
      return { bus: b, total: c.total, boarded: c.boarded, missing: c.missing.length, guardian: withGuardian, out: out, counter: counted };
    });
    let withdrawn = 0;
    Object.keys(sc.states).forEach(function(k) { if (sc.states[k].state === 'withdrawn') withdrawn++; });
    // Present = everybody currently "in": by bus + direct (with a guardian / late). Each student is counted once.
    const total = students.length;
    let boarded = 0, direct = 0;
    students.forEach(function(s) { const x = sc.states[s.id]; if (x && x.state === 'boarded') { boarded++; if (x.via === 'guardian') direct++; } });
    // bags
    const bvals = bagsSheet_().getDataRange().getValues();
    const bh = bvals[0];
    let loaded = 0, unloaded = 0;
    const lastByKey = {};
    for (let r = 1; r < bvals.length; r++) lastByKey[bvals[r][bh.indexOf('StudentID')] + '|' + bvals[r][bh.indexOf('Mode')]] = Number(bvals[r][bh.indexOf('Count')]) || 0;
    Object.keys(lastByKey).forEach(function(k) { if (k.split('|')[1] === 'load') loaded += lastByKey[k]; else unloaded += lastByKey[k]; });
    // The journey of today (arrival or departure of one group), so Wednesday's «not boarded yet» does not count who comes on Friday; later = whose arrival has not opened yet.
    let now = null, later = 0;
    const jr = stageNow_();
    if (jr) {
      const x = stageStats_(jr, students, sc, false); let g = 0;
      students.forEach(function(s) {
        const rec = stageIncludes_(jr, s) ? stageRec_(sc, s.id, jr) : null; if (rec && rec.via === 'guardian') g++;
        if (!sc.states[s.id] && !stageIncludes_(jr, s) && (readStages_() || []).some(function(y) { return y.dir === 'in' && !y.tripOnly && y.startMs > Date.now() && stageIncludes_(y, s); })) later++;
      });
      now = { name: jr.name, dir: jr.dir, expected: x.expected, done: x.done, direct: g, withdrawn: x.withdrawn, left: x.expected - x.done - x.withdrawn };
    }
    return { success: true, now: now, later: later, total: total, boarded: boarded, direct: direct, viaBus: boarded - direct, withdrawn: withdrawn, perBus: perBus, bags: { loaded: loaded, unloaded: unloaded },
      alerts: buildAlerts_(perBus, students, lastByKey) };
  })();
}

// ---------------- Smart alerts (rules only, computed on the server) ----------------
const STALE_SEC = 300;
function buildAlerts_(perBus, students, lastByKey) {
  const alerts = [];
  const live = {};
  const lv = busLiveSheet_().getDataRange().getValues();
  const h = lv[0], now = Date.now();
  for (let r = 1; r < lv.length; r++) {
    const b = String(lv[r][h.indexOf('Bus')]); if (!b) continue;
    const u = lv[r][h.indexOf('UpdatedAt')]; if (oldTrip_(u)) continue;
    const t = u instanceof Date ? u.getTime() : new Date(u).getTime();
    const di = h.indexOf('DepartedAt'), dv = di === -1 ? '' : lv[r][di], ai = h.indexOf('DepartAuto');
    live[b] = { status: String(lv[r][h.indexOf('Status')]), ageSec: Math.max(0, Math.round((now - t) / 1000)), departedMs: dv instanceof Date ? dv.getTime() : (dv ? new Date(dv).getTime() : 0), auto: ai !== -1 && lv[r][ai] === true };
  }
  perBus.forEach(function(p) {
    const l = live[p.bus];
    if (!l) { alerts.push({ type: 'no_report', level: 'info', bus: p.bus }); return; }
    if (l.status !== 'arrived' && l.ageSec > STALE_SEC) alerts.push({ type: 'stale', level: 'warn', bus: p.bus, ageSec: l.ageSec });
    if ((l.status === 'departed' || l.status === 'onway' || l.status === 'arrived') && p.missing > 0) alerts.push({ type: 'missing', level: 'bad', bus: p.bus, missing: p.missing });
    if (l.status === 'departed' && l.auto && l.departedMs && now - l.departedMs < 30 * 60000) alerts.push({ type: 'auto_depart', level: 'warn', bus: p.bus }); // seen moving by GPS, the supervisor did not press the button
    if (p.out > 0) alerts.push({ type: 'temp_out', level: 'warn', bus: p.bus, count: p.out });
  });
  const shortBags = {};
  groupNow_(students).forEach(function(s) {
    const c = lastByKey[s.id + '|load'];
    if (s.bags > 0 && c !== undefined && c < s.bags) shortBags[s.bus] = (shortBags[s.bus] || 0) + 1;
  });
  Object.keys(shortBags).forEach(function(b) { alerts.push({ type: 'bags', level: 'warn', bus: b, count: shortBags[b] }); });
  try { const rl = latestRounds_(); Object.keys(rl).forEach(function(b) { if (rl[b].absent > 0) alerts.push({ type: 'round_gap', level: 'bad', bus: b, count: rl[b].absent, phase: rl[b].phase }); }); } catch (e) { /* tab missing */ }
  const open = readCases_().filter(function(c) { return c.status === 'open'; }).length;
  if (open) alerts.push({ type: 'cases_open', level: 'warn', count: open });
  const wOpen = readWithdrawals_().filter(function(w) { return w.status === 'open'; }).length;
  const medUrgent = readMedCases_().filter(function(c) { return c.status === 'open' && c.severity === 'urgent'; }).length;
  if (medUrgent) alerts.push({ type: 'med_urgent', level: 'bad', count: medUrgent });
  if (wOpen) alerts.push({ type: 'withdraw_open', level: 'warn', count: wOpen });
  const rank = { bad: 0, warn: 1, info: 2 };
  alerts.sort(function(a, b) { return rank[a.level] - rank[b.level]; });
  return alerts;
}

// ---------------- Cases (raise an issue to the administration) ----------------
const CASE_TYPES = ['student', 'bus', 'lost', 'other'];
function casesSheet_() { return getSheetByName_('Cases'); }
function readCases_() {
  const v = casesSheet_().getDataRange().getValues();
  const h = v[0], out = [];
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; };
    if (!g('Id')) continue;
    out.push({ id: String(g('Id')), time: g('Time') instanceof Date ? g('Time').toISOString() : String(g('Time')), type: g('Type'), bus: String(g('Bus')), studentId: String(g('StudentID')),
      text: String(g('Text')), status: String(g('Status')), by: String(g('CreatedBy')), updatedBy: String(g('UpdatedBy')) });
  }
  return out;
}
function handleCreateCase_(data) {
  return withAuth_(data, requireAnyPerm_(['checkin', 'dashboard', 'manage', 'gate']), function(user) {
    const type = String(data.type || 'other');
    if (CASE_TYPES.indexOf(type) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid type' };
    const text = String(data.text || '').trim().slice(0, 300);
    if (text.length < 3) return { success: false, code: 'BAD_REQUEST', error: 'اكتب وصفاً مختصراً' };
    const clientId = String(data.clientId || '').slice(0, 60);
    let bus = String(data.bus || '').slice(0, 10);
    if (!hasPerm_(user, 'allbuses') && hasPerm_(user, 'checkin')) bus = workBus_(user, data) || String(user.AssignedBus || '');
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = casesSheet_();
      const v = sheet.getDataRange().getValues(), h = v[0];
      if (clientId) for (let r = 1; r < v.length; r++) if (String(v[r][h.indexOf('ClientId')]) === clientId) return { success: true, repeated: true, id: String(v[r][h.indexOf('Id')]) };
      const id = newId_('C');
      appendSafe_(sheet, [id, new Date(), type, bus, String(data.studentId || '').slice(0, 40), text, 'open', user.Username, '', clientId]);
      writeAudit_(user.Username, 'CASE_CREATED', id, type);
      return { success: true, id: id };
    } finally {
      unlock_(lock);
    }
  });
}
function casesForList_() {
  const rank = { open: 0, ack: 1, closed: 2 };
  return readCases_().sort(function(a, b) { return (rank[a.status] - rank[b.status]) || (a.time < b.time ? 1 : -1); }).slice(0, 100)
    .map(function(c) { c.byName = repUserName_(c.by); return c; }); // the reporter's full name (the screen shows who reported)
}
function handleListCases_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'stats', 'manage']), function() {
    return { success: true, cases: casesForList_() };
  });
}
// A supervisor sees ONLY the reports he sent himself (text + status), never others'.
function handleMyCases_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const mine = readCases_().filter(function(c) { return c.by === user.Username; })
      .sort(function(a, b) { return a.time < b.time ? 1 : -1; }).slice(0, 8)
      .map(function(c) { return { id: c.id, time: c.time, text: c.text, status: c.status }; });
    return { success: true, cases: mine };
  });
}
function handleUpdateCase_(data) {
  return withAuth_(data, requireAnyPerm_(['dashboard', 'manage']), function(user) {
    const status = String(data.status);
    if (['ack', 'closed'].indexOf(status) === -1) return { success: false, error: 'Invalid status' };
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sheet = casesSheet_();
      const v = sheet.getDataRange().getValues(), h = v[0];
      for (let r = 1; r < v.length; r++) {
        if (String(v[r][h.indexOf('Id')]) === String(data.id)) {
          sheet.getRange(r + 1, h.indexOf('Status') + 1).setValue(status);
          sheet.getRange(r + 1, h.indexOf('UpdatedBy') + 1).setValue(user.Username);
          writeAudit_(user.Username, 'CASE_' + status.toUpperCase(), String(data.id), '');
          return { success: true };
        }
      }
      return { success: false, error: 'غير موجود' };
    } finally {
      unlock_(lock);
    }
  });
}

// ---------------- Student movement history (no phone numbers) ----------------
function handleHistory_(data) {
  return withAuth_(data, requireAnyPerm_(['manage', 'dashboard']), function(user) {
    const st = findStudent_(data.studentId);
    if (!st) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
    const events = [];
    const sv = scansSheet_().getDataRange().getValues(), sh = sv[0];
    for (let r = 1; r < sv.length; r++) if (String(sv[r][sh.indexOf('StudentID')]) === st.id) {
      const t = sv[r][sh.indexOf('Time')];
      events.push({ time: t instanceof Date ? t.toISOString() : String(t), kind: String(sv[r][sh.indexOf('Action')]), bus: String(sv[r][sh.indexOf('Bus')]), by: String(sv[r][sh.indexOf('Supervisor')]), method: String(sv[r][sh.indexOf('Method')]) });
    }
    const bv = bagsSheet_().getDataRange().getValues(), bh = bv[0];
    for (let r = 1; r < bv.length; r++) if (String(bv[r][bh.indexOf('StudentID')]) === st.id) {
      const t = bv[r][bh.indexOf('Time')];
      events.push({ time: t instanceof Date ? t.toISOString() : String(t), kind: 'bags_' + bv[r][bh.indexOf('Mode')], bus: String(bv[r][bh.indexOf('Bus')]), by: String(bv[r][bh.indexOf('Supervisor')]), count: Number(bv[r][bh.indexOf('Count')]) });
    }
    events.sort(function(a, b) { return a.time < b.time ? -1 : 1; });
    writeAudit_(user.Username, 'VIEW_HISTORY', st.id, '');
    return { success: true, student: { id: st.id, name: st.name, team: st.team, bus: st.bus }, events: events };
  });
}

// ---------------- The registration tab follows the Bus tab ----------------
// The Bus tab stays the only source the platform reads. After every change made from the platform (team, bus, return bus, withdrawal, a new student)
// the row of that student in the registration tab is corrected too, so nobody reads an old team or bus there. Two columns are added at its end once.
const REG_TAB_ = 'students-2026-12-25', REG_BACK_ = 'باص الرجوع', REG_STATUS_ = 'الحالة';
function syncReg_(ids, f) {
  try {
    const sh = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(REG_TAB_); if (!sh) return true;
    const v = sh.getDataRange().getValues(), h = v[0].map(function(x) { return String(x).trim(); }), at = function(n) { return h.indexOf(n); };
    const cId = at('الرقم'), cName = at('اسم الطالب'), cTeam = at('اسم الفريق'); if (cId === -1 || cName === -1 || cTeam === -1) return true;
    const r = readStudents_(true), all = r.students.concat(r.gone).filter(function(s) { return !s.manual; }), by = {}; all.forEach(function(s) { by[s.id] = s; });
    const bus = function(b) { return b === GUARDIAN_CELL_ ? 'ولي الأمر' : String(b || ''); }, put = function(row, col, val) { const c = sh.getRange(row, col + 1); if (c.setNumberFormat) c.setNumberFormat('@'); c.setValue(cellSafe_(String(val))); };
    [[REG_BACK_, function(s) { return bus(s.busBack); }], [REG_STATUS_, function(s) { return s.withdrew ? WITHDREW_ : ''; }]].forEach(function(x) {
      if (at(x[0]) !== -1) return;
      if (sh.getMaxColumns && h.length + 1 > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), 1);
      const g = sh.getRange(1, h.length + 1, v.length, 1); if (g.setNumberFormat) g.setNumberFormat('@');
      g.setValues(v.map(function(row, i) { const s = by[String(row[cId]).trim()]; return [i ? (s ? x[1](s) : '') : x[0]]; })); h.push(x[0]);
    });
    const next = { n: v.length + 1 };
    ids.forEach(function(id) {
      const s = by[id]; if (!s) return;
      let i = -1; for (let k = 1; k < v.length && i === -1; k++) if (String(v[k][cId]).trim() === id) i = k;
      if (i === -1) for (let k = 1; k < v.length && i === -1; k++) if (!by[String(v[k][cId]).trim()] && normNameKey_(v[k][cName]) === normNameKey_(s.name)) i = k; // registered there, but without his number
      const isNew = i === -1, row = isNew ? next.n++ : i + 1; if (isNew && row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 20);
      const mate = v.filter(function(x, k) { return k && k !== i && String(x[cTeam]).trim() === s.team; })[0], w = {};
      w['اسم الفريق'] = s.team; w['رقم الباص'] = bus(s.busGo); w[REG_BACK_] = bus(s.busBack); w[REG_STATUS_] = s.withdrew ? WITHDREW_ : '';
      if (mate) ['لون الفريق', 'رقم المنطقة (Zone)'].concat(isNew ? ['المخيم'] : []).forEach(function(n) { if (at(n) !== -1) w[n] = mate[at(n)]; });
      if (isNew || f) { w['الرقم'] = s.id; w['اسم الطالب'] = s.name; w['الصف'] = s.cls; }
      if (f) { const note = [f.foodAllergy, f.medical].filter(Boolean).join(' · '); [['رقم التدريس', f.tid], ['تاريخ الميلاد', f.dob], ['هاتف ولي الأمر', f.contact], ['المقاس', f.shirt], ['ملاحظة ولي الأمر (الحساسية)', isNew ? note : '']].forEach(function(x) { if (x[1]) w[x[0]] = x[1]; }); }
      Object.keys(w).forEach(function(n) { const col = at(n); if (col !== -1 && (isNew ? w[n] !== '' : String(v[i][col] === undefined ? '' : v[i][col]).trim() !== String(w[n]) || col >= v[0].length)) put(row, col, w[n]); });
    });
    return true;
  } catch (e) { try { writeAudit_('system', 'REG_SYNC_FAILED', ids.join(','), String(e.message || e).slice(0, 120)); } catch (x) { /* the change itself is saved */ } return false; }
}
// No bus takes more than its seats. Grades 4-6 and 7-11 travel apart with the same bus numbers, so each is counted alone.
function busFull_(r, leg, to, cls, self) {
  if (!to || to === GUARDIAN_CELL_) return null; const young = function(x) { const g = leg === 'back' ? gradeOf_(x.cls) : arriveGrade_(x); return g !== null && g <= 6; };
  const me = r.students.filter(function(s) { return s.id === self; })[0] || { cls: cls };
  const n = r.students.filter(function(s) { return s.id !== self && (leg === 'back' ? s.busBack : s.busGo) === to && young(s) === young(me); }).length;
  return n + 1 > BUS_SEATS_ ? { success: false, code: 'BUS_FULL', error: 'باص ' + to + ' ممتلئ في ' + (leg === 'back' ? 'الرجوع' : 'الذهاب') + ' (' + BUS_SEATS_ + ' طالبًا). اختر باصًا آخر' } : null;
}

// ---------------- Change a student's bus, or mark «with his guardian», for the arrival or the return (administrator only) ----------------
// Written straight into the student sheet (it stays the only source); the Scans log keeps «from … to …», who, when and why.
function handleBusMoveFind_(data) {
  return withAuth_(data, isAdmin_, function() {
    const q = String(data.q || '').trim().toLowerCase(), r = readStudents_(), t = {};
    r.students.forEach(function(s) { [s.busGo, s.busBack].forEach(function(b) { if (b && b !== GUARDIAN_CELL_) t[b] = 1; }); });
    const sc = scanStates_(), moved = sc.moved, view = function(s) { return { withdrew: s.withdrew || '', state: sc.states[s.id] ? sc.states[s.id].state : '', counter: sc.counter[s.id] ? fmtTime_(sc.counter[s.id].at) : '', id: s.id, name: s.name, cls: s.cls, team: s.team, tid: s.tid || '', day: s.day || '', go: s.busGo, back: s.busBack, manual: !!s.manual, moved: moved[s.id] || '' }; };
    const count = {}; r.students.forEach(function(s) { [['go', s.busGo, arriveGrade_(s)], ['back', s.busBack, gradeOf_(s.cls)]].forEach(function(x) { const k = x[2] !== null && x[2] <= 6 ? '4-6' : '7-11', key = x[0] + '|' + k + '|' + x[1]; count[key] = (count[key] || 0) + 1; }); });
    return { success: true, gone: r.gone.map(view), movedList: r.students.filter(function(s) { return moved[s.id]; }).map(view), total: r.students.length, leg: r.leg, hasBack: r.cols.back !== -1, buses: Object.keys(t).sort(function(a, b) { return Number(a) - Number(b); }), count: count,
      withGuardian: r.students.filter(function(s) { return s.busGo === GUARDIAN_CELL_ || s.busBack === GUARDIAN_CELL_; }).map(view),
      results: q ? r.students.filter(function(s) { return s.id.toLowerCase().indexOf(q) === 0 || String(s.tid || '').toLowerCase() === q || (q.length >= 2 && s.name.toLowerCase().indexOf(q) !== -1); }).slice(0, 12).map(view) : [] };
  });
}
function handleBusMove_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const legs = data.leg === 'both' ? ['go', 'back'] : ['go', 'back'].indexOf(data.leg) !== -1 ? [data.leg] : [];
    const to = data.to === 'guardian' ? GUARDIAN_CELL_ : String(data.to || '').trim(), why = String(data.reason || '').replace(/\s+/g, ' ').trim().slice(0, 80), clientId = String(data.clientId || '').slice(0, 60);
    if (!legs.length) return { success: false, code: 'BAD_REQUEST', error: 'اختر الذهاب أو الرجوع' };
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const sc = scanStates_(); if (clientId && sc.clients[clientId]) return { success: true, repeated: true };
      const r = readStudents_(true), s = r.students.filter(function(x) { return x.id === String(data.studentId || '').trim(); })[0];
      if (!s) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
      if (to !== GUARDIAN_CELL_ && !r.students.some(function(x) { return x.busGo === to || x.busBack === to; })) return { success: false, code: 'BAD_REQUEST', error: 'باص غير موجود' };
      if (s.manual && legs.length === 1) return { success: false, code: 'BAD_REQUEST', error: 'الطالب المضاف يدويًا له باص واحد للذهاب والرجوع: اختر الاثنين' };
      if (!s.manual && legs.indexOf('back') !== -1 && r.cols.back === -1) return { success: false, code: 'NO_COLUMN', error: 'أضف عمود Return Bus في سجل الطلاب أولًا' };
      const say = function(b) { return b === GUARDIAN_CELL_ ? 'مع ولي الأمر' : b ? 'باص ' + b : 'بلا باص'; };
      const change = legs.filter(function(k) { return (k === 'go' ? s.busGo : s.busBack) !== to; });
      if (!change.length) return { success: false, code: 'SAME', error: 'هو أصلًا ' + say(to) };
      const full = change.map(function(k) { return busFull_(r, k, to, s.cls, s.id); }).filter(Boolean)[0]; if (full) return full;
      if (s.manual) {
        const sh = extraSheet_(), v = sh.getDataRange().getValues(), h = v[0];
        for (let i = 1; i < v.length; i++) if (String(v[i][h.indexOf('Id')]).trim() === s.id) sh.getRange(i + 1, h.indexOf('Bus') + 1).setValue(cellSafe_(to));
      } else {
        const sh = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME);
        // the row is checked again right before writing: somebody may have sorted the sheet meanwhile
        if (String(sh.getRange(s._row, r.cols.id + 1, 1, 1).getValues()[0][0]).trim() !== s.id) return { success: false, code: 'RETRY', error: 'تغيّر ترتيب سجل الطلاب. حاول مرة أخرى' };
        change.forEach(function(k) { sh.getRange(s._row, (k === 'go' ? r.cols.bus : r.cols.back) + 1).setValue(cellSafe_(/^\d+$/.test(to) ? Number(to) : to)); });
      }
      clearStudentsCache_();
      const note = change.map(function(k) { return (k === 'go' ? 'الذهاب' : 'الرجوع') + ': نُقل من ' + say(k === 'go' ? s.busGo : s.busBack) + ' إلى ' + say(to); }).join(' · ') + (why ? ' (' + why + ')' : '');
      appendSafe_(scansSheet_(), [new Date(), s.id, 'busmove', to === GUARDIAN_CELL_ ? '' : to, user.Username, 'admin', clientId, note]);
      writeAudit_(user.Username, 'BUS_MOVE', s.id, note);
      if (!s.manual) syncReg_([s.id]);
      return { success: true, note: note };
    } finally { unlock_(lock); }
  });
}

// The day he comes (administrator only): for a student who travels with the other group. Written in the student sheet, so it stays.
function handleArrivalDay_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const day = String(data.day || ''), clientId = String(data.clientId || '').slice(0, 60);
    if (['', 'wed', 'fri'].indexOf(day) === -1) return { success: false, code: 'BAD_REQUEST', error: 'Invalid request' };
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const sc = scanStates_(); if (clientId && sc.clients[clientId]) return { success: true, repeated: true };
      const r = readStudents_(true), s = r.students.filter(function(x) { return x.id === String(data.studentId || '').trim(); })[0];
      if (!s) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
      if (s.manual) return { success: false, code: 'BAD_REQUEST', error: 'الطالب المضاف يدويًا يتبع صفّه' };
      if ((s.day || '') === day) return { success: false, code: 'SAME', error: 'هو أصلًا على هذا اليوم' };
      const sh = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME);
      let col = r.cols.arrive;
      if (col === -1 || col === undefined) { col = sh.getDataRange().getValues()[0].length; if (sh.getMaxColumns && col + 1 > sh.getMaxColumns()) sh.insertColumnsAfter(sh.getMaxColumns(), 1); sh.getRange(1, col + 1).setValue('يوم الوصول'); } // the column is made the first time
      if (String(sh.getRange(s._row, r.cols.id + 1, 1, 1).getValues()[0][0]).trim() !== s.id) return { success: false, code: 'RETRY', error: 'تغيّر ترتيب سجل الطلاب. حاول مرة أخرى' };
      sh.getRange(s._row, col + 1).setValue(day === 'fri' ? 'الجمعة' : day === 'wed' ? 'الأربعاء' : '');
      clearStudentsCache_();
      const note = 'يوم الوصول: ' + (day === 'fri' ? 'الجمعة' : day === 'wed' ? 'الأربعاء' : 'حسب صفّه');
      appendSafe_(scansSheet_(), [new Date(), s.id, 'busmove', s.busGo === GUARDIAN_CELL_ ? '' : s.busGo, user.Username, 'admin', clientId, note]);
      writeAudit_(user.Username, 'ARRIVAL_DAY', s.id, note);
      return { success: true, note: note };
    } finally { unlock_(lock); }
  });
}

// ---------------- Move students «from -> to»: several at once, between buses or between teams (administrator only) ----------------
// Same rules as the single bus move: written into the student register, and every move is a row in the Scans log (from, to, who, when, why).
const BUS_SEATS_ = 49; // 50 seats with the supervisor
function moveBand_(s) { const g = gradeOf_(s.cls); return g === null ? '' : g <= 6 ? '4-6' : g <= 9 ? '7-9' : '10-11'; }
function moveSay_(b) { return b === GUARDIAN_CELL_ ? 'مع ولي الأمر' : b ? 'باص ' + b : 'بلا باص'; }
function handleMoveList_(data) {
  return withAuth_(data, isAdmin_, function() {
    const r = readStudents_(), buses = {}, teams = [], name = {};
    r.students.concat(r.gone).forEach(function(s) { name[s.id] = s.name; });
    r.students.forEach(function(s) { [s.busGo, s.busBack].forEach(function(b) { if (b && b !== GUARDIAN_CELL_) buses[b] = 1; }); if (s.team && teams.indexOf(s.team) === -1) teams.push(s.team); });
    const v = scansSheet_().getDataRange().getValues(), h = v[0] || [], log = [];
    for (let i = v.length - 1; i >= 1 && log.length < 30; i--) {
      const act = String(v[i][h.indexOf('Action')]); if (act !== 'busmove' && act !== 'teammove') continue;
      const id = String(v[i][h.indexOf('StudentID')]).trim();
      log.push({ name: name[id] || id, note: String(v[i][h.indexOf('Notes')] || ''), by: repUserName_(v[i][h.indexOf('Supervisor')]), at: isoOf_(v[i][h.indexOf('Time')]) });
    }
    return { success: true, seats: BUS_SEATS_, leg: r.leg, hasBack: r.cols.back !== -1, buses: Object.keys(buses).sort(function(a, b) { return Number(a) - Number(b); }), teams: teams, log: log,
      students: r.students.map(function(s) { return { id: s.id, name: s.name, cls: s.cls, team: s.team, band: moveBand_(s), go: s.busGo, back: s.busBack, manual: !!s.manual }; }) };
  });
}
function handleMoveStudents_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const kind = data.kind === 'team' ? 'team' : data.kind === 'bus' ? 'bus' : '', leg = data.leg === 'back' ? 'back' : 'go';
    const from = String(data.from || '').trim(), to = String(data.to || '').trim(), why = String(data.reason || '').replace(/\s+/g, ' ').trim().slice(0, 80), clientId = String(data.clientId || '').slice(0, 60);
    const ids = (Array.isArray(data.ids) ? data.ids : []).map(function(x) { return String(x).trim(); }).filter(function(x, i, a) { return x && a.indexOf(x) === i; });
    const bad = function(code, error) { return { success: false, code: code, error: error }; };
    if (!kind || !from || !to || from === to || !ids.length || ids.length > 50) return bad('BAD_REQUEST', 'اختر «من» و«إلى» والطلاب');
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      if (clientId && scanStates_().clients[clientId + '#0']) return { success: true, repeated: true, moved: ids.length };
      const r = readStudents_(true), now = function(s) { return kind === 'team' ? s.team : leg === 'back' ? s.busBack : s.busGo; };
      const list = ids.map(function(id) { return r.students.filter(function(s) { return s.id === id; })[0]; });
      if (list.some(function(s) { return !s; })) return bad('NOT_FOUND', 'أحد الطلاب غير موجود. حدّث الصفحة');
      if (list.some(function(s) { return now(s) !== from; })) return bad('CHANGED', 'تغيّرت القوائم. حدّث الصفحة ثم أعد الاختيار');
      const col = kind === 'team' ? r.cols.team : leg === 'back' ? r.cols.back : r.cols.bus;
      if (col === -1) return bad('NO_COLUMN', 'العمود غير موجود في سجل الطلاب');
      if (list.some(function(s) { return s.manual; })) return bad('BAD_REQUEST', 'طالب مضاف يدويًا: عدّله من شاشة «طالب جديد»');
      if (kind === 'bus') {
        if (!r.students.some(function(s) { return s.busGo === to || s.busBack === to; }) || to === GUARDIAN_CELL_) return bad('BAD_REQUEST', 'باص غير موجود');
        // grades 4-6 and 7-11 travel apart with the same bus numbers, so the seats are counted for each of them
        const full = ['4-6', '7'].some(function(k) {
          const same = function(s) { return (moveBand_(s) === '4-6') === (k === '4-6'); }, add = list.filter(same).length;
          return add && r.students.filter(function(s) { return now(s) === to && same(s); }).length + add > BUS_SEATS_;
        });
        if (full) return bad('BUS_FULL', 'لا تكفي المقاعد في باص ' + to + ' (' + BUS_SEATS_ + ' طالبًا)');
      } else {
        const bands = {}; r.students.forEach(function(s) { if (s.team === to && moveBand_(s)) bands[moveBand_(s)] = 1; });
        if (!Object.keys(bands).length) Object.keys(ACT_NAMES_).forEach(function(c) { if (ACT_NAMES_[c].indexOf(to) !== -1) bands[c] = 1; }); // a camp team that has just been emptied
        if (!Object.keys(bands).length) return bad('BAD_REQUEST', 'فريق غير موجود');
        if (list.some(function(s) { return !bands[moveBand_(s)]; })) return bad('WRONG_BAND', 'الفريق «' + to + '» لصفوف ' + Object.keys(bands).join('، ') + ' فقط');
      }
      const sh = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME);
      // every row is checked before the first write: somebody may have sorted the register meanwhile
      if (list.some(function(s) { return String(sh.getRange(s._row, r.cols.id + 1, 1, 1).getValues()[0][0]).trim() !== s.id; })) return bad('RETRY', 'تغيّر ترتيب سجل الطلاب. حاول مرة أخرى');
      const value = kind === 'bus' && /^\d+$/.test(to) ? Number(to) : to;
      list.forEach(function(s) { sh.getRange(s._row, col + 1).setValue(cellSafe_(value)); });
      clearStudentsCache_();
      const note = (kind === 'team' ? 'الفريق: نُقل من ' + from + ' إلى ' + to : (leg === 'back' ? 'الرجوع' : 'الذهاب') + ': نُقل من ' + moveSay_(from) + ' إلى ' + moveSay_(to)) + (why ? ' (' + why + ')' : '');
      appendRows_(scansSheet_(), list.map(function(s, i) { return [new Date(), s.id, kind === 'team' ? 'teammove' : 'busmove', kind === 'bus' ? to : '', user.Username, 'admin', clientId ? clientId + '#' + i : '', note]; }));
      list.forEach(function(s) { writeAudit_(user.Username, kind === 'team' ? 'TEAM_MOVE' : 'BUS_MOVE', s.id, note); });
      syncReg_(ids);
      return { success: true, moved: list.length, note: note };
    } finally { unlock_(lock); }
  });
}

// A student who will not come (a last-minute withdrawal), or who comes after all. Administrator only; written in the sheet's Status column.
// Only for somebody who is NOT recorded as arrived: whoever is on the bus or in the camp leaves through the exit screen, with his guardian.
function handleStudentStatus_(data) {
  return withAuth_(data, isAdmin_, function(user) {
    const out = data.op === 'out', id = String(data.studentId || '').trim(), why = String(data.reason || '').replace(/[\[\]\s]+/g, ' ').trim().slice(0, 80);
    if (!out && data.op !== 'back') return { success: false, code: 'BAD_REQUEST', error: 'Invalid request' };
    const lock = LockService.getScriptLock(); lock.waitLock(10000);
    try {
      const r = readStudents_(true), find = function(l) { return l.filter(function(x) { return x.id === id; })[0]; }, s = find(r.students) || find(r.gone);
      if (!s) return { success: false, code: 'NOT_FOUND', error: 'الطالب غير موجود' };
      if (!!s.withdrew === out) return { success: true, repeated: true };
      if (out && scanStates_().states[id]) return { success: false, code: 'ARRIVED', error: 'مسجَّل صعوده أو وصوله. إن نزل من الباص قبل التحرك فليتراجع المشرف عن صعوده أولًا، وإن كان في المخيم فخروجه من شاشة الاستئذان' };
      const text = out ? WITHDREW_ + ' · ' + Utilities.formatDate(new Date(), 'Asia/Muscat', 'yyyy-MM-dd HH:mm') + (why ? ' · ' + why : '') + (s.addTag ? ' [' + s.addTag + ']' : '') : (s.addTag || '');
      if (s.manual) {
        const h = extraSheet_().getDataRange().getValues()[0];
        extraSheet_().getRange(s._row, h.indexOf('Active') + 1).setValue(out ? text : true);
      } else {
        if (r.cols.status === -1) return { success: false, code: 'NO_COLUMN', error: 'أضف عمود Status في سجل الطلاب أولًا' };
        const sh = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(SHEET_NAME);
        // the row is checked again right before writing: somebody may have sorted the sheet meanwhile
        if (String(sh.getRange(s._row, r.cols.id + 1, 1, 1).getValues()[0][0]).trim() !== s.id) return { success: false, code: 'RETRY', error: 'تغيّر ترتيب سجل الطلاب. حاول مرة أخرى' };
        sh.getRange(s._row, r.cols.status + 1).setValue(text);
      }
      clearStudentsCache_();
      clearLeader_();
      writeAudit_(user.Username, out ? 'STUDENT_WITHDREW' : 'STUDENT_BACK', s.id, why);
      if (!s.manual) syncReg_([s.id]);
      return { success: true };
    } finally { unlock_(lock); }
  });
}

// ---------------- Print data (wristbands + paper lists): no phone numbers ----------------
function handlePrintList_(data) {
  return withAuth_(data, requireAnyPerm_(['manage', 'print']), function(user) {
    const students = readStudents_().students.map(function(s) {
      return { id: s.id, name: s.name, team: s.team, bus: s.bus, cls: s.cls, tid: s.tid || '', guardian: !!s.byGuardian, busGo: s.busGo, busBack: s.busBack };
    });
    writeAudit_(user.Username, 'PRINT_LIST', '', 'count=' + students.length);
    return { success: true, students: students, leg: busLeg_() };
  });
}

// ---------------- Student-sheet check ("فحص سجل الطلاب") ----------------
function checkStudentSheet_() {
  const report = { ok: true, problems: [], notes: [] };
  let result;
  try {
    clearStudentsCache_();
    result = readStudents_();
  } catch (err) {
    report.ok = false;
    report.problems.push(String(err.message || err));
    return report;
  }
  // «السطر N» is the row in the sheet (not the school class); name + number make the student easy to find
  const who_ = function(st) { return st.manual ? st.id + ' (' + st.name + ')' : '«' + st.name + '» رقم ' + st.id + ' في السطر ' + st._row; };
  const seen = {}, perBus = {}, dups = [], noBus = [];
  result.students.forEach(function(st) {
    if (seen[st.id]) dups.push(st.id); seen[st.id] = true;
    if (!st.bus && !st.manual && !st.byGuardian) noBus.push(who_(st)); // a student added at reception may come with his guardian (no bus)
  });
  groupNow_(result.students).forEach(function(st) { perBus[st.bus || '—'] = (perBus[st.bus || '—'] || 0) + 1; });
  if (dups.length) { report.ok = false; report.problems.push('أرقام طلاب مكررة: ' + dups.join(', ')); }
  // Two students with the same words in the name (even in another order) are often two real people (cousins, namesakes): a NOTE to check, not a failure.
  const nameSeen = {}, sameName = [];
  result.students.forEach(function(st) { const k = normNameKey_(st.name).split(' ').sort().join(' '); if (!k) return; if (nameSeen[k]) { const o = nameSeen[k]; sameName.push('«' + o.name + '» (رقم ' + o.id + (o.bus ? '، باص ' + o.bus : '') + ') و«' + st.name + '» (رقم ' + st.id + (st.bus ? '، باص ' + st.bus : '') + ')'); } else nameSeen[k] = st; });
  if (sameName.length) report.notes.push('أسماء متشابهة (غالبًا طالبان مختلفان، تأكد من التسجيل): ' + sameName.slice(0, 15).join('، ') + (sameName.length > 15 ? ' …' : ''));
  if (noBus.length) { report.ok = false; report.problems.push('طلاب بلا باص: ' + noBus.join(', ')); }
  if (result.gone.length) report.notes.push('انسحبوا (لا يُحسبون في أي عدد أو كشف): ' + result.gone.length);
  const byG = result.students.filter(function(st) { return st.byGuardian; }).length;
  if (byG) report.notes.push((result.leg === 'back' ? 'يرجعون' : 'يأتون') + ' مع ولي الأمر (بلا باص): ' + byG);
  if (result.cols.back !== -1) report.notes.push('باص الرجوع يختلف عن الذهاب: ' + result.students.filter(function(st) { return st.busBack !== st.busGo; }).length + ' (منهم مع ولي الأمر: ' + result.students.filter(function(st) { return st.busBack === GUARDIAN_CELL_; }).length + ') · المعروض الآن: ' + (result.leg === 'back' ? 'الرجوع' : 'الذهاب'));
  if (result.cols.cls === -1) report.notes.push('عمود Class غير موجود (اختياري)');
  if (result.cols.photo === -1) report.notes.push('عمود Photo URL غير موجود (لازم للتعرف على الوجه)');
  if (result.cols.team === -1) report.notes.push('عمود Team name غير موجود (لازم للأساور)');
  const stages = readStages_();
  if (stages) {
    const noTime = stages.filter(function(x) { return !x.startMs; });
    if (noTime.length) { report.ok = false; report.problems.push('مرحلة بلا تاريخ أو وقت صحيح (Date بصيغة 2026-12-30 و From / To بصيغة 14:00): ' + noTime.map(function(x) { return x.name; }).join('، ')); }
    const noGrade = result.students.filter(function(st) { return gradeOf_(st.cls) === null; });
    if (noGrade.length) { report.ok = false; report.problems.push('طلاب صفّهم غير مفهوم (يُقبلون الآن في كل المراحل حتى يُكتب الصف): ' + noGrade.slice(0, 20).map(function(st) { return who_(st) + (st.cls ? ' (الصف المكتوب: ' + st.cls + ')' : ' (خانة الصف فارغة)'); }).join('، ') + (noGrade.length > 20 ? ' …' : '')); }
    const trip = result.students.filter(function(st) { return st.trip; });
    if (result.cols.trip === -1) report.notes.push('عمود «رحلة» غير موجود: لا أحد مسجّل في الرحلة الخارجية');
    else report.notes.push('المسجّلون في الرحلة الخارجية: ' + trip.length);
    for (let i = 0; i < stages.length; i++) for (let j = i + 1; j < stages.length; j++) { // two open windows that accept the same student would be ambiguous
      const A = stages[i], B = stages[j];
      if (A.startMs && B.startMs && A.startMs < B.endMs && B.startMs < A.endMs && result.students.some(function(st) { return stageIncludes_(A, st) && stageIncludes_(B, st); })) { report.ok = false; report.problems.push('مرحلتان تتداخل نافذتاهما وتضمّان نفس الطلاب: ' + A.name + ' و ' + B.name); }
    }
    const perStage = stages.map(function(x) { return x.name + ': ' + result.students.filter(function(st) { return stageIncludes_(x, st); }).length; });
    report.notes.push('عدد الطلاب في كل مرحلة — ' + perStage.join(' · '));
    stages.filter(function(x) { return !x.tripOnly; }).forEach(function(x) { // the buses of each journey: arrival = the bus he comes with, departure = the return bus
      const t = {}; result.students.forEach(function(st) { if (stageIncludes_(x, st)) { const b = (x.dir === 'out' ? st.busBack : st.busGo) || 'بلا باص'; t[b] = (t[b] || 0) + 1; } });
      report.notes.push('باصات «' + x.name + '» — ' + Object.keys(t).sort().map(function(b) { return (/^\d+$/.test(b) ? 'باص ' : '') + b + ': ' + t[b]; }).join(' · '));
    });
  }
  report.total = result.students.length;
  report.perBus = perBus;
  return report;
}

function ADMIN_checkStudentSheet() {
  Logger.log(JSON.stringify(checkStudentSheet_(), null, 2));
}

// ---------------- Verification round ("Round check"): the supervisor calls the names on the bus and confirms each one is really there ----------------
function roundsSheet_() { return getSheetByName_('Rounds'); }
// Latest round per bus: { bus: { phase, at, checked, absent, total, by } }
function latestRounds_() {
  const v = roundsSheet_().getDataRange().getValues(), h = v[0] || [], out = {};
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; }, b = String(g('Bus')); if (!b) continue;
    const t = g('Time'); if (oldTrip_(t)) continue; // a check of Wednesday's bus 1 is not about Friday's bus 1
    out[b] = { phase: String(g('Phase')), at: t instanceof Date ? t.toISOString() : String(t), checked: Number(g('Checked')) || 0, absent: Number(g('Absent')) || 0, total: Number(g('Total')) || 0, by: String(g('Supervisor')) };
  }
  return out;
}
function handleRoundSave_(data) {
  return withAuth_(data, requirePerm_('checkin'), function(user) {
    const phase = data.phase === 'arrive' ? 'arrive' : 'depart';
    const bus = workBus_(user, data);
    if (!bus) return { success: false, code: 'BAD_REQUEST', error: 'حسابك غير مرتبط بباص. يُرجى التواصل مع السكرتارية لتعيين باص لك' };
    const clientId = String(data.clientId || '').slice(0, 60);
    const students = readStudents_().students, states = scanStates_().states;
    const stg = stageNow_(), boarded = busMates_(bus, students).filter(function(s) { return aboard_(states[s.id], stg) && !states[s.id].via; }).map(function(s) { return s.id; });
    const absent = []; (Array.isArray(data.absent) ? data.absent : []).map(String).forEach(function(id) { if (boarded.indexOf(id) !== -1 && absent.indexOf(id) === -1) absent.push(id); });
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const v = roundsSheet_().getDataRange().getValues(), h = v[0] || [];
      if (clientId) for (let r = 1; r < v.length; r++) if (String(v[r][h.indexOf('ClientId')]) === clientId) return { success: true, repeated: true };
      appendSafe_(roundsSheet_(), [new Date(), bus, phase, user.FullName || user.Username, boarded.length - absent.length, absent.length, boarded.length, absent.join(','), clientId]);
      writeAudit_(user.Username, 'ROUND_SAVED', bus, phase + ' ' + (boarded.length - absent.length) + '/' + boarded.length);
      return { success: true, bus: bus, phase: phase, checked: boarded.length - absent.length, absent: absent.length, total: boarded.length, matched: absent.length === 0 };
    } finally {
      unlock_(lock);
    }
  });
}

// ================= Calls between the supervisors and the leader + lock-screen notifications =================
// A call is kept in the server's short memory (fast to poll every 15 s) and written to tab «Calls» (the record).
// Lock-screen notifications use the phone's own notification service (Apple / Google) through Web Push, WITHOUT any
// content in the message: the app wakes up, asks our server what it is (with its own secret), and shows it.
const CALL_REASONS_ = { help: '🆘 مساعدة عاجلة' };   // the one quick button; anything else the supervisor writes himself
const CALL_LABELS_ = { help: '🆘 مساعدة عاجلة', med: '🚑 طبي عاجل', lost: '🔍 طالب مفقود', bus: '🚌 مشكلة في الباص' }; // older calls still read well
const CALL_TEXT_COOLDOWN_S_ = 15;              // a written message: at most one every 15 s
const CALLS_IN_PERM_ = 'callsin';               // «يستقبل نداءات المشرفين» (the committee head): given from the app, never «*» alone
const CALL_WINDOW_MS_ = 2 * 3600 * 1000;      // calls older than 2 hours are no longer shown
const CALL_COOLDOWN_S_ = 60;                    // a supervisor calls the leader at most once a minute (like the restaurant)
function callsSheet_() {
  try { return getSheetByName_('Calls'); } catch (e) { /* created below */ }
  const sh = SpreadsheetApp.openById(SHEET_ID).insertSheet('Calls');
  sh.appendRow(['Time', 'Id', 'Kind', 'By', 'To', 'Reason', 'Text', 'Bus']);
  SHEET_MEMO_['Calls'] = sh; return sh;
}
function pushSheet_() {
  try { return getSheetByName_('PushSubs'); } catch (e) { /* created below */ }
  const sh = SpreadsheetApp.openById(SHEET_ID).insertSheet('PushSubs');
  sh.appendRow(['Endpoint', 'Username', 'SkHash', 'Device', 'CreatedAt', 'LastOkAt', 'Active']);
  SHEET_MEMO_['PushSubs'] = sh; return sh;
}
// The recent calls: from the short memory, rebuilt from tab «Calls» if it was dropped.
function callsRecent_() {
  const c = CacheService.getScriptCache();
  try { const v = c.get('calls_v1'); if (v) return JSON.parse(v); } catch (e) { /* rebuild */ }
  const since = Date.now() - CALL_WINDOW_MS_, list = [], byId = {};
  callsSheet_().getDataRange().getValues().slice(1).forEach(function(r) {
    const t = new Date(r[0]).getTime(); if (!(t >= since)) return;
    if (r[2] === 'call') { const o = { id: String(r[1]), at: t, by: String(r[3]), to: String(r[4]), reason: String(r[5] || ''), text: String(r[6] || ''), bus: String(r[7] || ''), seen: {}, rcpt: [] }; byId[o.id] = o; list.push(o); }
    else if (r[2] === 'seen' && byId[String(r[1])]) byId[String(r[1])].seen[String(r[3])] = t;
    else if (r[2] === 'rcpt' && byId[String(r[1])]) byId[String(r[1])].rcpt = String(r[6] || '').split(',').filter(String);
  });
  callsSave_(list);
  return list;
}
function callsSave_(list) { try { CacheService.getScriptCache().put('calls_v1', JSON.stringify(list.filter(function(x) { return x.at > Date.now() - CALL_WINDOW_MS_; }).slice(-60)), 21600); } catch (e) { /* too large: rebuilt next time */ } }
// Who receives a call (active accounts only).
function callRecipients_(to, sender) {
  return readUsersCached_().filter(function(u) {
    if (u.Active !== true || u.Username === sender) return false;
    if (to === 'leader') return hasPerm_(u, 'dashboard');
    if (to === 'head') return getUserPermissions_(u).indexOf(CALLS_IN_PERM_) !== -1;
    const sup = hasPerm_(u, 'checkin') || hasPerm_(u, 'counter');
    if (to === 'all') return sup;
    const m = /^bus:(.+)$/.exec(to); return !!m && sup && hasBus_(u, m[1]);
  }).map(function(u) { return u.Username; });
}
function nameOf_(username) { const u = readUsersCached_().find(function(x) { return x.Username === username; }); return u ? (u.FullName || u.Username) : username; }
function callView_(c, me) {
  const seenBy = Object.keys(c.seen || {});
  return { id: c.id, at: new Date(c.at).toISOString(), from: nameOf_(c.by), fromBus: c.bus, to: c.to, reason: c.reason, reasonText: CALL_LABELS_[c.reason] || '', text: c.text,
    mine: c.by === me, seenByMe: !!(c.seen && c.seen[me]), seenCount: seenBy.length, total: (c.rcpt || []).length, seenNames: seenBy.map(nameOf_).slice(0, 5),
    notSeen: (c.rcpt || []).filter(function(u) { return !(c.seen && c.seen[u]); }).map(nameOf_).slice(0, 8) };
}

function handleCallSend_(data) {
  return withAuth_(data, null, function(user) {
    const leader = hasPerm_(user, 'dashboard'), sup = hasPerm_(user, 'checkin') || hasPerm_(user, 'counter');
    let to = String(data.to || ''), reason = '', text = String(data.text || '').trim().slice(0, 150);
    if (to === 'leader' || to === 'head') { // a supervisor: the urgent-help button, or his own message
      if (!sup) return { success: false, code: 'FORBIDDEN', error: 'غير مصرَّح' };
      reason = String(data.reason || ''); if (reason && !CALL_REASONS_[reason]) return { success: false, code: 'BAD_REASON', error: 'سبب غير معروف' };
      if (!reason && text.length < 2) return { success: false, code: 'NO_TEXT', error: 'اكتب رسالتك' };
    }
    else if (to === 'all' || /^bus:[\w؀-ۿ]{1,6}$/.test(to)) { if (!leader) return { success: false, code: 'FORBIDDEN', error: 'غير مصرَّح' }; if (text.length < 2) return { success: false, code: 'NO_TEXT', error: 'اكتب نص النداء' }; }
    else return { success: false, code: 'BAD_TO', error: 'لمن النداء؟' };
    const fromSup = to === 'leader' || to === 'head', urgent = fromSup && !!reason;
    const c = CacheService.getScriptCache(), cdk = (urgent ? 'callcd_' : 'callcdt_') + user.Username, last = Number(c.get(cdk)) || 0; // the urgent button and the messages wait apart
    const cdS = urgent ? CALL_COOLDOWN_S_ : fromSup ? CALL_TEXT_COOLDOWN_S_ : 10;
    const wait = cdS * 1000 - (Date.now() - last);
    if (wait > 0) return { success: false, code: 'COOLDOWN', wait: Math.ceil(wait / 1000), error: 'نادِ مجددًا بعد ' + Math.ceil(wait / 1000) + ' ثانية' };
    const rcpt = callRecipients_(to, user.Username);
    if (!rcpt.length) return { success: false, code: 'NO_RECIPIENT', error: to === 'head' ? 'لم يُحدَّد رئيس لجنة بعد. اختر القائد.' : 'لا يوجد من يستلم النداء' };
    const call = { id: newId_('CL'), at: Date.now(), by: user.Username, to: to, reason: reason, text: text, bus: workBus_(user, data) || String(user.AssignedBus || ''), seen: {}, rcpt: rcpt };
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const list = callsRecent_(), sh = callsSheet_(); // the list is read BEFORE writing (else a rebuilt list would hold the new call twice)
      appendSafe_(sh, [new Date(call.at), call.id, 'call', user.Username, to, reason, text, call.bus]);
      appendSafe_(sh, [new Date(call.at), call.id, 'rcpt', user.Username, to, '', rcpt.join(','), '']);
      list.push(call); callsSave_(list);
    } finally { unlock_(lock); }
    c.put(cdk, String(Date.now()), 600);
    writeAudit_(user.Username, 'CALL_SENT', to, (CALL_LABELS_[reason] || '') + ' ' + text);
    const pushed = pushToUsers_(rcpt);
    return { success: true, call: callView_(call, user.Username), pushed: pushed, cooldown: cdS, urgent: urgent };
  });
}
function handleCallAck_(data) {
  return withAuth_(data, null, function(user) {
    const id = String(data.id || ''); let found = null;
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const list = callsRecent_(); found = list.find(function(x) { return x.id === id; });
      if (!found || (found.rcpt || []).indexOf(user.Username) === -1) return { success: false, code: 'NOT_FOUND', error: 'النداء غير موجود' };
      if (!found.seen[user.Username]) { found.seen[user.Username] = Date.now(); appendSafe_(callsSheet_(), [new Date(), id, 'seen', user.Username, found.to, '', '', '']); callsSave_(list); }
    } finally { unlock_(lock); }
    return { success: true, call: callView_(found, user.Username) };
  });
}
// Polled every ~15 s by the open screens (short memory only: no Sheets read when nothing changed).
function handleCallsCheck_(data) {
  return withAuth_(data, null, function(user) {
    const now = Date.now(), list = callsRecent_().filter(function(x) { return x.at > now - CALL_WINDOW_MS_; });
    const forMe = list.filter(function(x) { return (x.rcpt || []).indexOf(user.Username) !== -1 && !x.seen[user.Username] && now - x.at < 3600000 && !((x.to === 'leader' || x.to === 'head') && Object.keys(x.seen).length); }); // to the leaders / heads: one «seen» is enough
    const mine = list.filter(function(x) { return x.by === user.Username; }).slice(-5).reverse();
    const out = { success: true, incoming: forMe.map(function(x) { return callView_(x, user.Username); }), mine: mine.map(function(x) { return callView_(x, user.Username); }), reasons: CALL_REASONS_,
      hasHead: readUsersCached_().some(function(u) { return u.Active === true && u.Username !== user.Username && getUserPermissions_(u).indexOf(CALLS_IN_PERM_) !== -1; }) };
    if (hasPerm_(user, 'dashboard') || getUserPermissions_(user).indexOf(CALLS_IN_PERM_) !== -1) { // the leader also gets the caller's phone, to call him back
      out.recent = list.slice(-10).reverse().map(function(x) { return callView_(x, user.Username); });
      out.incoming.forEach(function(v) { const c = list.find(function(x) { return x.id === v.id; }), u = c && readUsersCached_().find(function(x) { return x.Username === c.by; }); v.fromPhone = u ? String(u.Phone || '') : ''; });
    }
    const cd = Number(CacheService.getScriptCache().get('callcd_' + user.Username)) || 0; out.cooldown = Math.max(0, Math.ceil((CALL_COOLDOWN_S_ * 1000 - (now - cd)) / 1000));
    const cdt = Number(CacheService.getScriptCache().get('callcdt_' + user.Username)) || 0; out.cooldownText = Math.max(0, Math.ceil((CALL_TEXT_COOLDOWN_S_ * 1000 - (now - cdt)) / 1000));
    return out;
  });
}

// ---- Lock-screen alerts for a committee (gate: a student may leave; secretariat: the doctor asks to let one leave) ----
// Queued during the action and sent AFTER it (outside the write lock). Only accounts that HAVE that screen get it (not every admin).
let AFTER_NOTIFY_ = [];
function notifyPermLater_(perm, title, body, url) { AFTER_NOTIFY_.push({ perm: perm, title: String(title).slice(0, 80), body: String(body || '').slice(0, 160), url: url }); }
function flushNotify_() {
  const jobs = AFTER_NOTIFY_; AFTER_NOTIFY_ = [];
  const c = CacheService.getScriptCache();
  jobs.forEach(function(j) {
    const to = readUsersCached_().filter(function(u) { return u.Active === true && getUserPermissions_(u).indexOf(j.perm) !== -1; }).map(function(u) { return u.Username; });
    if (!to.length) return;
    const ev = JSON.stringify({ at: Date.now(), title: j.title, body: j.body, url: j.url, tag: 'ev' + Date.now() }), put = {};
    to.forEach(function(u) { put['evt_' + u] = ev; });
    try { c.putAll(put, 3600); } catch (e) { /* ignore */ }
    pushToUsers_(to);
  });
}

// ---- Web Push (no content in the message) ----
// The server's notification key (VAPID, P-256) is made once and kept in the script properties, never in the sheet or the code.
function vapidKey_() {
  const pr = PropertiesService.getScriptProperties();
  let d = pr.getProperty('VAPID_D'), x = pr.getProperty('VAPID_X'), y = pr.getProperty('VAPID_Y');
  if (!d || !x || !y) { const k = p256NewKey_(); d = k.d; x = bytesToB64u_(k.x); y = bytesToB64u_(k.y); pr.setProperty('VAPID_D', d); pr.setProperty('VAPID_X', x); pr.setProperty('VAPID_Y', y); }
  return { d: d, pub: bytesToB64u_([4].concat(b64uToBytes_(x), b64uToBytes_(y))) };
}
function vapidJwt_(endpoint, key) {
  const aud = String(endpoint).match(/^https:\/\/[^\/]+/)[0];
  const enc = function(o) { return bytesToB64u_(utf8Bytes_(JSON.stringify(o))); };
  const input = enc({ typ: 'JWT', alg: 'ES256' }) + '.' + enc({ aud: aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: String(getSetting_('PushContact') || 'https://github.com') });
  return input + '.' + bytesToB64u_(p256SignRaw_(BigInt('0x' + key.d), sha256Bytes_(utf8Bytes_(input))));
}
const PUSH_HOSTS_ = /^https:\/\/([a-z0-9\-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//i;
function pushToUsers_(usernames) {
  if (!usernames.length) return 0;
  let t; try { t = readSheetAsObjects_('PushSubs'); } catch (e) { return 0; }
  const subs = t.rows.filter(function(r) { return r.Active === true && usernames.indexOf(r.Username) !== -1 && PUSH_HOSTS_.test(String(r.Endpoint)); });
  if (!subs.length) return 0;
  let key; try { key = vapidKey_(); } catch (e) { return 0; }
  const reqs = subs.map(function(r) { return { url: String(r.Endpoint), method: 'post', payload: '', muteHttpExceptions: true, headers: { TTL: '3600', Urgency: 'high', Authorization: 'vapid t=' + vapidJwt_(r.Endpoint, key) + ', k=' + key.pub } }; });
  let res = []; try { res = UrlFetchApp.fetchAll(reqs); } catch (e) { return 0; }
  let ok = 0; const ia = t.headers.indexOf('Active'), il = t.headers.indexOf('LastOkAt');
  res.forEach(function(r, i) { const code = r.getResponseCode();
    if (code >= 200 && code < 300) { ok++; if (il !== -1) t.sheet.getRange(subs[i]._rowNumber, il + 1, 1, 1).setValues([[new Date()]]); }
    else if ((code === 404 || code === 410) && ia !== -1) t.sheet.getRange(subs[i]._rowNumber, ia + 1, 1, 1).setValues([[false]]); }); // the phone removed it
  return ok;
}
function handlePushKey_(data) { return withAuth_(data, null, function() { try { return { success: true, key: vapidKey_().pub }; } catch (e) { return { success: false, code: 'UNSUPPORTED', error: 'التنبيهات غير متاحة' }; } }); }
// The phone registers its notification address; it gets a secret (sk) its background worker uses to ask what a notification is.
function handlePushSubscribe_(data) {
  return withAuth_(data, null, function(user) {
    const ep = String(data.endpoint || '').slice(0, 800);
    if (!PUSH_HOSTS_.test(ep)) return { success: false, code: 'BAD_ENDPOINT', error: 'عنوان تنبيهات غير معروف' };
    const sk = bytesToB64u_(randomBytes_(24)), skh = bytesToHex_(sha256Bytes_(utf8Bytes_(sk)));
    const sh = pushSheet_(), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const t = readSheetAsObjects_('PushSubs'), row = t.rows.find(function(r) { return String(r.Endpoint) === ep; });
      if (row) sh.getRange(row._rowNumber, 2, 1, 6).setValues([[user.Username, skh, String(data.device || '').slice(0, 60), new Date(), '', true]]);
      else appendSafe_(sh, [ep, user.Username, skh, String(data.device || '').slice(0, 60), new Date(), '', true]);
    } finally { unlock_(lock); }
    writeAudit_(user.Username, 'PUSH_ON', user.Username, String(data.device || '').slice(0, 60));
    return { success: true, sk: sk };
  });
}
// Asked by the phone's background worker when a notification arrives (no session there): its secret proves the phone.
function handlePushPeek_(data) {
  const ep = String(data.endpoint || ''), skh = bytesToHex_(sha256Bytes_(utf8Bytes_(String(data.sk || ''))));
  let t; try { t = readSheetAsObjects_('PushSubs'); } catch (e) { return { success: false }; }
  const row = t.rows.find(function(r) { return String(r.Endpoint) === ep && String(r.SkHash) === skh && r.Active === true; });
  if (!row) return { success: false, code: 'UNKNOWN' };
  const u = readUsersCached_().find(function(x) { return x.Username === row.Username; });
  if (!u || u.Active !== true) return { success: false, code: 'UNKNOWN' };
  const now = Date.now(), list = callsRecent_().filter(function(x) { return (x.rcpt || []).indexOf(u.Username) !== -1 && !x.seen[u.Username] && now - x.at < 3600000; });
  const c = list[list.length - 1];
  let ev = null; try { ev = JSON.parse(CacheService.getScriptCache().get('evt_' + u.Username) || 'null'); } catch (e) { ev = null; }
  if (ev && now - ev.at < 3600000 && (!c || ev.at >= c.at)) return { success: true, title: ev.title, body: ev.body, url: ev.url, tag: ev.tag };
  const url = hasPerm_(u, 'dashboard') ? 'leader.html' : (hasPerm_(u, 'checkin') || hasPerm_(u, 'counter')) ? 'supervisor.html' : 'hub.html'; // the committee head gets it on the home screen
  if (!c) return { success: true, title: 'مخيم ١٣', body: 'لديك تنبيه جديد', url: url };
  const fromSup = c.to === 'leader' || c.to === 'head', lab = CALL_LABELS_[c.reason] || '';
  return { success: true, title: fromSup ? '🔔 نداء: ' + nameOf_(c.by) + (c.bus ? ' (باص ' + c.bus + ')' : '') : '📣 نداء من القائد', body: fromSup ? [lab, c.text].filter(String).join(' — ') : c.text, url: url, tag: c.id };
}


// ================= Closing the camp by itself =================
// On CampCloseAt (default 4 January 2027, Muscat) the nightly run (SETUP_nightlyBackup) disables every account except the
// administrators (their open sessions end at once) and empties the students' photos. Once only. Admins can re-enable anyone.
function campCloseAt_() { const v = String(getSetting_('CampCloseAt') || '2027-01-04'); const t = new Date(v + 'T00:00:00+04:00').getTime(); return isNaN(t) ? 0 : t; }
function autoCloseCamp_(force) {
  if (getSetting_('CampClosedAt')) return { skipped: 'already' };
  const at = campCloseAt_(); if (!force && (!at || Date.now() < at)) return { skipped: 'not yet' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  let n = 0;
  try {
    const t = readSheetAsObjects_(USERS_SHEET), ia = t.headers.indexOf('Active'), ie = t.headers.indexOf('TokenEpoch');
    t.rows.forEach(function(u) {
      if (u.Role === 'admin' || u.Active !== true) return;
      t.sheet.getRange(u._rowNumber, ia + 1, 1, 1).setValues([[false]]);
      if (ie !== -1) t.sheet.getRange(u._rowNumber, ie + 1, 1, 1).setValues([[(Number(u.TokenEpoch) || 0) + 1]]);
      n++;
    });
    try { const ph = photosSheet_(); if (ph.getLastRow() >= 2) ph.getRange(2, 1, ph.getLastRow() - 1, Math.max(1, ph.getLastColumn())).clearContent(); } catch (e) { /* no photos tab */ }
    setSetting_('PhotosEpoch', String(Date.now())); // every phone drops its copies of the photos
    setSetting_('CampClosedAt', new Date().toISOString());
  } finally { unlock_(lock); }
  clearUsersCache_();
  try { CacheService.getScriptCache().remove('photo_ids'); } catch (e) { /* ignore */ }
  writeAudit_('system', 'CAMP_CLOSED', '', n + ' accounts disabled, photos deleted');
  return { closed: true, disabled: n };
}

// ================= Camp readiness (before the day) =================
// One look for whoever has «readiness»: buses without a supervisor, who never signed in, who has notifications / face
// sign-in on, the students' sheet check, the nightly backup, the reset PIN and the closing date.
function handleReadiness_(data) {
  return withAuth_(data, requirePerm_('readiness'), function() { return readOnce_(function() {
    const users = readUsersCached_().filter(function(u) { return u.Active === true && u.Role !== 'admin'; });
    const isSup = function(u) { return hasPerm_(u, 'checkin') || hasPerm_(u, 'counter'); };
    const activeSet = function(tab, col) { const set = {}; try { readSheetAsObjects_(tab).rows.forEach(function(r) { if (r.Active === true) set[String(r[col])] = true; }); } catch (e) { /* tab missing */ } return set; };
    const push = activeSet('PushSubs', 'Username'), pk = activeSet(PASSKEY_SHEET, 'Username');
    let sheet = null; try { sheet = checkStudentSheet_(); } catch (e) { sheet = { ok: false, problems: ['تعذّر فحص سجل الطلاب'] }; } // first: it reads the sheet afresh, the lines below reuse that reading
    const buses = {}; try { readStudents_().students.forEach(function(s) { if (s.bus) buses[s.bus] = true; }); } catch (e) { /* no sheet */ }
    const supByBus = {}; users.forEach(function(u) { if (isSup(u)) userBuses_(u).forEach(function(b) { (supByBus[b] = supByBus[b] || []).push(u.FullName || u.Username); }); });
    const person = function(u) { return { name: u.FullName || u.Username, username: u.Username, bus: String(u.AssignedBus || ''), phone: String(u.Phone || '') }; };
    const neverIn = users.filter(function(u) { return !u.LastLogin; }).map(person);
    const noPush = users.filter(function(u) { return u.LastLogin && !push[u.Username]; }).map(person);
    let backupOn = false; try { backupOn = ScriptApp.getProjectTriggers().some(function(t) { return t.getHandlerFunction() === 'nightlyBackup'; }); } catch (e) { /* no rights */ }
    let lastBackup = null; try { const b = getSetting_('LastBackup'); if (b) lastBackup = JSON.parse(b); } catch (e) { /* ignore */ }
    return { success: true,
      buses: Object.keys(buses).sort(function(a, b) { return Number(a) - Number(b) || String(a).localeCompare(String(b)); }).map(function(b) { return { bus: b, supervisors: supByBus[b] || [] }; }),
      staff: { total: users.length, signedIn: users.length - neverIn.length, push: users.filter(function(u) { return push[u.Username]; }).length, face: users.filter(function(u) { return pk[u.Username]; }).length },
      neverIn: neverIn, noPush: noPush,
      sheet: { ok: !!(sheet && sheet.ok), problems: (sheet && sheet.problems || []).slice(0, 10), notes: (sheet && sheet.notes || []).length },
      backup: { on: backupOn, last: lastBackup }, resetPin: !!resetPinState_(),
      close: { at: new Date(campCloseAt_()).toISOString(), done: String(getSetting_('CampClosedAt') || ''), auto: backupOn } };
  }); });
}


// ================= Staff activity (who is online, what they did last, how many operations today) =================
// For the administration (permission «activity»). NO student names, NO medical or custody details: only the person, the kind
// of operation and the time. «Last seen» comes from LastActivityAt, which is stamped at most every 5 minutes, so «online»
// means «seen in the last 10 minutes».
const ACT_LABELS_ = { board: 'سجّل صعود طالب', exit: 'سجّل خروج طالب', undo: 'تراجع عن تسجيل', counter: 'نقطة الاستلام', counter_undo: 'تراجع في الاستلام', temp_exit: 'خروج مؤقت من الباص', temp_return: 'عودة من خروج مؤقت', busmove: 'غيّر باص طالب' };
const ACT_AUDIT_LABELS_ = { LOGIN_SUCCESS: 'سجّل الدخول', LOGIN_PASSKEY: 'دخل بالوجه', CALL_SENT: 'أرسل نداءً', PUSH_ON: 'فعّل التنبيهات', PASSKEY_ADDED: 'فعّل الدخول بالوجه', ROUND_SAVED: 'سجّل جولة تحقق', CREATE_USER: 'أنشأ حسابًا', USER_PROFILE_UPDATED: 'عدّل حسابًا', STUDENT_WITHDREW: 'سجّل انسحاب طالب', STUDENT_BACK: 'أعاد طالبًا منسحبًا' };
function handleStaffActivity_(data) {
  return withAuth_(data, requirePerm_('activity'), function() {
    const cache = CacheService.getScriptCache();
    try { const hit = cache.get('staff_act'); if (hit) return JSON.parse(hit); } catch (e) { /* recompute */ }
    const now = Date.now(), dayStart = Math.floor((now + MUSCAT_MS_) / 86400000) * 86400000 - MUSCAT_MS_;
    const last = {}, count = {};
    const note = function(u, at, label) { if (!u) return; if (!last[u] || at > last[u].at) last[u] = { at: at, label: label }; };
    try {
      const v = scansSheet_().getDataRange().getValues(), h = v[0], iT = h.indexOf('Time'), iA = h.indexOf('Action'), iU = h.indexOf('Supervisor');
      for (let r = 1; r < v.length; r++) {
        const t = v[r][iT] instanceof Date ? v[r][iT].getTime() : new Date(v[r][iT]).getTime(); if (!(t > 0)) continue;
        const u = String(v[r][iU] || ''); if (t >= dayStart) count[u] = (count[u] || 0) + 1;
        note(u, t, ACT_LABELS_[String(v[r][iA])] || 'سجّل حركة');
      }
    } catch (e) { /* no Scans tab */ }
    try {
      const sh = getSheetByName_(AUDIT_SHEET), end = sh.getLastRow(), from = Math.max(2, end - 1499), v = end >= 2 ? sh.getRange(from, 1, end - from + 1, 3).getValues() : []; // only the end of a log that keeps growing
      for (let r = 0; r < v.length; r++) { const t = v[r][0] instanceof Date ? v[r][0].getTime() : new Date(v[r][0]).getTime(); if (!(t > 0)) continue;
        const lab = ACT_AUDIT_LABELS_[String(v[r][2])]; if (lab) note(String(v[r][1] || ''), t, lab); }
    } catch (e) { /* no audit tab */ }
    const devs = allDeviceInfo_();
    const users = readUsersCached_().filter(function(u) { return u.Active === true && u.Role !== 'admin'; }).map(function(u) {
      const seen = u.LastActivityAt ? new Date(u.LastActivityAt).getTime() : 0, lg = u.LastLogin ? new Date(u.LastLogin).getTime() : 0, lastSeen = Math.max(seen || 0, lg || 0);
      const l = last[u.Username];
      return { username: u.Username, name: u.FullName || u.Username, role: u.Role, bus: String(u.AssignedBus || ''), phone: String(u.Phone || ''),
        seenAt: lastSeen ? new Date(lastSeen).toISOString() : '', ageMin: lastSeen ? Math.max(0, Math.round((now - lastSeen) / 60000)) : null,
        status: !lg ? 'never' : (lastSeen && now - lastSeen <= 10 * 60000) ? 'online' : (lastSeen && now - lastSeen <= 2 * 3600000) ? 'recent' : 'idle',
        today: count[u.Username] || 0, lastAction: l ? l.label : '', lastActionAt: l ? new Date(l.at).toISOString() : '', device: devs(u.Username).label };
    });
    const order = { online: 0, recent: 1, idle: 2, never: 3 };
    users.sort(function(a, b) { return order[a.status] - order[b.status] || (a.ageMin || 0) - (b.ageMin || 0); });
    const out = { success: true, now: new Date(now).toISOString(), users: users, counts: { online: users.filter(function(u) { return u.status === 'online'; }).length, total: users.length, never: users.filter(function(u) { return u.status === 'never'; }).length } };
    try { cache.put('staff_act', JSON.stringify(out), 20); } catch (e) { /* too large: skip */ }
    return out;
  });
}
