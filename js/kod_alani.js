/*
 * kod_alani.js — Arduino benzeri kod alanı (DOM yok; Node'da test edilir).
 *
 * Öğrenci setup() ve loop() yazar. Kod, gerçek robottaki aynı isimleri çağırır:
 *   mesafeOku(0|1|2)  → 0 ön, 1 sol, 2 sağ (cm; -1 = hata)
 *   setMotors(sol, sag) → -100..100
 *   delay(ms), millis(), Serial.println(x), abs/min/max/random
 * Arduino C++ yazımı (void, int, float ...) küçük değişikliklerle JavaScript'e çevrilir.
 * Notlar: delay() simülasyonda robotu durdurmaz; sadece loop()'un yeniden çalışmasını geciktirir (Arduino'daki gibi
 * motorlar son komutla gider). Sonsuz döngüye karşı korumalı.
 */
(function (kok) {
  'use strict';

  // Parça listesi ve pin bağlantıları (Robot Atölyesi ile aynı şema)
  var PARCALAR = [
    { ad: 'Arduino Uno', adet: 1, not: 'Ana kart. 5 V mantık, USB ile kod yüklenir.' },
    { ad: 'HC-SR04 mesafe sensörü', adet: 3, not: 'Ön, sol, sağ. 2–400 cm, yaklaşık 15° koni.' },
    { ad: 'L298N motor sürücü', adet: 1, not: 'İki DC motoru sürer (fark sürüşlü).' },
    { ad: 'DC motor + tekerlek', adet: 2, not: 'Sol ve sağ. Tek bilye/destek tekerleği ile dengelenir.' },
    { ad: 'Bluetooth modülü (HC-05)', adet: 1, not: 'İsteğe bağlı: telefondan komut göndermek için.' },
    { ad: 'Pil kutusu (6–9 V)', adet: 1, not: 'Motorlar L298N üzerinden pilden beslenir, Arduino 5 V\'undan değil.' }
  ];
  var PINLER = [
    { parca: 'HC-SR04 ön', pin: 'Trig → 2, Echo → 3', fonksiyon: 'mesafeOku(0)' },
    { parca: 'HC-SR04 sol', pin: 'Trig → 4, Echo → 5', fonksiyon: 'mesafeOku(1)' },
    { parca: 'HC-SR04 sağ', pin: 'Trig → 6, Echo → 7', fonksiyon: 'mesafeOku(2)' },
    { parca: 'L298N sol motor', pin: 'ENA → 10 (PWM), IN1 → 8, IN2 → 9', fonksiyon: 'setMotors(sol, …)' },
    { parca: 'L298N sağ motor', pin: 'ENB → 11 (PWM), IN3 → 12, IN4 → 13', fonksiyon: 'setMotors(…, sağ)' },
    { parca: 'Bluetooth HC-05', pin: 'TX → A0, RX → A1 (SoftwareSerial)', fonksiyon: 'Serial' },
    { parca: 'Güç', pin: 'Sensörler 5 V + GND; L298N GND ile Arduino GND ortak', fonksiyon: '—' }
  ];

  var ORNEK = [
    '// Engelden kaçan basit robot',
    'int tur = 0;',
    '',
    'void setup() {',
    '  Serial.println("Hazır");',
    '}',
    '',
    'void loop() {',
    '  int on = mesafeOku(0);',
    '  int sol = mesafeOku(1);',
    '  int sag = mesafeOku(2);',
    '',
    '  // -1 = hata (menzil dışı = önü açık say)',
    '  if (on < 0) on = 400;',
    '  if (sol < 0) sol = 400;',
    '  if (sag < 0) sag = 400;',
    '',
    '  if (on < 25) {',
    '    // önü kapalı: geniş olan tarafa dön',
    '    if (sol > sag) setMotors(-40, 40);',
    '    else setMotors(40, -40);',
    '  } else if (sag < 18) {',
    '    setMotors(35, 65);          // sağ duvar yakın: sola kay',
    '  } else if (sol < 18) {',
    '    setMotors(65, 35);          // sol duvar yakın: sağa kay',
    '  } else {',
    '    setMotors(60, 60);',
    '  }',
    '',
    '  // Sıkışmaya karşı: yaklaşık 4 saniyede bir biraz geri çekilip dön',
    '  tur = tur + 1;',
    '  if (tur % 80 == 0) {',
    '    setMotors(-50, -20);',
    '    delay(500);',
    '  }',
    '  delay(50);',
    '}'
  ].join('\n');

  // Arduino C++ → JavaScript (basit, başlangıç seviyesi)
  function cevir(kod) {
    var s = String(kod);
    s = s.replace(/^\s*#define\s+(\w+)\s+(.+)$/gm, 'var $1 = $2;');
    s = s.replace(/^\s*#include.*$/gm, '');
    s = s.replace(/\b(?:void|int|long|float|double|byte|bool|boolean|char|String|unsigned\s+int|unsigned\s+long)\s+(\w+)\s*\(([^)]*)\)\s*\{/g, function (_, ad, arg) {
      return 'function ' + ad + '(' + arg.replace(/\b(?:int|long|float|double|byte|bool|boolean|char|String|unsigned\s+int|unsigned\s+long)\s+/g, '') + ') {';
    });
    s = s.replace(/\b(?:unsigned\s+int|unsigned\s+long|int|long|float|double|byte|bool|boolean|char|String)\s+(?=\w+\s*(?:=|;|,))/g, 'var ');
    s = s.replace(/\bfor\s*\(\s*;\s*;\s*\)/g, 'for (;__g();)');
    s = s.replace(/\bfor\s*\(([^;()]*);\s*(?=[^;]*;)/g, 'for ($1; __g(), ');
    s = s.replace(/\bwhile\s*\(/g, 'while (__g(), ');
    return s;
  }

  function Calistirici(kod, baglanti) {
    // baglanti: { mesafeOku(i), setMotors(s,r), yaz(metin) }
    var self = this, sinir = 0;
    this.zaman = 0; this.bekleBitis = 0; this.bekle = 0; this.kurulduMu = false; this.hata = null; this.dongu = 0;
    this.baglanti = baglanti;
    var api = {
      mesafeOku: function (i) { return baglanti.mesafeOku(i); },
      setMotors: function (s, r) { baglanti.setMotors(s, r); },
      delay: function (ms) { self.bekle += Math.max(0, Number(ms) || 0) / 1000; },
      millis: function () { return Math.round(self.zaman * 1000); },
      pinMode: function () {}, digitalWrite: function () {}, analogWrite: function () {},
      Serial: { begin: function () {}, print: function (x) { baglanti.yaz(String(x), false); }, println: function (x) { baglanti.yaz(String(x), true); } },
      abs: Math.abs, min: Math.min, max: Math.max, random: function (a, b) { return b === undefined ? Math.floor(Math.random() * a) : a + Math.floor(Math.random() * (b - a)); },
      constrain: function (x, a, b) { return Math.max(a, Math.min(b, x)); },
      HIGH: 1, LOW: 0, OUTPUT: 1, INPUT: 0,
      __g: function () { if (++sinir > 200000) throw new Error('Sonsuz döngü gibi görünüyor (döngüden çıkış yok).'); return true; }
    };
    this._sinirSifirla = function () { sinir = 0; };
    try {
      var js = cevir(kod);
      var fn = new Function('API', 'with (API) {\n' + js + '\n;return { setup: typeof setup === "function" ? setup : null, loop: typeof loop === "function" ? loop : null };\n}');
      var p = fn(api);
      this.setup = p.setup; this.loop = p.loop;
      if (!this.loop) this.hata = 'loop() fonksiyonu bulunamadı.';
    } catch (e) { this.hata = 'Kod hatası: ' + e.message; }
  }
  // dt saniye ilerlet: setup bir kez, sonra loop (delay süresi dolunca)
  Calistirici.prototype.adim = function (dt) {
    if (this.hata) return false;
    this.zaman += dt;
    if (this.zaman < this.bekleBitis) return true;
    try {
      this._sinirSifirla(); this.bekle = 0;
      if (!this.kurulduMu) { this.kurulduMu = true; if (this.setup) this.setup(); }
      else { this.loop(); this.dongu++; }
      this.bekleBitis = this.zaman + Math.max(this.bekle, 0.02);   // en az 20 ms: tarayıcı donmasın
    } catch (e) { this.hata = 'Çalışma hatası: ' + e.message; this.baglanti.setMotors(0, 0); return false; }
    return true;
  };

  var API = { cevir: cevir, Calistirici: Calistirici, PARCALAR: PARCALAR, PINLER: PINLER, ORNEK: ORNEK };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.KodAlani = API;
})(typeof window !== 'undefined' ? window : globalThis);
