/*
 * atolye_asistan.js — Robot Atölyesi tasarım asistanı (DOM yok; Node'da test edilir).
 *
 * asistanTasarla(metin) → { tasarim, aciklama:[...], anlasildi }
 *   Saf kural tabanlı Türkçe ayrıştırma: tekerlek/sensör sayısı (rakam ya da yazıyla), sensör yönleri,
 *   yuvarlak/kare plaka, küçük/orta/büyük, "NN cm" ölçüsü, Bluetooth var/yok.
 *   Anlaşılmazsa tasarim = null olur ve aciklama neyin anlaşılmadığını + örnek cümleleri söyler.
 *
 * asistanSor(metin) → Promise<{ tasarim, aciklama, anlasildi }>
 *   YAPAY ZEKÂYA BAĞLANACAK YER BURASIDIR: sayfa yalnızca asistanSor'u çağırır. Şimdilik asistanTasarla'yı
 *   kullanır; gerçek bir dil modeline geçmek için bu fonksiyonun içini (fetch ile) değiştirmek yeterli,
 *   dönüş biçimi aynı kalmalı.
 */
(function (kok) {
  'use strict';
  var Atolye = kok.Atolye || require('./atolye.js');

  var SAYI_KELIME = { bir: 1, iki: 2, uc: 3, dort: 4, bes: 5, alti: 6, yedi: 7, sekiz: 8, dokuz: 9 };
  var ORNEKLER = [
    'mesafe sensörlü 4 tekerlekli bir robot yap',
    'yuvarlak 20 cm çaplı 2 tekerlekli robot',
    '3 sensörlü küçük robot',
    'büyük kare plakalı, Bluetooth\'lu, üç tekerlekli robot'
  ];
  var YON_ISLEV = [['on', /\bon(?:de|den|e|une|unde)?\b/], ['sol', /\bsol(?:da|dan|a|u)?\b/], ['sag', /\bsag(?:da|dan|a|i)?\b/], ['arka', /\barka(?:da|dan|ya)?\b/]];

  // Türkçe harfleri ASCII'ye indirip küçültür ("Sağ" → "sag"); apostrofları siler.
  function sadelestir(s) {
    var m = { 'ç': 'c', 'ğ': 'g', 'ı': 'i', 'i̇': 'i', 'ö': 'o', 'ş': 's', 'ü': 'u', 'â': 'a', 'î': 'i', 'û': 'u' };
    return String(s).replace(/İ/g, 'i').replace(/I/g, 'ı').toLowerCase().replace(/[çğıöşüâîû]|i̇/g, function (c) { return m[c]; })
      .replace(/['’`]/g, '').replace(/\s+/g, ' ').trim();
  }
  // "iki" ya da "2" → 2; olmazsa null.
  function sayiCoz(s) {
    if (SAYI_KELIME[s] !== undefined) return SAYI_KELIME[s];
    return /^\d+$/.test(s) ? parseInt(s, 10) : null;
  }
  // Santimetre/milimetre değerini mm'ye çevirir.
  function mmYap(sayi, birim) { return Math.round(parseFloat(String(sayi).replace(',', '.')) * (birim === 'mm' ? 1 : 10)); }

  // Metinden özellikleri çıkarır. Döner: { oz, notlar, taninan }
  function ayristir(m) {
    var oz = {}, notlar = [], tanindi = 0, sayiRe = '\\b(\\d+|bir|iki|uc|dort|bes|alti|yedi|sekiz|dokuz)', r;

    // Tekerlek sayısı
    if ((r = new RegExp(sayiRe + '\\s*(?:adet\\s*)?teker').exec(m))) {
      var n = sayiCoz(r[1]); tanindi++;
      if (n < 2 || n > 6) { notlar.push('Tekerlek sayısı 2 ile 6 arasında olabilir; ' + n + ' yerine 2 yaptım.'); n = 2; }
      oz.tekerlek = n;
    } else if (/teker/.test(m)) { tanindi++; }

    // Sensör sayısı ve yönleri
    var sensorVar = /sensor|mesafe olcer|ultrasonik|hc ?sr ?04/.test(m);
    if (/sensorsuz|sensor (?:yok|istemiyorum|olmasin|istemem)|sensoru olmasin/.test(m)) { oz.sensorYonleri = []; tanindi++; }
    else if (sensorVar) {
      tanindi++;
      var sn = (r = new RegExp(sayiRe + '\\s*(?:adet\\s*)?(?:mesafe\\s*)?sensor').exec(m)) ? sayiCoz(r[1]) : null;
      var yonler = [];
      YON_ISLEV.forEach(function (y) { if (y[1].test(m)) yonler.push(y[0]); });
      var sirali = ['on', 'sol', 'sag', 'arka'];
      if (sn === null && yonler.length) sn = yonler.length;
      if (sn === null) { sn = 3; notlar.push('Sensör sayısını söylemedin; ön, sol ve sağ olmak üzere 3 sensör koydum.'); }
      if (sn > 4) { notlar.push('En fazla 4 sensör (ön, sol, sağ, arka) koyabiliyorum; 4 yaptım.'); sn = 4; }
      if (sn < 1) sn = 1;
      var sec = yonler.slice(0, sn);
      if (!yonler.length) sec = sn === 1 ? ['on'] : (sn === 2 ? ['sol', 'sag'] : sirali.slice(0, sn));
      sirali.forEach(function (y) { if (sec.length < sn && sec.indexOf(y) < 0) sec.push(y); });
      oz.sensorYonleri = sirali.filter(function (y) { return sec.indexOf(y) >= 0; });
    }

    // Şekil
    if (/yuvarlak|daire|dairesel|disk|cember/.test(m)) { oz.sekil = 'yuvarlak'; tanindi++; }
    else if (/\bkare\b|kare plaka|kareli/.test(m)) { oz.kare = true; tanindi++; }
    else if (/dikdortgen/.test(m)) tanindi++;

    // Boyut kelimeleri
    var boy = /\bkucuk|\bmini/.test(m) ? 'kucuk' : (/\bbuyuk/.test(m) ? 'buyuk' : (/\borta\b|orta boy/.test(m) ? 'orta' : null));
    var yuv = oz.sekil === 'yuvarlak';
    if (boy) {
      tanindi++;
      var tablo = { kucuk: [150, 120, 150], orta: [200, 150, 200], buyuk: [280, 210, 280] }[boy];
      oz.gen = tablo[0]; oz.uzun = tablo[1]; oz.cap = tablo[2];
    }

    // "NN cm" ölçüleri
    var tekerCap = /(\d+(?:[.,]\d+)?)\s*(cm|mm|santim|santimetre)\s*(?:capli\s+)?teker|teker\w*\s*capi\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|santim|santimetre)/.exec(m);
    if (tekerCap) {
      var tv = tekerCap[1] || tekerCap[3], tb = (tekerCap[2] || tekerCap[4]) === 'mm' ? 'mm' : 'cm';
      oz.tekerlekCap = mmYap(tv, tb); tanindi++;
      m = m.replace(tekerCap[0], ' ');
    }
    var carpim = /(\d+(?:[.,]\d+)?)\s*(cm|mm|santim|santimetre)?\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*(cm|mm|santim|santimetre)/.exec(m);
    var tek = /(\d+(?:[.,]\d+)?)\s*(cm|mm|santim|santimetre)\b/.exec(m);
    if (carpim) {
      var b = carpim[4] === 'mm' ? 'mm' : 'cm';
      oz.gen = mmYap(carpim[1], b); oz.uzun = mmYap(carpim[3], b); oz.dikdortgenBoyut = true; tanindi++;
    } else if (tek) {
      var bi = tek[2] === 'mm' ? 'mm' : 'cm', v = mmYap(tek[1], bi), capli = /(?:cm|mm|santim|santimetre)\s*(?:capli|cap)/.test(m);
      tanindi++;
      if (yuv || capli) { oz.sekil = 'yuvarlak'; oz.cap = v; }
      else if (oz.kare) { oz.gen = v; oz.uzun = v; }
      else { oz.gen = v; oz.uzun = Math.round(v * 0.75); notlar.push('Tek ölçü verdin; genişliği ' + v + ' mm, uzunluğu ' + Math.round(v * 0.75) + ' mm aldım.'); }
    }
    if (oz.kare && !oz.dikdortgenBoyut) { var kenar = oz.gen && oz.uzun ? Math.max(oz.gen, oz.uzun) : 200; oz.gen = kenar; oz.uzun = kenar; }

    // Bluetooth
    if (/bluetooth|blutuz|hc ?0[56]/.test(m)) {
      tanindi++;
      oz.bluetooth = !/(?:bluetooth|blutuz)\w*\s+(?:yok|olmasin|istemiyorum|istemem|gerekmez)|bluetoothsuz|bluetooth\w*\s*(?:ve|,)?\s*yok/.test(m);
    }
    return { oz: oz, notlar: notlar, taninan: tanindi };
  }

  // Anlaşılmayan cümleler için yanıt.
  function anlasilmadi(metin, m) {
    var kelimeler = m.split(' ').filter(function (k) { return k.length > 2; }).slice(0, 6);
    var a = [];
    a.push(kelimeler.length ? 'Şu sözcükleri robot tasarımı olarak anlayamadım: ' + kelimeler.join(', ') + '.' : 'Bir şey yazmadın ya da cümleyi anlayamadım.');
    a.push('Tekerlek sayısı, sensör sayısı, plaka şekli (yuvarlak/kare), boyut (küçük/büyük ya da "20 cm") veya Bluetooth söyleyebilirsin. Örnekler:');
    ORNEKLER.forEach(function (o) { a.push('• ' + o); });
    return a;
  }

  // Türkçe cümleden robot tasarımı üretir.
  function asistanTasarla(metin) {
    var m = sadelestir(metin || '');
    var p = ayristir(m);
    if (!m || (!p.taninan && !/robot|arac/.test(m))) return { tasarim: null, aciklama: anlasilmadi(metin, m), anlasildi: false };
    var oz = p.oz;
    var kur = Atolye.robotKur(oz), t = kur.tasarim, a = [];
    var tk = oz.tekerlek || 2, y = oz.sensorYonleri || ['on', 'sol', 'sag'];
    var dengelenmis = t.parcalar.filter(function (q) { return q.tur === 'tekerlek'; }).length;
    var plaka = t.parcalar[0];
    a.push('Plaka: ' + (plaka.sekil === 'yuvarlak' ? 'yuvarlak, çap ' + plaka.cap + ' mm' : plaka.gen + ' x ' + plaka.uzun + ' mm ' + (plaka.gen === plaka.uzun ? 'kare' : 'dikdörtgen')) + '.');
    if (tk === 3) a.push('3 tekerlekli: 2 motorlu tekerlek + 1 sarhoş (bilye) tekerlek koydum.');
    else if (tk === 2) a.push('2 tekerlek (2 motor) ve dengeyi sağlayan 1 bilye tekerlek koydum.');
    else a.push(dengelenmis + ' tekerlek ve ' + dengelenmis + ' motor koydum.');
    if (tk >= 4) a.push('L298N notu: ' + dengelenmis + ' motoru tek L298N\'e bağlamak için sağdaki ve soldaki motor çiftlerini paralel bağla (akım artar); daha rahat çözüm iki L298N kullanmak.');
    if (oz.tekerlekCap) a.push('Tekerlek çapı ' + oz.tekerlekCap + ' mm.');
    a.push(y.length ? y.length + ' HC-SR04 sensörü: ' + y.map(function (k) { return Atolye.YON_AD[k].toLowerCase(); }).join(', ') + ' yönünde.' : 'Sensör koymadım (istemedin).');
    a.push('Arduino Uno, L298N ve pil kutusu plakanın üstünde ortada; tekerlekler kenarda, ağır pil merkeze yakın.' + (oz.bluetooth ? ' Bluetooth modülü pilin yanında.' : ''));
    if (oz.bluetooth === false) a.push('Bluetooth koymadım.');
    a = a.concat(p.notlar, kur.notlar);
    if (p.taninan < 1) a.push('Ölçü ya da sayı söylemediğin için varsayılan robotu kurdum.');
    return { tasarim: t, aciklama: a, anlasildi: true };
  }

  // Sayfanın çağırdığı giriş. Gerçek yapay zekâya geçince yalnızca bu fonksiyon değişecek.
  function asistanSor(metin) {
    return new Promise(function (coz) { coz(asistanTasarla(metin)); });
  }

  var API = { asistanTasarla: asistanTasarla, asistanSor: asistanSor, sadelestir: sadelestir, ORNEKLER: ORNEKLER };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.AtolyeAsistan = API;
})(typeof window !== 'undefined' ? window : globalThis);
