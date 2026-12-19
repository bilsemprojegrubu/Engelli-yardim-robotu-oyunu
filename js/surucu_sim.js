/*
 * surucu_sim.js — Beceri arayüzünün (beceriler.js) SİMÜLASYON sürücüsü.
 *
 * Gerçek robota geçerken bu dosyanın yerine, aynı metotları yazan bir
 * "surucu_gercek.js" gelir (ör. ilerle() motor sürücüye komut gönderir).
 * Prototip robotun kolu yok: sadece yürüme ve düğmeye basma var.
 *
 * Seçenekler:
 *   ayarlar()          -> {hiz}  (oyuncunun ayarları)
 *   animasyon(ms, fn, kontrol) -> Promise. fn(p) p:0..1. Her karede kontrol() çağrılmalı.
 *                          Varsayılan: anında bitir (testler için).
 *   olay(mesaj)        -> anlatım satırı (günlüğe yazılır)
 *   iptal()            -> true ise acil durdurma: sürücü 'acilDurdurma' hatası fırlatır
 */
(function (kok) {
  'use strict';
  var S = kok.Sabitler || require('./sabitler.js');
  var Dunya = kok.Dunya || require('./dunya.js');

  var PI = Math.PI;

  function acilHata() {
    var e = new Error('Acil durdurma');
    e.acilDurdurma = true;
    return e;
  }

  // 3,5 -> "3,5" (arayüz Türkçe)
  function sayi(n, basamak) { return Number(n).toFixed(basamak === undefined ? 1 : basamak).replace('.', ','); }

  function aciFarki(a, b) {            // a'dan b'ye en kısa dönüş (radyan)
    var f = (b - a) % (2 * PI);
    if (f > PI) f -= 2 * PI;
    if (f < -PI) f += 2 * PI;
    return f;
  }

  function SimSurucu(dunya, secenek) {
    var d = dunya;
    var sec = secenek || {};
    var ayarlar = sec.ayarlar || function () { return S.VARSAYILAN_AYARLAR; };
    var olay = sec.olay || function () {};
    var animasyonFn = sec.animasyon || async function (ms, fn) { fn(1); };
    var self = this;
    self.iptal = sec.iptal || function () { return false; };

    function kontrol() { if (self.iptal()) throw acilHata(); }
    async function anim(ms, fn) {
      kontrol();
      await animasyonFn(ms / Math.max(0.1, ayarlar().hiz), fn, kontrol);
      kontrol();
    }
    function mesafe(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
    function hata(neden, ek) { return Object.assign({ basari: false, neden: neden }, ek || {}); }

    // ---- Gözlem ----
    this.algi = function () { return Dunya.goruntu(d); };

    // ---- Konum ve hareket ----
    this.ilerle = async function (x, y, opts) {
      var r = d.robot, bas = Dunya.hucre(r);
      if (!Dunya.yurunebilir(d, x, y)) return hata('Önümde engel var.');
      if (mesafe(bas, { x: x, y: y }) !== 1) return hata('Hedef hücre yan hücre değil.');
      var x0 = r.x, y0 = r.y, yon0 = r.yon;
      var yon1 = Math.atan2(y - bas.y, x - bas.x);
      var dy = aciFarki(yon0, yon1);
      var u = d.kullanici, ux0 = u.x, uy0 = u.y;
      try {
        await anim(230, function (p) {
          r.x = x0 + (x + 0.5 - x0) * p;
          r.y = y0 + (y + 0.5 - y0) * p;
          r.yon = yon0 + dy * Math.min(1, p * 3);
          if (opts && opts.eslik) {                    // kullanıcı robotun eski yerine doğru gelir
            u.x = ux0 + (x0 - ux0) * p; u.y = uy0 + (y0 - uy0) * p;
          }
        });
      } catch (e) { if (e.acilDurdurma) self.hizala(); throw e; }
      r.x = x + 0.5; r.y = y + 0.5;
      return { basari: true };
    };

    // ---- Düğmeler ----
    this.dugmeBas = async function (hedef, acik) {
      await anim(300, function () {});
      if (hedef === 'tv') { d.aygitlar.tv.acik = acik; return { basari: true }; }
      if (hedef.indexOf('isik:') === 0) {
        var oda = d.odalar[hedef.slice(5)];
        if (!oda) return hata('Böyle bir oda yok.');
        oda.isik = acik;
        return { basari: true };
      }
      return hata('Bilinmeyen düğme: ' + hedef);
    };

    // Acil durdurmadan sonra: robotu hücre ortasına oturt.
    this.hizala = function () {
      var r = d.robot, h = Dunya.hucre(r);
      if (Dunya.yurunebilir(d, h.x, h.y)) { r.x = h.x + 0.5; r.y = h.y + 0.5; }
    };
  }

  var API = { SimSurucu: SimSurucu, sayi: sayi };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.SurucuSim = API;
})(typeof window !== 'undefined' ? window : globalThis);
