// ============================================================
// MUKHAYYAM — Auth Layer (PRODUCTION) — Phase 1
// ============================================================

const USERS_SHEET = 'Users';
const SETTINGS_SHEET = 'Settings';
const AUDIT_SHEET = 'AuditLog';

// Sessions: one login per camp day (12 h). Accounts that open sensitive data (users, medical, custody/exits) are signed out
// after 30 min without use; everyone else after 2 h, so volunteers are not logged out in the middle of a shift.
const TOKEN_ABSOLUTE_TTL_MS = 12 * 60 * 60 * 1000;
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;          // sensitive accounts
const IDLE_TIMEOUT_OPERATIONAL_MS = 2 * 60 * 60 * 1000;
const SENSITIVE_PERMS_ = ['manage', 'support', 'medical', 'custody'];
function idleLimitFor_(user) {
  const sensitive = SENSITIVE_PERMS_.some(function(k) { return hasPerm_(user, k); }) || getUserPermissions_(user).indexOf('*') !== -1;
  return sensitive ? IDLE_TIMEOUT_MS : IDLE_TIMEOUT_OPERATIONAL_MS;
}
const ACTIVITY_WRITE_DEBOUNCE_MS = 5 * 60 * 1000;
const PBKDF2_ITERATIONS = 1000; // used for NEW passwords only — see hashPassword_/verifyPassword_
const LEGACY_PBKDF2_ITERATIONS = 20000; // iteration count used before this field was stored per-password
const HASH_OUTPUT_BYTES = 32;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;

// ---------------- Permissions model (Week 1) ----------------
// A user's effective permissions = the comma-separated keys in Users.Permissions.
// If that cell is empty, we fall back to the defaults of the legacy Role.
// Role "admin" always has everything ('*') so the owner can never be locked out.
const ROLE_DEFAULTS_ = {
  supervisor: ['checkin'],
  camp_leader: ['dashboard'],
  finance: ['finance', 'approve', 'budget'],
  shirts_coordinator: ['shirts']
};

function splitCsv_(value) {
  return String(value === null || value === undefined ? '' : value)
    .split(',').map(function(s) { return s.trim(); }).filter(function(s) { return s; });
}

function getUserPermissions_(user) {
  if (user.Role === 'admin') return ['*'];
  const explicit = splitCsv_(user.Permissions);
  if (explicit.length > 0) return explicit;
  return (ROLE_DEFAULTS_[user.Role] || []).slice();
}

function hasPerm_(user, key) {
  const perms = getUserPermissions_(user);
  return perms.indexOf('*') !== -1 || perms.indexOf(key) !== -1;
}

function requirePerm_(key) {
  return function(user) { return hasPerm_(user, key); };
}

function requireAnyPerm_(keys) {
  return function(user) { return keys.some(function(k) { return hasPerm_(user, k); }); };
}

// Speed: opening the spreadsheet costs ~0.3 s and a request touches 5-10 tabs, so open it ONCE per request and reuse the tab handles.
let SS_MEMO_ = null;
const SHEET_MEMO_ = {};
// Speed: what ONE request has already read from the cache (settings, students) is not asked for again (each cache call costs time;
// the leader screen made 43). Lives only while that request runs: doPost starts it and drops it.
let REQ_ = null;
// For screens that only READ and look at the same tab several times (leader, readiness): each tab is read once.
// Never used around a save. Any other use of the tab (a range, a new row) forgets the copy.
let READ_ONCE_ = null;
function readOnce_(fn) { READ_ONCE_ = {}; try { return fn(); } finally { READ_ONCE_ = null; } }
function getSheetByName_(name) {
  if (!READ_ONCE_) return realSheet_(name);
  if (READ_ONCE_[name]) return READ_ONCE_[name];
  const real = realSheet_(name); let vals = null; const w = {
    getDataRange: function() { return { getValues: function() { if (!vals) vals = real.getDataRange().getValues(); return vals.map(function(r) { return r.slice(); }); } }; }
  };
  ['getRange', 'appendRow', 'getLastRow', 'getLastColumn', 'getMaxRows', 'insertRowsAfter', 'deleteRow', 'deleteRows'].forEach(function(m) { w[m] = function() { vals = null; return real[m].apply(real, arguments); }; });
  READ_ONCE_[name] = w;
  return w;
}
function realSheet_(name) {
  if (SHEET_MEMO_[name]) return SHEET_MEMO_[name];
  if (!SS_MEMO_) SS_MEMO_ = SpreadsheetApp.openById(SHEET_ID);
  const sheet = SS_MEMO_.getSheetByName(name);
  if (!sheet) throw new Error('Sheet not found: ' + name);
  SHEET_MEMO_[name] = sheet;
  return sheet;
}

function readSheetAsObjects_(sheetName) {
  const sheet = getSheetByName_(sheetName);
  const data = sheet.getDataRange().getValues();
  if (data.length === 0) return { headers: [], rows: [], sheet: sheet };
  const headers = data[0];
  const rows = [];
  for (let i = 1; i < data.length; i++) {
    const obj = {};
    for (let c = 0; c < headers.length; c++) obj[headers[c]] = data[i][c];
    obj._rowNumber = i + 1;
    rows.push(obj);
  }
  return { headers: headers, rows: rows, sheet: sheet };
}

// Users table cached for 60 s (every request needs it for authorization). Every write we make to Users clears the cache,
// so changes made from the app apply at once; a manual edit in the sheet applies within a minute.
function readUsersCached_() {
  const cache = CacheService.getScriptCache();
  try { const hit = cache.get('users_v1'); if (hit) return JSON.parse(hit); } catch (e) { /* fall through */ }
  const startedAt = Date.now();
  const rows = readSheetAsObjects_(USERS_SHEET).rows;
  try {
    // If the Users tab was written while we were reading (password reset, disable, ...), our copy may be stale and must
    // not stay cached (a revoked session could keep working for a minute). Cache it, THEN check: clearUsersCache_ stamps
    // the time before removing, so whichever order the two run in, a stale copy is always removed.
    cache.put('users_v1', JSON.stringify(rows), 60);
    if ((Number(cache.get('users_cleared_at')) || 0) >= startedAt) cache.remove('users_v1');
  } catch (e) { /* too large: skip */ }
  return rows;
}
function clearUsersCache_() {
  try { const cache = CacheService.getScriptCache(); cache.put('users_cleared_at', String(Date.now()), 600); cache.remove('users_v1'); } catch (e) { /* ignore */ }
}

function colIndexByName_(headers, name) {
  const idx = headers.indexOf(name);
  if (idx === -1) throw new Error('Column not found: ' + name);
  return idx + 1;
}

// Formula-injection guard: text typed by users must never become a Sheets formula.
// A leading apostrophe makes Sheets store the value as plain text (it is not part of the value read back).
function cellSafe_(v) { return (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) ? "'" + v : v; }
// Every lock is released through here. Google may hold a write back until the request ends; released before that, the next phone reads the
// sheet WITHOUT it and can record the same student twice. So: push the writes to the sheet first, then let the next one in.
function unlock_(lock) { try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); } }
function appendSafe_(sheet, row) { sheet.appendRow(row.map(cellSafe_)); }
// Several rows in one write (call it under the lock). The grid grows first when it is full.
function appendRows_(sheet, rows) {
  const last = sheet.getLastRow(), room = sheet.getMaxRows() - last;
  if (room < rows.length) sheet.insertRowsAfter(sheet.getMaxRows(), rows.length - room);
  sheet.getRange(last + 1, 1, rows.length, rows[0].length).setValues(rows.map(function(r) { return r.map(cellSafe_); }));
}

function setCellByColumnName_(sheet, headers, rowNumber, columnName, value) {
  if (headers.indexOf('PasswordHash') !== -1) clearUsersCache_(); // a write to the Users tab
  sheet.getRange(rowNumber, colIndexByName_(headers, columnName)).setValue(cellSafe_(value));
}

// Settings rarely change: cache them for 2 minutes (setSetting_ clears the cache).
function getSetting_(key) {
  let all = REQ_ && REQ_.settings ? REQ_.settings : null;
  const cache = all ? null : CacheService.getScriptCache();
  if (!all) try { const hit = cache.get('settings_v1'); if (hit) all = JSON.parse(hit); } catch (e) { all = null; }
  if (!all) {
    all = {};
    readSheetAsObjects_(SETTINGS_SHEET).rows.forEach(function(r) { if (r.Key) all[r.Key] = r.Value === undefined ? '' : r.Value; });
    try { cache.put('settings_v1', JSON.stringify(all), 120); } catch (e) { /* ignore */ }
  }
  if (REQ_) REQ_.settings = all;
  return Object.prototype.hasOwnProperty.call(all, key) ? all[key] : null;
}

function setSetting_(key, value) {
  if (REQ_) REQ_.settings = null;
  try { CacheService.getScriptCache().remove('settings_v1'); } catch (e) { /* ignore */ }
  const { rows, headers, sheet } = readSheetAsObjects_(SETTINGS_SHEET);
  const existing = rows.find(r => r.Key === key);
  if (existing) {
    setCellByColumnName_(sheet, headers, existing._rowNumber, 'Value', value);
  } else {
    appendSafe_(sheet, [key, value]);
  }
}

function bytesToHex_(bytes) {
  return bytes.map(b => (('0' + ((b & 0xff).toString(16))).slice(-2))).join('');
}

// Cryptographically random bytes (Math.random is predictable): SHA-256 of two random UUIDs, repeated as needed.
function randomBytes_(n) {
  let out = [];
  while (out.length < n) out = out.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Utilities.getUuid()).map(function(b) { return b & 0xff; }));
  return out.slice(0, n);
}

function base64urlEncode_(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, '');
}

function base64urlEncodeString_(str) {
  return base64urlEncode_(Utilities.newBlob(str).getBytes());
}

function base64urlDecodeToString_(b64) {
  return Utilities.newBlob(Utilities.base64DecodeWebSafe(b64)).getDataAsString();
}

