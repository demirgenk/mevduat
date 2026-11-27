(function () {
  'use strict';
  var C = window.MevduatCore;
  var SHEET_ID = '1Ds6yJIsk8VsTdnwyiZONUfKAPsGtrZKjP2G4YYy__Jg';
  var DEFAULTS = { s1: '1964695708', s2: '1413054098' };
  var S2_ALTS = ['Brüt Faiz / Pasif Bakiye', 'Brüt Faiz/Pasif Bakiye', 'Brüt Faiz Pasif Bakiye'];

  var $ = function (id) { return document.getElementById(id); };
  var nf0 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
  var nf1 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
  var nf2 = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  var state = { amount: 100000, sort: 'daily', g1: null, g2: null, ts: null, notice: [], loadingErr: null };

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  var cfg = lsGet('mevduat.cfg', DEFAULTS);
  state.amount = lsGet('mevduat.amount', 100000);
  state.sort = lsGet('mevduat.sort', 'daily');
  state.days = lsGet('mevduat.days', 30);
  state.custom = lsGet('mevduat.custom', []);

  /* ---------- Veri çekme ---------- */
  function sel(ref) { return /^\d+$/.test(ref) ? 'gid=' + ref : 'sheet=' + encodeURIComponent(ref); }
  function baseUrl(ref) { return 'https://docs.google.com/spreadsheets/d/' + SHEET_ID + '/gviz/tq?' + sel(ref) + '&_=' + Date.now(); }

  function timeout(ms) { var c = new AbortController(); setTimeout(function () { c.abort(); }, ms); return c.signal; }

  function jsonpGrid(url) {
    return new Promise(function (resolve, reject) {
      var cb = '__gv' + Date.now() + Math.floor(Math.random() * 1e6);
      var s = document.createElement('script');
      var done = function () { delete window[cb]; if (s.parentNode) s.parentNode.removeChild(s); clearTimeout(t); };
      var t = setTimeout(function () { done(); reject(new Error('zaman aşımı')); }, 15000);
      window[cb] = function (d) {
        done();
        try {
          var cols = d.table.cols.map(function (c) { return c.label || ''; });
          var rows = d.table.rows.map(function (r) {
            return (r.c || []).map(function (cell) {
              if (!cell) return '';
              if (typeof cell.v === 'number') return cell.v;
              return cell.v == null ? (cell.f || '') : cell.v;
            });
          });
          resolve([cols].concat(rows));
        } catch (e) { reject(e); }
      };
      s.onerror = function () { done(); reject(new Error('yüklenemedi')); };
      s.src = url + '&tqx=out:json;responseHandler:' + cb;
      document.head.appendChild(s);
    });
  }

  function fetchGrid(ref) {
    var url = baseUrl(ref);
    return fetch(url + '&tqx=out:csv', { cache: 'no-store', signal: timeout(15000) })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
      .then(function (t) {
        if (/^\s*<(!doctype|html)/i.test(t)) throw new Error('Tablo okunamadı (erişim izni?)');
        return C.parseCSV(t);
      })
      .catch(function () { return jsonpGrid(url); });
  }

  function sameGrid(a, b) { return a && b && JSON.stringify(a) === JSON.stringify(b); }

  function loadAll() {
    $('status').textContent = 'Veriler güncelleniyor…';
    $('refreshBtn').disabled = true;
    var p1 = fetchGrid(cfg.s1);
    var refs2 = cfg.s2 === DEFAULTS.s2 ? [cfg.s2].concat(S2_ALTS) : [cfg.s2];
    var p2 = refs2.reduce(function (chain, ref) {
      return chain.then(function (g) {
        if (g && C.buildSheet(g).groups.length && !sameGrid(g, state._lastG1)) return g;
        return fetchGrid(ref).catch(function () { return null; });
      });
    }, Promise.resolve(null));

    return p1.then(function (g1) {
      state._lastG1 = g1;
      return p2.then(function (g2) { return [g1, g2]; });
    }).then(function (res) {
      var g1 = res[0], g2 = res[1];
      state.notice = [];
      if (!C.buildSheet(g1).groups.length) throw new Error('1. sayfada tutar kademeleri bulunamadı.');
      if (!g2 || sameGrid(g1, g2)) {
        state.notice.push('2. sayfa (Brüt Faiz / Pasif Bakiye) okunamadı; yalnızca 1. sayfa kullanılıyor. Ayarlar’dan 2. sayfanın gid numarasını girin.');
        g2 = null;
      } else if (!C.buildSheet(g2).groups.length) {
        state.notice.push('2. sayfanın düzeni tanınamadı; pasif bakiye sütunu gösterilemiyor.');
        g2 = null;
      }
      state.g1 = g1; state.g2 = g2; state.ts = Date.now(); state.loadingErr = null;
      lsSet('mevduat.cache', { g1: g1, g2: g2, ts: state.ts });
    }).catch(function (e) {
      state.loadingErr = e.message || String(e);
    }).then(function () {
      $('refreshBtn').disabled = false;
      render();
    });
  }

  /* ---------- Görüntüleme ---------- */
  function modeTag(m) {
    return !m || m.mode === 'exact' ? '' : '<span class="tag">' + (m.mode === 'interp' ? 'tahmini' : 'yakın kademe') + '</span>';
  }

  function render() {
    var list = $('list');
    if (!state.g1 && !state.custom.length) {
      $('status').textContent = state.loadingErr ? 'Veri alınamadı: ' + state.loadingErr : 'Yükleniyor…';
      list.innerHTML = ''; $('unavailWrap').hidden = true; return;
    }
    var s1 = state.g1 ? C.buildSheet(state.g1) : null, s2 = state.g2 ? C.buildSheet(state.g2) : null;
    var amt = state.amount;
    var nb = $('notice');
    nb.hidden = !state.notice.length;
    nb.textContent = state.notice.join(' ');

    var when = state.ts ? new Date(state.ts).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    $('status').textContent = (!state.g1 ? 'Tablo verisi alınamadı, yalnızca kendi girişleriniz · ' : (state.loadingErr ? 'Çevrimdışı/yenilenemedi (kayıtlı veri) · ' : 'Güncel · ')) + when + ' · ' + nf0.format(amt) + ' ₺ · ' + nf0.format(state.days > 0 ? state.days : 30) + ' gün';

    if (!amt || amt <= 0) { list.innerHTML = ''; $('unavailWrap').hidden = true; return; }

    var days = state.days > 0 ? state.days : 30;
    var res = s1 ? C.computeAll(amt, s1, s2, days) : { ranked: [], unavailable: [], hasPasif: !!s2 };
    var own = state.custom.map(function (e) { return C.computeCustom(e, amt, days); });
    var ranked = C.sortItems(res.ranked.concat(own), state.sort);
    var best = ranked.length ? ranked[0].total : 0;

    list.innerHTML = ranked.map(function (x, i) {
      var pb = (x.extras || []).find(function (e) { return /pasif/i.test(e.label); });
      var cls = i === 0 ? 'c0' : 'c' + (((i - 1) % 6) + 1);
      var brut = x.pasif
        ? '<div class="rate"><span class="l">Brüt faiz</span><b>%' + nf2.format(x.pasif.v) + '</b>' + modeTag(x.pasif) + '</div>'
        : '<div class="rate na"><span class="l">Brüt faiz</span><b>' + (res.hasPasif ? 'veri yok' : '—') + '</b></div>';
      var gercek = '<div class="rate"><span class="l">Gerçek faiz (pasif)</span><b>%' + nf2.format(x.gross.v) + '</b>' + modeTag(x.gross) +
        (pb ? '<span class="pb">pasif ' + nf0.format(pb.v) + ' ₺</span>' : '') + '</div>';
      var net = '<div class="rate"><span class="l">Net faiz (stopaj)</span><b>%' + nf2.format(x.netRate) + '</b>' +
        '<span class="pb">stopaj %' + nf1.format(x.stopaj) + '</span></div>';
      var extras = (x.extras || []).filter(function (e) { return e !== pb && (!x.pasif || Math.abs(e.v - x.pasif.v) > 1e-9); });
      var ex = extras.length ? '<div class="more"><details><summary>2. sayfa detayı</summary>' +
        extras.map(function (e) { return esc(e.label.replace(/\(TL\)/g, '(₺)')) + ': <b>' + nf2.format(e.v) + '</b>'; }).join('<br>') + '</details></div>' : '';
      var diffCell = i === 0
        ? '<div><span class="l">Durum</span><b class="best">En yüksek</b></div>'
        : '<div><span class="l">1. banka farkı</span><b class="behind">−' + nf2.format(best - x.total) + ' ₺</b></div>';
      return '<li class="item ' + cls + '">' +
        '<div class="rank">' + (i + 1) + '</div>' +
        '<div class="name">' + esc(x.banka) + (x.custom ? '<span class="tag own">Kendi girişim</span>' : '') + '</div>' +
        '<div class="gain"><b>' + nf2.format(x.total) + ' ₺</b><small>' + nf0.format(days) + ' günde net</small></div>' +
        '<div class="sub">' + esc(x.hesap) +
          (x.sure ? '<div class="hg">Hoş geldin: ' + esc(x.sure) + '</div>' : '') +
          (x.shortWelcome ? '<span class="tag warn">hoş geldin ' + x.sureDays + ' gün; sonrası farklı olabilir</span>' : '') + '</div>' +
        '<div class="pills">' + brut + gercek + net + '</div>' +
        '<div class="stats">' +
          '<div><span class="l">Günlük net</span><b>' + nf2.format(x.daily) + ' ₺</b></div>' +
          '<div><span class="l">Yıllık net</span><b>' + nf0.format(x.yearly) + ' ₺</b></div>' +
          '<div><span class="l">Vergi (' + nf0.format(days) + ' gün)</span><b>−' + nf2.format(x.taxTotal) + ' ₺</b></div>' +
          diffCell + '</div>' +
        (x.custom ? '<div class="acts"><button data-act="edit" data-id="' + esc(x.id) + '">Düzenle</button><button data-act="del" data-id="' + esc(x.id) + '">Sil</button></div>' : '') + ex +
        '</li>';
    }).join('');

    var un = res.unavailable;
    $('unavailWrap').hidden = !un.length;
    $('unavailTitle').textContent = 'Bu tutarda veri/limit yok (' + un.length + ')';
    $('unavail').innerHTML = un.map(function (x) { return '<li>' + esc(x.banka) + ' — ' + esc(x.hesap) + '</li>'; }).join('');
  }

  /* ---------- Girdi ---------- */
  var input = $('amount');
  function fmtInput() {
    var d = input.value.replace(/\D/g, '').slice(0, 12);
    state.amount = d ? parseInt(d, 10) : 0;
    input.value = d ? nf0.format(state.amount) : '';
    lsSet('mevduat.amount', state.amount);
  }
  input.addEventListener('input', function () { fmtInput(); render(); });
  input.value = nf0.format(state.amount);

  var dInput = $('days');
  function syncDays() { document.querySelectorAll('[data-days]').forEach(function (b) { b.classList.toggle('on', +b.dataset.days === state.days); }); }
  dInput.value = state.days;
  dInput.addEventListener('input', function () {
    var d = dInput.value.replace(/\D/g, '').slice(0, 4);
    state.days = d ? Math.min(parseInt(d, 10), 3650) : 0;
    dInput.value = d ? String(state.days) : '';
    lsSet('mevduat.days', state.days); syncDays(); render();
  });
  document.querySelectorAll('[data-days]').forEach(function (b) {
    b.addEventListener('click', function () { state.days = +b.dataset.days; dInput.value = state.days; lsSet('mevduat.days', state.days); syncDays(); render(); });
  });
  syncDays();

  document.querySelectorAll('[data-sort]').forEach(function (b) {
    b.addEventListener('click', function () {
      state.sort = b.dataset.sort; lsSet('mevduat.sort', state.sort);
      syncSort(); render();
    });
  });
  function syncSort() {
    document.querySelectorAll('[data-sort]').forEach(function (b) { b.classList.toggle('on', b.dataset.sort === state.sort); });
  }
  syncSort();

  $('refreshBtn').addEventListener('click', loadAll);

  /* ---------- Ayarlar ---------- */
  var dlg = $('settings');
  $('settingsBtn').addEventListener('click', function () { $('cfg1').value = cfg.s1; $('cfg2').value = cfg.s2; dlg.showModal(); });
  $('cfgSave').addEventListener('click', function () {
    cfg = { s1: $('cfg1').value.trim() || DEFAULTS.s1, s2: $('cfg2').value.trim() || DEFAULTS.s2 };
    lsSet('mevduat.cfg', cfg); dlg.close(); loadAll();
  });
  $('cfgReset').addEventListener('click', function () { $('cfg1').value = DEFAULTS.s1; $('cfg2').value = DEFAULTS.s2; });

  /* ---------- Kendi oranlarım ---------- */
  var cdlg = $('customDlg'), editingId = null;
  function numOf(id) { return C.parseNum($(id).value.replace(/[^\d,.\-]/g, '')); }
  function fmtVal(v) { return v == null || v === 0 ? '' : String(v).replace('.', ','); }
  function readForm() {
    var brut = numOf('cBrut');
    if (brut == null || brut <= 0 || brut > 300) return { err: 'Brüt faiz oranını girin (örn. 43,00).' };
    var pv = numOf('cPasif');
    if ($('cPasif').value.trim() && pv == null) return { err: 'Pasif bakiye geçersiz.' };
    var pr = numOf('cPasifRate');
    if ($('cPasifRate').value.trim() && pr == null) return { err: 'Pasif faiz oranı geçersiz.' };
    var st = numOf('cStopaj');
    if (st == null) st = 17.5;
    if (st < 0 || st > 100) return { err: 'Stopaj 0 ile 100 arasında olmalı.' };
    var sure = numOf('cSure');
    return { entry: {
      id: editingId || ('c' + Date.now()), name: $('cName').value.trim() || 'Özel oran', brut: brut,
      pasifVal: pv || 0, pasifUnit: $('cPasifUnit').value, pasifRate: pr || 0, stopaj: st, sure: sure > 0 ? Math.round(sure) : null
    } };
  }
  function updatePreview() {
    var f = readForm(), pv = $('cPreview');
    var days = state.days > 0 ? state.days : 30;
    if (f.err || !state.amount) { pv.hidden = true; return; }
    var c = C.computeCustom(f.entry, state.amount, days);
    var over = f.entry.pasifUnit === 'try' && f.entry.pasifVal > state.amount;
    pv.hidden = false;
    pv.innerHTML = nf0.format(state.amount) + ' ₺ için: gerçek faiz <b>%' + nf2.format(c.gross.v) + '</b> · net faiz <b>%' + nf2.format(c.netRate) +
      '</b><br>' + nf0.format(days) + ' günde net <b>' + nf2.format(c.total) + ' ₺</b> (günlük ' + nf2.format(c.daily) + ' ₺)' +
      (over ? '<br>Pasif bakiye tutardan büyük, tutar kadar sayıldı.' : '');
  }
  function openForm(entry) {
    editingId = entry ? entry.id : null;
    $('customTitle').textContent = entry ? 'Girişi düzenle' : 'Kendi oranımı ekle';
    $('cName').value = entry ? entry.name : '';
    $('cBrut').value = entry ? fmtVal(entry.brut) : '';
    $('cPasif').value = entry ? fmtVal(entry.pasifVal) : '';
    $('cPasifUnit').value = entry ? entry.pasifUnit : 'try';
    $('cPasifRate').value = entry ? fmtVal(entry.pasifRate) : '';
    $('cStopaj').value = entry ? fmtVal(entry.stopaj) : '17,5';
    $('cSure').value = entry && entry.sure ? entry.sure : '';
    $('cErr').hidden = true;
    updatePreview();
    cdlg.showModal();
  }
  $('addBtn').addEventListener('click', function () { openForm(null); });
  $('cCancel').addEventListener('click', function () { cdlg.close(); });
  ['cName', 'cBrut', 'cPasif', 'cPasifUnit', 'cPasifRate', 'cStopaj', 'cSure'].forEach(function (id) {
    $(id).addEventListener('input', updatePreview);
  });
  $('cSave').addEventListener('click', function () {
    var f = readForm();
    if (f.err) { $('cErr').textContent = f.err; $('cErr').hidden = false; return; }
    var i = state.custom.findIndex(function (e) { return e.id === f.entry.id; });
    if (i >= 0) state.custom[i] = f.entry; else state.custom.push(f.entry);
    lsSet('mevduat.custom', state.custom);
    cdlg.close(); render();
  });
  $('list').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]');
    if (!b) return;
    var id = b.dataset.id, e = state.custom.find(function (c) { return c.id === id; });
    if (!e) return;
    if (b.dataset.act === 'edit') openForm(e);
    else if (confirm('“' + e.name + '” girişini silmek istiyor musunuz?')) {
      state.custom = state.custom.filter(function (c) { return c.id !== id; });
      lsSet('mevduat.custom', state.custom); render();
    }
  });

  /* ---------- PWA ---------- */
  var deferred;
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', function () {
    if (!deferred) return; deferred.prompt(); deferred.userChoice.then(function () { deferred = null; $('installBtn').hidden = true; });
  });
  if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });

  /* ---------- Başlangıç: önce kayıtlı veri, sonra canlı ---------- */
  var cache = lsGet('mevduat.cache', null);
  if (cache && cache.g1) { state.g1 = cache.g1; state.g2 = cache.g2; state.ts = cache.ts; render(); }
  if (!cache && state.custom.length) render();
  loadAll();
})();
