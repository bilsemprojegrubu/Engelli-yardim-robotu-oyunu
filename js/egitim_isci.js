/*
 * egitim_isci.js — Eğitimi sayfadan ayrı bir "arka plan işçisinde" (Web Worker) koşturur.
 * Sayfa donmaz; bilgisayarda sekme arka plandayken de eğitim sürer. (Telefonda ekran kapanınca ya da
 * tarayıcı arka plana geçince işletim sistemi sayfayı ve işçiyi dondurabilir; bunu engellemek mümkün değil.)
 */
importScripts('sabitler.js', 'yolbul.js', 'dunya.js', 'katalog.js', 'plan.js', 'ogrenme.js');
var O = self.Ogrenme, eg = null, tur = null, calisiyor = false, tur_no = 0;

self.onmessage = function (m) {
  var d = m.data;
  if (d.tip === 'basla') {
    tur = d.tur;
    var s = { beyin: d.beyin, nesil: d.nesil || 0, tohum: d.tohum, lr: d.lr, sigma: d.sigma, cift: d.cift, K: d.K };
    eg = new O.Egitici(s); eg.ortam = d.ortam;
    calisiyor = true; tur_no++; dongu(tur_no);
  } else if (d.tip === 'dur') {
    calisiyor = false;
  } else if (d.tip === 'ortam') {
    if (eg) eg.ortam = d.ortam;
  }
};

function dongu(no) {
  if (!calisiyor || no !== tur_no) return;          // eski bir eğitimin döngüsü kalmasın
  var t0 = Date.now(), kayitlar = [], n0 = eg.nesil;
  do { kayitlar.push(eg.nesilYap()); } while (Date.now() - t0 < 200);
  var test = null;
  if (Math.floor(eg.nesil / 5) !== Math.floor(n0 / 5))
    test = O.degerlendir(eg.theta, 24, eg.ortam, 777);
  self.postMessage({ tip: 'ilerleme', tur: tur, theta: eg.theta, nesil: eg.nesil, kayitlar: kayitlar, deneme: kayitlar.length * eg.cift * 2 * eg.K, test: test });
  setTimeout(function () { dongu(no); }, 0);
}