function constantTimeEquals_(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function pbkdf2_(password, saltBytes, iterations, outputBytes) {
  const passwordBytes = Utilities.newBlob(password).getBytes().map(b => b & 0xff);
  const hLen = 32;
  const blocksNeeded = Math.ceil(outputBytes / hLen);
  let derived = [];

  for (let blockIndex = 1; blockIndex <= blocksNeeded; blockIndex++) {
    const intBlock = [
      (blockIndex >> 24) & 0xff,
      (blockIndex >> 16) & 0xff,
      (blockIndex >> 8) & 0xff,
      blockIndex & 0xff
    ];
    let u = Utilities.computeHmacSha256Signature(saltBytes.concat(intBlock), passwordBytes)
      .map(b => b & 0xff);
    let t = u.slice();
    for (let iter = 1; iter < iterations; iter++) {
      u = Utilities.computeHmacSha256Signature(u, passwordBytes).map(b => b & 0xff);
      for (let k = 0; k < t.length; k++) t[k] = t[k] ^ u[k];
    }
    derived = derived.concat(t);
  }
  return derived.slice(0, outputBytes);
}

// "Pepper": a secret kept in Script Properties (never in the sheet, never in the code). Every new password is first mixed with it,
// so a copy of the Users tab alone is useless for guessing passwords. Created once per Apps Script project.
// WARNING: deleting the script property PW_PEPPER makes every password stop working (recover with ADMIN_resetPassword).
function getPepper_() {
  const props = PropertiesService.getScriptProperties();
  let pepper = props.getProperty('PW_PEPPER');
  if (!pepper) {
    pepper = Utilities.base64Encode(randomBytes_(32));
    props.setProperty('PW_PEPPER', pepper);
  }
  return pepper;
}
function pepperPassword_(password) {
  return Utilities.base64Encode(Utilities.computeHmacSha256Signature(String(password), getPepper_()));
}

// Stored formats: 'p$<iterations>$<hex>' (current, peppered) · '<iterations>$<hex>' (older) · '<hex>' (oldest, 20000 iterations).
// Older formats still sign in and are upgraded to the current one on the next good login.
const CURRENT_HASH_PREFIX_ = 'p$';
function hashPassword_(password) {
  const salt = randomBytes_(16);
  const hash = pbkdf2_(pepperPassword_(password), salt, PBKDF2_ITERATIONS, HASH_OUTPUT_BYTES);
  return {
    saltB64: Utilities.base64Encode(salt),
    hashHex: CURRENT_HASH_PREFIX_ + PBKDF2_ITERATIONS + '$' + bytesToHex_(hash)
  };
}
function hashIsCurrent_(storedHashField) { return String(storedHashField || '').indexOf(CURRENT_HASH_PREFIX_) === 0; }

function verifyPassword_(password, saltB64, storedHashField) {
  let iterations, expectedHashHex, input = password;
  const field = String(storedHashField || '');
  const parts = field.split('$');
  if (parts.length === 1) {
    iterations = LEGACY_PBKDF2_ITERATIONS;
    expectedHashHex = field;
  } else if (parts.length === 3 && parts[0] === 'p') {
    iterations = Number(parts[1]);
    expectedHashHex = parts[2];
    input = pepperPassword_(password);
  } else {
    iterations = Number(parts[0]);
    expectedHashHex = parts[1];
  }
  if (!(iterations > 0) || !expectedHashHex || !saltB64) return false;
  const salt = Utilities.base64Decode(saltB64).map(b => b & 0xff);
  const computed = bytesToHex_(pbkdf2_(input, salt, iterations, HASH_OUTPUT_BYTES));
  return constantTimeEquals_(computed, expectedHashHex);
}

function getTokenSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('TOKEN_SECRET');
  if (!secret) {
    const seed = Utilities.getUuid() + Utilities.getUuid() + new Date().getTime() + Math.random();
    secret = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed));
    props.setProperty('TOKEN_SECRET', secret);
  }
  return secret;
}

function signToken_(payloadObj) {
  const header = { alg: 'HS256', typ: 'MUKHAYYAM-AUTH' };
  const headerB64 = base64urlEncodeString_(JSON.stringify(header));
  const payloadB64 = base64urlEncodeString_(JSON.stringify(payloadObj));
  const signingInput = headerB64 + '.' + payloadB64;
  const sigBytes = Utilities.computeHmacSha256Signature(signingInput, getTokenSecret_());
  const sigB64 = base64urlEncode_(sigBytes);
  return signingInput + '.' + sigB64;
}

function verifyTokenSignatureAndDecode_(token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return { ok: false, reason: 'MALFORMED' };
  const signingInput = parts[0] + '.' + parts[1];
  const expectedSigBytes = Utilities.computeHmacSha256Signature(signingInput, getTokenSecret_());
  const expectedSigB64 = base64urlEncode_(expectedSigBytes);
  if (!constantTimeEquals_(expectedSigB64, parts[2])) return { ok: false, reason: 'BAD_SIGNATURE' };

  let payload;
  try {
    payload = JSON.parse(base64urlDecodeToString_(parts[1]));
  } catch (e) {
    return { ok: false, reason: 'BAD_PAYLOAD' };
  }
  return { ok: true, payload: payload };
}

function usersSheetHasAnyUser_() {
  const { rows } = readSheetAsObjects_(USERS_SHEET);
  return rows.length > 0;
}

function getBootstrapSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('BOOTSTRAP_SECRET');
  if (!secret) {
    const seed = Utilities.getUuid() + new Date().getTime() + Math.random();
    secret = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed));
    props.setProperty('BOOTSTRAP_SECRET', secret);
    props.setProperty('BOOTSTRAP_USED', 'false');
  }
  return secret;
}

function ADMIN_printBootstrapSecret() {
  Logger.log('Bootstrap secret: ' + getBootstrapSecret_());
}

function writeAudit_(actor, action, target, details) {
  const sheet = getSheetByName_(AUDIT_SHEET);
  appendSafe_(sheet, [new Date(), actor, action, target || '', details || '']);
}

// Usernames are NOT case-sensitive ("Admin_test" = "admin_test"): phones capitalise the first letter automatically.
function sameUsername_(a, b) { return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase(); }
function findUserRow_(username) {
  const { rows } = readSheetAsObjects_(USERS_SHEET);
  return rows.find(r => sameUsername_(r.Username, username));
}

// Writes FailedAttempts, LockedUntil, TokenEpoch, LastActivityAt, CreatedAt, LastLogin (H:M) in ONE call (every Sheets call costs ~1 s).
// TokenEpoch is written back with the value of the FRESH row that login read under the lock; every other writer of TokenEpoch
// (revoke, password reset) also holds that lock, so it cannot be undone. If the columns are not next to each other, two calls as before.
function writeLoginSuccessRow_(sheet, headers, user, now) {
  const n = ['FailedAttempts', 'LockedUntil', 'TokenEpoch', 'LastActivityAt', 'CreatedAt', 'LastLogin'].map(function(k) { return colIndexByName_(headers, k); });
  const together = n.every(function(c, i) { return i === 0 || c === n[i - 1] + 1; });
  if (together) { sheet.getRange(user._rowNumber, n[0], 1, 6).setValues([[0, '', user.TokenEpoch === undefined ? '' : user.TokenEpoch, now, user.CreatedAt, now]]); return; }
  sheet.getRange(user._rowNumber, n[0], 1, 2).setValues([[0, '']]);
  sheet.getRange(user._rowNumber, n[3], 1, 3).setValues([[now, user.CreatedAt, now]]);
}

// ---- One account = one device at a time. A second device is refused while the first one is in use (activity within SESSION_BUSY_MS).
// The device id is a random value kept by the browser; the binding lives in Script Properties (no new sheet column). Admins (manage) are exempt.
const SESSION_BUSY_MS = 10 * 60 * 1000; // activity is written at most every 5 min, so 10 min = "still in use"
const SESSION_BUSY_MSG_ = 'هذا الحساب داخل من جهاز آخر حاليا. لا يمكن استخدام الحساب نفسه على جهازين. اطلب من المسؤول إنهاء الجلسة الأخرى أو انتظر بضع دقائق.';
function devKey_(username) { return 'DEV_' + String(username || '').toLowerCase(); }
function cleanDeviceId_(d) { return String(d || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64); }
// What kind of device each person signed in from last (a short label), kept with the device binding; shown to the administrator only.
function cleanDeviceInfo_(d) { return String(d || '').replace(/[^A-Za-z0-9 \u00B7\u0600-\u06FF\-]/g, '').slice(0, 40).trim(); }
function noteDeviceInfo_(username, info) { const v = cleanDeviceInfo_(info); if (!v) return; try { PropertiesService.getScriptProperties().setProperty('DEVINFO_' + String(username).toLowerCase(), v + '|' + Date.now()); } catch (e) {} }
function readDevInfo_(raw) { const v = String(raw || ''), i = v.lastIndexOf('|'); return i === -1 ? { label: '', at: 0 } : { label: v.slice(0, i), at: Number(v.slice(i + 1)) || 0 }; }
// For a list of people: ONE call for everybody instead of one call per person.
function allDeviceInfo_() { let all = {}; try { all = PropertiesService.getScriptProperties().getProperties(); } catch (e) { all = {}; } return function(username) { return readDevInfo_(all['DEVINFO_' + String(username).toLowerCase()]); }; }
function clearDeviceBinding_(username) { try { PropertiesService.getScriptProperties().deleteProperty(devKey_(username)); } catch (e) {} }
// Call under the lock BEFORE writeLoginSuccessRow_ (it overwrites LastActivityAt). Returns true when this login must be refused.
// Otherwise it binds the device and, when the device changed, bumps cur.TokenEpoch so any older session of this account stops working.
function deviceBlocks_(cur, deviceId, now) {
  const dev = cleanDeviceId_(deviceId);
  if (hasPerm_(cur, 'manage')) return false;
  const props = PropertiesService.getScriptProperties(), key = devKey_(cur.Username), bound = String(props.getProperty(key) || '');
  if (bound && bound !== dev) {
    const last = cur.LastActivityAt ? new Date(cur.LastActivityAt).getTime() : 0;
    if (last && now.getTime() - last < SESSION_BUSY_MS) return true;
  }
  if (bound !== dev) { cur.TokenEpoch = (Number(cur.TokenEpoch) || 0) + 1; props.setProperty(key, dev); }
  return false;
}

