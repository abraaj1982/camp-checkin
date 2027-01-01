// الرقم المدني في شاشة «حركة الطالب». ملف مستقل: حذفه يرجع كل شيء كما كان.
// Only who may read a student's history gets the number. Any error here leaves the history as it is.
try {
  const before = ACTIONS_.history;
  ACTIONS_.history = function (d) {
    const r = before(d);
    try {
      if (r && r.success) {
        const v = SpreadsheetApp.openById(getStudentSpreadsheetId_()).getSheetByName(REG_TAB_).getDataRange().getValues();
        const h = v[0].map(function (x) { return String(x).trim(); }), id = h.indexOf('الرقم'), c = h.indexOf('الرقم المدني');
        const row = id === -1 || c === -1 ? null : v.slice(1).filter(function (x) { return String(x[id]).trim() === r.student.id; })[0];
        r.student.civil = row ? String(row[c]).trim() : '';
      }
    } catch (e) { /* the history is still shown */ }
    return r;
  };
} catch (e) { /* the platform works as before */ }
