/*
 * sabitler.js — Tüm varsayımlar ve ayar sabitleri TEK yerde.
 *
 * Buradaki sayıların çoğu henüz gerçek ölçüme dayanmıyor (varsayım).
 * Gerçek robotla ölçüm yapınca sadece bu dosyayı değiştirmek yeterli olmalı.
 * Her sabitin adı, birimi ve açıklaması vardır; arayüzdeki "Varsayımlar"
 * bölümü LISTE'yi kullanarak bunları otomatik gösterir.
 */
(function (kok) {
  'use strict';

  var S = { LISTE: [] };

  // Bir sabit tanımlar: S.AD ile okunur, LISTE'ye de eklenir.
  function tanimla(ad, deger, birim, aciklama, varsayim) {
    S[ad] = deger;
    S.LISTE.push({
      ad: ad, deger: deger, birim: birim, aciklama: aciklama,
      varsayim: varsayim !== false
    });
  }

  // Not: Kol/tutaç (kapak açma, eşya taşıma, buzdolabı çekme) bu prototipte YOK;
  // onlara ait tork/çekiş/kütle varsayımları silindi. Kolu olan "tam robot" için ileride eklenecek.

  tanimla('TAKIM_SON_N', 50, 'görev',
    '"Takım kaydı" satırında kaç son görev sayılacak.', false);
  tanimla('YEREL_KAYIT_SINIRI', 500, 'görev',
    'Tarayıcıda en fazla kaç görev kaydı saklanır.', false);

  // Oyun ayarlarının başlangıç değerleri ve sınırları (şimdilik sadece hız)
  S.VARSAYILAN_AYARLAR = { hiz: 1, gurultu: 0.2, kayma: 0.1 };
  S.AYAR_SINIRLARI = {
    hiz: { min: 0.5, max: 4, adim: 0.5 },
    gurultu: { min: 0, max: 1, adim: 0.05 },      // sensör gürültüsü (HC-SR04 ölçümü oynar)
    kayma: { min: 0, max: 1, adim: 0.05 }         // zemin kayması (tekerlek boşa döner)
  };

  // Takım kaydının (Supabase) eski alanları için SABİT değerler.
  // Robotun kolu olmadığından bunlar artık ayar değil; tablo şeması bozulmasın diye gönderiliyor.
  S.TAKIM_KAYIT_SABITLERI = { kavramaTorku: 3.5, hataYuzdesi: 5 };

  if (typeof module !== 'undefined' && module.exports) module.exports = S;
  else kok.Sabitler = S;
})(typeof window !== 'undefined' ? window : globalThis);