function handleLogin_(data) {
  // Speed: the first look-up (is there such a user, his salt and hash) uses the 60-second Users cache instead of reading the whole tab
  // (about 1-1.5 s saved when the cache is warm). Everything that decides the login is checked again on a FRESH row under the lock below.
  const rows = readUsersCached_();
  const user = rows.find(r => sameUsername_(r.Username, data.username));
  if (!user) return { success: false, error: 'Invalid username or password' };

  const now = new Date();
  if (user.LockedUntil && new Date(user.LockedUntil) > now) {
    return { success: false, error: 'Account temporarily locked. Try again later.' };
  }
  if (user.Active !== true) {
    return { success: false, error: 'Account disabled' };
  }

  const passwordOk = verifyPassword_(data.password, user.Salt, user.PasswordHash);
  // Accounts stored in an older format (no pepper, or the slow 20000-iteration hash) are upgraded silently on the first good login.
  const upgrade = passwordOk && !hashIsCurrent_(user.PasswordHash) ? hashPassword_(data.password) : null; // slow work: outside the lock

  // The security decision (count a failure / lock the account / accept the login) is taken under the lock, on a FRESH row:
  // simultaneous wrong guesses are all counted, and a login finishing at the same moment cannot erase a lock they caused.
  // If the lock is busy the request fails with the same generic error whether the password was right or wrong.
  let failed = false, lockedNow = false, blocked = false, epoch = 0;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const fresh = readSheetAsObjects_(USERS_SHEET);
    const cur = fresh.rows.find(r => r.Username === user.Username);
    if (!cur) return { success: false, error: 'Invalid username or password' };
    if (cur.LockedUntil && new Date(cur.LockedUntil) > now) return { success: false, error: 'Account temporarily locked. Try again later.' }; // same answer for right and wrong guesses
    if (cur.Active !== true) return { success: false, error: 'Account disabled' };
    if (!passwordOk || String(cur.PasswordHash) !== String(user.PasswordHash)) { // wrong (or the password was changed meanwhile)
      const attempts = (Number(cur.FailedAttempts) || 0) + 1;
      setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'FailedAttempts', attempts);
      if (attempts >= MAX_FAILED_ATTEMPTS) {
        setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'LockedUntil', new Date(now.getTime() + LOCKOUT_MS));
        lockedNow = attempts === MAX_FAILED_ATTEMPTS;
      }
      failed = true;
    } else {
      if (upgrade) {
        setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'PasswordHash', upgrade.hashHex);
        setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'Salt', upgrade.saltB64);
      }
      if (deviceBlocks_(cur, data.deviceId, now)) { blocked = true; }
      else {
      writeLoginSuccessRow_(fresh.sheet, fresh.headers, cur, now);
      epoch = Number(cur.TokenEpoch) || 0;
      }
    }
  } finally {
    unlock_(lock);
  }
  if (blocked) { writeAudit_(data.username, 'LOGIN_BLOCKED_OTHER_DEVICE', data.username, ''); return { success: false, code: 'ALREADY_IN', error: SESSION_BUSY_MSG_ }; }
  if (failed) {
    if (lockedNow) writeAudit_(data.username, 'ACCOUNT_LOCKED', data.username, 'too many failed attempts');
    return { success: false, error: 'Invalid username or password' };
  }
  noteDeviceInfo_(user.Username, data.deviceInfo);
  clearUsersCache_(); // otherwise a cached copy still says "idle for 40 min" and the fresh login is rejected for up to a minute

  const out = loginOut_(user, now, epoch, 'LOGIN_SUCCESS');
  // The phone asked (it can use Face ID and has not set it up): what it needs comes WITH the login, so the offer opens ready, with no second trip.
  if (data.wantPk === true) { try { out.pkReg = pkRegOptionsFor_(user); } catch (e) { /* the phone asks again by itself */ } }
  return out;
}
// The answer of a successful sign-in (password or face / fingerprint): the same session for both.
function loginOut_(user, now, epoch, auditAction) {
  const token = signToken_({
    sub: user.Username,
    iat: now.getTime(),
    exp: now.getTime() + TOKEN_ABSOLUTE_TTL_MS,
    epoch: epoch
  });

  if (idleLimitFor_(user) === IDLE_TIMEOUT_MS) writeAudit_(user.Username, auditAction, user.Username, ''); // sensitive accounts only: every other login is already stamped in Users (LastLogin), and each audit row costs ~1 s
  const out = {
    success: true,
    build: BUILD,
    token: token,
    fullName: user.FullName,
    role: user.Role,
    assignedBus: user.AssignedBus,
    permissions: getUserPermissions_(user),
    committees: splitCsv_(user.Committees)
  };
  return out;
}

// Lets the UI refresh a user's permissions without logging in again.
function handleGetMyAccess_(data) {
  const auth = authorize_(data.token, null);
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };
  return {
    success: true,
    build: BUILD,
    fullName: auth.user.FullName,
    role: auth.user.Role,
    assignedBus: auth.user.AssignedBus,
    permissions: getUserPermissions_(auth.user),
    committees: splitCsv_(auth.user.Committees)
  };
}

function authorize_(token, requiredCheckFn) {
  const verified = verifyTokenSignatureAndDecode_(token);
  if (!verified.ok) return { ok: false, reason: verified.reason };

  const payload = verified.payload;
  const now = Date.now();
  if (!payload.exp || now > payload.exp) return { ok: false, reason: 'EXPIRED' };

  const user = readUsersCached_().find(r => r.Username === payload.sub);
  if (!user) return { ok: false, reason: 'USER_NOT_FOUND' };
  if (user.Active !== true) return { ok: false, reason: 'ACCOUNT_DISABLED' };

  const currentEpoch = Number(user.TokenEpoch) || 0;
  if ((payload.epoch || 0) !== currentEpoch) return { ok: false, reason: 'REVOKED' };

  const lastActivity = user.LastActivityAt ? new Date(user.LastActivityAt).getTime() : 0;
  if (lastActivity && (now - lastActivity) > idleLimitFor_(user)) return { ok: false, reason: 'IDLE_TIMEOUT' };

  if (typeof requiredCheckFn === 'function' && !requiredCheckFn(user)) {
    return { ok: false, reason: 'FORBIDDEN' };
  }

  if (!lastActivity || (now - lastActivity) > ACTIVITY_WRITE_DEBOUNCE_MS) {
    // One cell, NO lock: a request must never wait for the busy write lock just to note "last activity"
    // (it used to wait up to 5 s, and under load an active user could even be timed out).
    // Safe without the lock: it runs only AFTER the token, epoch, active flag and idle limit were all checked,
    // it touches only LastActivityAt, and two simultaneous writes both store "now".
    try {
      const sheet = getSheetByName_(USERS_SHEET);
      const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      setCellByColumnName_(sheet, headers, user._rowNumber, 'LastActivityAt', new Date());
    } catch (e) {
      // best-effort
    }
  }

  return { ok: true, user: user };
}

const MIN_PASSWORD_LEN_ = 8;

function handleCreateUser_(data) {
  const { headers, sheet } = readSheetAsObjects_(USERS_SHEET);
  const isBootstrap = !usersSheetHasAnyUser_();
  let actorUsername = 'SYSTEM_BOOTSTRAP';

  if (isBootstrap) {
    const props = PropertiesService.getScriptProperties();
    if (props.getProperty('BOOTSTRAP_USED') === 'true') {
      return { success: false, error: 'Bootstrap already used' };
    }
    if (data.bootstrapSecret !== getBootstrapSecret_()) {
      return { success: false, error: 'Invalid bootstrap secret' };
    }
  } else {
    const auth = authorize_(data.token, requirePerm_('manage'));
    if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };
    actorUsername = auth.user.Username;
    // Only an admin may create another admin (role "admin" or the "*" permission = full control).
    const wantsAll = data.role === 'admin' || (Array.isArray(data.permissions) && data.permissions.map(String).indexOf('*') !== -1);
    if (wantsAll && auth.user.Role !== 'admin') return { success: false, code: 'ADMIN_ONLY', error: 'إنشاء حساب إداري متاح للمدير فقط' };
  }

  // Letters (any language), digits, dot, dash, underscore; 2-30 characters. Nothing that a sheet could read as a formula.
  if (!/^[\p{L}\p{N}._-]{2,30}$/u.test(String(data.username || ''))) {
    return { success: false, code: 'BAD_USERNAME', error: 'اسم الدخول: من 2 إلى 30 حرفًا أو رقمًا، بلا مسافات أو رموز (يُسمح بـ . و - و _ فقط)' };
  }
  if (findUserRow_(data.username)) {
    return { success: false, error: 'Username already exists' };
  }
  if (!isBootstrap && String(data.password || '').length < MIN_PASSWORD_LEN_) {
    return { success: false, code: 'WEAK_PASSWORD', error: 'كلمة المرور قصيرة: ' + MIN_PASSWORD_LEN_ + ' أحرف على الأقل' };
  }

  const { saltB64, hashHex } = hashPassword_(data.password);
  const role = isBootstrap ? 'admin' : data.role;
  const now = new Date();

  const checkedBus_ = checkBus_(data.assignedBus);
  if (!checkedBus_.ok) return { success: false, error: checkedBus_.error };
  // Build the row by COLUMN NAME so adding/reordering columns never breaks this.
  const values = {
    Username: data.username,
    PasswordHash: hashHex,
    Salt: saltB64,
    FullName: data.fullName || '',
    Role: role,
    AssignedBus: checkedBus_.bus,
    Active: true,
    FailedAttempts: 0,
    LockedUntil: '',
    TokenEpoch: 0,
    LastActivityAt: '',
    CreatedAt: now,
    LastLogin: '',
    Committees: Array.isArray(data.committees) ? data.committees.join(',') : '',
    Permissions: Array.isArray(data.permissions) ? data.permissions.join(',') : '',
    Phone: String(data.phone || '').replace(/[^0-9+]/g, '').slice(0, 20)
  };
  appendSafe_(sheet, headers.map(function(h) { return values.hasOwnProperty(h) ? values[h] : ''; }));
  clearUsersCache_();

  if (isBootstrap) {
    PropertiesService.getScriptProperties().setProperty('BOOTSTRAP_USED', 'true');
  }

  writeAudit_(actorUsername, isBootstrap ? 'BOOTSTRAP_CREATE_ADMIN' : 'CREATE_USER', data.username, 'role=' + role);
  return { success: true, username: data.username, role: role };
}

function revokeAllSessions_(username, actorUsername, reason) {
  const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
  const user = rows.find(r => r.Username === username);
  if (!user) return { success: false, error: 'User not found' };

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const newEpoch = (Number(user.TokenEpoch) || 0) + 1;
    setCellByColumnName_(sheet, headers, user._rowNumber, 'TokenEpoch', newEpoch);
    clearDeviceBinding_(user.Username);
  } finally {
    unlock_(lock);
  }
  writeAudit_(actorUsername, 'REVOKE_ALL_SESSIONS', username, reason || '');
  return { success: true };
}

// ---------------- Admin: user management (list / reset password / unlock) ----------------

