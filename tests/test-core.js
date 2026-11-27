const assert = require('assert');
const C = require('../core.js');

// Gerçek tablodan alınmış örnek (Akbank, Aktif Bank, ColendiBank) — CSV, Türkçe sayı biçimiyle
const csv = [
  '"Anapara (TL)","Banka/Firma\nHesap\nHoş Geldin Faizi Süresi","Akbank\nSerbest Plus\n(sınırsız)","Aktif Bank\nN Kolay Bono\n(sınırsız)","ColendiBank\nKazandıran Hesap\n(sınırsız)"',
  '"9.999","Gerçek Brüt Faiz Oranı (%)","-","38,00","40,50"',
  '"","Günlük Net Faiz Getirisi (TL)","-","8,85","9,15"',
  '"24.999","Gerçek Brüt Faiz Oranı (%)","34,20","38,00","40,50"',
  '"","Günlük Net Faiz Getirisi (TL)","19,32","22,12","22,88"',
  '"49.999","Gerçek Brüt Faiz Oranı (%)","34,20","38,00","40,50"',
  '"","Günlük Net Faiz Getirisi (TL)","38,65","44,25","45,77"',
  '"3.499.999","Gerçek Brüt Faiz Oranı (%)","34,20","","40,50"',
  '"","Günlük Net Faiz Getirisi (TL)","2.705,55","","3.203,94"',
  '"","","","",""',
  '"","Günlük Vadeli Hesap Stopaj Oranı (%)","17,50","",""',
  '"","Günlük Bono Stopaj Oranı (%)","15,00","",""'
].join('\n');

const grid = C.parseCSV(csv);
const s1 = C.buildSheet(grid);

assert.strictEqual(s1.banks.length, 3);
assert.deepStrictEqual(s1.tiers, [9999, 24999, 49999, 3499999]);
assert.strictEqual(s1.banks[1].banka, 'Aktif Bank');
assert.strictEqual(s1.banks[1].hesap, 'N Kolay Bono');
assert.strictEqual(s1.banks[1].sure, 'sınırsız');
assert.strictEqual(s1.stopaj.length, 2);
assert.strictEqual(C.parseNum('1.073,63'), 1073.63);
assert.strictEqual(C.parseNum('9.999'), 9999);
assert.strictEqual(C.parseNum('-'), null);

// 10.000 TL -> 9.999 kademesi (tam eşleşme). Colendi tablodaki 9,15 TL ile aynı çıkmalı.
let r = C.computeAll(10000, s1, null);
const col = r.ranked.find(x => x.banka === 'ColendiBank');
assert(Math.abs(col.daily - 9.15) < 0.02, 'Colendi 10k günlük: ' + col.daily);
const akt = r.ranked.find(x => x.banka === 'Aktif Bank');
assert(Math.abs(akt.daily - 8.85) < 0.02, 'Aktif 10k günlük: ' + akt.daily);   // bono, %15 stopaj
assert.strictEqual(akt.netRatio, 0.85);
assert.strictEqual(r.unavailable.map(x => x.banka)[0], 'Akbank');             // 9.999'da "-"
assert.strictEqual(C.sortItems(r.ranked, 'daily')[0].banka, 'ColendiBank');

// 25.000 -> 24.999 kademesi: Akbank 19,32
r = C.computeAll(25000, s1, null);
const akb = r.ranked.find(x => x.banka === 'Akbank');
assert(Math.abs(akb.daily - 19.32) < 0.02, 'Akbank 25k: ' + akb.daily);
assert.strictEqual(akb.netRatio, 0.825);

// 37.500 -> enterpolasyon (iki kademe arası)
r = C.computeAll(37500, s1, null);
assert.strictEqual(r.ranked.find(x => x.banka === 'Akbank').gross.mode, 'interp');

// Aktif Bank 3,5M'de limit dışı ("" boş) -> yaklaşık olarak kullanılmamalı
r = C.computeAll(3500000, s1, null);
assert(r.unavailable.some(x => x.banka === 'Aktif Bank'));

// 2. sayfa: aynı düzende, farklı etiketler
const csv2 = [
  '"Anapara (TL)","Banka/Firma\nHesap\nHoş Geldin Faizi Süresi","Akbank\nSerbest Plus\n(sınırsız)","Aktif Bank\nN Kolay Bono\n(sınırsız)","ColendiBank\nKazandıran Hesap\n(sınırsız)"',
  '"9.999","Brüt Faiz Oranı (%)","-","38,00","40,50"',
  '"","Pasif Bakiye (TL)","-","0","0"',
  '"24.999","Brüt Faiz Oranı (%)","34,20","38,00","40,50"',
  '"","Pasif Bakiye (TL)","0","0","0"'
].join('\n');
const s2 = C.buildSheet(C.parseCSV(csv2));
r = C.computeAll(25000, s1, s2);
assert(r.hasPasif);
const c2 = r.ranked.find(x => x.banka === 'ColendiBank');
assert.strictEqual(c2.pasif.v, 40.5);
assert(c2.extras.length >= 1);

// Sıralama: pasif bakiyeye göre
assert.strictEqual(C.sortItems(r.ranked, 'pasif')[0].banka, 'ColendiBank');

