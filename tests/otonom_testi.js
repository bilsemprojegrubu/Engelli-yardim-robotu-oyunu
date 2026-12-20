// Otonom sürüş testi: görerek eşya bulma, hafıza, eşya taşınınca yeniden arama, bölgeli tarama, odometri.
var D = require('../js/dunya.js'), K = require('../js/katalog.js');
global.Katalog = K;
var M = require('../js/otonom.js'), O = M.Otonom, Hafiza = require('../js/hafiza.js').Hafiza;
var gecen = 0, kalan = 0;
function t(ad, kosul) { if (kosul) { gecen++; console.log('  ok  ' + ad); } else { kalan++; console.log('  HATA ' + ad); } }
function sira(o, sn) { var z = 0; while (!o.bittiMi() && z < sn) { o.adim(0.05); z += 0.05; } return z; }
function mulk(d, id) { return d.mobilyalar.filter(function (m) { return m.id === id; })[0]; }
// Verilen odada boş (eşyasız) bir hücreye robotu koyar
function bosYerles(d, oda) {
  for (var y = 0; y < d.yukseklik; y++) for (var x = 0; x < d.genislik; x++)
    if (!d.engel[y][x] && D.odaBul(d, x, y) === oda && !d.engel[y][x + 1] && d.engel[y + 1] && !d.engel[y + 1][x]) { d.robot.x = x + 0.5; d.robot.y = y + 0.5; return; }
}
function rng(s) { return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

// 1) Çamaşır makinesini adını/yerini söylemeden bulur
var d = D.kur(rng(1)), o = new O(d, { gurultu: 0.2, kayma: 0.1 }, rng(2));
o.ara('camasir'); sira(o, 600);
var cm = mulk(d, 'camasir'), b = o.sonuc && o.sonuc.bulunan;
t('çamaşır makinesini kendisi bulur', !!b && b.tur === 'camasir');
t('bulduğu yer gerçek yere yakın', !!b && Math.abs(b.merkez.x - (cm.x + cm.w / 2)) < 1.5 && Math.abs(b.merkez.y - (cm.y + cm.h / 2)) < 1.5);
t('duvara/eşyaya çarpmadan gelir', o.fizik.carpma < 20);

// 2) Eşya taşınınca: hafızada eski yerde, robot gidip görür, hafıza düzelir, yenisini bulur
cm.x = 12; cm.y = 10;                       // yeni yer (banyoda başka bir boş hücre)
for (var y = 0; y < d.yukseklik; y++) for (var x = 0; x < d.genislik; x++) { if (x === 12 && y === 8) d.engel[y][x] = false; }
d.engel[10][12] = true;
bosYerles(d, 'banyo');          // robot yeni konumda başlar (Otonom kurulmadan önce)
var o2 = new O(d, { gurultu: 0.2 }, rng(3), o.hafiza);
o2.ara('camasir'); sira(o2, 600);
var b2 = o2.sonuc && o2.sonuc.bulunan;
t('eşya taşınınca eski yeri unutur ve yenisini bulur', o2.hafiza.degisen > 0 && !!b2 && Math.abs(b2.merkez.x - 12.5) < 1.5 && Math.abs(b2.merkez.y - 10.5) < 1.5);

// 3) Evde olmayan eşya için "bulamadım" der (yanlış yere gitmez)
var d3 = D.kur(rng(4)), o3 = new O(d3, {}, rng(5));
o3.ara('kitaplik'); sira(o3, 900);
t('evde olmayan eşyayı bulamadım der', o3.sonuc && o3.sonuc.basarisiz && !o3.sonuc.bulunan);

// 4) Bölgeli tarama: yalnız mutfak taranır
var d4 = D.kur(rng(6)); bosYerles(d4, 'mutfak');
var o4 = new O(d4, {}, rng(7));
o4.tara(['mutfak']); sira(o4, 600);
t('mutfak taranır', o4.hafiza.kapsam(d4, ['mutfak']) > 0.85);
t('seçilmeyen yatak odası taranmaz', o4.hafiza.kapsam(d4, ['yatak']) < 0.5);

// 5) Hedefe git (A*): bilinen haritada yol
var d5 = D.kur(rng(8)), o5 = new O(d5, { gurultu: 0.2 }, rng(9));
o5.tara([]); sira(o5, 900);
o5.git(12, 4); var z = sira(o5, 300);
var r = d5.robot;
t('A* ile hedefe varır', Math.floor(r.x) === 12 && Math.floor(r.y) === 4);

// 6) Odometri hatası zamanla birikir (kayma varken)
var d6 = D.kur(rng(10)), o6 = new O(d6, { kayma: 0.4 }, rng(11));
o6.tara([]); sira(o6, 120);
t('odometri hatası kayma ile birikir', o6.odometriHatasi() > 5);

// 7) Hafıza JSON kaydı
var h2 = Hafiza.yukle(JSON.parse(JSON.stringify(o.hafiza.json())), d.genislik, d.yukseklik);
t('hafıza kaydedilip yüklenir', h2.nesneler().length === o.hafiza.nesneler().length);

console.log('\nOtonom testi: ' + gecen + '/' + (gecen + kalan) + ' geçti');
process.exit(kalan ? 1 : 0);
