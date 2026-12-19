/*
 * plan_testi.js — Ev planı → ızgara dünyası çevirisi testi.
 * Çalıştırma:  node tests/plan_testi.js
 */
var assert = require('assert');
var Dunya = require('../js/dunya.js');
var Plan = require('../js/plan.js');
var Ogr = require('../js/ogrenme.js');
var Hazir = require('../js/hazir_beyin.js');

var testler = [];
function test(ad, f) { testler.push([ad, f]); }

test('örnek ev kurulur: 4 oda, buzdolabı ve tv var', function () {
  var d = Dunya.kur(null, Plan.ornekEv());
  assert.strictEqual(d.genislik, 17); assert.strictEqual(d.yukseklik, 13);
  ['salon', 'mutfak', 'yatak', 'banyo'].forEach(function (id) { assert.ok(d.odalar[id] && !d.odalar[id].takma, id); });
  assert.ok(d.aygitlar.buzdolabi && d.aygitlar.tv);
  assert.strictEqual(d.kapilar.length, 4);
});
test('kapı yönü komşu duvardan bulunur', function () {
  var d = Dunya.kur(null, Plan.ornekEv());
  var k = d.kapilar.filter(function (q) { return q.x === 8 && q.y === 3; })[0];
  assert.strictEqual(k.duvar, 'dikey');
  var k2 = d.kapilar.filter(function (q) { return q.x === 3 && q.y === 6; })[0];
  assert.strictEqual(k2.duvar, 'yatay');
});
test('robot, sahip ve eşyalar ulaşılabilir hücrelerde; duvara konmaz', function () {
  for (var i = 0; i < 20; i++) {
    var d = Dunya.kur(function () { return Math.random(); }, Plan.ornekEv());
    assert.ok(!d.engel[Math.floor(d.robot.y)][Math.floor(d.robot.x)]);
    Object.keys(d.esyalar).forEach(function (k) { assert.ok(!d.engel[d.esyalar[k].y][d.esyalar[k].x], k); });
  }
});
test('buzdolabı yoksa aygıt null ve uyarı verir (hata yok)', function () {
  var p = Plan.ornekEv(); p.esyalar = p.esyalar.filter(function (e) { return e.tur !== 'buzdolabi'; });
  var d = Dunya.kur(null, p);
  assert.strictEqual(d.aygitlar.buzdolabi, null);
  assert.ok(d.planUyarilari.some(function (u) { return /buzdolab/i.test(u); }));
});
test('eksik standart oda için yedek oda eklenir ve uyarı verilir', function () {
  var p = Plan.ornekEv(); p.hedefler = p.hedefler.filter(function (h) { return h.ad !== 'Banyo'; });
  var d = Dunya.kur(null, p);
  assert.ok(d.odalar.banyo);                                  // komutlar bozulmasın diye var
  assert.ok(d.planUyarilari.length > 0);
});
test('özel adlı oda (Çalışma odası) planda kalır', function () {
  var p = Plan.ornekEv(); p.hedefler[3].ad = 'Çalışma odası';
  var d = Dunya.kur(null, p);
  assert.ok(Object.keys(d.odalar).some(function (id) { return d.odalar[id].ad === 'Çalışma odası'; }));
});
test('bozuk JSON temizlenir, çökmez', function () {
  var t = Plan.temizle({ genislik: 'abc', duvarlar: [null, { x1: 'q' }, { x1: 1, y1: 1, x2: 99, y2: 1 }], esyalar: [{ tur: 'uzay' }], hedefler: 5 });
  assert.ok(t.genislik >= 6 && t.yukseklik >= 6);
  assert.strictEqual(t.esyalar[0].tur, 'engel');
  assert.deepStrictEqual(t.hedefler, []);
});
test('duvarsız boş plan tek açık oda olur; her yer duvarsa anlamlı hata verir', function () {
  var d = Dunya.kur(null, { genislik: 10, yukseklik: 8 });
  assert.ok(d.odalar.salon && d.planUyarilari.length > 0);
  var dolu = { genislik: 6, yukseklik: 6, duvarlar: [0, 1, 2, 3, 4, 5].map(function (y) { return { x1: 0, y1: y, x2: 5, y2: y }; }) };
  assert.throws(function () { Dunya.kur(null, dolu); }, /gezilebilir/);
});
test('segmentle ↔ duvarHaritasi gidiş-dönüş aynı kalır', function () {
  var p = Plan.temizle(Plan.ornekEv());
  var g = Plan.duvarHaritasi(p), g2 = Plan.duvarHaritasi({ genislik: p.genislik, yukseklik: p.yukseklik, duvarlar: Plan.segmentle(g) });
  assert.deepStrictEqual(g2, g);
});
test('rastgele ev yolu bozulmadı (plan verilmezse eskisi gibi)', function () {
  var d = Dunya.kur(null);
  assert.strictEqual(d.genislik, 17); assert.ok(!d.plan);
});
test('hazır beyin plan evinde hedefe gider ve evi tarar', function () {
  var s = Ogr.degerlendir(Hazir.theta, 12, { kayma: 0, gurultu: 0, rastgeleEngel: 5, plan: Plan.ornekEv() }, 777);
  assert.ok(s.gitBasari >= 0.9, 'gitBasari ' + s.gitBasari);
  assert.ok(s.taraKapsama >= 0.95, 'taraKapsama ' + s.taraKapsama);
});

(async function () {
  var ok = 0;
  for (var i = 0; i < testler.length; i++) {
    try { await testler[i][1](); ok++; console.log('  ✓', testler[i][0]); }
    catch (e) { console.log('  ✗', testler[i][0], '\n   ', e.message); }
  }
  console.log(ok + '/' + testler.length + ' test geçti');
  process.exit(ok === testler.length ? 0 : 1);
})();