console.log('Tüm testler geçti');

// Gerçek 2. sayfa verisi (gid=1413054098): Pasif Bakiye TL satırı
const csv3 = [
  '"Anapara (TL)","Banka/Firma\nHesap\nHoş Geldin Faizi Süresi","Akbank\nSerbest Plus\n(sınırsız)","Aktif Bank\nN Kolay Bono\n(sınırsız)","ColendiBank\nKazandıran Hesap\n(sınırsız)"',
  '"9.999","Brüt Faiz Oranı (%)","","37,00","43,00"',
  '"","Pasif Bakiye (TL)","","0","1.000"',
  '"24.999","Brüt Faiz Oranı (%)","37,50","37,00","43,00"',
  '"","Pasif Bakiye (TL)","2.499,90","0","2.500"'
].join('\n');
const s3 = C.buildSheet(C.parseCSV(csv3));
r = C.computeAll(10000, s1, s3);
const c3 = r.ranked.find(x => x.banka === 'ColendiBank');
assert.strictEqual(c3.pasif.v, 43);
assert.strictEqual(c3.extras.find(e => /pasif/i.test(e.label)).v, 1000);
assert.strictEqual(r.ranked.find(x => x.banka === 'Aktif Bank').pasif.v, 37);
console.log('2. sayfa testi geçti');

// Gün sayısına göre hesap
r = C.computeAll(10000, s1, null, 45);
const cc = r.ranked.find(x => x.banka === 'ColendiBank');
assert(Math.abs(cc.total - cc.daily * 45) < 1e-9);
assert.strictEqual(cc.shortWelcome, false);               // sınırsız
r = C.computeAll(10000, s1, null, 90);
assert.strictEqual(C.sortItems(r.ranked, 'daily')[0].banka, 'ColendiBank');
const csv4 = csv.replace('Akbank\nSerbest Plus\n(sınırsız)', 'Akbank\nSerbest Plus\n(45 gün)');
r = C.computeAll(25000, C.buildSheet(C.parseCSV(csv4)), null, 90);
const ak = r.ranked.find(x => x.banka === 'Akbank');
assert.strictEqual(ak.sureDays, 45); assert.strictEqual(ak.shortWelcome, true);
r = C.computeAll(25000, C.buildSheet(C.parseCSV(csv4)), null, 30);
assert.strictEqual(r.ranked.find(x => x.banka === 'Akbank').shortWelcome, false);
console.log('Gün sayısı testi geçti');

// Vergi ve net faiz
r = C.computeAll(100000, s1, null, 365);
const ct = r.ranked.find(x => x.banka === 'ColendiBank');
assert(Math.abs(ct.stopaj - 17.5) < 1e-6, 'stopaj ' + ct.stopaj);
assert(Math.abs(ct.grossTotal - ct.total - ct.taxTotal) < 1e-6);
assert(Math.abs(ct.taxTotal - ct.grossTotal * 0.175) < 1e-6);
assert(Math.abs(ct.netRate - 40.5 * 0.825) < 1e-6);
assert.strictEqual(ct.real, undefined);
console.log('Vergi/net faiz testi geçti');

// Kendi girişim: formül, tablodaki gerçek verilerle doğrulama
let cu = C.computeCustom({ id: 'x', name: 'Colendi', brut: 43, pasifVal: 1000, pasifUnit: 'try', pasifRate: 18, stopaj: 17.5 }, 9999, 30);
assert(Math.abs(cu.gross.v - 40.5) < 0.01, 'Colendi gerçek: ' + cu.gross.v);                // tablo: 40,50
assert(Math.abs(cu.daily - 9.15) < 0.02, 'Colendi günlük: ' + cu.daily);                    // tablo: 9,15
cu = C.computeCustom({ id: 'y', name: 'Getirfinans', brut: 40, pasifVal: 2500, pasifUnit: 'try', pasifRate: 3 }, 9999, 30);
assert(Math.abs(cu.gross.v - 30.75) < 0.01, 'Getirfinans gerçek: ' + cu.gross.v);           // tablo: 30,75
cu = C.computeCustom({ id: 'z', name: 'Pct', brut: 40, pasifVal: 10, pasifUnit: 'pct', pasifRate: 0, stopaj: 15 }, 100000, 90);
assert(Math.abs(cu.pasifTL - 10000) < 1e-9 && Math.abs(cu.gross.v - 36) < 1e-9);
assert(Math.abs(cu.netRate - 36 * 0.85) < 1e-9 && Math.abs(cu.total - cu.daily * 90) < 1e-9);
cu = C.computeCustom({ id: 'w', name: 'Aşırı', brut: 40, pasifVal: 999999, pasifUnit: 'try' }, 1000, 30);
assert.strictEqual(cu.pasifTL, 1000);                                                      // tutarı aşamaz
// tablo satırlarıyla birlikte sıralanabilmeli
r = C.computeAll(10000, s1, null, 30);
const mixed = C.sortItems(r.ranked.concat([C.computeCustom({ id: 'm', name: 'Benim', brut: 60, pasifVal: 0, pasifUnit: 'try' }, 10000, 30)]), 'daily');
assert.strictEqual(mixed[0].banka, 'Benim');
console.log('Özel giriş testi geçti');
