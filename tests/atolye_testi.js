/*
 * atolye_testi.js — Robot Atölyesi çekirdeği ve asistan testi. Çalıştırma: node tests/atolye_testi.js
 */
var assert = require('assert');
var A = require('../js/atolye.js');
var S = require('../js/atolye_asistan.js');
var gecen = 0, kalan = 0;
function test(ad, f) { try { f(); gecen++; console.log('  ok  ' + ad); } catch (e) { kalan++; console.log('  HATA ' + ad + ': ' + e.message); } }
function say(t, tur) { return t.parcalar.filter(function (p) { return p.tur === tur; }).length; }
function yakin(a, b, tol) { assert.ok(Math.abs(a - b) <= (tol || 0.11), a + ' ≈ ' + b); }
function metinler(o) { return o.kurallar.map(function (k) { return k.metin; }).join(' | '); }

console.log('Parça varsayılanları');
test('Her türün ölçü, renk ve ağırlığı var', function () {
  A.TUR_SIRASI.forEach(function (tur) {
    var p = A.parcaOlustur(tur);
    assert.ok(p.gen > 0 && p.uzun > 0 && p.yuks > 0, tur + ' ölçü');
    assert.ok(/^#[0-9a-f]{6}$/i.test(p.renk), tur + ' renk');
    assert.ok(A.parcaAgirlik(p) > 0, tur + ' ağırlık');
  });
});
test('HC-SR04: 45x20x15, menzil 2–400, koni 15°', function () {
  var s = A.parcaOlustur('sensor');
  assert.deepStrictEqual([s.gen, s.yuks, s.uzun], [45, 20, 15]);
  A.alanDegistir(s, 'menzil', 1000); assert.strictEqual(s.menzil, 400);
  A.alanDegistir(s, 'menzil', 0); assert.strictEqual(s.menzil, 2);
  assert.strictEqual(A.SENSOR_BILGI.koniDerece, 15);
});
test('Uno 68.6x53.4, L298N 43x43', function () {
  var u = A.parcaOlustur('uno'), l = A.parcaOlustur('l298n');
  assert.deepStrictEqual([u.gen, u.uzun], [68.6, 53.4]); assert.deepStrictEqual([l.gen, l.uzun], [43, 43]);
});
test('Tekerlek yere basar (z = yarıçap)', function () { var t = A.parcaOlustur('tekerlek'); assert.strictEqual(t.z, t.cap / 2); });
test('Plaka ağırlığı boyutla artar', function () {
  var p = A.parcaOlustur('plaka'), g1 = A.parcaAgirlik(p); A.alanDegistir(p, 'gen', 400);
  assert.ok(A.parcaAgirlik(p) > g1 * 1.9);
});

console.log('Çap ↔ yarıçap');
test('Çap değişince yarıçap güncellenir', function () {
  var t = A.parcaOlustur('tekerlek'); A.alanDegistir(t, 'cap', 80); assert.strictEqual(A.alanDegeri(t, 'yaricap'), 40);
});
test('Yarıçap değişince çap ve diğer ölçüler güncellenir', function () {
  var t = A.parcaOlustur('tekerlek'); A.alanDegistir(t, 'yaricap', 25); assert.strictEqual(t.cap, 50); assert.strictEqual(t.yuks, 50); assert.strictEqual(t.z, 32.5);
  var b = A.parcaOlustur('bilye'); A.alanDegistir(b, 'yaricap', 10); assert.deepStrictEqual([b.cap, b.gen, b.uzun, b.yuks], [20, 20, 20, 20]);
});
test('Yuvarlak plakada çap/yarıçap; genişlik ayrı değişmez', function () {
  var p = A.parcaOlustur('plaka'); A.alanDegistir(p, 'sekil', 'yuvarlak');
  A.alanDegistir(p, 'cap', 200); assert.strictEqual(p.gen, 200); assert.strictEqual(p.uzun, 200); assert.strictEqual(A.alanDegeri(p, 'yaricap'), 100);
  assert.strictEqual(A.alanDegistir(p, 'gen', 50), false); assert.strictEqual(p.gen, 200);
  A.alanDegistir(p, 'sekil', 'dikdortgen'); assert.strictEqual(p.cap, undefined);
});
test('Geçersiz değerler yok sayılır', function () {
  var t = A.parcaOlustur('tekerlek');
  assert.strictEqual(A.alanDegistir(t, 'cap', 'abc'), false); assert.strictEqual(A.alanDegistir(t, 'cap', ''), false);
  A.alanDegistir(t, 'cap', '7,5'); assert.strictEqual(t.cap, 7.5);
  A.alanDegistir(t, 'cap', -5); assert.strictEqual(t.cap, 1);
});

console.log('Özet hesapları');
test('Örnek robot özeti', function () {
  var t = A.ornekRobot(), o = A.ozet(t);
  assert.strictEqual(o.tekerlekSayisi, 2); assert.strictEqual(o.bilyeSayisi, 1); assert.strictEqual(o.sensorSayisi, 3); assert.strictEqual(o.motorSayisi, 2);
  assert.strictEqual(o.tekerlekCapiMm, 65);
  var iz = t.parcalar.filter(function (p) { return p.tur === 'tekerlek'; }); yakin(o.izGenisligiMm, Math.abs(iz[0].x - iz[1].x));
  assert.ok(o.en > 200 && o.boy >= 150 && o.yukseklik > 60);
  assert.ok(o.toplamGram > 200 && o.toplamGram < 800, 'gram ' + o.toplamGram);
  assert.ok(!o.cakismalar.length && !o.tasanlar.length, metinler(o));
  assert.ok(o.kurallar.length === 1 && o.kurallar[0].seviye === 'tamam', metinler(o));
  assert.ok(o.ipuclari.join(' ').indexOf('Trig') >= 0);
});
test('Boş tasarım', function () {
  var o = A.ozet(A.yeniTasarim()); assert.strictEqual(o.toplamGram, 0); assert.strictEqual(o.en, 0); assert.ok(/boş/.test(metinler(o)));
});
test('Sensör yok uyarısı', function () {
  var t = A.ornekRobot(); t.parcalar = t.parcalar.filter(function (p) { return p.tur !== 'sensor'; });
  assert.ok(/sensör/i.test(metinler(A.ozet(t))));
});
test('Öne bakan sensör yok uyarısı', function () {
  var t = A.ornekRobot(); t.parcalar = t.parcalar.filter(function (p) { return !(p.tur === 'sensor' && p.donus === 0); });
  assert.ok(/Öne bakan/.test(metinler(A.ozet(t))));
});
test('Tekerlek yere basmıyor uyarısı', function () {
  var t = A.ornekRobot(), tk = t.parcalar.filter(function (p) { return p.tur === 'tekerlek'; })[0]; tk.z = 50;
  assert.ok(/yere tam basmıyor/.test(metinler(A.ozet(t))));
  tk.z = 10; assert.ok(/gömülü/.test(metinler(A.ozet(t))));
});
test('Gövde plakadan taşıyor uyarısı', function () {
  var t = A.ornekRobot(), uno = t.parcalar.filter(function (p) { return p.tur === 'uno'; })[0]; uno.x = 95;
  var o = A.ozet(t); assert.strictEqual(o.tasanlar.length, 1); assert.ok(/plakadan taşıyor/.test(metinler(o)));
});
test('Yuvarlak plakada köşe taşması', function () {
  var t = A.robotKur({ sekil: 'yuvarlak', cap: 200 }).tasarim, uno = t.parcalar.filter(function (p) { return p.tur === 'uno'; })[0];
  assert.strictEqual(A.plakaDisindakiler(t).length, 0);
  uno.x = 60; uno.y = 60; assert.strictEqual(A.plakaDisindakiler(t).length, 1);
});
test('2 tekerlek bilyesiz uyarısı, devrilme uyarısı', function () {
  var t = A.ornekRobot(); t.parcalar = t.parcalar.filter(function (p) { return p.tur !== 'bilye'; });
  assert.ok(/bilye/.test(metinler(A.ozet(t))));
  var u = A.ornekRobot(); u.parcalar.filter(function (p) { return p.tur === 'pil'; })[0].y = -100;      // ağır pil çok arkaya
  assert.ok(/devrilebilir/.test(metinler(A.ozet(u))), metinler(A.ozet(u)));
});

console.log('Çakışma');
test('Üst üste parçalar çakışır, değenler çakışmaz', function () {
  var t = A.yeniTasarim();
  var a = A.parcaEkle(t, 'kutu', { x: 0, y: 0, z: 15 }), b = A.parcaEkle(t, 'kutu', { x: 50, y: 0, z: 15 });   // yan yana, değiyor
  assert.strictEqual(A.cakisanlar(t).length, 0);
  b.x = 40; assert.strictEqual(A.cakisanlar(t).length, 1);
  b.x = 0; b.z = 45; assert.strictEqual(A.cakisanlar(t).length, 0);        // üst üste oturuyor
  b.z = 30; assert.strictEqual(A.cakisanlar(t).length, 1);
});
test('Dönmüş parçanın kutusu hesaba katılır', function () {
  var t = A.yeniTasarim(), a = A.parcaEkle(t, 'kutu', { gen: 100, uzun: 10, z: 15, x: 0, y: 0 }), b = A.parcaEkle(t, 'kutu', { x: 0, y: 45, z: 15 });
  assert.strictEqual(A.cakisanlar(t).length, 0);
  a.donus = 90; assert.strictEqual(A.cakisanlar(t).length, 1);
});
test('Parçalar çakışınca özet uyarır', function () {
  var t = A.ornekRobot(); var u = t.parcalar.filter(function (p) { return p.tur === 'l298n'; })[0], v = t.parcalar.filter(function (p) { return p.tur === 'uno'; })[0];
  u.x = v.x; u.y = v.y; assert.ok(/çakışıyor/.test(metinler(A.ozet(t))));
});

console.log('JSON temizleme');
test('Bozuk girdiler boş tasarım verir, hata fırlatmaz', function () {
  [null, undefined, 5, 'abc', '{bozuk', '[]', '{"parcalar":5}', {}, { parcalar: 'x' }, '{"parcalar":[null,1,"a"]}'].forEach(function (g) {
    var t = A.tasarimTemizle(g); assert.ok(Array.isArray(t.parcalar) && t.parcalar.length === 0, JSON.stringify(g));
  });
});
test('Bilinmeyen tür atılır, aşırı sayılar sıkıştırılır, kötü metin temizlenir', function () {
  var t = A.tasarimTemizle({ ad: '<b>Rob</b>' + 'x'.repeat(100), parcalar: [
    { tur: 'ucak' }, { tur: '__proto__' }, { tur: 'kutu', ad: '<script>', x: 1e9, gen: -4, uzun: 'abc', yuks: NaN, renk: 'kırmızı', donus: 725 }] });
  assert.strictEqual(t.parcalar.length, 1); var p = t.parcalar[0];
  assert.strictEqual(p.x, 3000); assert.strictEqual(p.gen, 1); assert.strictEqual(p.uzun, 50); assert.strictEqual(p.yuks, 30);
  assert.strictEqual(p.renk, '#7b8794'); assert.strictEqual(p.donus, 5); assert.ok(p.ad.indexOf('<') < 0); assert.ok(t.ad.length <= 40);
});
test('Aynı kimlikler benzersizleşir, parça sayısı sınırlanır', function () {
  var h = []; for (var i = 0; i < 100; i++) h.push({ tur: 'kutu', id: 'a' });
  var t = A.tasarimTemizle({ parcalar: h }), k = {};
  assert.strictEqual(t.parcalar.length, A.MAKS_PARCA);
  t.parcalar.forEach(function (p) { assert.ok(!k[p.id]); k[p.id] = 1; });
});
test('Gidiş-dönüş: JSON → temizle aynı sonucu verir', function () {
  var t = A.ornekRobot(), t2 = A.tasarimTemizle(A.tasarimJson(t));
  assert.strictEqual(A.tasarimJson(t2), A.tasarimJson(t));
  var y = A.robotKur({ sekil: 'yuvarlak', cap: 220 }).tasarim; assert.strictEqual(A.tasarimJson(A.tasarimTemizle(A.tasarimJson(y))), A.tasarimJson(y));
});
test('Depo: yazma hatası sessiz, okuma bozuk veride null', function () {
  var bozukDepo = { setItem: function () { throw new Error('kota'); }, getItem: function () { throw new Error('x'); } };
  assert.strictEqual(A.depoyaYaz(A.ornekRobot(), bozukDepo), false); assert.strictEqual(A.depodanOku(bozukDepo), null);
  var m = {}, depo = { setItem: function (k, v) { m[k] = v; }, getItem: function (k) { return m[k] || null; } };
  assert.strictEqual(A.depoyaYaz(A.ornekRobot(), depo), true); assert.ok(m.robotTasarim);
  assert.strictEqual(A.depodanOku(depo).parcalar.length, 12);
  m.robotTasarim = '{bozuk'; assert.strictEqual(A.depodanOku(depo), null);
});

console.log('simDegerleri');
test('Örnek robot sim değerleri', function () {
  var s = A.simDegerleri(A.ornekRobot());
  assert.deepStrictEqual(Object.keys(s).sort(), ['izGenisligiCm', 'sensorSayisi', 'sensorler', 'tekerlekCapiCm', 'yaricapHucre']);
  assert.strictEqual(s.sensorSayisi, 3); assert.strictEqual(s.tekerlekCapiCm, 6.5); yakin(s.izGenisligiCm, 23.6);
  assert.ok(s.yaricapHucre > 0.2 && s.yaricapHucre < 0.4, 'yaricap ' + s.yaricapHucre);
  var aciler = s.sensorler.map(function (x) { return x.aciDerece; }).sort(function (a, b) { return a - b; });
  assert.deepStrictEqual(aciler, [-90, 0, 90]);
  s.sensorler.forEach(function (x) { assert.ok(x.ad && isFinite(x.x) && isFinite(x.y)); });
  var on = s.sensorler.filter(function (x) { return x.aciDerece === 0; })[0]; assert.ok(on.y > 5 && Math.abs(on.x) < 1);
});
test('Yarıçap = en uzak köşe / 500 mm', function () {
  var t = A.yeniTasarim(); A.parcaEkle(t, 'plaka', { x: 0, y: 0, z: 2 });          // 200x150: köşe uzaklığı 125
  yakin(A.simDegerleri(t).yaricapHucre, 125 / 500, 0.001);
});
test('Boş tasarım ve sınır durumları', function () {
  var s = A.simDegerleri(A.yeniTasarim()); assert.strictEqual(s.yaricapHucre, 0); assert.deepStrictEqual(s.sensorler, []);
  var t = A.yeniTasarim(); A.parcaEkle(t, 'tekerlek'); assert.strictEqual(A.simDegerleri(t).izGenisligiCm, 0);
});

console.log('Asistan');
function tasarla(c) { var r = S.asistanTasarla(c); assert.ok(r.anlasildi, c); assert.ok(r.tasarim && r.aciklama.length, c); return r.tasarim; }
function temiz(t) { var o = A.ozet(t); assert.ok(!o.cakismalar.length, 'çakışma'); assert.ok(!o.tasanlar.length, 'taşma'); assert.ok(o.kurallar.every(function (k) { return k.seviye !== 'uyari'; }), metinler(o)); return o; }
test('"mesafe sensörlü 4 tekerlekli bir robot yap"', function () {
  var r = S.asistanTasarla('mesafe sensörlü 4 tekerlekli bir robot yap'), t = r.tasarim;
  assert.strictEqual(say(t, 'tekerlek'), 4); assert.strictEqual(say(t, 'motor'), 4); assert.strictEqual(say(t, 'sensor'), 3); assert.strictEqual(say(t, 'bilye'), 0);
  assert.ok(/paralel/.test(r.aciklama.join(' ')) && /iki L298N/.test(r.aciklama.join(' '))); temiz(t);
});
test('"3 sensörlü küçük robot"', function () {
  var t = tasarla('3 sensörlü küçük robot'), o = temiz(t);
  assert.strictEqual(o.sensorSayisi, 3); assert.ok(t.parcalar[0].gen < 200);
});
test('"yuvarlak 20 cm çaplı 2 tekerlekli robot"', function () {
  var t = tasarla('yuvarlak 20 cm çaplı 2 tekerlekli robot'), pl = t.parcalar[0];
  assert.strictEqual(pl.sekil, 'yuvarlak'); assert.strictEqual(pl.cap, 200); assert.strictEqual(say(t, 'tekerlek'), 2); assert.strictEqual(say(t, 'bilye'), 1); temiz(t);
});
test('Yazıyla sayılar: iki / üç / dört', function () {
  assert.strictEqual(say(tasarla('iki tekerlekli robot'), 'tekerlek'), 2);
  assert.strictEqual(say(tasarla('dört tekerlekli robot'), 'tekerlek'), 4);
  var t3 = tasarla('üç tekerlekli robot'); assert.strictEqual(say(t3, 'tekerlek'), 2); assert.strictEqual(say(t3, 'bilye'), 1);
  assert.strictEqual(say(tasarla('üç sensörlü robot'), 'sensor'), 3);
  assert.strictEqual(say(tasarla('iki sensörlü robot'), 'sensor'), 2);
  assert.strictEqual(say(tasarla('altı tekerlekli robot'), 'tekerlek'), 6);
  temiz(tasarla('altı tekerlekli robot'));
});
test('Rakamla sayılar ve yönler', function () {
  var t = tasarla('ön ve arka sensörlü robot'), yonler = t.parcalar.filter(function (p) { return p.tur === 'sensor'; }).map(function (p) { return p.donus; }).sort();
  assert.deepStrictEqual(yonler, [0, 180]);
  var u = tasarla('4 sensörlü robot'); assert.strictEqual(say(u, 'sensor'), 4); temiz(u);
  assert.strictEqual(say(tasarla('sol ve sağ sensörlü robot'), 'sensor'), 2);
});
test('Sensörsüz robot', function () { assert.strictEqual(say(tasarla('sensörsüz bir robot yap'), 'sensor'), 0); });
test('Kare plaka ve büyük/küçük', function () {
  var t = tasarla('büyük kare plakalı robot'), pl = t.parcalar[0]; assert.strictEqual(pl.gen, pl.uzun); assert.ok(pl.gen >= 250);
  var k = tasarla('küçük robot').parcalar[0], b = tasarla('büyük robot').parcalar[0]; assert.ok(b.gen > k.gen);
  var cm = tasarla('30 cm kare robot').parcalar[0]; assert.strictEqual(cm.gen, 300); assert.strictEqual(cm.uzun, 300);
  var dik = tasarla('25x20 cm robot').parcalar[0]; assert.strictEqual(dik.gen, 250); assert.strictEqual(dik.uzun, 200);
});
test('Bluetooth var / yok', function () {
  assert.strictEqual(say(tasarla('bluetoothlu robot'), 'bluetooth'), 1);
  assert.strictEqual(say(tasarla('Bluetooth olsun, 2 tekerlekli robot'), 'bluetooth'), 1);
  assert.strictEqual(say(tasarla('bluetooth yok 2 tekerlekli robot'), 'bluetooth'), 0);
  assert.strictEqual(say(tasarla('robot yap'), 'bluetooth'), 0);
  temiz(tasarla('dört tekerlekli bluetoothlu robot'));
});
test('Tekerlek çapı cümleden', function () {
  var t = tasarla('7 cm tekerlekli robot'); assert.strictEqual(t.parcalar.filter(function (p) { return p.tur === 'tekerlek'; })[0].cap, 70);
});
test('Bilinmeyen cümle: tasarım yok, açıklama ve örnekler var', function () {
  var r = S.asistanTasarla('bugün hava nasıl olacak'); assert.strictEqual(r.tasarim, null); assert.strictEqual(r.anlasildi, false);
  var m = r.aciklama.join('\n'); assert.ok(/anlayamadım/.test(m)); assert.ok(/4 tekerlekli/.test(m));
  assert.strictEqual(S.asistanTasarla('').tasarim, null); assert.strictEqual(S.asistanTasarla(null).tasarim, null);
});
test('Sınır dışı sayılar açıklanır', function () {
  var r = S.asistanTasarla('9 tekerlekli robot'); assert.strictEqual(say(r.tasarim, 'tekerlek'), 2); assert.ok(/2 ile 6/.test(r.aciklama.join(' ')));
  var s = S.asistanTasarla('7 sensörlü robot'); assert.strictEqual(say(s.tasarim, 'sensor'), 4);
});
test('Tüm üretilen tasarımlar temiz, dengeli ve JSON turundan geçer', function () {
  ['2 tekerlekli robot', 'yuvarlak küçük robot', 'yuvarlak büyük 4 tekerlekli robot', 'büyük 6 tekerlekli bluetoothlu robot', 'küçük 4 sensörlü bluetoothlu robot'].forEach(function (c) {
    var t = tasarla(c); temiz(t);
    var g = A.agirlikMerkezi(t), o = A.ozet(t); assert.ok(Math.abs(g.x) < 0.1 * o.en, c + ' x kayması ' + g.x);
    assert.strictEqual(A.tasarimJson(A.tasarimTemizle(A.tasarimJson(t))), A.tasarimJson(t));
  });
});
test('asistanSor aynı sonucu söz (Promise) olarak verir', function () {
  var p = S.asistanSor('3 sensörlü küçük robot'); assert.ok(p && typeof p.then === 'function');
  p.then(function (r) { assert.ok(r.tasarim); });
});

console.log('\n' + gecen + ' geçti, ' + kalan + ' kaldı.');
process.exit(kalan ? 1 : 0);
