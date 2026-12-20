/*
 * atolye.js — Robot Atölyesi çekirdeği (DOM yok, çizim yok; Node'da test edilir).
 *
 * Koordinatlar milimetre. Üstten bakış: x = sağ, y = ileri (robotun önü), z = yukarı (zemin z=0).
 * Her parçanın (x,y,z) değeri parçanın MERKEZİDİR. donus: derece, saat yönünde, 0 = ön (+y).
 * Parça alanları: gen (x boyu), uzun (y boyu), yuks (z boyu), cap (yuvarlak parçalarda çap).
 *
 * Tasarım JSON'u: { surum:1, ad, parcalar:[{id,tur,ad,x,y,z,gen,uzun,yuks,cap?,sekil?,donus,renk,menzil?}] }
 *
 * Atolye.simDegerleri(tasarim) çıktısı (oyun sonra bunu okuyacak):
 *   { yaricapHucre, izGenisligiCm, tekerlekCapiCm, sensorSayisi,
 *     sensorler:[{ad, aciDerece, x, y}] }
 *   aciDerece: 0 = ön, saat yönünde artar (sağ=90, arka=180, sol=-90).
 *   x,y: robotun merkezine göre cm (x sağ, y ileri).
 */
(function (kok) {
  'use strict';

  var SURUM = 1;
  var ANAHTAR = 'robotTasarim';       // tarayıcıda tasarım kaydı
  var MAKS_PARCA = 60;
  var HUCRE_MM = 500;                 // oyunda bir hücre = 50 cm

  // Parça türleri: varsayılan ölçü (mm), renk, ağırlık (g). yogunluk varsa ağırlık hacimden hesaplanır.
  var TURLER = {
    plaka:     { ad: 'Plaka',          gen: 200, uzun: 150, yuks: 4,  renk: '#c8a165', yogunluk: 0.0008, sekil: 'dikdortgen' },
    sasi:      { ad: 'Şasi',           gen: 150, uzun: 120, yuks: 60, renk: '#8d99ae', yogunluk: 0.0001 },
    tekerlek:  { ad: 'Tekerlek',       cap: 65,  gen: 26,   renk: '#2b2b2b', agirlik: 30 },
    bilye:     { ad: 'Bilye tekerlek', cap: 30,   renk: '#9aa5b1', agirlik: 15 },
    motor:     { ad: 'DC Motor',       gen: 70,  uzun: 22, yuks: 18, renk: '#f2c200', agirlik: 28 },
    sensor:    { ad: 'HC-SR04',        gen: 45,  uzun: 15, yuks: 20, renk: '#1f77b4', agirlik: 9, menzil: 200 },
    uno:       { ad: 'Arduino Uno',    gen: 68.6, uzun: 53.4, yuks: 15, renk: '#0a8f9c', agirlik: 25 },
    l298n:     { ad: 'L298N sürücü',   gen: 43,  uzun: 43, yuks: 27, renk: '#c62828', agirlik: 30 },
    pil:       { ad: 'Pil kutusu',     gen: 63,  uzun: 58, yuks: 16, renk: '#444b57', agirlik: 105 },
    bluetooth: { ad: 'Bluetooth',      gen: 37,  uzun: 16, yuks: 8,  renk: '#3b5bdb', agirlik: 5 },
    kutu:      { ad: 'Genel kutu',     gen: 50,  uzun: 50, yuks: 30, renk: '#7b8794', yogunluk: 0.0004 }
  };
  var TUR_SIRASI = ['plaka', 'sasi', 'tekerlek', 'bilye', 'motor', 'sensor', 'uno', 'l298n', 'pil', 'bluetooth', 'kutu'];
  var GOVDE_TURLERI = ['sasi', 'uno', 'l298n', 'pil', 'bluetooth', 'sensor', 'kutu'];   // plakanın üstünde durması beklenenler
  var YONLER = { on: 0, sag: 90, arka: 180, sol: 270 };
  var YON_AD = { on: 'Ön', sag: 'Sağ', arka: 'Arka', sol: 'Sol' };
  var SENSOR_BILGI = { genislikMm: 45, yukseklikMm: 20, derinlikMm: 15, koniDerece: 15, minCm: 2, maksCm: 400 };

  // ---------- Küçük yardımcılar ----------

  // Değeri sayıya çevirir (virgül de olur); olmazsa null.
  function sayiOku(v) {
    if (typeof v === 'string') v = v.trim().replace(',', '.');
    if (v === '' || v === null || v === undefined || typeof v === 'boolean') return null;
    var n = Number(v);
    return isFinite(n) ? n : null;
  }
  // Sayıyı aralığa sıkıştırır ve 0.1 mm'ye yuvarlar.
  function sinirla(n, a, b) { return Math.round(Math.min(b, Math.max(a, n)) * 10) / 10; }
  // Açıyı 0..360 aralığına getirir.
  function acidan360(d) { return ((d % 360) + 360) % 360; }
  // Metni temizler: sadece kısa düz metin.
  function metinTemizle(s, uzunluk) {
    if (typeof s !== 'string') return '';
    return s.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, uzunluk);
  }

  // Parça yuvarlak mı (bilye ya da yuvarlak plaka)?
  function yuvarlakMi(p) { return p.tur === 'bilye' || (p.tur === 'plaka' && p.sekil === 'yuvarlak'); }

  // Çapa bağlı ölçüleri eşitler (tekerlek, bilye, yuvarlak plaka).
  function boyutEsitle(p) {
    if (p.tur === 'tekerlek') { p.uzun = p.cap; p.yuks = p.cap; }
    else if (p.tur === 'bilye') { p.gen = p.cap; p.uzun = p.cap; p.yuks = p.cap; }
    else if (p.tur === 'plaka' && p.sekil === 'yuvarlak') { p.cap = p.cap || p.gen; p.gen = p.cap; p.uzun = p.cap; }
    return p;
  }

  // Yeni parça üretir (varsayılan ölçü, renk, ad). ek ile üzerine yazılabilir.
  function parcaOlustur(tur, ek) {
    var v = TURLER[tur];
    if (!v) return null;
    var p = { id: '', tur: tur, ad: v.ad, x: 0, y: 0, z: 0, gen: v.gen || v.cap, uzun: v.uzun || v.cap, yuks: v.yuks || v.cap,
              donus: 0, renk: v.renk };
    if (v.cap) p.cap = v.cap;
    if (v.sekil) p.sekil = v.sekil;
    if (v.menzil) p.menzil = v.menzil;
    boyutEsitle(p);
    if (tur === 'tekerlek' || tur === 'bilye') p.z = p.cap / 2;       // tekerlek yere basar
    else p.z = p.yuks / 2;
    if (ek) for (var k in ek) if (Object.prototype.hasOwnProperty.call(ek, k)) p[k] = ek[k];
    return p;
  }

  // Parçanın yaklaşık ağırlığı (gram).
  function parcaAgirlik(p) {
    var v = TURLER[p.tur];
    if (!v) return 0;
    if (v.agirlik !== undefined) return v.agirlik;
    var hacim = yuvarlakMi(p) ? Math.PI * p.cap * p.cap / 4 * p.yuks : p.gen * p.uzun * p.yuks;
    return Math.round(hacim * v.yogunluk * 10) / 10;
  }

  // Parçanın yön türü (yalnız sensör): on / sag / arka / sol / serbest.
  function yonTuru(p) {
    var d = Math.round(acidan360(p.donus) * 10) / 10;
    for (var k in YONLER) if (YONLER[k] === d) return k;
    return 'serbest';
  }

  // Bir alanı güvenli biçimde değiştirir; bağlı alanları günceller (çap ↔ yarıçap gibi). Değişirse true.
  function alanDegistir(p, alan, deger) {
    var n;
    if (alan === 'ad') { p.ad = metinTemizle(String(deger), 40) || p.ad; return true; }
    if (alan === 'renk') { if (/^#[0-9a-fA-F]{6}$/.test(deger)) { p.renk = deger; return true; } return false; }
    if (alan === 'sekil') {
      if (p.tur !== 'plaka' || (deger !== 'dikdortgen' && deger !== 'yuvarlak')) return false;
      if (deger === 'yuvarlak') { p.sekil = 'yuvarlak'; p.cap = Math.min(p.gen, p.uzun); }
      else { p.sekil = 'dikdortgen'; delete p.cap; p.gen = p.gen || 200; p.uzun = p.uzun || 150; }
      return boyutEsitle(p) && true;
    }
    if (alan === 'yon') {                                   // sensör yönü: ön / sol / sağ / arka
      if (p.tur !== 'sensor' || YONLER[deger] === undefined) return false;
      p.donus = YONLER[deger]; return true;
    }
    n = sayiOku(deger);
    if (n === null) return false;
    if (alan === 'x' || alan === 'y') { p[alan] = sinirla(n, -3000, 3000); return true; }
    if (alan === 'z') { p.z = sinirla(n, -500, 3000); return true; }
    if (alan === 'donus') { p.donus = Math.round(acidan360(n) * 10) / 10; return true; }
    if (alan === 'menzil') { if (p.tur !== 'sensor') return false; p.menzil = sinirla(n, SENSOR_BILGI.minCm, SENSOR_BILGI.maksCm); return true; }
    if (alan === 'yaricap') return alanDegistir(p, 'cap', n * 2);          // yarıçap = çap / 2
    if (alan === 'cap') {
      if (!(yuvarlakMi(p) || p.tur === 'tekerlek')) return false;
      p.cap = sinirla(n, 1, 1000); boyutEsitle(p); return true;
    }
    if (alan === 'gen' || alan === 'uzun' || alan === 'yuks') {
      if (p.tur === 'bilye') return false;
      if (p.tur === 'tekerlek' && alan !== 'gen') return false;           // tekerlek: çap + genişlik
      if (p.tur === 'plaka' && p.sekil === 'yuvarlak' && alan !== 'yuks') return false;
      p[alan] = sinirla(n, 1, 1000); return true;
    }
    return false;
  }

  // Parça için gösterilecek ölçü alanları (arayüz bunları forma çevirir).
  function olcuAlanlari(p) {
    if (p.tur === 'bilye') return [['cap', 'Çap (mm)'], ['yaricap', 'Yarıçap (mm)']];
    if (p.tur === 'tekerlek') return [['cap', 'Çap (mm)'], ['yaricap', 'Yarıçap (mm)'], ['gen', 'Genişlik (mm)']];
    if (p.tur === 'plaka' && p.sekil === 'yuvarlak') return [['cap', 'Çap (mm)'], ['yaricap', 'Yarıçap (mm)'], ['yuks', 'Kalınlık (mm)']];
    if (p.tur === 'plaka') return [['gen', 'Genişlik (mm)'], ['uzun', 'Uzunluk (mm)'], ['yuks', 'Kalınlık (mm)']];
    return [['gen', 'Genişlik (mm)'], ['uzun', 'Uzunluk (mm)'], ['yuks', 'Yükseklik (mm)']];
  }
  // Alanın şu anki değeri (yarıçap çaptan hesaplanır).
  function alanDegeri(p, alan) {
    if (alan === 'yaricap') return Math.round(p.cap * 5) / 10;
    return p[alan];
  }

  // ---------- Geometri ----------

  // Parçanın zemin izdüşümü köşeleri (dönmüş dikdörtgen), 4 nokta.
  function ayakKoseleri(p) {
    var a = acidan360(p.donus) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), k = [];
    [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(function (q) {
      var lx = q[0] * p.gen / 2, ly = q[1] * p.uzun / 2;
      k.push({ x: p.x + lx * c + ly * s, y: p.y - lx * s + ly * c });   // saat yönünde dönüş
    });
    return k;
  }
  // Parçanın eksen hizalı kutusu {x1,x2,y1,y2,z1,z2}.
  function sinirKutusu(p) {
    var x1, x2, y1, y2;
    if (yuvarlakMi(p)) { x1 = p.x - p.cap / 2; x2 = p.x + p.cap / 2; y1 = p.y - p.cap / 2; y2 = p.y + p.cap / 2; }
    else {
      var k = ayakKoseleri(p);
      x1 = Math.min.apply(null, k.map(function (q) { return q.x; })); x2 = Math.max.apply(null, k.map(function (q) { return q.x; }));
      y1 = Math.min.apply(null, k.map(function (q) { return q.y; })); y2 = Math.max.apply(null, k.map(function (q) { return q.y; }));
    }
    return { x1: x1, x2: x2, y1: y1, y2: y2, z1: p.z - p.yuks / 2, z2: p.z + p.yuks / 2 };
  }
  // Tüm parçaları saran kutu (boşsa null).
  function toplamKutu(parcalar) {
    if (!parcalar.length) return null;
    var b = null;
    parcalar.forEach(function (p) {
      var k = sinirKutusu(p);
      if (!b) b = k;
      else { b.x1 = Math.min(b.x1, k.x1); b.x2 = Math.max(b.x2, k.x2); b.y1 = Math.min(b.y1, k.y1); b.y2 = Math.max(b.y2, k.y2); b.z1 = Math.min(b.z1, k.z1); b.z2 = Math.max(b.z2, k.z2); }
    });
    return b;
  }

  // Daire (merkez, yarıçap) ile dönmüş dikdörtgen izdüşümü 1 mm'den fazla iç içe mi?
  function daireDikdortgen(d, dik) {
    var k = ayakKoseleri(dik), r = d.cap / 2, en = Infinity, pozitif = 0, negatif = 0;
    for (var i = 0; i < 4; i++) {
      var a = k[i], b = k[(i + 1) % 4], ex = b.x - a.x, ey = b.y - a.y;
      var u = Math.max(0, Math.min(1, ((d.x - a.x) * ex + (d.y - a.y) * ey) / (ex * ex + ey * ey)));
      en = Math.min(en, Math.hypot(d.x - (a.x + u * ex), d.y - (a.y + u * ey)));
      if (ex * (d.y - a.y) - ey * (d.x - a.x) >= 0) pozitif++; else negatif++;
    }
    return pozitif === 4 || negatif === 4 || en < r - 1;      // merkez dikdörtgenin içinde ya da dairenin içine girmiş
  }
  // İki parçanın zemin izdüşümleri iç içe mi? (yuvarlaklar için gerçek daire hesabı)
  function ayakCakisiyor(a, b, ka, kb) {
    var ya = yuvarlakMi(a), yb = yuvarlakMi(b);
    if (ya && yb) return Math.hypot(a.x - b.x, a.y - b.y) < (a.cap + b.cap) / 2 - 1;
    if (ya) return daireDikdortgen(a, b);
    if (yb) return daireDikdortgen(b, a);
    return Math.min(ka.x2, kb.x2) - Math.max(ka.x1, kb.x1) > 1 && Math.min(ka.y2, kb.y2) - Math.max(ka.y1, kb.y1) > 1;
  }
  // Çakışan parça çiftleri [a, b]: üç boyutta da 1 mm'den fazla iç içe geçenler (değme çakışma sayılmaz).
  function cakisanlar(t) {
    var liste = t.parcalar, kutu = liste.map(sinirKutusu), sonuc = [];
    for (var i = 0; i < liste.length; i++) {
      for (var j = i + 1; j < liste.length; j++) {
        var a = kutu[i], b = kutu[j];
        if (Math.min(a.z2, b.z2) - Math.max(a.z1, b.z1) > 1 && ayakCakisiyor(liste[i], liste[j], a, b)) sonuc.push([liste[i], liste[j]]);
      }
    }
    return sonuc;
  }

  // Nokta plakanın içinde mi? (plaka dönmüş olabilir; 0.5 mm hoşgörü)
  function noktaPlakada(pl, px, py) {
    var a = acidan360(pl.donus) * Math.PI / 180, dx = px - pl.x, dy = py - pl.y;
    var lx = dx * Math.cos(a) - dy * Math.sin(a), ly = dx * Math.sin(a) + dy * Math.cos(a);
    if (pl.sekil === 'yuvarlak') return Math.sqrt(lx * lx + ly * ly) <= pl.cap / 2 + 0.5;
    return Math.abs(lx) <= pl.gen / 2 + 0.5 && Math.abs(ly) <= pl.uzun / 2 + 0.5;
  }
  // Plakadan taşan gövde parçaları (plaka yoksa boş liste).
  function plakaDisindakiler(t) {
    var plakalar = t.parcalar.filter(function (p) { return p.tur === 'plaka'; });
    if (!plakalar.length) return [];
    return t.parcalar.filter(function (p) {
      if (GOVDE_TURLERI.indexOf(p.tur) < 0 || p.tur === 'sasi') return false;
      var k = ayakKoseleri(p);
      return !plakalar.some(function (pl) { return k.every(function (q) { return noktaPlakada(pl, q.x, q.y); }); });
    });
  }

  // ---------- Tasarım ----------

  // Boş tasarım.
  function yeniTasarim() { return { surum: SURUM, ad: 'Robotum', parcalar: [] }; }

  // Tasarımda kullanılmayan ilk kimliği verir (p1, p2 ...).
  function yeniId(t) {
    var kullanilan = {}, i = 1;
    t.parcalar.forEach(function (p) { kullanilan[p.id] = true; });
    while (kullanilan['p' + i]) i++;
    return 'p' + i;
  }
  // Tasarıma yeni parça ekler (merkez dışına kaydırmadan); eklenen parçayı döndürür, sınırdaysa null.
  function parcaEkle(t, tur, ek) {
    if (t.parcalar.length >= MAKS_PARCA) return null;
    var p = parcaOlustur(tur, ek);
    if (!p) return null;
    p.id = yeniId(t);
    t.parcalar.push(p);
    return p;
  }

  // Dışarıdan gelen tek parçayı doğrular ve temizler; geçersizse null.
  function parcaTemizle(h) {
    if (!h || typeof h !== 'object' || !Object.prototype.hasOwnProperty.call(TURLER, h.tur)) return null;
    var p = parcaOlustur(h.tur), ad = metinTemizle(h.ad, 40);
    if (ad) p.ad = ad;
    if (p.tur === 'plaka') alanDegistir(p, 'sekil', h.sekil);
    var anahtarlar = ['gen', 'uzun', 'yuks'];
    if (p.tur === 'tekerlek' || p.tur === 'bilye' || (p.tur === 'plaka' && p.sekil === 'yuvarlak')) {
      var cap = sayiOku(h.cap); if (cap === null && p.tur !== 'tekerlek') cap = sayiOku(h.gen);
      if (cap !== null) alanDegistir(p, 'cap', cap);
      anahtarlar = p.tur === 'tekerlek' ? ['gen'] : (p.tur === 'plaka' ? ['yuks'] : []);
    }
    anahtarlar.concat(['x', 'y', 'z', 'donus', 'menzil']).forEach(function (a) { if (h[a] !== undefined) alanDegistir(p, a, h[a]); });
    if (typeof h.renk === 'string') alanDegistir(p, 'renk', h.renk);
    if (typeof h.id === 'string' && /^[\w-]{1,20}$/.test(h.id)) p.id = h.id;
    return p;
  }

  // Bozuk ya da yabancı girdiyi güvenli bir tasarıma çevirir (nesne ya da JSON metni). Asla hata fırlatmaz.
  function tasarimTemizle(girdi) {
    var t = yeniTasarim();
    try {
      if (typeof girdi === 'string') girdi = JSON.parse(girdi);
      if (!girdi || typeof girdi !== 'object' || !Array.isArray(girdi.parcalar)) return t;
      var ad = metinTemizle(girdi.ad, 40);
      if (ad) t.ad = ad;
      var gorulen = {};
      girdi.parcalar.slice(0, MAKS_PARCA).forEach(function (h) {
        var p = parcaTemizle(h);
        if (!p) return;
        if (!p.id || gorulen[p.id]) p.id = '';
        if (p.id) gorulen[p.id] = true;
        t.parcalar.push(p);
      });
      t.parcalar.forEach(function (p) { if (!p.id) { p.id = yeniId(t); } });
    } catch (e) { return yeniTasarim(); }
    return t;
  }
  // Tasarımı JSON metnine çevirir.
  function tasarimJson(t) { return JSON.stringify(t, null, 2); }
  // Tasarımın bağımsız kopyası.
  function kopya(t) { return tasarimTemizle(JSON.parse(JSON.stringify(t))); }

  // ---------- Özet ve kurallar ----------

  // Ağırlık merkezi {x,y} (mm) ve toplam gram.
  function agirlikMerkezi(t) {
    var top = 0, sx = 0, sy = 0;
    t.parcalar.forEach(function (p) { var g = parcaAgirlik(p); top += g; sx += g * p.x; sy += g * p.y; });
    return { x: top ? sx / top : 0, y: top ? sy / top : 0, gram: Math.round(top) };
  }

  // Pin ve güç ipuçları (başlangıç seviyesi için kısa metinler).
  function ipuclari(say) {
    var s = [];
    if (say.sensor) {
      s.push('HC-SR04 (her biri): VCC→5V, GND→GND, Trig→dijital pin, Echo→dijital pin. Öneri: ön 2/3, sol 4/5, sağ 6/7, arka A2/A3. Sensör başına yaklaşık 15 mA.');
    }
    if (say.motor || say.l298n) {
      s.push('L298N: ENA→10, IN1→8, IN2→9 (sol motor); ENB→11, IN3→12, IN4→13 (sağ motor). ENA/ENB PWM pinine bağlanır (3,5,6,9,10,11). L298N GND ile Arduino GND mutlaka ortak olsun.');
      s.push('Motorları asla Arduino 5V pininden besleme. Her DC motor yürürken ~200–300 mA, sıkışınca 1 A üstü çeker.');
    }
    if (say.pil) {
      s.push('Pil: L298N\'in 12V girişine 6–12 V ver (4×AA ≈ 6 V yeterli; L298N yaklaşık 2 V düşürür). 7 V üstünde Arduino\'yu L298N 5V çıkışından ya da Vin pininden besleyebilirsin.');
    }
    if (say.bluetooth) s.push('Bluetooth (HC-05/06): TX→Arduino RX, RX→TX (gerilim bölücüyle 3.3 V). Pin 0/1 yerine SoftwareSerial ile A0/A1 kullan, yoksa kod yüklerken çakışır.');
    if (say.tekerlek >= 3 && say.motor > 2) s.push('Dört (ya da altı) motor tek L298N\'e bağlanacaksa sağ ve sol tarafın motorlarını paralel bağla (akım artar) ya da iki L298N kullan.');
    return s;
  }

  // Tasarımın özeti: boyut, ağırlık, sayılar, iz genişliği, ipuçları ve kural kontrolleri.
  function ozet(t) {
    var say = {};
    TUR_SIRASI.forEach(function (k) { say[k] = 0; });
    t.parcalar.forEach(function (p) { say[p.tur]++; });
    var kutu = toplamKutu(t.parcalar), gm = agirlikMerkezi(t);
    var tekerlekler = t.parcalar.filter(function (p) { return p.tur === 'tekerlek'; });
    var bilyeler = t.parcalar.filter(function (p) { return p.tur === 'bilye'; });
    var capOrt = tekerlekler.length ? tekerlekler.reduce(function (a, p) { return a + p.cap; }, 0) / tekerlekler.length : 0;
    var xs = tekerlekler.map(function (p) { return p.x; });
    var iz = xs.length >= 2 ? Math.max.apply(null, xs) - Math.min.apply(null, xs) : 0;
    var sonuc = {
      en: kutu ? Math.round((kutu.x2 - kutu.x1) * 10) / 10 : 0,
      boy: kutu ? Math.round((kutu.y2 - kutu.y1) * 10) / 10 : 0,
      yukseklik: kutu ? Math.round((kutu.z2 - kutu.z1) * 10) / 10 : 0,
      toplamGram: gm.gram, agirlikMerkezi: { x: Math.round(gm.x * 10) / 10, y: Math.round(gm.y * 10) / 10 },
      tekerlekSayisi: tekerlekler.length, bilyeSayisi: bilyeler.length, sensorSayisi: say.sensor, motorSayisi: say.motor,
      tekerlekCapiMm: Math.round(capOrt * 10) / 10, izGenisligiMm: Math.round(iz * 10) / 10,
      sayilar: say, kurallar: [], ipuclari: ipuclari(say), cakismalar: [], tasanlar: []
    };
    var K = sonuc.kurallar;
    function ekle(seviye, metin) { K.push({ seviye: seviye, metin: metin }); }

    if (!t.parcalar.length) { ekle('bilgi', 'Tasarım boş. "Örnek robot yükle" ya da sol panelden parça ekle.'); return sonuc; }
    if (!say.sensor) ekle('uyari', 'Hiç HC-SR04 sensörü yok: robot engelleri göremez.');
    else if (!t.parcalar.some(function (p) { return p.tur === 'sensor' && Math.abs(((acidan360(p.donus) + 180) % 360) - 180) <= 20; })) {
      ekle('uyari', 'Öne bakan sensör yok: robot önündeki engeli göremez.');
    }
    if (tekerlekler.length < 2) ekle('uyari', 'En az 2 tekerlek gerekir (şimdi ' + tekerlekler.length + ').');
    else if (tekerlekler.length === 2 && !bilyeler.length) ekle('uyari', '2 tekerlekli robot dengede durmak için bir bilye (sarhoş) tekerlek ister.');
    if (tekerlekler.some(function (p) { return Math.abs(p.cap - tekerlekler[0].cap) > 0.5; })) ekle('uyari', 'Tekerlekler farklı çapta: robot düz gitmez.');
    tekerlekler.concat(bilyeler).forEach(function (p) {
      var fark = Math.round((p.z - p.cap / 2) * 10) / 10;
      if (Math.abs(fark) > 2) ekle('uyari', p.ad + ' yere tam basmıyor: alt noktası zeminden ' + fark + ' mm ' + (fark > 0 ? 'yukarıda.' : 'aşağıda (yarım gömülü).'));
    });
    if (tekerlekler.length && say.motor < tekerlekler.length) ekle('bilgi', 'Sürüş tekerleği ' + tekerlekler.length + ', motor ' + say.motor + ': her sürüş tekerleğine bir motor gerekir.');
    if (say.motor && !say.l298n) ekle('uyari', 'Motor var ama L298N sürücü yok.');
    if (!say.uno) ekle('uyari', 'Arduino Uno yok.');
    if (!say.pil) ekle('uyari', 'Pil kutusu yok.');

    sonuc.cakismalar = cakisanlar(t);
    sonuc.cakismalar.slice(0, 5).forEach(function (c) { ekle('uyari', 'Parçalar çakışıyor: ' + c[0].ad + ' ↔ ' + c[1].ad + '.'); });
    if (sonuc.cakismalar.length > 5) ekle('uyari', '…ve ' + (sonuc.cakismalar.length - 5) + ' çakışma daha.');
    sonuc.tasanlar = plakaDisindakiler(t);
    sonuc.tasanlar.forEach(function (p) { ekle('uyari', p.ad + ' plakadan taşıyor.'); });

    // Ağırlık merkezi, yere basan noktaların (tekerlek + bilye) kapladığı alanın içinde olmalı.
    var temas = tekerlekler.concat(bilyeler);
    if (temas.length >= 3) {
      var tx = temas.map(function (p) { return p.x; }), ty = temas.map(function (p) { return p.y; });
      if (gm.x < Math.min.apply(null, tx) || gm.x > Math.max.apply(null, tx) || gm.y < Math.min.apply(null, ty) || gm.y > Math.max.apply(null, ty)) {
        ekle('uyari', 'Ağırlık merkezi tekerleklerin oluşturduğu alanın dışında: robot devrilebilir.');
      } else if (kutu && Math.abs(gm.x) > 0.1 * (kutu.x2 - kutu.x1)) {
        ekle('bilgi', 'Ağırlık merkezi sağ/sola kaymış (' + Math.round(gm.x) + ' mm). Ağır parçaları ortaya al.');
      }
    }
    if (!K.length) ekle('tamam', 'Kurallar tamam: sorun görünmüyor.');
    return sonuc;
  }

  // ---------- Simülasyon değerleri ----------

  // Oyunun okuyacağı sade değerler (bkz. dosya başı).
  function simDegerleri(t) {
    var kutu = toplamKutu(t.parcalar);
    if (!kutu) return { yaricapHucre: 0, izGenisligiCm: 0, tekerlekCapiCm: 0, sensorSayisi: 0, sensorler: [] };
    var cx = (kutu.x1 + kutu.x2) / 2, cy = (kutu.y1 + kutu.y2) / 2, r = 0;
    t.parcalar.forEach(function (p) {
      if (yuvarlakMi(p)) { r = Math.max(r, Math.hypot(p.x - cx, p.y - cy) + p.cap / 2); return; }
      ayakKoseleri(p).forEach(function (q) { r = Math.max(r, Math.hypot(q.x - cx, q.y - cy)); });
    });
    var o = ozet(t), yuvarla1 = function (n) { return Math.round(n * 10) / 10; };
    var sensorler = t.parcalar.filter(function (p) { return p.tur === 'sensor'; }).map(function (p) {
      var a = acidan360(p.donus); if (a > 180) a -= 360;
      return { ad: p.ad, aciDerece: yuvarla1(a), x: yuvarla1((p.x - cx) / 10), y: yuvarla1((p.y - cy) / 10) };
    });
    return { yaricapHucre: Math.round(r / HUCRE_MM * 1000) / 1000, izGenisligiCm: yuvarla1(o.izGenisligiMm / 10),
             tekerlekCapiCm: yuvarla1(o.tekerlekCapiMm / 10), sensorSayisi: sensorler.length, sensorler: sensorler };
  }

  // ---------- Hazır robot kurucu (örnek robot ve asistan kullanır) ----------

  // Plaka şekli ve ölçüsüne göre parçaları yerleştirir (plaka merkezi 0,0). Tasarım döndürür.
  function yerlestir(oz, W, L) {
    var t = yeniTasarim(), yuvarlak = oz.sekil === 'yuvarlak';
    var capT = oz.tekerlekCap, genT = Math.max(15, Math.round(capT * 0.4)), TH = 4;
    var yer = capT / 2 + 9;                     // plaka altı: motor üstüne oturur
    var ustZ = yer + TH;                        // plaka üst yüzeyi
    var pl = parcaEkle(t, 'plaka', { x: 0, y: 0, z: yer + TH / 2, ad: 'Plaka' });
    if (yuvarlak) { alanDegistir(pl, 'sekil', 'yuvarlak'); alanDegistir(pl, 'cap', W); } else { pl.gen = W; pl.uzun = L; }
    pl.yuks = TH;
    var yarimX = yuvarlak ? W / 2 : W / 2, yarimY = yuvarlak ? W / 2 : L / 2;
    function kenar(yon) {                       // sensör merkezinin plaka kenarına uzaklığı
      var yarim = yon === 'on' || yon === 'arka' ? yarimY : yarimX;
      return (yuvarlak ? Math.sqrt(Math.max(0, yarim * yarim - 22.5 * 22.5)) : yarim) - 8.5;
    }
    var yonler = oz.sensorYonleri, var_ = {};
    yonler.forEach(function (y) { var_[y] = true; });
    yonler.forEach(function (y) {
      var e = kenar(y), s = parcaEkle(t, 'sensor', { ad: YON_AD[y] + ' sensör', donus: YONLER[y] });
      s.z = ustZ + s.yuks / 2;
      s.x = y === 'sag' ? e : (y === 'sol' ? -e : 0);
      s.y = y === 'on' ? e : (y === 'arka' ? -e : 0);
    });
    // Yerleşim alanı (kenar sensörlerine pay bırakılır); yuvarlakta içine çizilen kare
    var a = yuvarlak ? { x1: -0.7 * yarimX, x2: 0.7 * yarimX, y1: -0.7 * yarimY, y2: 0.7 * yarimY }
      : { x1: -W / 2 + 4 + (var_.sol ? 19 : 0), x2: W / 2 - 4 - (var_.sag ? 19 : 0), y1: -L / 2 + 4 + (var_.arka ? 19 : 0), y2: L / 2 - 4 - (var_.on ? 19 : 0) };
    var satir1 = ['uno', 'l298n'], satir2 = ['pil'];
    if (oz.bluetooth) satir2.push('bluetooth');
    var parca = function (tur) { return parcaEkle(t, tur); };
    var s1 = satir1.map(parca), s2 = satir2.map(parca);
    var d1 = Math.max.apply(null, s1.map(function (p) { return p.uzun; })), d2 = Math.max.apply(null, s2.map(function (p) { return p.uzun; }));
    var ust = (a.y1 + a.y2) / 2 + (d1 + 8 + d2) / 2, cx = (a.x1 + a.x2) / 2;
    function diz(satir, yMerkez) {
      var gen = satir.reduce(function (n, p) { return n + p.gen; }, 0) + 10 * (satir.length - 1), x = cx - gen / 2;
      satir.forEach(function (p) { p.x = x + p.gen / 2; p.y = yMerkez; p.z = ustZ + p.yuks / 2; x += p.gen + 10; });
    }
    diz(s1, ust - d1 / 2); diz(s2, ust - d1 - 8 - d2 / 2);
    if (s2[0] && satir2.length === 1) s2[0].x = cx;
    // Ağırlık merkezi (plaka üstü parçalardan): tekerlek ekseni buna göre
    var g = agirlikMerkezi(t), n = oz.tekerlek, surucu = n === 3 ? 2 : n, bilye = surucu === 2;
    var ek = bilye ? g.y - 0.08 * (yuvarlak ? W : L) : g.y, adim = 0.3 * (yuvarlak ? W : L);
    var eksenler = surucu === 2 ? [ek] : (surucu === 4 ? [ek + adim, ek - adim] : [ek + adim, ek, ek - adim]);
    var adlar = surucu === 2 ? [''] : (surucu === 4 ? [' ön', ' arka'] : [' ön', ' orta', ' arka']);
    eksenler.forEach(function (y, i) {
      [-1, 1].forEach(function (yan) {
        var yy = Math.max(0, Math.abs(y) - capT / 2);           // yuvarlak plakada tekerleğin plakaya en yakın noktası
        var ex = yuvarlak ? Math.sqrt(Math.max(0, yarimX * yarimX - yy * yy)) : yarimX;
        var xm = yan * (ex + 5 + genT / 2), ad = (yan < 0 ? 'Sol' : 'Sağ') + adlar[i];
        var tk = parcaEkle(t, 'tekerlek', { ad: ad + ' tekerlek', x: xm, y: y, z: capT / 2 });
        alanDegistir(tk, 'cap', capT); alanDegistir(tk, 'gen', genT); tk.x = xm; tk.z = capT / 2;
        var m = parcaEkle(t, 'motor', { ad: ad + ' motor', x: yan * (ex + 5 - 35), y: y, z: capT / 2 });
      });
    });
    if (bilye) {
      var b = parcaEkle(t, 'bilye', { ad: 'Bilye tekerlek', x: 0, y: (yuvarlak ? W : L) / 2 - 22 });
      b.z = b.cap / 2;
    }
    t.parcalar.forEach(function (q) { q.x = Math.round(q.x * 10) / 10; q.y = Math.round(q.y * 10) / 10; });
    return t;
  }

  // Özelliklerden dengeli bir robot kurar; plaka küçükse parçalar sığana dek büyütür.
  // oz: {tekerlek:2..6, sensorYonleri:['on','sol','sag','arka'], sekil, gen, uzun, cap, bluetooth, tekerlekCap, ad}
  // Döner: { tasarim, notlar:[...] }
  function robotKur(oz) {
    oz = oz || {};
    var o = {
      tekerlek: sinirla(Math.round(sayiOku(oz.tekerlek) || 2), 2, 6),
      sensorYonleri: Array.isArray(oz.sensorYonleri) ? oz.sensorYonleri.filter(function (y) { return YONLER[y] !== undefined; }) : ['on', 'sol', 'sag'],
      sekil: oz.sekil === 'yuvarlak' ? 'yuvarlak' : 'dikdortgen', bluetooth: !!oz.bluetooth,
      tekerlekCap: sinirla(sayiOku(oz.tekerlekCap) || 65, 30, 200)
    };
    if (o.tekerlek === 5) o.tekerlek = 4;
    var W = o.sekil === 'yuvarlak' ? (sayiOku(oz.cap) || 200) : (sayiOku(oz.gen) || 200);
    var L = o.sekil === 'yuvarlak' ? W : (sayiOku(oz.uzun) || 150), W0 = W, notlar = [], t;
    for (var adim = 0; adim < 80; adim++) {
      t = yerlestir(o, W, L);
      if (!cakisanlar(t).length && !plakaDisindakiler(t).length) break;
      W += 10; L += 10;
    }
    if (cakisanlar(t).length || plakaDisindakiler(t).length) notlar.push('Yerleşim tam temiz olmadı; parçaları elle düzeltmen gerekebilir.');
    if (W > W0) notlar.push('Parçalar sığmadığı için plakayı ' + (o.sekil === 'yuvarlak' ? 'çapı ' + W + ' mm' : W + ' x ' + L + ' mm') + ' yaptım.');
    t.ad = metinTemizle(oz.ad, 40) || 'Robotum';
    return { tasarim: t, notlar: notlar };
  }

  // Örnek robot: plaka + 2 tekerlek (+motor) + bilye + Uno + L298N + pil + 3 HC-SR04 (ön, sol, sağ).
  function ornekRobot() {
    var t = robotKur({}).tasarim;
    t.ad = 'Örnek robot';
    return t;
  }

  // ---------- Depolama ----------

  // Tasarımı tarayıcı deposuna yazar. Özel modda hata verirse sessizce false döner.
  function depoyaYaz(t, depo) {
    try { depo = depo || kok.localStorage; depo.setItem(ANAHTAR, tasarimJson(t)); return true; } catch (e) { return false; }
  }
  // Kayıtlı tasarımı okur; yoksa/bozuksa null.
  function depodanOku(depo) {
    try {
      depo = depo || kok.localStorage;
      var s = depo.getItem(ANAHTAR);
      if (!s) return null;
      var t = tasarimTemizle(s);
      return t.parcalar.length ? t : null;
    } catch (e) { return null; }
  }

  var API = {
    ANAHTAR: ANAHTAR, MAKS_PARCA: MAKS_PARCA, TURLER: TURLER, TUR_SIRASI: TUR_SIRASI, YONLER: YONLER, YON_AD: YON_AD, SENSOR_BILGI: SENSOR_BILGI,
    sayiOku: sayiOku, yuvarlakMi: yuvarlakMi, parcaOlustur: parcaOlustur, parcaAgirlik: parcaAgirlik, yonTuru: yonTuru,
    alanDegistir: alanDegistir, olcuAlanlari: olcuAlanlari, alanDegeri: alanDegeri,
    ayakKoseleri: ayakKoseleri, sinirKutusu: sinirKutusu, toplamKutu: toplamKutu, cakisanlar: cakisanlar, plakaDisindakiler: plakaDisindakiler,
    yeniTasarim: yeniTasarim, parcaEkle: parcaEkle, tasarimTemizle: tasarimTemizle, tasarimJson: tasarimJson, kopya: kopya,
    agirlikMerkezi: agirlikMerkezi, ozet: ozet, simDegerleri: simDegerleri,
    robotKur: robotKur, ornekRobot: ornekRobot, depoyaYaz: depoyaYaz, depodanOku: depodanOku
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.Atolye = API;
})(typeof window !== 'undefined' ? window : globalThis);
