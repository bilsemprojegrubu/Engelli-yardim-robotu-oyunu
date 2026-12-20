// Kod alanı testi: Arduino C++ → JS çevirisi, setup/loop, delay, hata ve sonsuz döngü koruması, robotu gerçekten sürme.
var KA = require('../js/kod_alani.js'), D = require('../js/dunya.js'), RF = require('../js/robot_fizik.js');
var gec = 0, kal = 0;
function t(ad, ok) { if (ok) gec++; else { kal++; console.log('BAŞARISIZ: ' + ad); } }
function sahte() { var m = []; return { m: m, mesafeOku: function () { return 100; }, setMotors: function (s, r) { m.push([s, r]); }, yaz: function () {} }; }

var b = sahte(), c = new KA.Calistirici('int n = 0;\nvoid setup(){ n = 5; }\nvoid loop(){ setMotors(n, n); }', b);
t('hatasız kurulur', !c.hata);
c.adim(0.05); c.adim(0.05); c.adim(0.05);
t('setup bir kez, loop çalışır', b.m.length >= 1 && b.m[0][0] === 5);

b = sahte(); c = new KA.Calistirici('void loop(){ setMotors(1,1); delay(500); }', b);
for (var i = 0; i < 40; i++) c.adim(0.05);       // 2 sn
t('delay(500) ile 2 sn içinde ~4-5 kez çalışır', b.m.length >= 3 && b.m.length <= 6);

c = new KA.Calistirici('void loop( { }', sahte()); t('söz dizimi hatası yakalanır', !!c.hata);
c = new KA.Calistirici('void setup(){}', sahte()); t('loop yoksa uyarır', !!c.hata);
c = new KA.Calistirici('void loop(){ while(true){} }', sahte()); c.adim(0.05); c.adim(0.05);
t('sonsuz döngü durdurulur', !!c.hata && /Sonsuz/.test(c.hata));
c = new KA.Calistirici('void loop(){ for(;;){} }', sahte()); c.adim(0.05); c.adim(0.05); t('for(;;) de durdurulur', !!c.hata);
c = new KA.Calistirici('void loop(){ for(int i=0;i<3;i++){ setMotors(i,i);} }', b = sahte()); c.adim(0.05); c.adim(0.05);
t('for döngüsü çalışır', !c.hata && b.m.length === 3);
c = new KA.Calistirici('#define ESIK 30\nvoid loop(){ if (mesafeOku(0) > ESIK) setMotors(50,50); }', b = sahte()); c.adim(0.05); c.adim(0.05);
t('#define ve if çalışır', !c.hata && b.m.length === 1);

// Örnek kod gerçek robotu sürer mi? 3 farklı rastgelelikte dene: en az 2'sinde az çarpmalı, hepsinde hareket etmeli
var temiz = 0, hareketli = 0;
[7, 11, 23].forEach(function (tohum) {
  var d = D.kur(function () { return 0.5; });
  var rastgele = function () { tohum = (tohum * 1664525 + 1013904223) % 4294967296; return tohum / 4294967296; };
  var f = new RF.RobotFizik(d, { gurultu: 0.05, kayma: 0.05 }, rastgele);
  var c = new KA.Calistirici(KA.ORNEK, { mesafeOku: function (i) { return f.mesafeOku(i); }, setMotors: function (s, r) { f.setMotors(s, r); }, yaz: function () {} });
  var x0 = d.robot.x, y0 = d.robot.y, yol = 0;
  for (var k = 0; k < 1200; k++) { var ox = d.robot.x, oy = d.robot.y; c.adim(0.05); f.adim(0.05); yol += Math.hypot(d.robot.x - ox, d.robot.y - oy); }
  t('örnek kod hatasız', !c.hata);
  if (yol > 5) hareketli++;
  if (f.carpma < 60) temiz++;
});
t('örnek kod her denemede hareket eder', hareketli === 3);
t('örnek kod en az 2/3 denemede az çarpar', temiz >= 2);
t('parça ve pin tablosu dolu', KA.PARCALAR.length >= 6 && KA.PINLER.length >= 6);
console.log('Kod alanı testi: ' + gec + '/' + (gec + kal) + ' geçti'); process.exit(kal ? 1 : 0);
