/*
 * Otonom robot paneli (oyun sayfası).
 * Robota eşyanın YERİ söylenmez; kamerasıyla evi gezip rengine/desenine bakarak kendisi bulur.
 * Hafıza (harita + gördükleri) tarayıcıya kaydedilir; eşya yer değiştirince robot eski yeri unutur.
 * Ayrıca klasik A* ile eğitilmiş yapay zeka beynini karşılaştıran tablo burada.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var M = window.OtonomModul, Hafiza = window.Hafiza;
  if (!M || !Hafiza) return;
  var Otonom = M.Otonom;

  var dunyaFn, ayarFn, mesguFn, gunlukFn, ucFn;
  var oto = null, otoDunya = null, aktif = false, carpan = 1, sonKayit = 0;

  function hafizaAnahtari(d) {
    var sec = (window.Plan && Plan.secimiOku && Plan.secimiOku()) || 'hazir';
    return 'robotHafiza|' + sec + '|' + d.genislik + 'x' + d.yukseklik;
  }
  function hafizaYukle(d) {
    try { return Hafiza.yukle(JSON.parse(localStorage.getItem(hafizaAnahtari(d))), d.genislik, d.yukseklik); }
    catch (e) { return new Hafiza(d.genislik, d.yukseklik); }
  }
  function hafizaKaydet() {
    if (!oto) return;
    try { localStorage.setItem(hafizaAnahtari(oto.d), JSON.stringify(oto.hafiza.json())); } catch (e) { /* tarayıcı kaydı kapalıysa sorun değil */ }
  }

  // Dünya değişince (sıfırla / ev seçimi) robot ve hafıza yeniden kurulur
  function robotuHazirla() {
    var d = dunyaFn();
    if (!oto || otoDunya !== d) { oto = new Otonom(d, ayarFn(), Math.random, hafizaYukle(d)); otoDunya = d; }
    oto.ayar = ayarFn(); oto.fizik.ayar = ayarFn();
    return oto;
  }

  function odaAdi(d, id) { return (d.odalar[id] && d.odalar[id].ad) || id; }

  function bolgeleriKur() {
    var d = dunyaFn(), kap = $('oBolgeler');
    kap.innerHTML = '<label><input type="checkbox" id="oTumEv" checked> Tüm ev</label>';
    Object.keys(d.odalar).forEach(function (id) {
      var l = document.createElement('label');
      l.innerHTML = '<input type="checkbox" class="oOda" value="' + id + '"> ' + odaAdi(d, id);
      kap.appendChild(l);
    });
    $('oTumEv').addEventListener('change', function () {
      document.querySelectorAll('.oOda').forEach(function (c) { c.disabled = $('oTumEv').checked; if ($('oTumEv').checked) c.checked = false; });
    });
    document.querySelectorAll('.oOda').forEach(function (c) { c.disabled = true; });
  }
  function seciliOdalar() {
    if ($('oTumEv').checked) return [];
    return Array.prototype.slice.call(document.querySelectorAll('.oOda')).filter(function (c) { return c.checked; }).map(function (c) { return c.value; });
  }

  function baslat(tip, arg) {
    if (mesguFn()) { gunlukFn('Önce çalışan komutun bitmesini bekle.', 'hata'); return; }
    var el = $('elleSurus'); if (el && el.checked) { el.checked = false; el.dispatchEvent(new Event('change')); }
    var r = robotuHazirla();
    if (tip === 'tara') {
      var od = seciliOdalar();
      if (!$('oTumEv').checked && !od.length) { gunlukFn('Taranacak bölgeyi seç.', 'hata'); return; }
      r.tara(od);
    } else r.ara(arg);
    aktif = true; $('oDur').disabled = false;
  }
  function durdur() { if (oto) oto.dur(); aktif = false; $('oDur').disabled = true; hafizaKaydet(); }

  // Seçili eşyayı aynı odada başka bir boş yere taşır (robotun hafızası eskimiş olur)
  function esyaTasi() {
    if (mesguFn()) return;
    var d = dunyaFn(), tur = $('oTur').value;
    var adaylar = d.mobilyalar.filter(function (m) { return (m.tur || m.id) === tur; });
    if (!adaylar.length) { gunlukFn('Evde "' + Katalog.TURLER[tur].ad + '" yok; taşınacak bir şey bulunamadı.', 'hata'); return; }
    var m = adaylar[0], oda = Dunya.odaBul(d, m.x, m.y), yerler = [];
    var rx = Math.floor(d.robot.x), ry = Math.floor(d.robot.y);
    for (var y = 0; y + m.h <= d.yukseklik; y++) for (var x = 0; x + m.w <= d.genislik; x++) {
      if (x === m.x && y === m.y) continue;
      var uygun = true;
      for (var yy = y; yy < y + m.h && uygun; yy++) for (var xx = x; xx < x + m.w; xx++) {
        var eski = xx >= m.x && xx < m.x + m.w && yy >= m.y && yy < m.y + m.h;
        if ((d.engel[yy][xx] && !eski) || Dunya.odaBul(d, xx, yy) !== oda || (xx === rx && yy === ry)) { uygun = false; break; }
        if (d.kapilar.some(function (k) { return Math.abs(k.x - xx) + Math.abs(k.y - yy) <= 1; })) { uygun = false; break; }
      }
      if (uygun) yerler.push([x, y]);
    }
    if (!yerler.length) { gunlukFn('Bu eşya için odada başka boş yer yok.', 'hata'); return; }
    var p = yerler[Math.floor(Math.random() * yerler.length)];
    for (var a = m.y; a < m.y + m.h; a++) for (var b = m.x; b < m.x + m.w; b++) d.engel[a][b] = false;
    m.x = p[0]; m.y = p[1];
    for (a = m.y; a < m.y + m.h; a++) for (b = m.x; b < m.x + m.w; b++) d.engel[a][b] = true;
    if (ucFn() && ucFn().mobilyaYenile) ucFn().mobilyaYenile();
    if (oto) { oto.yol = []; oto.gecici = {}; }
    gunlukFn(m.ad + ' yeni yere taşındı (' + p[0] + ',' + p[1] + '). Robotun hafızasında hâlâ eski yeri var.', 'bilgi');
  }

  function hafizaUnut() {
    var r = robotuHazirla(), d = dunyaFn();
    if ($('oTumEv').checked) { oto.hafiza = new Hafiza(d.genislik, d.yukseklik); gunlukFn('Robot tüm evi unuttu; baştan taraması gerekir.', 'bilgi'); }
    else {
      var od = seciliOdalar();
      if (!od.length) { gunlukFn('Unutulacak bölgeyi seç.', 'hata'); return; }
      r.hafiza.odaUnut(d, od);
      gunlukFn('Robot şu bölgeleri unuttu: ' + od.map(function (i) { return odaAdi(d, i); }).join(', ') + '. Yalnız oraları yeniden tarar.', 'bilgi');
    }
    r.yol = []; r.denenen = {}; hafizaKaydet(); listeGuncelle();
  }

  function listeGuncelle() {
    if (!oto) return;
    var d = dunyaFn(), n = oto.hafiza.nesneler();
    $('oDurum').textContent = oto.bilgi || 'Hazır';
    $('oKapsam').textContent = '%' + Math.round(oto.hafiza.kapsam(d) * 100);
    $('oOdoHata').textContent = Math.round(oto.odometriHatasi()) + ' cm';
    $('oCarpma').textContent = oto.fizik.carpma;
    $('oEsyaListe').innerHTML = n.length ? n.map(function (e) {
      return '<li>' + e.ad + (e.kesin ? '' : ' (olası)') + ' — (' + Math.floor(e.merkez.x) + ',' + Math.floor(e.merkez.y) + ')</li>';
    }).join('') : '<li class="bos">Henüz hiçbir eşya görülmedi.</li>';
  }

  // ---------- Eşya değerleri tablosu (plan ve oyundaki gerçek eşyalar) ----------
  function degerTablosu() {
    var d = dunyaFn();
    $('oDegerler').innerHTML = d.mobilyalar.map(function (m) {
      var v = Katalog.degerler(m);
      return '<tr><td><span class="renk-nokta" style="background:' + (m.renk || '#999') + '"></span> ' + m.ad + '</td><td>' + v.genislikCm + '×' + v.derinlikCm + ' cm</td><td>' + v.yukseklikCm + ' cm</td><td>' + v.agirlikKg + ' kg</td><td>' + (v.desen || '') + '</td></tr>';
    }).join('');
  }

  // ---------- Karşılaştırma: klasik A* ve eğitilmiş yapay zeka beyni ----------
  function beyinOku() {
    if (!window.Ogrenme) return null;
    try {
      var v = JSON.parse(localStorage.getItem('robotBeyni' + Ogrenme.SURUM));
      return v && Array.isArray(v.theta) && v.theta.length === Ogrenme.PARAM_SAYISI ? v : null;
    } catch (e) { return null; }
  }
  function tohum(s) { return function () { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }

  function karsilastir() {
    var tablo = $('oTablo'), b = beyinOku();
    if (!window.Ogrenme) { tablo.innerHTML = '<tr><td>Öğrenme modülü yüklenemedi.</td></tr>'; return; }
    $('oKarsilastir').disabled = true; $('oKarsilastir').textContent = 'Hesaplanıyor…';
    var N = 8, rng = tohum(2024), kl = { ok: 0, sure: 0, carp: 0 }, br = { ok: 0, sure: 0, carp: 0 }, i = 0;
    (function dongu() {
      if (i < N) {
        var bolum = new Ogrenme.Bolum({ mod: 'git', rastgeleEngel: 0, kayma: 0.1, gurultu: 0.1 }, rng);
        // Klasik yöntem: aynı evde, haritayı bilmeden, kamerayla keşfedip A* ile gider
        var d = bolum.d; d.robot = { x: bolum.x + 0.5, y: bolum.y + 0.5, yon: 0 };
        var o = new Otonom(d, { gurultu: 0.1, kayma: 0.1 }, rng); o.git(bolum.hx, bolum.hy);
        var t = 0; while (!o.bittiMi() && t < 300) { o.adim(0.05); t += 0.05; }
        var vardi = Math.floor(d.robot.x) === bolum.hx && Math.floor(d.robot.y) === bolum.hy;
        if (vardi) kl.ok++; kl.sure += t; kl.carp += o.fizik.carpma;
        if (b) {
          var bb = Ogrenme.oyna(b.theta, new Ogrenme.Bolum({ mod: 'git', rastgeleEngel: 0, kayma: 0.1, gurultu: 0.1 }, tohum(2024 + i * 7)), 0);
          if (bb.basari) br.ok++; br.sure += bb.adim * 1.25; br.carp += bb.carpma;
        }
        i++; setTimeout(dongu, 0);
        return;
      }
      var f = function (x, k) { return (x / N).toFixed(k); };
      tablo.innerHTML = '<tr><th></th><th>Klasik (A* + kamera)</th><th>Eğitilmiş beyin</th></tr>' +
        '<tr><th>Başarı</th><td>%' + Math.round(kl.ok / N * 100) + '</td><td>' + (b ? '%' + Math.round(br.ok / N * 100) : '–') + '</td></tr>' +
        '<tr><th>Ort. süre (sn)</th><td>' + f(kl.sure, 0) + '</td><td>' + (b ? f(br.sure, 0) : '–') + '</td></tr>' +
        '<tr><th>Ort. çarpma</th><td>' + f(kl.carp, 1) + '</td><td>' + (b ? f(br.carp, 1) : '–') + '</td></tr>' +
        (b ? '' : '<tr><td colspan="3">Kayıtlı eğitilmiş beyin yok. Eğitim sayfasında beyin eğit, sonra tekrar dene.</td></tr>');
      $('oKarsilastir').disabled = false; $('oKarsilastir').textContent = 'Karşılaştır (' + N + ' deneme)';
    })();
  }

  // ---------- Çizim için ek bilgiler ----------
  function secenek() {
    if (!oto || otoDunya !== dunyaFn()) return {};
    return { yol: oto.yol, odo: oto.odo, bilgi: $('oSis') && $('oSis').checked ? oto.hafiza.bilgi : null, gorus: aktif };
  }

  function kur(opts) {
    dunyaFn = opts.dunya; ayarFn = opts.ayarlar; mesguFn = opts.mesgul; gunlukFn = opts.gunluk; ucFn = opts.uc || function () { return null; };
    var sec = $('oTur');
    Object.keys(Katalog.TURLER).filter(function (k) { return k !== 'engel'; }).forEach(function (k) {
      var o = document.createElement('option'); o.value = k; o.textContent = Katalog.TURLER[k].ad; sec.appendChild(o);
    });
    bolgeleriKur(); degerTablosu();
    $('oBul').addEventListener('click', function () { baslat('ara', $('oTur').value); });
    $('oTara').addEventListener('click', function () { baslat('tara'); });
    $('oDur').addEventListener('click', durdur);
    $('oTasi').addEventListener('click', function () { esyaTasi(); degerTablosu(); });
    $('oUnut').addEventListener('click', hafizaUnut);
    $('oKarsilastir').addEventListener('click', karsilastir);
    $('oHiz').addEventListener('change', function () { carpan = Number(this.value) || 1; });

    var son = performance.now(), sayac = 0;
    (function dongu(t) {
      var dt = Math.min(0.1, (t - son) / 1000); son = t;
      if (aktif && oto && otoDunya === dunyaFn()) {
        if (mesguFn()) durdur();
        else {
          var adim = Math.max(1, Math.round(dt * carpan / 0.05));
          for (var i = 0; i < adim && !oto.bittiMi(); i++) oto.adim(0.05);
          if (oto.bittiMi()) {
            aktif = false; $('oDur').disabled = true; hafizaKaydet();
            if (oto.sonuc) gunlukFn(oto.sonuc.bulunan ? 'Robot ' + oto.sonuc.bulunan.ad + ' buldu.' : 'Robot aradığı eşyayı bulamadı.', oto.sonuc.bulunan ? 'bilgi' : 'hata');
          }
          if (t - sonKayit > 4000) { sonKayit = t; hafizaKaydet(); }
        }
      }
      if (sayac++ % 6 === 0) listeGuncelle();
      window.requestAnimationFrame(dongu);
    })(son);
  }

  window.OtoArayuz = { kur: kur, secenek: secenek, dur: durdur, degerTablosu: degerTablosu, bolgeleriKur: bolgeleriKur };
})();
