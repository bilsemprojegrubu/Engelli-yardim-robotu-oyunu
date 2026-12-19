/*
 * planlayici.js — KATMAN 2: görevi adımlara bölme.
 *
 * Girdi : anlayıcıdan gelen görev  {tur:'isik', oda:'banyo', acik:false, ...}
 *         + robotun "gözlemi" (dünyanın bir kopyası)
 * Çıktı : { adimlar: [ {beceri:'git', girdi:{...}, aciklama:'...'}, ... ],
 *           notlar: [...], bilgi: '...' , hata: '...' }
 *
 * Plan sadece beceri ADLARINI ve girdilerini üretir (beceriler.js'e bak).
 * Donanım hakkında hiçbir şey bilmez; bu yüzden gerçek robotta aynen kullanılabilir.
 * Görevler sırayla planlanır: ikinci görevin planı birincisi bittikten sonra yapılır.
 *
 * Prototip robotun kolu yok; bu yüzden eşya getirme, kapak/kapı/buzdolabı açma
 * görevleri yoktur. Kalanlar: git, yanıma gel, ışık, TV, beni X'e götür.
 */
(function (kok) {
  'use strict';
  var Dunya = kok.Dunya || require('./dunya.js');
  var ODA_ADLARI = Dunya.ODA_ADLARI;

  function adim(beceri, girdi, aciklama) { return { beceri: beceri, girdi: girdi, aciklama: aciklama }; }

  function mesafe(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

  // Anlayıcının "yer" tanımını (mobilya/cihaz) beceri katmanının hedef biçimine çevirir
  function yerHedefi(y) { return { tur: 'aygit', aygit: y.id }; }

  function kullaniciOdasi(g) {
    var h = Dunya.hucre(g.kullanici);
    return Dunya.odaBul(g, h.x, h.y);
  }

  var PLANLAR = {
    isik: function (g, gorev) {
      var odalar;
      if (gorev.oda === 'hepsi') odalar = Object.keys(g.odalar);
      else if (gorev.oda === 'kullanici') odalar = [kullaniciOdasi(g)];
      else odalar = [gorev.oda];
      var a = [], notlar = [];
      // Robota en yakın odadan başla (basit sıralama)
      var rob = Dunya.hucre(g.robot);
      odalar.sort(function (x, y) { return mesafe(g.odalar[x].anahtar, rob) - mesafe(g.odalar[y].anahtar, rob); });
      odalar.forEach(function (o) {
        var oda = g.odalar[o];
        if (oda.isik === gorev.acik) { notlar.push(oda.ad + ' ışığı zaten ' + (gorev.acik ? 'açık' : 'kapalı') + '.'); return; }
        a.push(adim('git', { hedef: { tur: 'anahtar', oda: o } }, oda.ad + ' anahtarına git'));
        a.push(adim('isik', { oda: o, acik: gorev.acik }, oda.ad + ' ışığını ' + (gorev.acik ? 'aç' : 'kapat')));
      });
      return a.length ? { adimlar: a, notlar: notlar } : { adimlar: [], bilgi: notlar.join(' ') };
    },

    tv: function (g, gorev) {
      if (g.aygitlar.tv.acik === gorev.acik) return { adimlar: [], bilgi: 'Televizyon zaten ' + (gorev.acik ? 'açık' : 'kapalı') + '.' };
      var a = [];
      a.push(adim('git', { hedef: { tur: 'aygit', aygit: 'tv' } }, 'Televizyonun yanına git'));
      a.push(adim('tv', { acik: gorev.acik }, 'Televizyonu ' + (gorev.acik ? 'aç' : 'kapat')));
      return { adimlar: a };
    },

    git: function (g, gorev) {
      var a = [];
      if (gorev.yer) a.push(adim('git', { hedef: yerHedefi(gorev.yer) }, 'Hedefin yanına git'));
      else a.push(adim('git', { hedef: { tur: 'oda', oda: gorev.oda } }, ODA_ADLARI[gorev.oda].yonelme + ' git'));
      return { adimlar: a };
    },

    yanimaGel: function (g) {
      return { adimlar: [adim('git', { hedef: { tur: 'kullanici' } }, 'Yanına git')] };
    },

    gotur: function (g, gorev) {
      if (gorev.hedefYer) {                                   // mobilyanın yanına
        return { adimlar: [
          adim('git', { hedef: { tur: 'kullanici' } }, 'Yanına git'),
          adim('eslikEt', { hedef: yerHedefi(gorev.hedefYer) }, 'Seni hedefin yanına götür')
        ] };
      }
      if (kullaniciOdasi(g) === gorev.hedefOda)
        return { adimlar: [], bilgi: 'Zaten ' + ODA_ADLARI[gorev.hedefOda].yalin + 'dasın.' };
      return { adimlar: [
        adim('git', { hedef: { tur: 'kullanici' } }, 'Yanına git'),
        adim('eslikEt', { hedefOda: gorev.hedefOda }, 'Seni ' + ODA_ADLARI[gorev.hedefOda].yonelme + ' götür')
      ] };
    }
  };

  function planla(gorev, gozlem) {
    var f = PLANLAR[gorev.tur];
    if (!f) return { adimlar: [], hata: 'Bu görevi planlayamıyorum: ' + gorev.tur };
    var p = f(gozlem, gorev);
    p.notlar = p.notlar || [];
    return p;
  }

  var API = { planla: planla };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.Planlayici = API;
})(typeof window !== 'undefined' ? window : globalThis);
