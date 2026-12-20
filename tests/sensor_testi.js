// Sensör ve fark sürüşlü robot testi: node tests/sensor_testi.js
var Sensor = require('../js/sensor.js');
var RF = require('../js/robot_fizik.js').RobotFizik;
var gec = 0, kal = 0;
function dene(ad, kosul) { if (kosul) gec++; else { kal++; console.log('KALDI:', ad); } }

// 20x10 boş oda, dışı duvar
function oda() {
  var e = [], y, x;
  for (y = 0; y < 10; y++) { e.push([]); for (x = 0; x < 20; x++) e[y].push(x === 0 || y === 0 || x === 19 || y === 9); }
  return { genislik: 20, yukseklik: 10, engel: e, robot: { x: 5.5, y: 5.5, yon: 0 } };
}
var sabit = function () { return 0.5; };     // gürültüsüz sınama için sabit "rastgele"

var d = oda();
// 1) Ön duvar: robot x=5.5, sensör ucu 5.8, duvar x=19 -> 13,2 hücre = 660 cm: menzil dışı -> hata
dene('menzil dışı = hata (-1)', Sensor.mesafeOku(d, d.robot, 0, sabit, {}) === -1);
// 2) Yakın duvar: duvara 1 hücre kala
d.robot.x = 17.5;      // sensör ucu 17.8, duvar 19 -> 1.2 hücre = 60 cm
var m = Sensor.mesafeOku(d, d.robot, 0, sabit, {});
dene('60 cm civarı doğru', m > 57 && m < 63);
// 3) Sol/sağ sensör yön
d.robot.x = 10.5; d.robot.y = 2.5;      // y küçük = üst duvar (y=0) solda kalır (yon 0, sol = -y)
var sol = Sensor.mesafeOku(d, d.robot, 1, sabit, {}), sag = Sensor.mesafeOku(d, d.robot, 2, sabit, {});
dene('sol duvara yakın, sağ uzak', sol > 0 && sol < 100 && (sag === -1 || sag > sol));
// 4) 2 cm altı: hata
d.robot.x = 18.68;                      // sensör ucu 18.98, duvar 19 -> ~1 cm
dene('2 cm altı = hata', Sensor.mesafeOku(d, d.robot, 0, sabit, {}) === -1);
// 5) Koni: eksen dışı (yaklaşık 6°) küçük engel görülür
d = oda(); d.robot = { x: 5.5, y: 5.5, yon: 0 };
d.engel[5][9] = true; d.engel[6][9] = false;   // ışın hizasında
var duz = Sensor.mesafeOku(d, d.robot, 0, sabit, {});
dene('ön engel görülür', duz > 0 && duz < 300);
d.engel[5][9] = false; d.engel[3][9] = true;   // koninin açıklığının dışında (y=3-4, ışınlar 4,8'e kadar iner)
var yan = Sensor.mesafeOku(d, d.robot, 0, sabit, {});
dene('eksen dışı engel yok sayılır', yan === -1 || yan > 300);
// 6) Gürültü: aynı ölçümler biraz oynar ama ortalama doğru
d = oda(); d.robot = { x: 14.5, y: 5.5, yon: 0 };
var top = 0, mn = 1e9, mx = 0, i;
for (i = 0; i < 400; i++) { var v = Sensor.mesafeOku(d, d.robot, 0, Math.random, { gurultu: 0 }); top += v; mn = Math.min(mn, v); mx = Math.max(mx, v); }
dene('gürültü var (en az 0,3 cm oynar)', mx - mn > 0.5);
dene('ortalama doğru (±3 cm)', Math.abs(top / 400 - 210) < 3);   // sensör ucu 14.8, duvar 19 -> 4,2 hücre = 210 cm
// 7) Robot: ileri, duvara girmez, döner
d = oda(); d.robot = { x: 10.5, y: 5.5, yon: 0 };
var f = new RF(d, { gurultu: 0, kayma: 0 }, sabit);
f.setMotors(100, 100); for (i = 0; i < 600; i++) f.adim(0.05);
dene('duvarı geçmez', d.robot.x < 19 - 0.3);
dene('duvara dayanınca çarpma sayılır', f.carpma > 0);
d.robot = { x: 10.5, y: 5.5, yon: 0 }; f = new RF(d, {}, sabit);
f.setMotors(50, -50); for (i = 0; i < 20; i++) f.adim(0.05);
dene('sol hızlı = sağa döner (yon artar)', d.robot.yon > 0.3);
f.setMotors(-50, 50); for (i = 0; i < 40; i++) f.adim(0.05);
dene('sağ hızlı = sola döner', d.robot.yon < 0);
dene('setMotors sınırlar', (f.setMotors(500, -500), f.sol === 100 && f.sag === -100));
// 8) Kayma: yol kısalır
d = oda(); d.robot = { x: 5.5, y: 5.5, yon: 0 };
var a = new RF(d, { kayma: 0 }, Math.random); a.setMotors(80, 80); for (i = 0; i < 40; i++) a.adim(0.05);
var yolA = a.yol;
d.robot = { x: 5.5, y: 5.5, yon: 0 };
var b = new RF(d, { kayma: 1 }, Math.random); b.setMotors(80, 80); for (i = 0; i < 40; i++) b.adim(0.05);
dene('zemin kayınca yol kısalır', b.yol < yolA);
// 9) Işın verisi
var is = Sensor.isinlar(d, d.robot, [60, -1, 120]);
dene('3 ışın, hata olan işaretli', is.length === 3 && is[1].hata && !is[0].hata);
console.log('Sensör testi: ' + gec + '/' + (gec + kal) + ' geçti');
process.exit(kal ? 1 : 0);