// ---- the bus a supervisor is tied to: only a bus that really exists in the student sheet ----
// «باص 33», " 3 " and Arabic digits all become the plain number the sheet uses ("33", "3"). Empty = no bus.
function normalizeBus_(v) {
  return latinDigits_(String(v === undefined || v === null ? '' : v)).replace(/باص|bus/ig, '').replace(/\s+/g, '').trim();
}
// Returns { ok: true, bus } or { ok: false, error }. With a loaded student sheet the bus must be one of its buses;
// before the real sheet arrives (no students yet) a plain number of up to 3 digits is accepted.
// Several buses for one supervisor: "3,7" (also «3 و 7» / «3، 7»). Each is checked, duplicates dropped, stored as "3,7".
function checkBus_(v) {
  const parts = latinDigits_(String(v === undefined || v === null ? '' : v)).split(/[,،+]|\s+و\s*/).map(normalizeBus_).filter(function(b) { return b !== ''; });
  if (parts.length > 1) {
    const out = [];
    for (let i = 0; i < parts.length; i++) { const one = checkOneBus_(parts[i]); if (!one.ok) return one; if (out.indexOf(one.bus) === -1) out.push(one.bus); }
    if (out.length > 6) return { ok: false, error: 'ستة باصات كحد أقصى للمشرف الواحد' };
    return { ok: true, bus: out.join(',') };
  }
  return checkOneBus_(parts[0] || '');
}
function checkOneBus_(v) {
  const bus = normalizeBus_(v);
  if (bus === '') return { ok: true, bus: '' };
  let known = null;
  try { const st = readStudents_().students, t = {}; st.forEach(function(s) { if (s.bus) t[String(s.bus)] = true; }); known = Object.keys(t); } catch (e) { known = null; }
  if (known && known.length) {
    if (known.indexOf(bus) === -1) return { ok: false, error: 'الباص «' + bus + '» غير موجود في سجل الطلاب. الموجود: ' + known.sort(function(a, b) { return Number(a) - Number(b) || (a < b ? -1 : 1); }).join('، ') };
    return { ok: true, bus: bus };
  }
  if (!/^\d{1,3}$/.test(bus)) return { ok: false, error: 'رقم الباص أرقام فقط (مثال: 1)' };
  return { ok: true, bus: bus };
}
// For the users screen: the buses of the student sheet (with the number of students) and who is already tied to each.
function handleBusOptions_(data) {
  return withAuth_(data, requireAnyPerm_(['manage', 'support']), function() {
    const t = busTotals_(readStudents_().students);
    const sup = {};
    try { readSheetAsObjects_(USERS_SHEET).rows.forEach(function(r) { if (r.Active === true && r.Role !== 'admin') userBuses_(r).forEach(function(b) { (sup[b] = sup[b] || []).push(String(r.FullName || r.Username)); }); }); } catch (e) { /* ignore */ }
    const buses = Object.keys(t).sort(function(a, b) { return Number(a) - Number(b) || (a < b ? -1 : 1); }).map(function(b) { return { bus: b, total: t[b], supervisors: sup[b] || [] }; });
    return { success: true, buses: buses, loaded: buses.length > 0 };
  });
}

function handleListUsers_(data) {
  const auth = authorize_(data.token, requireAnyPerm_(['manage', 'support']));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };

  const { rows } = readSheetAsObjects_(USERS_SHEET);
  const now = Date.now();
  const users = rows.map(r => {
    const isLocked = r.LockedUntil && new Date(r.LockedUntil).getTime() > now;
    return {
      username: r.Username,
      fullName: r.FullName,
      role: r.Role,
      assignedBus: r.AssignedBus,
      phone: String(r.Phone || ''),
      committees: splitCsv_(r.Committees),
      permissions: getUserPermissions_(r),
      active: r.Active === true,
      locked: !!isLocked,
      failedAttempts: Number(r.FailedAttempts) || 0,
      createdAt: r.CreatedAt ? String(r.CreatedAt) : '',
      lastLogin: r.LastLogin ? String(r.LastLogin) : ''
    };
  });
  return { success: true, users: users };
}

function handleResetPassword_(data) {
  const auth = authorize_(data.token, requireAnyPerm_(['manage', 'support']));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };

  const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
  const target = rows.find(r => r.Username === data.targetUsername);
  if (!target) return { success: false, error: 'User not found' };
  if (!hasPerm_(auth.user, 'manage') && hasPerm_(target, 'manage')) {
    return { success: false, error: 'الدعم الفني لا يستطيع تغيير كلمة مرور حساب إداري' };
  }
  if (target.Role === 'admin' && auth.user.Role !== 'admin') {
    return { success: false, code: 'ADMIN_ONLY', error: 'كلمة مرور المدير يغيّرها المدير فقط' };
  }

  if (String(data.newPassword || '').length < MIN_PASSWORD_LEN_) {
    return { success: false, code: 'WEAK_PASSWORD', error: 'كلمة المرور قصيرة: ' + MIN_PASSWORD_LEN_ + ' أحرف على الأقل' };
  }
  const { saltB64, hashHex } = hashPassword_(data.newPassword);
  // Written under the lock from a FRESH read, so it cannot interleave with a login's password upgrade
  // and the session counter (TokenEpoch) is always incremented from its current value.
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const fresh = readSheetAsObjects_(USERS_SHEET);
    const cur = fresh.rows.find(r => r.Username === target.Username);
    if (!cur) return { success: false, error: 'User not found' };
    setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'PasswordHash', hashHex);
    setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'Salt', saltB64);
    setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'FailedAttempts', 0);
    setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'LockedUntil', '');
    setCellByColumnName_(fresh.sheet, fresh.headers, cur._rowNumber, 'TokenEpoch', (Number(cur.TokenEpoch) || 0) + 1);
    clearDeviceBinding_(cur.Username);
  } finally {
    unlock_(lock);
  }

  writeAudit_(auth.user.Username, 'RESET_PASSWORD', data.targetUsername, '');
  closePwRequests_(data.targetUsername, auth.user.Username); // a new password answers that person's open requests
  return { success: true };
}

// ---------------- "Forgot password?" from the login page ----------------
// Passwords are never retrievable: the request only reaches the secretariat, who CALLS the number to check it is
// the owner, then sets a new password. The answer is the same whether the username exists or not.
const PW_REQ_SHEET = 'PasswordRequests';
function handlePwHelpRequest_(data) {
  const username = String(data.username || '').trim().toLowerCase().slice(0, 40);
  const phone = String(data.phone || '').replace(/[^0-9+]/g, '').slice(0, 20);
  const note = String(data.note || '').trim().slice(0, 200);
  if (!username || phone.replace(/\D/g, '').length < 7) return { success: false, code: 'BAD_INPUT', error: 'اكتب اسم المستخدم ورقم جوال صحيحًا' };
  const cache = CacheService.getScriptCache(), ku = 'pwh_u_' + username;
  const nu = Number(cache.get(ku) || 0), na = Number(cache.get('pwh_all') || 0);
  if (nu >= 3 || na >= 30) return { success: true }; // too many in the last hour: dropped quietly
  cache.put(ku, String(nu + 1), 3600); cache.put('pwh_all', String(na + 1), 3600);
  let sheet; try { sheet = getSheetByName_(PW_REQ_SHEET); } catch (e) { return { success: false, code: 'NEEDS_SETUP', error: 'تواصل مع السكرتارية مباشرة' }; }
  const known = !!findUserRow_(username);
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    appendSafe_(sheet, [newId_('P'), new Date(), username, "'" + phone, note, known, 'open', '', '']); // text cells: a phone keeps its leading zeros
  } finally {
    unlock_(lock);
  }
  writeAudit_('-', 'PW_HELP_REQUEST', username, known ? 'known' : 'unknown');
  return { success: true };
}
function readPwRequests_() {
  let v; try { v = getSheetByName_(PW_REQ_SHEET).getDataRange().getValues(); } catch (e) { return []; }
  const h = v[0] || [], out = [];
  for (let r = 1; r < v.length; r++) {
    const g = function(n) { return v[r][h.indexOf(n)]; };
    if (!g('Id')) continue;
    out.push({ id: String(g('Id')), at: g('CreatedAt') instanceof Date ? g('CreatedAt').toISOString() : String(g('CreatedAt')), username: String(g('Username')),
      phone: String(g('Phone')).replace(/^'/, ''), note: String(g('Note') || ''), known: g('Known') === true, status: String(g('Status')), _row: r + 1 });
  }
  return out;
}
function handlePwHelpList_(data) {
  const auth = authorize_(data.token, requireAnyPerm_(['manage', 'support']));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason, code: auth.reason };
  const open = readPwRequests_().filter(function(x) { return x.status === 'open'; }).reverse().slice(0, 50)
    .map(function(x) { return { id: x.id, at: x.at, username: x.username, phone: x.phone, note: x.note, known: x.known }; });
  return { success: true, requests: open };
}
function closePwRequests_(username, by, onlyId) {
  try {
    const sheet = getSheetByName_(PW_REQ_SHEET), h = sheet.getDataRange().getValues()[0];
    let n = 0;
    readPwRequests_().forEach(function(x) {
      if (x.status !== 'open' || (onlyId ? x.id !== onlyId : !sameUsername_(x.username, username))) return;
      sheet.getRange(x._row, h.indexOf('Status') + 1, 1, 3).setValues([['done', cellSafe_(by), new Date()]]); n++;
    });
    return n;
  } catch (e) { return 0; }
}
function handlePwHelpDone_(data) {
  const auth = authorize_(data.token, requireAnyPerm_(['manage', 'support']));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason, code: auth.reason };
  const n = closePwRequests_('', auth.user.Username, String(data.id || ''));
  if (!n) return { success: false, error: 'غير موجود' };
  writeAudit_(auth.user.Username, 'PW_HELP_CLOSED', String(data.id), '');
  return { success: true };
}

function handleUnlockAccount_(data) {
  const auth = authorize_(data.token, requireAnyPerm_(['manage', 'support']));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };

  const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
  const target = rows.find(r => r.Username === data.targetUsername);
  if (!target) return { success: false, error: 'User not found' };

  const lock = LockService.getScriptLock(); // same cells as the failed-login counter: never interleave with it
  lock.waitLock(10000);
  try {
    setCellByColumnName_(sheet, headers, target._rowNumber, 'FailedAttempts', 0);
    setCellByColumnName_(sheet, headers, target._rowNumber, 'LockedUntil', '');
  } finally {
    unlock_(lock);
  }

  writeAudit_(auth.user.Username, 'UNLOCK_ACCOUNT', data.targetUsername, '');
  return { success: true };
}

// Edit a user's display name from the app (no need to open the sheet).
function handleUpdateUserProfile_(data) {
  const auth = authorize_(data.token, requirePerm_('manage'));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason, code: auth.reason };
  const fullName = String(data.fullName || '').trim().slice(0, 60);
  if (fullName.length < 2) return { success: false, error: 'اكتب الاسم الكامل' };
  const phone = data.phone === undefined ? null : String(data.phone).replace(/[^0-9+]/g, '').slice(0, 20);
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
    const target = rows.find(function(r) { return r.Username === data.targetUsername; });
    if (!target) return { success: false, error: 'User not found' };
    if (target.Role === 'admin' && auth.user.Role !== 'admin') return { success: false, error: 'الحسابات الإدارية يعدّلها المدير فقط' };
    setCellByColumnName_(sheet, headers, target._rowNumber, 'FullName', fullName);
    if (phone !== null && headers.indexOf('Phone') !== -1) setCellByColumnName_(sheet, headers, target._rowNumber, 'Phone', phone);
    writeAudit_(auth.user.Username, 'USER_PROFILE_UPDATED', target.Username, '');
    return { success: true };
  } finally {
    unlock_(lock);
  }
}

// Enable / disable an account from the app (instead of editing the sheet). Takes effect on the very next request.
function handleSetUserActive_(data) {
  const auth = authorize_(data.token, requirePerm_('manage'));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason, code: auth.reason };
  if (typeof data.active !== 'boolean') return { success: false, error: 'Invalid request' };
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
    const target = rows.find(function(r) { return r.Username === data.targetUsername; });
    if (!target) return { success: false, error: 'User not found' };
    if (target.Username === auth.user.Username) return { success: false, error: 'لا يمكنك تعطيل حسابك بنفسك' };
    if (target.Role === 'admin' && auth.user.Role !== 'admin') return { success: false, error: 'الحسابات الإدارية يعدّلها المدير فقط' };
    setCellByColumnName_(sheet, headers, target._rowNumber, 'Active', data.active);
    writeAudit_(auth.user.Username, data.active ? 'USER_ENABLED' : 'USER_DISABLED', target.Username, '');
    return { success: true };
  } finally {
    unlock_(lock);
  }
}

