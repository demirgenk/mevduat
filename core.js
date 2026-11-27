/* Mevduat Karşılaştır — çekirdek mantık (tarayıcıda ve Node'da çalışır) */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.MevduatCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var lc = function (s) { return String(s == null ? '' : s).toLocaleLowerCase('tr'); };

  /* ---------- CSV ---------- */
  function parseCSV(text) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cur); cur = ''; rows.push(row); row = [];
      } else cur += c;
    }
    if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  /* ---------- Türkçe sayı ayrıştırma: "1.073,63" "38,00" "9.999" "-" ---------- */
  function parseNum(x) {
    if (typeof x === 'number') return isFinite(x) ? x : null;
    if (x == null) return null;
    var s = String(x).trim().replace(/[%₺\s]|TL/g, '');
    if (!s || s === '-' || s === '–' || s === '—') return null;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    var n = parseFloat(s);
    return isNaN(n) ? null : n;
  }

  /* ---------- Başlık: "Akbank / Serbest Plus / (sınırsız)" ---------- */
  function parseBankHeader(h) {
    var raw = String(h || '').replace(/ /g, ' ').trim();
    var parts = raw.split(/\s*[\r\n]+\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (parts.length < 2) parts = raw.split(/\s{2,}/).map(function (s) { return s.trim(); }).filter(Boolean);
    var sure = '';
    if (parts.length === 1) {
      var m = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(parts[0]);
      if (m) { parts = [m[1]]; sure = m[2]; }
    } else {
      var last = parts[parts.length - 1];
      if (/^\(.*\)$/.test(last)) { sure = last.slice(1, -1); parts.pop(); }
    }
    return {
      banka: parts[0] || raw,
      hesap: parts.slice(1).join(' '),
      sure: sure,
      key: lc(parts.join(' ')).replace(/\s+/g, ' ').trim()
    };
  }

  /* ---------- Sayfayı yapıya çevir ---------- */
  function buildSheet(grid) {
    var empty = { banks: [], groups: [], tiers: [], stopaj: [] };
    if (!grid || !grid.length) return empty;

    var hr = -1, best = 0, r, c;
    for (r = 0; r < Math.min(6, grid.length); r++) {
      var n = 0, rw = grid[r] || [];
      for (c = 2; c < rw.length; c++) {
        var t = String(rw[c] == null ? '' : rw[c]).trim();
        if (t.length > 3 && parseNum(t) == null) n++;
      }
      if (n > best) { best = n; hr = r; }
    }
    if (hr < 0) return empty;

    var header = grid[hr], banks = [];
    for (c = 2; c < header.length; c++) {
      var h = String(header[c] == null ? '' : header[c]).trim();
      if (h.length > 3 && parseNum(h) == null) {
        var b = parseBankHeader(h); b.col = c; banks.push(b);
      }
    }

    var groups = [], cur = null, stopaj = [];
    for (r = hr + 1; r < grid.length; r++) {
      var row = grid[r] || [];
      var label = String(row[1] == null ? '' : row[1]).trim();
      var amt = parseNum(row[0]);
      if (/stopaj/i.test(label)) {
        var val = null;
        for (c = 2; c < row.length && val == null; c++) val = parseNum(row[c]);
        stopaj.push({ label: label, value: val });
        cur = null; continue;
      }
      if (amt != null && amt > 0) { cur = { amount: amt, rows: [] }; groups.push(cur); }
      if (!cur) continue;
      var allBlank = true;
      for (c = 2; c < row.length; c++) if (String(row[c] == null ? '' : row[c]).trim() !== '') { allBlank = false; break; }
      if (!label && allBlank) continue;
      cur.rows.push({ label: label, vals: banks.map(function (bk) { return parseNum(row[bk.col]); }) });
    }
    groups.sort(function (a, b) { return a.amount - b.amount; });
    return { banks: banks, groups: groups, tiers: groups.map(function (g) { return g.amount; }), stopaj: stopaj };
  }

  /* Her banka için kademe başına tek değer dizisi; testler sırayla denenir */
  function series(sheet, tests) {
    for (var t = 0; t < tests.length; t++) {
      var s = sheet.banks.map(function (_, bi) {
        return sheet.groups.map(function (g) {
          var row = g.rows.find(function (x) { return tests[t](lc(x.label)); });
          return row ? row.vals[bi] : null;
        });
      });
      var any = s.some(function (a) { return a.some(function (v) { return v != null; }); });
      if (any) return s;
    }
    return sheet.banks.map(function () { return sheet.groups.map(function () { return null; }); });
  }

  /* ---------- Tutara göre değer: tam kademe / enterpolasyon / yaklaşık ---------- */
  function interp(tiers, vals, A) {
    var n = tiers.length;
    if (!n) return null;
    var near = -1;
    for (var k = 0; k < n; k++) if (Math.abs(A - tiers[k]) <= Math.max(1, tiers[k] * 0.0005)) { near = k; break; }
    if (near >= 0) return vals[near] != null ? { v: vals[near], mode: 'exact' } : null;
    if (A < tiers[0]) return vals[0] != null ? { v: vals[0], mode: 'approx' } : null;
    if (A > tiers[n - 1]) return vals[n - 1] != null ? { v: vals[n - 1], mode: 'approx' } : null;
    var i = 0;
    while (tiers[i + 1] < A) i++;
    var a = vals[i], b = vals[i + 1];
    if (a != null && b != null) {
      var t = (A - tiers[i]) / (tiers[i + 1] - tiers[i]);
      return { v: a + (b - a) * t, mode: 'interp' };
    }
    var cand = (A - tiers[i]) <= (tiers[i + 1] - A) ? a : b;
    return cand != null ? { v: cand, mode: 'approx' } : null;
  }

  function median(a) {
    if (!a.length) return null;
    var s = a.slice().sort(function (x, y) { return x - y; }), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  /* Net/brüt oranını tablodan türet (stopaj bankaya/ürüne göre değişiyor: %17,5 ya da %15) */
  function netRatio(tiers, gross, net) {
    var rs = [];
    for (var i = 0; i < tiers.length; i++) {
      if (gross[i] != null && net[i] != null && gross[i] > 0) {
        var base = tiers[i] * gross[i] / 100 / 365;
        if (base > 0) rs.push(net[i] / base);
      }
    }
    var r = median(rs);
    if (r == null || r < 0.6 || r > 1.01) return 0.825;
    [0.825, 0.85, 1].forEach(function (c) { if (Math.abs(r - c) < 0.004) r = c; });
    return r;
  }

  /* ---------- Ana hesap ---------- */
  function computeAll(amount, s1, s2, days) {
    days = days > 0 ? days : 30;
    var grossS = series(s1, [
      function (l) { return l.indexOf('gerçek') >= 0 && l.indexOf('brüt') >= 0; },
      function (l) { return l.indexOf('brüt') >= 0; }
    ]);
    var netS = series(s1, [function (l) { return l.indexOf('net') >= 0; }]);

    var s2ok = s2 && s2.banks.length && s2.groups.length;
    var pasifS = null, extraLabels = [];
    if (s2ok) {
      pasifS = series(s2, [
        function (l) { return l.indexOf('brüt') >= 0 && l.indexOf('gerçek') < 0; },
        function (l) { return l.indexOf('faiz') >= 0 && l.indexOf('gerçek') < 0; },
        function () { return true; }
      ]);
      var seen = {};
      s2.groups.forEach(function (g) { g.rows.forEach(function (r) { if (r.label && !seen[r.label]) { seen[r.label] = 1; extraLabels.push(r.label); } }); });
    }

    var s2index = {};
    if (s2ok) s2.banks.forEach(function (b, i) { s2index[b.key] = i; });

    var items = s1.banks.map(function (b, bi) {
      var g = interp(s1.tiers, grossS[bi], amount);
      var ratio = netRatio(s1.tiers, grossS[bi], netS[bi]);

      var pi = -1;
      if (s2ok) {
        if (s2index[b.key] != null) pi = s2index[b.key];
        else if (s2.banks.length === s1.banks.length) pi = bi;
      }
      var p = null, extras = [];
      if (pi >= 0) {
        p = interp(s2.tiers, pasifS[pi], amount);
        extraLabels.forEach(function (lab) {
          var vals = s2.groups.map(function (gr) {
            var row = gr.rows.find(function (x) { return x.label === lab; });
            return row ? row.vals[pi] : null;
          });
          var e = interp(s2.tiers, vals, amount);
          if (e) extras.push({ label: lab, v: e.v });
        });
      }

      var item = { banka: b.banka, hesap: b.hesap, sure: b.sure, key: b.key, gross: g, pasif: p, extras: extras, netRatio: ratio, daily: null };
      if (g) {
        item.daily = amount * g.v / 100 / 365 * ratio;
        item.total = item.daily * days;
        item.stopaj = (1 - ratio) * 100;
        item.grossTotal = amount * g.v / 100 / 365 * days;
        item.taxTotal = item.grossTotal - item.total;
        item.netRate = g.v * ratio;
        item.days = days;
        item.yearly = item.daily * 365;
        var dm = /(\d+)/.exec(b.sure || '');
        item.sureDays = dm ? parseInt(dm[1], 10) : Infinity;
        item.shortWelcome = item.sureDays < days;
      }
      return item;
    });

    return {
      ranked: items.filter(function (x) { return x.gross; }),
      unavailable: items.filter(function (x) { return !x.gross; }),
      hasPasif: !!s2ok
    };
  }

  /* Kullanıcının kendi girdiği oran: ((tutar − pasif) × brüt + pasif × pasif faizi) ÷ tutar */
  function computeCustom(e, amount, days) {
    days = days > 0 ? days : 30;
    var pv = Math.max(e.pasifVal || 0, 0);
    var P = e.pasifUnit === 'pct' ? amount * Math.min(pv, 100) / 100 : Math.min(pv, amount);
    var pr = e.pasifRate || 0;
    var st = e.stopaj == null ? 17.5 : e.stopaj;
    var real = amount > 0 ? ((amount - P) * e.brut + P * pr) / amount : 0;
    var daily = amount * real / 100 / 365 * (1 - st / 100);
    var grossDaily = amount * real / 100 / 365;
    var sureDays = e.sure > 0 ? e.sure : Infinity;
    return {
      custom: true, id: e.id, banka: e.name || 'Özel oran', hesap: '', sure: e.sure > 0 ? e.sure + ' gün' : '',
      gross: { v: real, mode: 'exact' }, pasif: { v: e.brut, mode: 'exact' },
      extras: [{ label: 'Pasif Bakiye (TL)', v: P }], pasifTL: P,
      netRatio: 1 - st / 100, stopaj: st, netRate: real * (1 - st / 100),
      daily: daily, total: daily * days, days: days, yearly: daily * 365,
      grossTotal: grossDaily * days, taxTotal: (grossDaily - daily) * days,
      sureDays: sureDays, shortWelcome: sureDays < days
    };
  }

  function sortItems(list, by) {
    var f = by === 'gross' ? function (x) { return x.gross.v; }
          : by === 'pasif' ? function (x) { return x.pasif ? x.pasif.v : -Infinity; }
          : function (x) { return x.total; };
    return list.slice().sort(function (a, b) { return f(b) - f(a) || b.total - a.total; });
  }

  return { parseCSV: parseCSV, parseNum: parseNum, parseBankHeader: parseBankHeader, buildSheet: buildSheet, interp: interp, computeAll: computeAll, computeCustom: computeCustom, sortItems: sortItems };
});
