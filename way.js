// The road of a bus on the way home, as one line: how much is done, how much is left, and when it arrives.
// Used by the supervisor's screen and the leader's map. Only positions the page already has; nothing is sent anywhere.
// The end is only an AREA (rounded, about 1 km) and has no name: this file is public, and it is where children are handed over.
var MKWay = (function () {
  var HOME = { lat: 23.58, lng: 58.44, ar: 'نقطة الوصول', en: 'Arrival point' }, ROAD = 1.25; // straight line x 1.25 = about the road
  function dist(a, b) { var r = Math.PI / 180, x = Math.pow(Math.sin((b.lat - a.lat) * r / 2), 2) + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.pow(Math.sin((b.lng - a.lng) * r / 2), 2); return 2 * 6371000 * Math.asin(Math.sqrt(x)); }
  // from: where it left (the camp); pos: where it is; speed: metres a second now (or null); since: when it left (ms)
  function calc(from, pos, speed, since) {
    if (!pos || !isFinite(pos.lat) || !isFinite(pos.lng)) return null;
    var left = dist(pos, HOME) * ROAD, total = from ? dist(from, HOME) * ROAD : 0, done = Math.max(0, total - left), secs = since ? (Date.now() - since) / 1000 : 0;
    var avg = secs > 300 && done > 2000 ? done / secs : 16.7; // the speed of this journey so far; before that about 60 km/h
    if (speed > 45) speed = null; // a jump of the GPS is not a speed
    var v = Math.min(27.8, Math.max(5.6, speed > 3 ? (speed + avg) / 2 : avg)); // a red light does not make it «arrive tomorrow»
    return { left: left, pct: total > 1000 ? Math.max(0, Math.min(99, Math.round(done / total * 100))) : null, min: Math.max(1, Math.round(left / v / 60)), kmh: speed === null || speed === undefined || !isFinite(speed) || speed < 0 || speed > 45 ? null : Math.round(speed * 3.6) };
  }
  function bar(w, en, title, old) {
    if (!w) return '';
    var p = w.pct === null ? 0 : w.pct, t = new Date(Date.now() + w.min * 60000 + 4 * 3600000).toISOString().slice(11, 16);
    var box = function (v, n) { return '<div style="flex:1;text-align:center;min-width:64px"><b style="font-size:18px">' + v + '</b><div style="font-size:12px;opacity:.8">' + n + '</div></div>'; };
    return '<div class="way" style="margin-top:10px">' + (title ? '<div style="font-weight:800;margin-bottom:4px">' + title + '</div>' : '') +
      '<div style="position:relative;height:30px;margin:0 14px"><div style="position:absolute;inset:12px 0 auto 0;height:8px;border-radius:9px;background:rgba(55,42,37,.2)"></div><div class="wayFill" style="position:absolute;top:12px;inset-inline-start:0;height:8px;border-radius:9px;background:#1F7A45;width:' + p + '%"></div><div style="position:absolute;top:0;inset-inline-start:calc(' + p + '% - 14px);font-size:24px;line-height:30px">🚌</div></div>' +
      '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>⛺ ' + (en ? 'Camp' : 'المخيم') + '</span>' + (w.pct === null ? '' : '<span>' + p + '%</span>') + '<span>🏁 ' + (en ? HOME.en : HOME.ar) + '</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' + box('<bdi>' + (w.left / 1000).toFixed(w.left < 10000 ? 1 : 0) + '</bdi>', en ? 'km left' : 'كم متبقٍّ') + box('<bdi>' + w.min + '</bdi>', en ? 'min left' : 'دقيقة متبقية') + box('<bdi>' + t + '</bdi>', en ? 'expected' : 'الوصول المتوقع') + (w.kmh === null ? '' : box('<bdi>' + w.kmh + '</bdi>', en ? 'km/h now' : 'كم/س الآن')) + '</div>' +
      (old ? '<div style="font-size:12.5px;font-weight:700;margin-top:6px;color:#B3261E">⚠ ' + old + '</div>' : '') + '<div style="font-size:12px;opacity:.75;margin-top:4px">' + (en ? 'Approximate, from the position and the speed.' : 'تقريبي، حسب الموقع والسرعة.') + '</div></div>';
  }
  return { home: HOME, dist: dist, calc: calc, bar: bar };
})();