// ---------------- Week 1: catalog + access management ----------------

// Active permission rows / committee rows straight from the sheet (so adding a row there = adding it here).
function readActiveCatalog_() {
  // A permission added by a newer version of the code is offered at once, even before SETUP_createTabs writes it in the sheet.
  const inSheet = readSheetAsObjects_('PermissionsCatalog').rows, known = inSheet.map(function(r) { return String(r.PermissionKey); });
  const perms = inSheet.concat(PERMISSIONS_SEED_.filter(function(p) { return known.indexOf(p[0]) === -1; })
      .map(function(p) { return { PermissionKey: p[0], Label: p[1], Group: p[2], Active: true }; }))
    .filter(function(r) { return r.Active === true && r.PermissionKey; })
    .map(function(r) { return { key: String(r.PermissionKey), label: r.Label, group: r.Group }; });
  const committees = readSheetAsObjects_('Committees').rows
    .filter(function(r) { return r.Active === true && r.CommitteeID; })
    .sort(function(a, b) { return (Number(a.SortOrder) || 0) - (Number(b.SortOrder) || 0); })
    .map(function(r) { return { id: String(r.CommitteeID), name: r.Name, type: r.Type }; });
  return { permissions: perms, committees: committees };
}

function handleGetCatalog_(data) {
  const auth = authorize_(data.token, requirePerm_('manage'));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };
  const cat = readActiveCatalog_();
  return { success: true, permissions: cat.permissions, committees: cat.committees };
}

function handleUpdateUserAccess_(data) {
  const auth = authorize_(data.token, requirePerm_('manage'));
  if (!auth.ok) return { success: false, error: 'Not authorized: ' + auth.reason };

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
    const target = rows.find(function(r) { return r.Username === data.targetUsername; });
    if (!target) return { success: false, error: 'User not found' };

    const perms = Array.isArray(data.permissions) ? data.permissions.map(String) : [];
    const committees = Array.isArray(data.committees) ? data.committees.map(String) : [];

    const cat = readActiveCatalog_();
    const okKeys = cat.permissions.map(function(p) { return p.key; });
    const okCommittees = cat.committees.map(function(c) { return c.id; });
    const badKey = perms.find(function(k) { return okKeys.indexOf(k) === -1; });
    if (badKey) return { success: false, error: 'Unknown permission: ' + badKey };
    const badCom = committees.find(function(c) { return okCommittees.indexOf(c) === -1; });
    if (badCom) return { success: false, error: 'Unknown committee: ' + badCom };

    // Safety: a non-admin cannot remove their own "manage" (admins always keep everything).
    if (target.Username === auth.user.Username && auth.user.Role !== 'admin' && perms.indexOf('manage') === -1) {
      return { success: false, error: 'لا يمكنك سحب صلاحية إدارة المستخدمين من نفسك' };
    }

    setCellByColumnName_(sheet, headers, target._rowNumber, 'Permissions', perms.join(','));
    setCellByColumnName_(sheet, headers, target._rowNumber, 'Committees', committees.join(','));
    if (data.assignedBus !== undefined) {
      const cb = checkBus_(data.assignedBus);
      if (!cb.ok) return { success: false, error: cb.error };
      setCellByColumnName_(sheet, headers, target._rowNumber, 'AssignedBus', cb.bus);
    }
    writeAudit_(auth.user.Username, 'UPDATE_ACCESS', target.Username,
      'permissions=' + perms.join('|') + '; committees=' + committees.join('|'));
    return { success: true };
  } finally {
    unlock_(lock);
  }
}

// ---------------- Week 1: one-time setup (safe to run more than once) ----------------

const COMMITTEES_SEED_ = [
  ['C01', 'السكرتارية', 'إدارية', false], ['C02', 'المشرفين', 'إدارية', false],
  ['C03', 'المالية', 'إدارية', false], ['C04', 'العليا', 'إدارية', false],
  ['C05', 'الإدارية', 'إدارية', false],
  ['C06', 'أنشطة الصفوف (4-6)', 'فعاليات', true], ['C07', 'الأنشطة الدينية الصفوف (7-9)', 'فعاليات', true],
  ['C08', 'الأنشطة الرياضية الصفوف (7-9)', 'فعاليات', true], ['C09', 'أنشطة الصفوف (10-11)', 'فعاليات', true],
  ['C10', 'الدينية العامة', 'فعاليات', true], ['C11', 'الكشفية', 'فعاليات', true],
  ['C12', 'المسرح', 'فعاليات', true], ['C13', 'الرحلة الخارجية', 'فعاليات', true],
  ['C14', 'الإعلامية', 'خدمية', false], ['C15', 'الإذاعية', 'خدمية', false],
  ['C16', 'الطبية', 'خدمية', false], ['C17', 'التغذية', 'خدمية', false],
  ['C18', 'المقهى', 'خدمية', false], ['C19', 'البقالة', 'خدمية', false],
  ['C20', 'الخدمات', 'خدمية', false], ['C21', 'المخزن والمشتريات', 'خدمية', false],
  ['C22', 'الكهرباء والماء والأعطال والصوتيات (اللوجستية)', 'خدمية', false],
  ['C23', 'الوثائق والتطور التقني', 'خدمية', false], ['C24', 'الاجتماعية', 'خدمية', false]
];

const PERMISSIONS_SEED_ = [
  ['checkin', 'تسجيل الحضور', 'شاشة'], ['dashboard', 'لوحة المعلومات', 'شاشة'],
  ['stats', 'متابعة المخيم (مشاهدة فقط)', 'شاشة'], ['livemap', 'حالة الباصات (مشاهدة فقط)', 'شاشة'],
  ['counter', 'نقطة الاستلام: تأكيد وصول الطالب واستلام جهازه وتسليمه الجواز', 'شاشة'],
  ['override', 'تجاوز التحقق عند باب الباص (لم يمرّ على الاستلام، أو طالب خارج الباص)', 'خاصة'],
  ['committee', 'مصاريف اللجنة', 'شاشة'], ['finance', 'اعتماد المصاريف', 'شاشة'],
  ['shirts', 'توزيع القمصان', 'شاشة'], ['team', 'الفريق والإعلانات', 'شاشة'],
  ['users', 'المستخدمون', 'شاشة'], ['results', 'إدخال النتائج', 'شاشة'],
  ['medical', 'الصفحة الطبية', 'شاشة'],
  ['allbuses', 'تسجيل حضور كل الباصات', 'خاصة'], ['approve', 'اعتماد المصاريف', 'خاصة'],
  ['addstudent', 'طالب جديد: إضافة طالب غير مسجّل مسبقًا (للسكرتارية والأدمن فقط)', 'شاشة'], ['manage', 'إدارة المستخدمين', 'خاصة'],
  ['verify', 'التحقق من النتائج', 'خاصة'], ['announce', 'نشر الإعلانات', 'خاصة'],
  ['budget', 'تحديد ميزانيات اللجان', 'خاصة'],
  ['support', 'الدعم الفني (كلمات المرور وفك القفل)', 'خاصة'],
  ['print', 'طباعة الأساور والكشوف', 'خاصة'],
  ['undo', 'التراجع عن تسجيل صعود أي طالب في أي وقت (المشرف العام)', 'خاصة'],
  ['custody', 'استئذان الخروج من المخيم: اعتماد خروج الطالب وتحويل طلبات الطبيب إلى الكشافة', 'شاشة'],
  ['gate', 'البوابة (الكشافة): تأكيد خروج من وافقت السكرتارية على خروجه', 'شاشة'],
  ['display', 'شاشة العرض: فتح شاشة العرض التفاعلية فقط (بلا نشر إعلانات)', 'خاصة'],
  ['actenter', 'الأنشطة — مشرف النشاط: إدخال نتائج الأنشطة وإرسالها لرئيس اللجنة', 'شاشة'],
  ['actpublish', 'الأنشطة — رئيس اللجنة: مراجعة النتائج واعتمادها ونشرها على الشاشة', 'شاشة'],
  ['tenteval', 'تقييم الخيم (الكشفية): تقييم نظافة وترتيب خيمة كل فريق يوميًا', 'شاشة'],
  ['market', 'سوق المخيم: إضافة الأدوات والكميات والأسعار والبيع للفرق (بلا إدخال نقاط)', 'شاشة'],
  ['nutrition', 'التغذية (أعداد الوجبات والحساسية الغذائية)', 'شاشة'],
  ['reports', 'التقارير (استخراج وطباعة) — للسكرتارية', 'شاشة'],
  ['directory', 'دليل الطلاب: البحث في أسماء الطلبة بالفريق أو الباص (للإدارة)', 'شاشة'],
  ['reception', 'الوصول المباشر: طلاب وصلوا مع ولي أمرهم أو متأخرين (بدون الباص)', 'شاشة'],
  ['stages', 'المراحل: بدء وإنهاء مراحل الوصول والرحلة والمغادرة — للسكرتارية', 'شاشة'],
  ['lostfound', 'المفقودات: تصوير الغرض وعرضه على الشاشة الكبيرة وتسليمه — للسكرتارية', 'شاشة'],
  ['callsin', 'رئيس اللجنة: يستقبل نداءات المشرفين (صوت وتنبيه)', 'خاصة'],
  ['readiness', 'جاهزية المخيم: من دخل، ومن فعّل التنبيهات والوجه، والباصات بلا مشرف', 'خاصة'],
  ['activity', 'نشاط الكوادر: من متصل الآن، وآخر ما فعله، وعدد عملياته اليوم (بلا بيانات طلاب)', 'خاصة']
];

// Creates the sheet if missing, and appends any missing header columns (never deletes anything).
function ensureSheetWithHeaders_(ss, name, headers, log) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    log.push('أُنشئ تبويب ' + name);
    return sheet;
  }
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const existing = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const missing = headers.filter(function(h) { return existing.indexOf(h) === -1; });
  if (missing.length > 0) {
    const startCol = existing.filter(function(h) { return h !== ''; }).length + 1;
    sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
    log.push('أُضيفت أعمدة إلى ' + name + ': ' + missing.join(', '));
  } else {
    log.push(name + ': لا تغيير');
  }
  return sheet;
}

