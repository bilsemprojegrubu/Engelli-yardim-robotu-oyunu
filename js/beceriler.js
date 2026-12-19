/*
 * beceriler.js — KATMAN 3: beceriler (git, eşlik et, ışık, TV).
 *
 * BU DOSYA, "üst beyin" ile "donanım" arasındaki SINIRDIR.
 *   - Her becerinin bir ADI, bir GİRDİ ŞEMASI ve bir açıklaması var.
 *   - Beceriler dünyaya doğrudan dokunmaz; sadece bir SÜRÜCÜ (surucu) nesnesinin
 *     aşağıdaki metotlarını çağırır. Oyunda sürücü = surucu_sim.js.
 *     Gerçek robotta aynı metotları yazan yeni bir sürücü (ör. surucu_gercek.js:
 *     seri port / ROS / mikrodenetleyici) takılır; beceriler, planlayıcı ve
 *     anlayıcı DEĞİŞMEZ.
 *
 * SÜRÜCÜ ARAYÜZÜ (hepsi Promise döndürür; acil durumda 'acilDurdurma' hatası fırlatır):
 *   algi()                         -> dünyanın gözlemi (robot, eşyalar, kapılar, aygıtlar...)
 *   ilerle(x, y, {eslik})          -> yan hücreye bir adım. {basari, neden}
 *   dugmeBas(hedef, acik)          -> 'tv' ya da 'isik:<oda>' düğmesine bas. {basari, neden}
 *
 * Not: Prototip robotun kolu yok; tutma, kapak açma, kapı/buzdolabı açma becerileri kaldırıldı.
 */
