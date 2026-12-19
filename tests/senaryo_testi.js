/*
 * senaryo_testi.js — Uçtan uca testler (komut -> plan -> beceri -> simülasyon sürücüsü).
 * Çalıştırma:  node tests/senaryo_testi.js
 * Tarayıcı yok: animasyon anında biter, rastgelelik sabit tohumla gelir.
 */
var assert = require('assert');
var S = require('../js/sabitler.js');
var Dunya = require('../js/dunya.js');
var Beceriler = require('../js/beceriler.js');
var Yurutucu = require('../js/yurutucu.js');
var Sim = require('../js/surucu_sim.js');

function tohum(a) { // mulberry32: aynı tohum, aynı sayılar
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

// Test ortamı kurar (kapılar hep açık geçittir; 3. parametre eski testlerle uyum için duruyor)
function kur(ayar, tohumNo, kapilar, ozel) {
  var rastgele = tohum(tohumNo || 1);
  var d = Dunya.kur(rastgele);
  var ayarlar = Object.assign({}, S.VARSAYILAN_AYARLAR, ayar || {});
  var o = {
    d: d, gunluk: [], kayitlar: [], ayarlar: ayarlar, iptal: false,
    animSayisi: 0, iptalSonra: null
  };
  var sc = Object.assign({
    ayarlar: function () { return ayarlar; },
    rastgele: rastgele,
    olay: function (m) { o.gunluk.push(m); },
    iptal: function () { return o.iptal; }
  }, ozel || {});
  o.surucu = new Sim.SimSurucu(d, sc);
  o.ortam = {
    surucu: o.surucu, ayarlar: function () { return ayarlar; },
    gunluk: function (m) { o.gunluk.push(m); },
    kayitEt: function (k) { o.kayitlar.push(k); }
  };
  o.calistir = function (metin) { return Yurutucu.komutuCalistir(metin, o.ortam); };
  return o;
}
function metin(o) { return o.gunluk.join('\n'); }

var testler = [];
function test(ad, f) { testler.push([ad, f]); }

// ---------- Herhangi bir yere götürme / gitme ----------
function yakin(a, hucreler, mesafe) {
  var h = Dunya.hucre(a);
  return hucreler.some(function (c) { return Math.abs(c.x - h.x) + Math.abs(c.y - h.y) <= mesafe; });
}
test('beni küvete götür: robot ve kullanıcı küvetin yanına gelir', async function () {
  var o = kur({}, 3, 'acik');
  await o.calistir('beni küvete götür');
  assert.strictEqual(o.kayitlar.length, 1);
  assert.strictEqual(o.kayitlar[0].basari, true, metin(o));
  var kuvet = Dunya.aygitHucreleri(o.d, 'kuvet');
  assert.ok(yakin(o.d.robot, kuvet, 2), 'robot küvetin yanında olmalı');
  assert.ok(yakin(o.d.kullanici, kuvet, 3), 'kullanıcı küvetin yakınında olmalı');
});
test('bilinmeyen yer ya da eşya: görev yok, bilinenler söylenir', async function () {
  var o = kur({}, 3, 'acik');
  await o.calistir('beni bahçeye götür');
  await o.calistir('kalem getir');
  assert.strictEqual(o.kayitlar.length, 0);
  assert.ok(/küvet/.test(metin(o)) && /havlu/.test(metin(o)), metin(o));
});

test('tv aç / kapat', async function () {
  var o = kur({}, 2, 'acik');
  await o.calistir('tv yi aç');
  assert.strictEqual(o.d.aygitlar.tv.acik, true);
  await o.calistir('televizyonu kapat');
  assert.strictEqual(o.d.aygitlar.tv.acik, false);
  await o.calistir('televizyonu kapat'); // zaten kapalı: başarı sayılır
  assert.ok(o.kayitlar.every(function (k) { return k.basari; }));
});

test('ışık komutu bulunduğun odanın ışığını kapatır', async function () {
  var o = kur({}, 2, 'acik');
  await o.calistir('ışığı kapatır mısın');
  assert.strictEqual(o.d.odalar.salon.isik, false);   // kullanıcı salonda başlar
});

test('tüm ışıkları kapat', async function () {
  var o = kur({}, 4, 'kapali');
  await o.calistir('tüm ışıkları kapat');
  Object.keys(o.d.odalar).forEach(function (k) { assert.strictEqual(o.d.odalar[k].isik, false, k); });
  assert.strictEqual(o.kayitlar.length, 1);
  assert.ok(o.kayitlar[0].basari, metin(o));
});

// ---------- Yeni görevler ----------
test('beni yatak odasına götür: robot ve kullanıcı odaya varır', async function () {
  var o = kur({}, 13, 'kapali');
  await o.calistir('beni yatak odasına götür');
  assert.ok(o.kayitlar[0].basari, metin(o));
  var uh = Dunya.hucre(o.d.kullanici), rh = Dunya.hucre(o.d.robot);
  assert.strictEqual(Dunya.odaBul(o.d, uh.x, uh.y), 'yatak');
  assert.strictEqual(Dunya.odaBul(o.d, rh.x, rh.y), 'yatak');
});

test('beni salona götür: zaten salondaysan başarı sayılır, hareket yok', async function () {
  var o = kur({}, 13, 'kapali');
  var r0 = JSON.stringify(o.d.robot);
  await o.calistir('beni salona götür');
  assert.ok(o.kayitlar[0].basari);
  assert.strictEqual(JSON.stringify(o.d.robot), r0);
});

// ---------- Acil durdurma ----------
test('acil durdurma: plan ortasında robot durur, kayıt yazılmaz, sonraki iş çalışmaz', async function () {
  var sayac = 0, o;
  o = kur({}, 17, 'acik', {
    animasyon: async function (ms, fn, kontrol) {       // her animasyon bir tur bekler
      sayac++;
      if (sayac === 3) o.iptal = true;                  // 3. harekette düğmeye basıldı
      await Promise.resolve();
      kontrol(); fn(1);
    }
  });
  var s = await o.calistir('beni yatak odasına götür ve tv yi aç');
  assert.strictEqual(s.durduruldu, true);
  assert.strictEqual(o.kayitlar.length, 0, 'durdurulan görevin kaydı yazılmamalı');
  assert.ok(/ACİL DURDURMA/.test(metin(o)));
  var h = Dunya.hucre(o.d.robot);
  assert.strictEqual(o.d.robot.x, h.x + 0.5, 'robot hücre ortasına oturmalı');
  assert.strictEqual(o.d.aygitlar.tv.acik, false, 'sonraki görevler çalışmamalı');
  // Bayrak kalkınca robot yeniden komut alabilir
  o.iptal = false;
  await o.calistir('tv yi aç');
  assert.strictEqual(o.d.aygitlar.tv.acik, true);
});

// ---------- Beceri arayüzü ----------
test('beceri kataloğu kalan becerileri içerir (kol becerileri yok) ve sürücü arayüzü eksiksiz', async function () {
  var adlar = Beceriler.katalog().map(function (b) { return b.ad; });
  ['git', 'eslikEt', 'isik', 'tv']
    .forEach(function (a) { assert.ok(adlar.indexOf(a) >= 0, a + ' becerisi yok'); });
  ['tut', 'birak', 'kapakAc', 'kapiAc', 'kapiKapat', 'tekerlekleCek']
    .forEach(function (a) { assert.ok(adlar.indexOf(a) < 0, a + ' becerisi artık olmamalı'); });
  var o = kur();
  assert.deepStrictEqual(Beceriler.surucuDogrula(o.surucu), []);
  assert.deepStrictEqual(Beceriler.surucuDogrula({ algi: function () {} }).length, Beceriler.SURUCU_ARAYUZU.length - 1);
});

test('beceri girdisi doğrulanır', async function () {
  var o = kur();
  var r = await Beceriler.calistir('isik', { oda: 'salon' }, { surucu: o.surucu, gunluk: function () {} });
  assert.strictEqual(r.basari, false);
  assert.ok(/acik/.test(r.neden));
  r = await Beceriler.calistir('ucmakBecerisi', {}, { surucu: o.surucu, gunluk: function () {} });
  assert.strictEqual(r.basari, false);
});

// ---------- Dayanıklılık ----------
test('300 rastgele komut: hata fırlatmaz, robot hep geçerli hücrede kalır', async function () {
  var komutlar = ['kumandayı getir ve tv yi aç', 'su getir', 'ışığı kapat', 'tüm ışıkları aç', 'kapıyı kapat',
    'beni mutfağa götür', 'beni banyoya götür', 'beni salona götür', 'buzdolabını aç', 'mutfağa git', 'bana gel',
    'yatak odasının ışığını kapat', 'havlu ve ilaç getir', 'tv yi kapat'];
  var o = kur({}, 99);
  var r = tohum(7);
  for (var i = 0; i < 300; i++) {
    var k = komutlar[Math.floor(r() * komutlar.length)];
    await o.calistir(k);
    var h = Dunya.hucre(o.d.robot);
    assert.ok(Dunya.yurunebilir(o.d, h.x, h.y), 'robot duvarda: ' + k);
    assert.ok(o.d.robot.x >= 0 && o.d.robot.y >= 0);
  }
  assert.ok(o.kayitlar.length >= 100, 'kol gerektirmeyen komutlar kayıt yazmalı');
});

(async function () {
  var basarisiz = 0;
  for (var i = 0; i < testler.length; i++) {
    try { await testler[i][1](); console.log('  ok   ' + testler[i][0]); }
    catch (e) { basarisiz++; console.log('  HATA ' + testler[i][0] + '\n       ' + String(e.message).split('\n').join('\n       ')); }
  }
  console.log('\nSenaryo testi: ' + (testler.length - basarisiz) + '/' + testler.length + ' geçti');
  if (basarisiz) process.exit(1);
})();
