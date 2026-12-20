/*
 * katalog.js — Eşya kataloğu: her türün boyutu, rengi, yüksekliği ve "deseni" (görünüş işareti).
 * Robot eşyaları ADIYLA değil, GÖRÜNÜŞÜYLE (renk + desen) tanır; bu yüzden renkler birbirinden
 * ayrı seçildi. Çizim koduna bağlı değildir (saf veri + küçük hesaplar).
 *
 * w, h: hücre (1 hücre = 50 cm). yuk: yükseklik (cm). ag: yaklaşık ağırlık (kg).
 * desen: kamera yakından görünce okuduğu işaret ('yok', 'daire', 'serit', 'kare', 'raf', 'cekmece', ...).
 */
(function (kok) {
  'use strict';

  var TURLER = {
    buzdolabi:  { ad: 'Buzdolabı',          w: 2, h: 1, renk: '#c7d7e4', yuk: 180, ag: 70, desen: 'serit' },
    camasir:    { ad: 'Çamaşır makinesi',   w: 1, h: 1, renk: '#f4f4f4', yuk: 85,  ag: 65, desen: 'daire' },
    bulasik:    { ad: 'Bulaşık makinesi',   w: 1, h: 1, renk: '#8e9aa4', yuk: 85,  ag: 50, desen: 'kare' },
    ocak:       { ad: 'Ocak / fırın',       w: 1, h: 1, renk: '#c0392b', yuk: 90,  ag: 45, desen: 'daire' },
    tezgah:     { ad: 'Tezgâh',             w: 3, h: 1, renk: '#b9a98f', yuk: 90,  ag: 60, desen: 'yok' },
    masa:       { ad: 'Yemek masası',       w: 2, h: 1, renk: '#b08a63', yuk: 75,  ag: 25, desen: 'yok' },
    calisma:    { ad: 'Çalışma masası',     w: 2, h: 1, renk: '#6f4a2a', yuk: 75,  ag: 30, desen: 'cekmece' },
    sandalye:   { ad: 'Sandalye',           w: 1, h: 1, renk: '#e0a45b', yuk: 90,  ag: 5,  desen: 'yok' },
    sehpa:      { ad: 'Sehpa',              w: 2, h: 1, renk: '#e6c58f', yuk: 40,  ag: 10, desen: 'yok' },
    kanepe:     { ad: 'Kanepe',             w: 3, h: 1, renk: '#9aa7c7', yuk: 80,  ag: 45, desen: 'yastik' },
    koltuk:     { ad: 'Koltuk',             w: 1, h: 1, renk: '#6f86b8', yuk: 80,  ag: 25, desen: 'yastik' },
    tv:         { ad: 'TV',                 w: 2, h: 1, renk: '#2b2f3a', yuk: 90,  ag: 20, desen: 'ekran' },
    kitaplik:   { ad: 'Kitaplık',           w: 2, h: 1, renk: '#4e3524', yuk: 180, ag: 50, desen: 'raf' },
    dolap:      { ad: 'Dolap',              w: 2, h: 1, renk: '#a98f6b', yuk: 160, ag: 60, desen: 'kapak' },
    yatak:      { ad: 'Yatak',              w: 2, h: 2, renk: '#c9a7c9', yuk: 55,  ag: 60, desen: 'yastik' },
    komodin:    { ad: 'Komodin',            w: 1, h: 1, renk: '#c8a27a', yuk: 50,  ag: 12, desen: 'cekmece' },
    lavabo:     { ad: 'Lavabo',             w: 2, h: 1, renk: '#cfe3ee', yuk: 85,  ag: 20, desen: 'oval' },
    klozet:     { ad: 'Klozet',             w: 1, h: 1, renk: '#eaf0f4', yuk: 45,  ag: 25, desen: 'oval' },
    kuvet:      { ad: 'Küvet',              w: 3, h: 2, renk: '#7fc4e0', yuk: 60,  ag: 55, desen: 'dalga' },
    havluluk:   { ad: 'Havluluk',           w: 1, h: 1, renk: '#a8b5bd', yuk: 110, ag: 4,  desen: 'cizgi' },
    saksi:      { ad: 'Saksı (bitki)',      w: 1, h: 1, renk: '#3f8f4f', yuk: 100, ag: 8,  desen: 'yaprak' },
    engel:      { ad: 'Genel engel',        w: 1, h: 1, renk: '#8a8f98', yuk: 60,  ag: 10, desen: 'yok' }
  };

  var DESENLER = ['yok', 'daire', 'serit', 'kare', 'raf', 'cekmece', 'yastik', 'ekran', 'kapak', 'oval', 'dalga', 'cizgi', 'yaprak'];

  function rgb(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ''));
    if (!m) return [128, 128, 128];
    var n = parseInt(m[1], 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function hexe(r, g, b) {
    function k(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + k(r) + k(g) + k(b);
  }
  function renkUzakligi(a, b) {
    var x = rgb(a), y = rgb(b);
    return Math.sqrt((x[0] - y[0]) * (x[0] - y[0]) + (x[1] - y[1]) * (x[1] - y[1]) + (x[2] - y[2]) * (x[2] - y[2]));
  }

  /*
   * Görünüşten tür tahmini: renk (gürültülü olabilir) ve, yakından görülebiliyorsa, desen.
   * desen: ölçülemediyse null/undefined. Döner: { tur, ad, uzaklik, guven(0..1) }
   */
  function tanimla(renk, desen) {
    var en = null, ikinci = Infinity;
    Object.keys(TURLER).forEach(function (t) {
      if (t === 'engel') return;
      var u = renkUzakligi(renk, TURLER[t].renk);
      if (desen) u += TURLER[t].desen === desen ? 0 : 45;     // desen uyuşmuyorsa ceza
      if (!en || u < en.uzaklik) { if (en) ikinci = en.uzaklik; en = { tur: t, ad: TURLER[t].ad, uzaklik: u }; }
      else if (u < ikinci) ikinci = u;
    });
    en.guven = Math.max(0, Math.min(1, (ikinci - en.uzaklik) / 60));
    return en;
  }

  // Bir eşyanın sayısal değerleri (panelde göstermek için)
  function degerler(m) {
    var t = TURLER[m.tur || m.id] || TURLER.engel;
    var genCm = Math.round(m.w * 50), derCm = Math.round(m.h * 50), yuk = m.yuk || t.yuk;
    return { tur: m.tur || m.id, ad: m.ad || t.ad, genislikCm: genCm, derinlikCm: derCm, yukseklikCm: yuk,
      alanM2: Math.round(genCm * derCm / 100) / 100, agirlikKg: t.ag, renk: m.renk || t.renk, desen: m.desen || t.desen };
  }

  var API = { TURLER: TURLER, DESENLER: DESENLER, rgb: rgb, hexe: hexe, renkUzakligi: renkUzakligi, tanimla: tanimla, degerler: degerler };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.Katalog = API;
})(typeof window !== 'undefined' ? window : globalThis);
