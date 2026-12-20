/*
 * kod_arayuz.js — kod alanı, parça tablosu ve sohbet kutusunun sayfa bağlantısı.
 * Hesap KodAlani/Sohbet modüllerinde; burada yalnızca DOM var.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var calis = null, gunluk = [];

  function tabloYaz(el, baslik, satirlar) {
    el.innerHTML = '<tr>' + baslik.map(function (b) { return '<th>' + b + '</th>'; }).join('') + '</tr>' +
      satirlar.map(function (s) { return '<tr>' + s.map(function (h) { return '<td>' + h + '</td>'; }).join('') + '</tr>'; }).join('');
  }
  function durum(m) { $('kodDurum').textContent = m; }
  function gunlukYaz(m, satirSonu) {
    if (!gunluk.length || gunluk.sonTam) gunluk.push('');
    gunluk[gunluk.length - 1] += m; gunluk.sonTam = !!satirSonu;
    if (gunluk.length > 30) gunluk.shift();
    $('kodGunluk').textContent = gunluk.join('\n');
  }

  // oyun.js her karede çağırır: kodu ilerlet, hata olursa durdur
  function adim(dt, fizik) {
    if (!calis) return;
    var bag = calis.baglanti;
    bag.fizik = fizik;
    if (!calis.adim(dt)) { durum(calis.hata || 'Kod bitti.'); fizik.setMotors(0, 0); calis = null; }
  }
  function aktif() { return !!calis; }

  function baslat() {
    var tutucu = { fizik: null };
    var baglanti = {
      mesafeOku: function (i) { return tutucu.fizik ? tutucu.fizik.mesafeOku(i) : -1; },
      setMotors: function (s, r) { if (tutucu.fizik) tutucu.fizik.setMotors(s, r); },
      yaz: gunlukYaz
    };
    Object.defineProperty(baglanti, 'fizik', { set: function (f) { tutucu.fizik = f; }, get: function () { return tutucu.fizik; } });
    var c = new KodAlani.Calistirici($('kodAlani').value, baglanti);
    gunluk = []; $('kodGunluk').textContent = '';
    if (c.hata) { durum(c.hata); return; }
    if ($('elleSurus').checked) { $('elleSurus').checked = false; $('elleSurus').dispatchEvent(new Event('change')); }
    calis = c; durum('Kod çalışıyor…');
  }
  function durdur() { if (calis) { calis.baglanti.setMotors(0, 0); calis = null; } durum('Kod durdu.'); }

  function sohbetKur() {
    var kutu = $('sohbetKutu');
    function ekle(kim, metin) {
      var p = document.createElement('p'); p.className = 'sohbet-' + kim; p.textContent = metin; kutu.appendChild(p); kutu.scrollTop = kutu.scrollHeight;
    }
    ekle('asistan', 'Merhaba! Pin bağlantısı, sensör, kod ya da ev planı hakkında sorabilirsin.');
    $('sohbetForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var m = $('sohbetGirdi').value.trim(); if (!m) return;
      ekle('ben', m); $('sohbetGirdi').value = '';
      window.asistanSor(m).then(function (y) { ekle('asistan', y); });
    });
  }

  function kur() {
    $('kodAlani').value = KodAlani.ORNEK;
    tabloYaz($('parcaTablo'), ['Parça', 'Adet', 'Not'], KodAlani.PARCALAR.map(function (p) { return [p.ad, p.adet, p.not]; }));
    tabloYaz($('pinTablo'), ['Parça', 'Bağlantı', 'Koddaki karşılığı'], KodAlani.PINLER.map(function (p) { return [p.parca, p.pin, '<code>' + p.fonksiyon + '</code>']; }));
    $('kodCalistir').addEventListener('click', baslat);
    $('kodDur').addEventListener('click', durdur);
    $('kodOrnek').addEventListener('click', function () { $('kodAlani').value = KodAlani.ORNEK; });
    $('kodAlani').addEventListener('keydown', function (e) {   // Tab tuşu girinti olsun
      if (e.key === 'Tab') { e.preventDefault(); var s = this.selectionStart; this.value = this.value.slice(0, s) + '  ' + this.value.slice(this.selectionEnd); this.selectionStart = this.selectionEnd = s + 2; }
    });
    sohbetKur();
  }
  window.KodArayuz = { aktif: aktif, adim: adim, durdur: durdur };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', kur); else kur();
})();
