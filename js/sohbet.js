/*
 * sohbet.js — Asistan sohbeti (iskelet). DOM yok; Node'da test edilir.
 *
 * asistanSor(metin) → Promise<string>
 *   YAPAY ZEKÂYA BAĞLANACAK YER BURASIDIR: sayfa yalnızca asistanSor'u çağırır. Şimdilik anahtar kelimeye göre hazır yanıt
 *   verir. Gerçek bir dil modeline geçmek için bu fonksiyonun içini (fetch ile) değiştirmek yeterli; dönüş biçimi (metin) aynı kalsın.
 *   Gizli anahtarı sayfaya/depoya yazma: modeli kendi sunucun/aracın üzerinden çağır.
 */
(function (kok) {
  'use strict';
  // [anahtar kelimeler, yanıt] — ilk eşleşen kazanır
  var BILGI = [
    [['merhaba', 'selam'], 'Merhaba! Robot, sensörler, pin bağlantısı, kod yazma ya da evi çizme hakkında sorabilirsin.'],
    [['pin', 'bağlan', 'kablo'], 'Ön HC-SR04: Trig 2, Echo 3. Sol: Trig 4, Echo 5. Sağ: Trig 6, Echo 7. L298N: ENA 10, IN1 8, IN2 9, ENB 11, IN3 12, IN4 13. Ayrıntılı tablo "Parçalar ve bağlantılar" kartında.'],
    [['sensör', 'hc-sr04', 'mesafe'], 'HC-SR04 ses dalgasıyla mesafe ölçer: 2–400 cm, yaklaşık 15° koni. Renk ya da şekil göremez. Simülasyonda küçük gürültü ve menzil dışında "-1" (hata) verir. mesafeOku(0|1|2) = ön, sol, sağ.'],
    [['motor', 'setmotors', 'tekerlek', 'l298'], 'setMotors(sol, sag) -100..100 arası. Pozitif ileri, negatif geri. İkisi aynı ise düz gider; sol büyükse sağa döner.'],
    [['kod', 'setup', 'loop', 'arduino'], 'Kod alanına setup() ve loop() yaz, "Çalıştır"a bas. Örnek kodu yükleyerek başlayabilirsin. delay(ms) loop\'un tekrar çalışmasını geciktirir.'],
    [['ev', 'plan', 'duvar', 'oda'], 'Evini plan.html sayfasında ölçüleriyle çizersin. Sonra Ayarlar\'dan "Gerçek evim (plan)" seç.'],
    [['atölye', 'tasarım', 'şasi', 'plaka'], 'Robotunu atolye.html sayfasında tasarlarsın: plaka, tekerlek, sensör. "Bana 4 tekerlekli, 3 sensörlü robot yap" gibi bir cümle yazabilirsin.'],
    [['ara', 'bul', 'tara', 'otonom', 'harita'], 'Otonom kartında bir eşya türü seçip "Bul ve git" dersin; robot evi kameralarıyla gezip eşyayı kendisi arar, yerini söylemezsin. "Evi tara" tüm evi ya da seçtiğin odaları gezer.'],
    [['eğit', 'beyin', 'yapay zek'], 'Yapay zekayı egitim.html sayfasında eğitirsin. Eğitilmiş beyin tarayıcında kaydolur; karşılaştırma kartında klasik yöntemle yarıştırabilirsin.'],
    [['bluetooth', 'hc-05'], 'HC-05: TX → A0, RX → A1 (SoftwareSerial). Pin 0/1 kod yüklerken çakışır, kullanma. RX\'e 5 V\'u gerilim bölücüyle düşür.'],
    [['pil', 'güç', 'batarya'], '6–9 V pil kutusunu L298N\'in 12V girişine bağla. Motorları Arduino\'nun 5 V pininden besleme. Tüm GND\'ler ortak olsun.']
  ];
  var VARSAYILAN = 'Bunu henüz bilmiyorum. Şunları sorabilirsin: pin bağlantısı, sensör, motor, kod yazma, ev planı, atölye, otonom arama, yapay zeka eğitimi.';

  function yanitla(metin) {
    var m = String(metin || '').toLocaleLowerCase('tr');
    if (!m.trim()) return 'Bir soru yaz.';
    for (var i = 0; i < BILGI.length; i++) for (var j = 0; j < BILGI[i][0].length; j++) if (m.indexOf(BILGI[i][0][j]) >= 0) return BILGI[i][1];
    return VARSAYILAN;
  }
  function asistanSor(metin) { return Promise.resolve(yanitla(metin)); }

  var API = { asistanSor: asistanSor, yanitla: yanitla };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else { kok.Sohbet = API; kok.asistanSor = asistanSor; }
})(typeof window !== 'undefined' ? window : globalThis);
