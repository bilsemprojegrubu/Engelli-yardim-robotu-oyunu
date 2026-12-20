/*
 * gorus.js — Robotun "kamerası" (simülasyon). ESP32-CAM benzeri düşük çözünürlüklü görüş.
 * 21 ışın, yaklaşık 100° görüş, en çok 5 hücre (2,5 m). Her ışın ilk gördüğü şeyin
 * RENGİNİ (gürültülü) ve — yeterince yakınsa (2,5 hücre) — DESENİNİ okur.
 * Robot eşyanın adını/yerini bilmez; yalnız görünüşünü (renk + desen) görür.
 */
(function (kok) {
  'use strict';
  var Katalog = kok.Katalog || require('./katalog.js');

  var ISIN = 21, GORUS_ACISI = 100 * Math.PI / 180, MENZIL = 5, DESEN_MENZIL = 2.5, ADIM = 0.05;
  var DUVAR_RENK = '#d8d2c8';

  function gauss(rng) { var u = 1 - rng(), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  function mobilyaBul(d, cx, cy) {
    for (var i = 0; i < d.mobilyalar.length; i++) {
      var m = d.mobilyalar[i];
      if (cx >= m.x && cx < m.x + m.w && cy >= m.y && cy < m.y + m.h) return m;
    }
    return null;
  }

  /*
   * Bir kare çeker. Dönüş: [{ aci, uz(hücre), hucre:{x,y}|null (menzilde hiçbir şey yoksa null),
   *   tur:'duvar'|'esya'|'yok', renk:'#rrggbb', desen: string|null }]
   */
  function bak(d, robot, rng, ayar) {
    rng = rng || Math.random;
    var sig = 6 + ((ayar && ayar.gurultu) || 0) * 25, sonuc = [], i, t;
    for (i = 0; i < ISIN; i++) {
      var a = robot.yon + (i / (ISIN - 1) - 0.5) * GORUS_ACISI, dx = Math.cos(a), dy = Math.sin(a), vur = null;
      for (t = 0.2; t <= MENZIL; t += ADIM) {
        var cx = Math.floor(robot.x + dx * t), cy = Math.floor(robot.y + dy * t);
        if (cx < 0 || cy < 0 || cx >= d.genislik || cy >= d.yukseklik || d.engel[cy][cx]) { vur = { x: cx, y: cy, t: t }; break; }
      }
      if (!vur) { sonuc.push({ aci: a, uz: MENZIL, hucre: null, tur: 'yok', renk: null, desen: null }); continue; }
      var m = (vur.x >= 0 && vur.y >= 0 && vur.x < d.genislik && vur.y < d.yukseklik) ? mobilyaBul(d, vur.x, vur.y) : null;
      var renk = m ? m.renk : DUVAR_RENK, c = Katalog.rgb(renk);
      renk = Katalog.hexe(c[0] + gauss(rng) * sig, c[1] + gauss(rng) * sig, c[2] + gauss(rng) * sig);
      var desen = null;
      if (vur.t <= DESEN_MENZIL) desen = m ? (m.desen || (Katalog.TURLER[m.tur || m.id] || {}).desen || 'yok') : 'duvar';
      sonuc.push({ aci: a, uz: vur.t, hucre: { x: vur.x, y: vur.y }, tur: m ? 'esya' : 'duvar', renk: renk, desen: desen });
    }
    return sonuc;
  }

  var API = { bak: bak, ISIN: ISIN, MENZIL: MENZIL, DESEN_MENZIL: DESEN_MENZIL, GORUS_ACISI: GORUS_ACISI };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.Gorus = API;
})(typeof window !== 'undefined' ? window : globalThis);