(function (kok) {
  'use strict';
  var Dunya = kok.Dunya || require('./dunya.js');
  var YolBul = kok.YolBul || require('./yolbul.js');

  var SURUCU_ARAYUZU = ['algi', 'ilerle', 'dugmeBas'];

  // Sürücüde eksik metot var mı? (gerçek robot sürücüsü yazarken işe yarar)
  function surucuDogrula(surucu) {
    return SURUCU_ARAYUZU.filter(function (m) { return typeof surucu[m] !== 'function'; });
  }

  var BECERILER = {};

  /*
   * girdi şeması: { alan: { tur: 'metin'|'sayi'|'mantik'|'nesne', zorunlu: true, aciklama: '...' } }
   */
  function tanimla(ad, aciklama, girdi, calistir) {
    BECERILER[ad] = { ad: ad, aciklama: aciklama, girdi: girdi, calistir: calistir };
  }

  function girdiDogrula(beceri, girdi) {
    girdi = girdi || {};
    for (var alan in beceri.girdi) {
      var sema = beceri.girdi[alan];
      var v = girdi[alan];
      if (v === undefined || v === null) {
        if (sema.zorunlu) return '"' + beceri.ad + '" becerisi için "' + alan + '" girdisi gerekli.';
        continue;
      }
      var tur = typeof v;
      if (sema.tur === 'metin' && tur !== 'string') return alan + ' metin olmalı.';
      if (sema.tur === 'sayi' && tur !== 'number') return alan + ' sayı olmalı.';
      if (sema.tur === 'mantik' && tur !== 'boolean') return alan + ' doğru/yanlış olmalı.';
      if (sema.tur === 'nesne' && tur !== 'object') return alan + ' nesne olmalı.';
    }
    return null;
  }

  // ---------- Yardımcılar ----------
  function robotHucre(g) { return Dunya.hucre(g.robot); }
  function mesafe(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
  var KOMSULAR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];

  function yurunebilirFn(g) {
    return function (x, y) { return Dunya.yurunebilir(g, x, y); };
  }

  // Hedefin "yanındaki" yürünebilir hücreler (kendisi de dahil olabilir)
  function yanHucreler(g, hucreler, kendiDahil) {
    var sonuc = [], goruldu = {};
    hucreler.forEach(function (h) {
      KOMSULAR.forEach(function (k) {
        if (k[0] === 0 && k[1] === 0 && !kendiDahil) return;
        var x = h.x + k[0], y = h.y + k[1];
        if (!Dunya.yurunebilir(g, x, y)) return;
        if (Dunya.kapiBul(g, x, y)) return;        // kapı aralığında durma
        var key = y * g.genislik + x;
        if (goruldu[key]) return;
        goruldu[key] = true;
        sonuc.push({ x: x, y: y });
      });
    });
    return sonuc;
  }

  // Hedef tanımını hücre listesine çevirir. Hata varsa {hata} döner.
  function hedefHucreleri(g, hedef) {
    switch (hedef.tur) {
      case 'hucre': return { hucreler: [{ x: hedef.x, y: hedef.y }] };
      case 'oda': {
        var m = Dunya.odaMerkezi(g, hedef.oda);
        return m ? { hucreler: [m] } : { hata: 'Odada boş yer yok.' };
      }
      case 'kullanici': {
        var u = Dunya.hucre(g.kullanici);
        var yan = yanHucreler(g, [u], false);
        return { hucreler: yan.length ? yan : [u] };
      }
      case 'aygit': return { hucreler: yanHucreler(g, Dunya.aygitHucreleri(g, hedef.aygit), false) };
      case 'anahtar': {
        var o = g.odalar[hedef.oda];
        return o ? { hucreler: [{ x: o.anahtar.x, y: o.anahtar.y }] } : { hata: 'Böyle bir oda yok.' };
      }
    }
    return { hata: 'Bilinmeyen hedef türü: ' + hedef.tur };
  }

  // Yolda yürü (kapılar hep açık geçit). eslik: kullanıcı da arkadan gelsin.
  async function yuru(o, hedefler, eslik) {
    var sr = o.surucu;
    for (var tur = 0; tur < 8; tur++) {                    // yol sırasında durum değişirse yeniden planla
      var g = sr.algi();
      var bas = robotHucre(g);
      var yol = YolBul.yolBul(yurunebilirFn(g), g.genislik, g.yukseklik, bas, hedefler);
      if (yol === null) return { basari: false, neden: 'Oraya giden yol bulunamadı.' };
      if (yol.length === 0) return { basari: true };
      var tamam = true;
      for (var i = 0; i < yol.length; i++) {
        var h = yol[i];
        var r = await sr.ilerle(h.x, h.y, { eslik: !!eslik });
        if (!r.basari) { tamam = false; o.gunluk('Yol değişti: ' + r.neden); break; }
      }
      if (tamam) return { basari: true };
    }
    return { basari: false, neden: 'Yolda sürekli engel çıktı.' };
  }

  // ---------- Beceriler ----------
  tanimla('git', 'Verilen yere yürür (BFS ile yol bulur).',
    { hedef: { tur: 'nesne', zorunlu: true, aciklama: '{tur:"hucre"|"oda"|"kullanici"|"aygit"|"anahtar", ...}' } },
    async function (girdi, o) {
      var g = o.surucu.algi();
      var h = hedefHucreleri(g, girdi.hedef);
      if (h.hata) return { basari: false, neden: h.hata };
      if (!h.hucreler.length) return { basari: false, neden: 'Hedefin yanında durulacak yer yok.' };
      return yuru(o, h.hucreler, false);
    });

  tanimla('eslikEt', 'Kullanıcıyı yanında götürerek odanın ortasına ya da verilen hedefin yanına gider.',
    { hedefOda: { tur: 'metin', zorunlu: false, aciklama: 'salon | mutfak | yatak | banyo' },
      hedef: { tur: 'nesne', zorunlu: false, aciklama: 'git becerisindeki hedef tanımı (ör. {tur:"aygit", aygit:"kuvet"})' } },
    async function (girdi, o) {
      var g = o.surucu.algi();
      if (girdi.hedef) {
        var h = hedefHucreleri(g, girdi.hedef);
        if (h.hata) return { basari: false, neden: h.hata };
        if (!h.hucreler.length) return { basari: false, neden: 'Hedefin yanında durulacak yer yok.' };
        return yuru(o, h.hucreler, true);
      }
      if (!girdi.hedefOda) return { basari: false, neden: 'Nereye götüreceğim belirtilmedi.' };
      var m = Dunya.odaMerkezi(g, girdi.hedefOda);
      if (!m) return { basari: false, neden: 'Odada boş yer yok.' };
      return yuru(o, [m], true);
    });

  tanimla('isik', 'Odanın ışık anahtarına basar (robot anahtarın yanında olmalı).',
    { oda: { tur: 'metin', zorunlu: true, aciklama: 'oda kimliği' }, acik: { tur: 'mantik', zorunlu: true, aciklama: 'true=aç' } },
    async function (girdi, o) {
      var g = o.surucu.algi(), oda = g.odalar[girdi.oda];
      if (!oda) return { basari: false, neden: 'Böyle bir oda yok.' };
      if (mesafe(robotHucre(g), oda.anahtar) > 1) return { basari: false, neden: 'Anahtara yetişemedi.' };
      return o.surucu.dugmeBas('isik:' + girdi.oda, girdi.acik);
    });

  tanimla('tv', 'Televizyonu açar ya da kapatır (robot televizyonun yanında olmalı).',
    { acik: { tur: 'mantik', zorunlu: true, aciklama: 'true=aç' } },
    async function (girdi, o) {
      var g = o.surucu.algi(), r = robotHucre(g);
      var yakin = Dunya.aygitHucreleri(g, 'tv').some(function (h) { return mesafe(r, h) <= 1; });
      if (!yakin) return { basari: false, neden: 'Televizyona yetişemedi.' };
      return o.surucu.dugmeBas('tv', girdi.acik);
    });

  // ---------- Dışarıya açılan arayüz ----------
  function katalog() {
    return Object.keys(BECERILER).map(function (ad) {
      var b = BECERILER[ad];
      return { ad: b.ad, aciklama: b.aciklama, girdi: b.girdi };
    });
  }

  /*
   * ortam: { surucu, gunluk(mesaj) }
   * Dönüş: { basari, neden? }. Acil durdurma hatası dışarı fırlar.
   */
  async function calistir(ad, girdi, ortam) {
    var b = BECERILER[ad];
    if (!b) return { basari: false, neden: 'Bilinmeyen beceri: ' + ad };
    var hata = girdiDogrula(b, girdi);
    if (hata) return { basari: false, neden: hata };
    var sonuc = await b.calistir(girdi || {}, ortam);
    return sonuc || { basari: true };
  }

  var API = { katalog: katalog, calistir: calistir, SURUCU_ARAYUZU: SURUCU_ARAYUZU, surucuDogrula: surucuDogrula };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.Beceriler = API;
})(typeof window !== 'undefined' ? window : globalThis);