function SETUP_createTabs() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  Object.keys(SHEET_MEMO_).forEach(function(k) { delete SHEET_MEMO_[k]; });
  const log = [];

  ensureSheetWithHeaders_(ss, 'Users', ['Committees', 'Permissions', 'Phone'], log);
  ensureSheetWithHeaders_(ss, PW_REQ_SHEET, ['Id', 'CreatedAt', 'Username', 'Phone', 'Note', 'Known', 'Status', 'DoneBy', 'DoneAt'], log);

  const com = ensureSheetWithHeaders_(ss, 'Committees',
    ['CommitteeID', 'Name', 'Type', 'ResultsEnabled', 'Budget', 'SortOrder', 'Active'], log);
  if (com.getLastRow() < 2) {
    const rows = COMMITTEES_SEED_.map(function(c, i) { return [c[0], c[1], c[2], c[3], '', i + 1, true]; });
    com.getRange(2, 1, rows.length, 7).setValues(rows);
    log.push('عُبِّئت ' + rows.length + ' لجنة');
  }

  const cat = ensureSheetWithHeaders_(ss, 'PermissionsCatalog',
    ['PermissionKey', 'Label', 'Group', 'Active'], log);
  const existingKeys = cat.getLastRow() < 2 ? [] :
    cat.getRange(2, 1, cat.getLastRow() - 1, 1).getValues().map(function(r) { return String(r[0]); });
  const toAdd = PERMISSIONS_SEED_.filter(function(p) { return existingKeys.indexOf(p[0]) === -1; })
    .map(function(p) { return [p[0], p[1], p[2], true]; });
  if (toAdd.length > 0) {
    cat.getRange(cat.getLastRow() + 1, 1, toAdd.length, 4).setValues(toAdd);
    log.push('أُضيفت ' + toAdd.length + ' صلاحية');
  }

  ensureSheetWithHeaders_(ss, 'Scans', ['Time', 'StudentID', 'Action', 'Bus', 'Supervisor', 'Method', 'ClientId', 'Notes', 'StageId'], log);
  ensureSheetWithHeaders_(ss, 'Bags', ['Time', 'StudentID', 'Bus', 'Mode', 'Count', 'Expected', 'Supervisor', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'Photos', ['StudentID', 'Time', 'By', 'Image'], log);
  ensureSheetWithHeaders_(ss, PASSKEY_SHEET, PASSKEY_HEADERS_, log);
  ensureSheetWithHeaders_(ss, 'Calls', ['Time', 'Id', 'Kind', 'By', 'To', 'Reason', 'Text', 'Bus'], log);
  ensureSheetWithHeaders_(ss, 'PushSubs', ['Endpoint', 'Username', 'SkHash', 'Device', 'CreatedAt', 'LastOkAt', 'Active'], log);
  ensureSheetWithHeaders_(ss, 'BusLive', ['Bus', 'Status', 'Lat', 'Lng', 'Accuracy', 'UpdatedAt', 'Supervisor', 'Boarded', 'Total', 'Speed', 'DepartedAt', 'DepartMissing', 'DepartAuto', 'OriginLat', 'OriginLng'], log);

  ensureSheetWithHeaders_(ss, 'Custody', ['Time', 'StudentID', 'Item', 'Action', 'Count', 'Tag', 'By', 'ClientId', 'Notes'], log);
  ensureSheetWithHeaders_(ss, 'MedClearances', ['Id', 'StudentID', 'Time', 'DoctorUser', 'Note', 'Status', 'HandledBy', 'HandledAt', 'ReturnReason', 'WithdrawalId', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'Withdrawals', ['Id', 'StudentID', 'Time', 'GuardianName', 'Reason', 'Status', 'CreatedBy', 'ClosedAt', 'ClosedBy', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'MedicalCases', ['Id', 'StudentID', 'OpenedAt', 'OpenedBy', 'Severity', 'Complaint', 'Treatment', 'Status', 'ClosedAt', 'ClosedBy', 'ClientId', 'Medication'], log);
  ensureSheetWithHeaders_(ss, 'Program', ['Date', 'From', 'To', 'Group', 'Title', 'Place', 'Type', 'Note'], log);
  ensureSheetWithHeaders_(ss, 'ProgramArchive', ['ImportedAt', 'Date', 'From', 'To', 'Group', 'Title', 'Place', 'Type', 'Note'], log);
  ensureSheetWithHeaders_(ss, 'Announcements', ['Id', 'CreatedAt', 'Title', 'Body', 'Kind', 'StartsAt', 'Audience', 'Pinned', 'Status', 'CreatedBy', 'PublishedAt', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'Results', ['Id', 'CreatedAt', 'Competition', 'Team', 'Place', 'Points', 'Status', 'CreatedBy', 'PublishedAt', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'LostItems', ['Id', 'CreatedAt', 'Desc', 'Thumb', 'Status', 'CreatedBy', 'ReturnedAt', 'ReturnedBy', 'ClientId', 'Img1', 'Img2'], log);
  ensureSheetWithHeaders_(ss, 'Staff', ['Name', 'Size', 'Note'], log);
  ensureSheetWithHeaders_(ss, 'ShirtStock', ['Size', 'Total', 'LowAt'], log);
  ensureSheetWithHeaders_(ss, 'ShirtLog', ['Id', 'Time', 'Kind', 'PersonId', 'Name', 'Size', 'GivenBy', 'Status', 'Note', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'ExtraStudents', ['Id', 'Name', 'Class', 'Team', 'Bus', 'Shirt', 'Note', 'AddedAt', 'AddedBy', 'Active', 'ClientId', 'Trip', 'FoodAllergy', 'Medical', 'Bags', 'DOB'], log);
  ensureSheetWithHeaders_(ss, 'Rounds', ['Time', 'Bus', 'Phase', 'Supervisor', 'Checked', 'Absent', 'Total', 'AbsentIds', 'ClientId'], log);
  ensureSheetWithHeaders_(ss, 'Cases', ['Id', 'Time', 'Type', 'Bus', 'StudentID', 'Text', 'Status', 'CreatedBy', 'UpdatedBy', 'ClientId'], log);

  const msg = log.join('\n');
  Logger.log(msg);
  return msg;
}


// Turns the camp STAGES on (run once from the editor): creates the Stages tab with the six stages and their date + time windows.
// From then on a scan is accepted only inside a stage's window and only for the students that stage includes.
// Safe to run again: it only fills what is missing (a stage whose Date / From / To are empty gets the planned ones); it never overwrites.
// To turn stages off, delete the Stages tab.
function SETUP_createStages() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  Object.keys(SHEET_MEMO_).forEach(function(k) { delete SHEET_MEMO_[k]; });
  const log = [];
  ensureSheetWithHeaders_(ss, 'Scans', ['Time', 'StudentID', 'Action', 'Bus', 'Supervisor', 'Method', 'ClientId', 'Notes', 'StageId'], log);
  const sh = ensureSheetWithHeaders_(ss, 'Stages', STAGES_HEADERS_, log);
  const v = sh.getDataRange().getValues(), h = v[0].map(String), col = function(n) { return h.indexOf(n); };
  STAGES_SEED_.forEach(function(seed) {
    const want = {}; STAGES_HEADERS_.forEach(function(n, k) { want[n] = seed[k]; });
    let r = -1; for (let i = 1; i < v.length; i++) if (String(v[i][col('StageId')]).trim() === seed[0]) { r = i; break; }
    if (r === -1) { sh.appendRow(h.map(function(n) { return want[n] === undefined ? '' : want[n]; })); log.push('أُضيفت مرحلة ' + seed[0]); return; }
    ['Date', 'From', 'To'].forEach(function(n) {
      if (col(n) !== -1 && String(v[r][col(n)]).trim() === '') { sh.getRange(r + 1, col(n) + 1).setValue(want[n]); log.push(seed[0] + ': ' + n + ' = ' + String(want[n]).replace(/^'/, '')); }
    });
  });
  clearStagesCache_();
  const msg = log.join('\n');
  Logger.log(msg);
  return msg;
}

// Emergency recovery, run from the Apps Script editor by the owner (never reachable from the web).
// 1) Type the username and the new password below.  2) Run ADMIN_resetPassword.
// 3) IMPORTANT: delete the password text from the line below and save.
function ADMIN_resetPassword() {
  const USERNAME = 'admin_test';
  const NEW_PASSWORD = 'PUT-NEW-PASSWORD-HERE';
  if (NEW_PASSWORD === 'PUT-NEW-PASSWORD-HERE' || String(NEW_PASSWORD).length < MIN_PASSWORD_LEN_) {
    throw new Error('اكتب كلمة مرور جديدة (8 أحرف على الأقل) في السطر NEW_PASSWORD ثم شغّل الدالة');
  }
  const { headers, sheet, rows } = readSheetAsObjects_(USERS_SHEET);
  const target = rows.find(function(r) { return r.Username === USERNAME; });
  if (!target) throw new Error('المستخدم غير موجود: ' + USERNAME);
  const lock = LockService.getScriptLock(); lock.waitLock(10000); // same lock as login / revoke (TokenEpoch is written by all of them)
  try {
  const h = hashPassword_(NEW_PASSWORD);
  setCellByColumnName_(sheet, headers, target._rowNumber, 'PasswordHash', h.hashHex);
  setCellByColumnName_(sheet, headers, target._rowNumber, 'Salt', h.saltB64);
  setCellByColumnName_(sheet, headers, target._rowNumber, 'FailedAttempts', 0);
  setCellByColumnName_(sheet, headers, target._rowNumber, 'LockedUntil', '');
  setCellByColumnName_(sheet, headers, target._rowNumber, 'Active', true);
  setCellByColumnName_(sheet, headers, target._rowNumber, 'TokenEpoch', (Number(target.TokenEpoch) || 0) + 1);
  clearDeviceBinding_(target.Username);
  writeAudit_('EDITOR_OWNER', 'RESET_PASSWORD', USERNAME, 'from the script editor');
  Logger.log('تم تغيير كلمة مرور ' + USERNAME + '. احذف كلمة المرور من الكود الآن.');
  } finally { unlock_(lock); }
}


// Optional speed-up: Apps Script "goes to sleep" when idle and the first request after a pause is slow.
// Run ADMIN_installKeepWarm ONCE from the editor to create a trigger that pings the service every 5 minutes.
function keepWarm_() {
  SpreadsheetApp.openById(SHEET_ID).getName();
  try { clearStudentsCache_(); readOnce_(function() { return leaderExtraCached_(true); }); } catch (e) { Logger.log('keepWarm: ' + e); } // the leader screen opens ready, with what was typed in the sheet
}
function ADMIN_installKeepWarm() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'keepWarm_') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('keepWarm_').timeBased().everyMinutes(5).create();
  Logger.log('تم تفعيل التسخين الدوري كل 5 دقائق');
}

// ================= Face / fingerprint sign-in (passkeys, WebAuthn) =================
// Optional, next to the password. The phone keeps a private key that only its owner's Face ID / fingerprint unlocks; the server keeps only
// the PUBLIC key (tab «Passkeys») and checks the phone's signature (ECDSA P-256). No face or fingerprint ever reaches the server.
// The same rules as the password: a disabled or locked account is refused, the same session is issued, a device can be cancelled at once.
const PASSKEY_SHEET = 'Passkeys';
const PASSKEY_HEADERS_ = ['CredId', 'Username', 'PubX', 'PubY', 'RpId', 'SignCount', 'Device', 'CreatedAt', 'LastUsedAt', 'Active'];
const PASSKEY_MAX_PER_USER_ = 5;
const PK_ERR_ = 'تعذّر الدخول بالوجه. ادخل بكلمة المرور.';

function b64uToBytes_(s) { s = String(s || '').replace(/[^A-Za-z0-9_\-]/g, ''); while (s.length % 4) s += '='; return Utilities.base64DecodeWebSafe(s).map(function(b) { return b & 255; }); }
function bytesToB64u_(bytes) { return Utilities.base64EncodeWebSafe(bytes.map(function(b) { return b > 127 ? b - 256 : b; })).replace(/=+$/, ''); }
function sha256Bytes_(bytes) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes.map(function(b) { return b > 127 ? b - 256 : b; })).map(function(b) { return b & 255; }); }
function utf8Bytes_(str) { return Utilities.newBlob(String(str)).getBytes().map(function(b) { return b & 255; }); }
function utf8Text_(bytes) { return Utilities.newBlob(bytes.map(function(b) { return b > 127 ? b - 256 : b; })).getDataAsString('UTF-8'); }
function sameBytes_(a, b) { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= (a[i] ^ b[i]); return d === 0; }

// Minimal CBOR reader (the format of the phone's answer): numbers, byte/text strings, arrays, maps, true/false/null.
function cborRead_(b, pos) {
  const ib = b[pos++], mt = ib >> 5, ai = ib & 31; let len = ai;
  if (ai === 24) len = b[pos++];
  else if (ai === 25) { len = b[pos] * 256 + b[pos + 1]; pos += 2; }
  else if (ai === 26) { len = ((b[pos] * 256 + b[pos + 1]) * 256 + b[pos + 2]) * 256 + b[pos + 3]; pos += 4; }
  else if (ai > 26 && mt !== 7) throw new Error('cbor');
  if (mt === 0) return [len, pos];
  if (mt === 1) return [-1 - len, pos];
  if (mt === 2) { if (pos + len > b.length) throw new Error('cbor'); return [b.slice(pos, pos + len), pos + len]; }
  if (mt === 3) return [utf8Text_(b.slice(pos, pos + len)), pos + len];
  if (mt === 4) { const a = []; for (let i = 0; i < len; i++) { const r = cborRead_(b, pos); a.push(r[0]); pos = r[1]; } return [a, pos]; }
  if (mt === 5) { const m = {}; for (let i = 0; i < len; i++) { const k = cborRead_(b, pos), v = cborRead_(b, k[1]); m[String(k[0])] = v[0]; pos = v[1]; } return [m, pos]; }
  if (mt === 7) { if (ai === 20) return [false, pos]; if (ai === 21) return [true, pos]; if (ai === 22) return [null, pos]; }
  throw new Error('cbor');
}
// authenticatorData: rpIdHash(32) flags(1) signCount(4) [aaguid(16) credIdLen(2) credId COSE-key]
function parseAuthData_(a) {
  if (!a || a.length < 37) throw new Error('authData');
  const o = { rpIdHash: a.slice(0, 32), flags: a[32], count: ((a[33] * 256 + a[34]) * 256 + a[35]) * 256 + a[36] };
  if (o.flags & 0x40) { let p = 53; const n = a[p] * 256 + a[p + 1]; p += 2; o.credId = a.slice(p, p + n); o.cose = cborRead_(a, p + n)[0]; }
  return o;
}
// Which sites may use the passkeys: https (or the local test server). The phone itself refuses a passkey on any other site;
// the setting «PasskeyOrigins» (comma list) narrows it further when filled.
function pkRpIdOf_(origin) {
  const m = String(origin || '').match(/^(https):\/\/([a-z0-9.\-]+)(:\d+)?$/i) || String(origin || '').match(/^(http):\/\/(localhost)(:\d+)?$/i);
  if (!m) return '';
  const allow = String(getSetting_('PasskeyOrigins') || '').split(',').map(function(x) { return x.trim().toLowerCase(); }).filter(String);
  if (allow.length && allow.indexOf(String(origin).toLowerCase()) === -1) return '';
  return m[2].toLowerCase();
}
function pkClientData_(b64, type) {
  let c; try { c = JSON.parse(utf8Text_(b64uToBytes_(b64))); } catch (e) { return null; }
  if (!c || c.type !== type || !c.challenge) return null;
  return c;
}
function pkTakeChallenge_(ch, type) { // one use only
  const c = CacheService.getScriptCache(), k = 'pkc_' + String(ch).slice(0, 64), v = c.get(k);
  if (!v) return null; c.remove(k);
  try { const o = JSON.parse(v); return o.t === type ? o : null; } catch (e) { return null; }
}
// Sign-in in ONE tap: the phone makes the challenge itself (no trip to the server before Face ID, which iPhone requires
// right at the tap): 32 bytes = [1][its clock, 8 bytes, ms][23 random bytes]. Accepted only within 10 minutes of the
// server's clock and only ONCE (kept 25 minutes), so a copied answer cannot be used again. Server-made challenges still work.
const PK_CLIENT_SKEW_MS_ = 10 * 60 * 1000;
function pkLoginChallengeOk_(ch) {
  if (pkTakeChallenge_(ch, 'login')) return true;
  let b; try { b = b64uToBytes_(String(ch)); } catch (e) { return false; }
  if (b.length !== 32 || b[0] !== 1) return false;
  let t = 0; for (let i = 1; i <= 8; i++) t = t * 256 + b[i];
  if (!(Math.abs(Date.now() - t) <= PK_CLIENT_SKEW_MS_)) return false;
  const c = CacheService.getScriptCache(), k = 'pku_' + String(ch).slice(0, 64);
  if (c.get(k)) return false; // already used
  c.put(k, '1', 1500);
  return true;
}
function pkNewChallenge_(info) {
  const ch = bytesToB64u_(randomBytes_(32));
  CacheService.getScriptCache().put('pkc_' + ch, JSON.stringify(info), 300);
  return ch;
}
function passkeySheet_() {
  try { return getSheetByName_(PASSKEY_SHEET); } catch (e) { /* created below */ }
  const sh = SpreadsheetApp.openById(SHEET_ID).insertSheet(PASSKEY_SHEET);
  sh.appendRow(PASSKEY_HEADERS_);
  SHEET_MEMO_[PASSKEY_SHEET] = sh;
  return sh;
}

// ---- P-256 elliptic-curve maths (BigInt, Jacobian coordinates): verify (face sign-in) and sign (notification keys) ----
let P256_ = null;
function p256Lib_() {
  if (P256_) return P256_;
  if (typeof BigInt !== 'function') throw new Error('NO_BIGINT');
  const B = BigInt, Z0 = B(0), ONE = B(1), TWO = B(2), THREE = B(3), FOUR = B(4), EIGHT = B(8);
  const P = B('0xffffffff00000001000000000000000000000000ffffffffffffffffffffffff');
  const N = B('0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551');
  const CB = B('0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604b');
  const G = [B('0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296'), B('0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5'), ONE];
  const INF = [ONE, ONE, Z0];
  const big = function(bytes) { return bytes.length ? B('0x' + bytesToHex_(bytes)) : Z0; };
  const bytes32 = function(v) { let h = v.toString(16); while (h.length < 64) h = '0' + h; const o = []; for (let i = 0; i < 64; i += 2) o.push(parseInt(h.substr(i, 2), 16)); return o; };
  const md = function(a, m) { const r = a % m; return r < Z0 ? r + m : r; };
  const inv = function(a, m) { let t = Z0, nt = ONE, r = m, nr = md(a, m); while (nr !== Z0) { const q = r / nr; let x = t - q * nt; t = nt; nt = x; x = r - q * nr; r = nr; nr = x; } return r === ONE ? md(t, m) : Z0; };
  const dbl = function(Q) { const X = Q[0], Y = Q[1], Zz = Q[2]; if (Zz === Z0 || Y === Z0) return INF;
    const d = md(Zz * Zz, P), g = md(Y * Y, P), be = md(X * g, P), al = md(THREE * (X - d) * (X + d), P);
    const X3 = md(al * al - EIGHT * be, P), Z3 = md((Y + Zz) * (Y + Zz) - g - d, P), Y3 = md(al * (FOUR * be - X3) - EIGHT * g * g, P); return [X3, Y3, Z3]; };
  const add = function(A1, A2) { if (A1[2] === Z0) return A2; if (A2[2] === Z0) return A1;
    const z11 = md(A1[2] * A1[2], P), z22 = md(A2[2] * A2[2], P), u1 = md(A1[0] * z22, P), u2 = md(A2[0] * z11, P);
    const s1 = md(A1[1] * A2[2] * z22, P), s2 = md(A2[1] * A1[2] * z11, P), h = md(u2 - u1, P), rr = md(TWO * (s2 - s1), P);
    if (h === Z0) return rr === Z0 ? dbl(A1) : INF;
    const i = md(FOUR * h * h, P), j = md(h * i, P), v = md(u1 * i, P);
    const X3 = md(rr * rr - j - TWO * v, P), Y3 = md(rr * (v - X3) - TWO * s1 * j, P), Z3 = md(((A1[2] + A2[2]) * (A1[2] + A2[2]) - z11 - z22) * h, P); return [X3, Y3, Z3]; };
  const affine = function(R) { if (R[2] === Z0) return null; const zi = inv(R[2], P), zi2 = md(zi * zi, P); return [md(R[0] * zi2, P), md(R[1] * zi2 * zi, P)]; };
  const mul = function(k, Q) { let R = INF; for (let b = 255; b >= 0; b--) { R = dbl(R); if ((k >> B(b)) & ONE) R = add(R, Q); } return R; };
  const onCurve = function(x, y) { return x < P && y < P && md(y * y - (x * x * x - THREE * x + CB), P) === Z0; };
  const randScalar = function() { for (let t = 0; t < 10; t++) { const k = md(big(randomBytes_(32)), N); if (k !== Z0) return k; } throw new Error('rand'); };
  P256_ = { B: B, Z0: Z0, ONE: ONE, N: N, G: G, big: big, bytes32: bytes32, md: md, inv: inv, add: add, dbl: dbl, mul: mul, affine: affine, onCurve: onCurve, randScalar: randScalar };
  return P256_;
}
// Is `der` (ASN.1 DER) a valid ECDSA signature of msgHash by the public key (x, y)?
function p256Verify_(xBytes, yBytes, msgHash, der) {
  const L = p256Lib_(), B = L.B, Z0 = L.Z0, ONE = L.ONE, N = L.N;
  let p = 0; if (der[p++] !== 0x30) return false; p++; if (der[p++] !== 0x02) return false; const lr = der[p++]; const r = L.big(der.slice(p, p + lr)); p += lr;
  if (der[p++] !== 0x02) return false; const ls = der[p++]; const s = L.big(der.slice(p, p + ls));
  if (r <= Z0 || r >= N || s <= Z0 || s >= N) return false;
  const qx = L.big(xBytes), qy = L.big(yBytes);
  if (!L.onCurve(qx, qy)) return false; // the key must be on the curve
  const w = L.inv(s, N); if (w === Z0) return false;
  const e = L.big(msgHash), u1 = L.md(e * w, N), u2 = L.md(r * w, N), Q = [qx, qy, ONE], GQ = L.add(L.G, Q);
  let R = [ONE, ONE, Z0];
  for (let k = 255; k >= 0; k--) { R = L.dbl(R); const b1 = (u1 >> B(k)) & ONE, b2 = (u2 >> B(k)) & ONE; if (b1 === ONE && b2 === ONE) R = L.add(R, GQ); else if (b1 === ONE) R = L.add(R, L.G); else if (b2 === ONE) R = L.add(R, Q); }
  const A = L.affine(R); if (!A) return false;
  return L.md(A[0], N) === r;
}
// Sign msgHash with the private scalar d: the 64-byte r||s form (what a JSON Web Token uses).
function p256SignRaw_(d, msgHash) {
  const L = p256Lib_(), Z0 = L.Z0, N = L.N, e = L.big(msgHash);
  for (let t = 0; t < 10; t++) {
    const k = L.randScalar(), A = L.affine(L.mul(k, L.G)); if (!A) continue;
    const r = L.md(A[0], N); if (r === Z0) continue;
    const s = L.md(L.inv(k, N) * (e + r * d), N); if (s === Z0) continue;
    return L.bytes32(r).concat(L.bytes32(s));
  }
  throw new Error('sign');
}
// A new key pair: private scalar d (hex) and the public point (x, y as bytes).
function p256NewKey_() { const L = p256Lib_(), d = L.randScalar(), A = L.affine(L.mul(d, L.G)); return { d: d.toString(16), x: L.bytes32(A[0]), y: L.bytes32(A[1]) }; }

// ---- 1) after a password sign-in: «enable face / fingerprint on this phone?»
function handlePkRegOptions_(data) {
  return withAuth_(data, null, pkRegOptionsFor_);
}
function pkRegOptionsFor_(user) {
  const mine = readSheetAsObjects_(PASSKEY_SHEET_SAFE_()).rows.filter(function(r) { return r.Username === user.Username && r.Active === true; });
  return { success: true, challenge: pkNewChallenge_({ t: 'reg', u: user.Username }), rpName: 'MUKHAYYAM',
    userId: bytesToB64u_(sha256Bytes_(utf8Bytes_('mk:' + user.Username)).slice(0, 16)), userName: user.Username, displayName: user.FullName || user.Username,
    exclude: mine.map(function(r) { return String(r.CredId); }) };
}
function PASSKEY_SHEET_SAFE_() { passkeySheet_(); return PASSKEY_SHEET; }
function handlePkRegister_(data) {
  return withAuth_(data, null, function(user) {
    const fail = function(code) { return { success: false, code: code, error: 'تعذّر تفعيل الدخول بالوجه' + ' (' + code + ')' }; };
    const c = pkClientData_(data.clientDataJSON, 'webauthn.create'); if (!c) return fail('BAD_CLIENT_DATA');
    const ch = pkTakeChallenge_(c.challenge, 'reg'); if (!ch || ch.u !== user.Username) return fail('BAD_CHALLENGE');
    const rpId = pkRpIdOf_(c.origin); if (!rpId) return fail('BAD_ORIGIN');
    let att, ad; try { att = cborRead_(b64uToBytes_(data.attestationObject), 0)[0]; ad = parseAuthData_(att.authData); } catch (e) { return fail('BAD_ATTESTATION'); }
    if (!sameBytes_(ad.rpIdHash, sha256Bytes_(utf8Bytes_(rpId)))) return fail('BAD_RP');
    if (!(ad.flags & 0x01) || !(ad.flags & 0x04) || !ad.credId || !ad.cose) return fail('NO_USER_VERIFICATION'); // present AND verified (face / fingerprint / phone code)
    const k = ad.cose;
    if (k['1'] !== 2 || k['3'] !== -7 || k['-1'] !== 1 || !k['-2'] || !k['-3'] || k['-2'].length !== 32 || k['-3'].length !== 32) return fail('UNSUPPORTED_KEY');
    const credId = bytesToB64u_(ad.credId); if (credId !== String(data.credId || '').replace(/=+$/, '')) return fail('BAD_CRED_ID');
    const sh = passkeySheet_(), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const rows = readSheetAsObjects_(PASSKEY_SHEET).rows;
      if (rows.some(function(r) { return String(r.CredId) === credId; })) return { success: true, already: true };
      if (rows.filter(function(r) { return r.Username === user.Username && r.Active === true; }).length >= PASSKEY_MAX_PER_USER_) return { success: false, code: 'TOO_MANY', error: 'وصلت إلى ' + PASSKEY_MAX_PER_USER_ + ' أجهزة. اطلب من الإدارة إلغاء جهاز قديم.' };
      appendSafe_(sh, [credId, user.Username, bytesToB64u_(k['-2']), bytesToB64u_(k['-3']), rpId, ad.count, String(data.device || '').slice(0, 60), new Date(), '', true]);
    } finally { unlock_(lock); }
    writeAudit_(user.Username, 'PASSKEY_ADDED', user.Username, String(data.device || '').slice(0, 60));
    return { success: true };
  });
}

// ---- 2) the sign-in itself (no password)
function handlePkLoginOptions_(data) { return { success: true, challenge: pkNewChallenge_({ t: 'login' }) }; }
function handlePkLogin_(data) {
  const fail = function(code) { return { success: false, code: code, error: PK_ERR_ }; };
  const c = pkClientData_(data.clientDataJSON, 'webauthn.get'); if (!c) return fail('BAD_CLIENT_DATA');
  if (!pkLoginChallengeOk_(c.challenge)) return fail('BAD_CHALLENGE');
  const credId = String(data.credId || '').replace(/=+$/, '').slice(0, 400);
  const sh = passkeySheet_(), all = readSheetAsObjects_(PASSKEY_SHEET), row = all.rows.find(function(r) { return String(r.CredId) === credId; });
  if (!row || row.Active !== true) return fail('UNKNOWN_DEVICE');
  const rpId = pkRpIdOf_(c.origin); if (!rpId || rpId !== String(row.RpId)) return fail('BAD_ORIGIN');
  let ad, authBytes; try { authBytes = b64uToBytes_(data.authenticatorData); ad = parseAuthData_(authBytes); } catch (e) { return fail('BAD_AUTH_DATA'); }
  if (!sameBytes_(ad.rpIdHash, sha256Bytes_(utf8Bytes_(rpId)))) return fail('BAD_RP');
  if (!(ad.flags & 0x01) || !(ad.flags & 0x04)) return fail('NO_USER_VERIFICATION');
  const stored = Number(row.SignCount) || 0;
  if ((ad.count || stored) && ad.count <= stored) { writeAudit_(row.Username, 'PASSKEY_CLONE_SUSPECTED', row.Username, credId.slice(0, 12)); return fail('COUNTER'); } // a copied key: refused
  let ok = false;
  try { ok = p256Verify_(b64uToBytes_(row.PubX), b64uToBytes_(row.PubY), sha256Bytes_(authBytes.concat(sha256Bytes_(b64uToBytes_(data.clientDataJSON)))), b64uToBytes_(data.signature)); }
  catch (e) { return fail(String(e && e.message) === 'NO_BIGINT' ? 'UNSUPPORTED' : 'BAD_SIGNATURE'); }
  if (!ok) return fail('BAD_SIGNATURE');
  // the same account rules as the password, decided on a FRESH row under the lock
  const now = new Date(); let epoch = 0, user = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const fresh = readSheetAsObjects_(USERS_SHEET), cur = fresh.rows.find(function(r) { return r.Username === row.Username; });
    if (!cur) return fail('UNKNOWN_DEVICE');
    if (cur.Active !== true) return { success: false, code: 'DISABLED', error: 'Account disabled' };
    if (cur.LockedUntil && new Date(cur.LockedUntil) > now) return { success: false, code: 'LOCKED', error: 'Account temporarily locked. Try again later.' };
    if (deviceBlocks_(cur, data.deviceId, now)) { writeAudit_(cur.Username, 'LOGIN_BLOCKED_OTHER_DEVICE', cur.Username, 'passkey'); return { success: false, code: 'ALREADY_IN', error: SESSION_BUSY_MSG_ }; }
    writeLoginSuccessRow_(fresh.sheet, fresh.headers, cur, now);
    epoch = Number(cur.TokenEpoch) || 0; user = cur;
    const h = all.headers, ic = h.indexOf('SignCount'), il = h.indexOf('LastUsedAt');
    if (ic !== -1 && il !== -1) { sh.getRange(row._rowNumber, ic + 1, 1, 1).setValues([[ad.count]]); sh.getRange(row._rowNumber, il + 1, 1, 1).setValues([[now]]); }
  } finally { unlock_(lock); }
  noteDeviceInfo_(user.Username, data.deviceInfo);
  clearUsersCache_();
  const out = loginOut_(user, now, epoch, 'LOGIN_PASSKEY');
  out.via = 'passkey';
  return out;
}

// ---- 3) the administration: see and cancel a person's devices
function handlePkList_(data) {
  return withAuth_(data, requireAnyPerm_(['manage', 'support']), function() {
    const u = String(data.targetUsername || '');
    const rows = readSheetAsObjects_(PASSKEY_SHEET_SAFE_()).rows.filter(function(r) { return sameUsername_(r.Username, u) && r.Active === true; });
    return { success: true, devices: rows.map(function(r) { return { id: String(r.CredId), device: String(r.Device || ''), created: r.CreatedAt ? new Date(r.CreatedAt).toISOString() : '', lastUsed: r.LastUsedAt ? new Date(r.LastUsedAt).toISOString() : '' }; }) };
  });
}
function handlePkRevoke_(data) {
  return withAuth_(data, requireAnyPerm_(['manage', 'support']), function(admin) {
    const u = String(data.targetUsername || ''), id = String(data.credId || ''), all = data.all === true;
    const sh = passkeySheet_(), lock = LockService.getScriptLock();
    lock.waitLock(10000);
    let n = 0;
    try {
      const t = readSheetAsObjects_(PASSKEY_SHEET), ia = t.headers.indexOf('Active');
      t.rows.forEach(function(r) { if (sameUsername_(r.Username, u) && r.Active === true && (all || String(r.CredId) === id)) { sh.getRange(r._rowNumber, ia + 1, 1, 1).setValues([[false]]); n++; } });
    } finally { unlock_(lock); }
    if (n) writeAudit_(admin.Username, 'PASSKEY_REVOKED', u, n + ' device(s)');
    return { success: true, revoked: n };
  });
}
