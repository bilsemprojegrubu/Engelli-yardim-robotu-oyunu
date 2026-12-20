/*
 * sensor.js — HC-SR04 mesafe sensörü modeli (ekransız çekirdek; çizim kodu içermez).
 *
 * Gerçek HC-SR04: ses dalgası yollar, yankının dönüş süresinden mesafe bulur.
 *  - Ölçüm aralığı 2–400 cm. Yakın ya da uzak her şey "yankı yok" (hata) sayılır.
 *  - Yaklaşık 15° genişliğinde bir koni görür (tek çizgi değil).
 *  - Ölçüm her seferinde birkaç mm oynar (gürültü).
 *
 * Dünya: bir hücre = 50 cm. Robot konumu hücre birimindedir (x, y), yön radyan (yon).
 * Sensörler robotun kenarında: ön (0°), sol (-90°), sağ (+90°).
 *
 * Gerçek robotta mesafeOku(i) pulseIn ile okuma yapar; dönen sayı burada da cm'dir.
 * Hata değeri: -1 (Arduino'da pulseIn zaman aşımında 0 döner; kodda ikisini de hata say).
 */
(function (kok) {
  'use strict';

  var HUCRE_CM = 50;
  var MENZIL_MIN = 2, MENZIL_MAX = 400;      // cm
  var KONI = 15 * Math.PI / 180;             // toplam koni açısı
  var ROBOT_YARICAP = 0.3;                   // hücre (15 cm); sensör bu kenarda durur
  var HATA = -1;

  var SENSORLER = [
    { ad: 'Ön', aci: 0 },
    { ad: 'Sol', aci: -Math.PI / 2 },
    { ad: 'Sağ', aci: Math.PI / 2 }
  ];

  function gauss(rng) {                       // Box-Muller
    var u = 1 - rng(), v = rng();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  function engelMi(d, x, y) {
    var cx = Math.floor(x), cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cx >= d.genislik || cy >= d.yukseklik) return true;   // ev dışı = duvar
    return !!d.engel[cy][cx];
  }

  // Tek ışın: (x,y)'den aci yönünde ilk engele kadar hücre cinsinden uzaklık (en çok maks)
  function isinAt(d, x, y, aci, maks) {
    var dx = Math.cos(aci), dy = Math.sin(aci), adim = 0.03, t;
    for (t = 0; t <= maks; t += adim) {
      if (engelMi(d, x + dx * t, y + dy * t)) return t;
    }
    return maks + 1;
  }

  // Sensörün ışın başlangıcı ve yönü (çizim de aynı fonksiyonu kullanır)
  function sensorKonumu(robot, i) {
    var a = robot.yon + SENSORLER[i].aci;
    return { x: robot.x + Math.cos(a) * ROBOT_YARICAP, y: robot.y + Math.sin(a) * ROBOT_YARICAP, aci: a };
  }

  /*
   * Gerçekçi okuma (cm). ayar.gurultu: 0..1 ek gürültü çarpanı.
   * Koni: 3 ışın (-7,5°, 0, +7,5°); en yakın engel gerçek ölçümü verir.
   */
  function mesafeOku(d, robot, i, rng, ayar) {
    var k = sensorKonumu(robot, i), maks = MENZIL_MAX / HUCRE_CM;
    var en = maks + 1, j;
    for (j = -1; j <= 1; j++) en = Math.min(en, isinAt(d, k.x, k.y, k.aci + j * KONI / 2, maks));
    var cm = en * HUCRE_CM;
    if (cm > MENZIL_MAX || cm < MENZIL_MIN) return HATA;
    var g = 1 + ((ayar && ayar.gurultu) || 0) * 3;
    cm += gauss(rng || Math.random) * (0.3 + cm * 0.005) * g;          // yaklaşık ±0,3 cm + %0,5
    return Math.max(MENZIL_MIN, Math.min(MENZIL_MAX, Math.round(cm * 10) / 10));
  }

  // Çizim için: her sensörün ışın doğrusu ve okuduğu mesafe
  function isinlar(d, robot, okumalar) {
    return SENSORLER.map(function (s, i) {
      var k = sensorKonumu(robot, i), cm = okumalar ? okumalar[i] : HATA;
      var uz = (cm < 0 ? MENZIL_MAX : cm) / HUCRE_CM;
      return { ad: s.ad, x: k.x, y: k.y, aci: k.aci, uzunluk: uz, koni: KONI, hata: cm < 0 };
    });
  }

  var API = {
    HUCRE_CM: HUCRE_CM, MENZIL_MIN: MENZIL_MIN, MENZIL_MAX: MENZIL_MAX, KONI: KONI,
    ROBOT_YARICAP: ROBOT_YARICAP, HATA: HATA, SENSORLER: SENSORLER,
    mesafeOku: mesafeOku, isinlar: isinlar, sensorKonumu: sensorKonumu
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.Sensor = API;
})(typeof window !== 'undefined' ? window : globalThis);
