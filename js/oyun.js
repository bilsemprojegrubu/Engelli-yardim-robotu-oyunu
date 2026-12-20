/*
 * oyun.js — Arayüz ile oyun mantığını birbirine bağlar (düğmeler, günlük, ayarlar, ses, kayıt).
 * Asıl "beyin" başka dosyalarda: anlayici -> planlayici -> beceriler -> surucu_sim.
 */
(function () {
  'use strict';

  var S = Sabitler;
  var $ = function (id) { return document.getElementById(id); };

  var dunya, surucu;
  var ayarlar = Depo.ayarlar();
  var kod = Depo.oyuncuKodu();
  var mesgul = false;
  var acilDurdu = false;
  var kosuNo = 0;              // her komut yeni bir koşu; acil durdurma o anki koşuyu iptal eder
  var iptalEdilenKosu = -1;
  var calisanSoz = null;
  var fizik = null;            // elle sürüş + sensör çekirdeği (RobotFizik)
  var tuslar = {};             // basılı klavye tuşları
  var elle = false, isinAcik = true, sonIsinlar = null;

  // ---------- Günlük ve plan ----------
  function gunluk(mesaj, tur) {
    var li = document.createElement('li');
    li.className = tur || 'bilgi';
    li.textContent = mesaj;
    var liste = $('gunluk');
    liste.appendChild(li);
    while (liste.children.length > 300) liste.removeChild(liste.firstChild);
    liste.scrollTop = liste.scrollHeight;
  }

  function planGoster(gorev, plan) {
    var ol = $('planListesi');
    ol.innerHTML = '';
    if (!plan.adimlar.length) {
      var li0 = document.createElement('li'); li0.className = 'bos';
      li0.textContent = plan.bilgi || plan.hata || 'Yapılacak adım yok.';
      ol.appendChild(li0);
      return;
    }
    plan.adimlar.forEach(function (a) {
      var li = document.createElement('li');
      var kod = document.createElement('code');
      kod.textContent = a.beceri + '(' + girdiMetni(a.girdi) + ')';
      li.appendChild(kod);
      li.appendChild(document.createTextNode(' ' + a.aciklama));
      ol.appendChild(li);
    });
  }
  function girdiMetni(g) {
    return Object.keys(g).map(function (k) {
      var v = g[k];
      if (v && typeof v === 'object') v = Object.keys(v).map(function (x) { return v[x]; }).join(':');
      return k + '=' + v;
    }).join(', ');
  }
  function adimDurumu(i, durum) {
    var li = $('planListesi').children[i];
    if (li) li.className = durum;
  }

  // ---------- Animasyon (tarayıcı) ----------
  function animasyon(ms, fn, kontrol) {
    return new Promise(function (coz, red) {
      var t0 = null;
      function kare(t) {
        if (t0 === null) t0 = t;
        try { kontrol(); } catch (e) { return red(e); }
        var p = ms <= 0 ? 1 : Math.min(1, (t - t0) / ms);
        fn(p);
        if (p < 1) requestAnimationFrame(kare); else coz();
      }
      requestAnimationFrame(kare);
    });
  }

  // ---------- Dünya ----------
  function dunyayiKur() {
    // Ev seçimi: "Gerçek evim (plan)" seçiliyse plan.html'de çizilen ev kurulur; sorun olursa hazır eve dönülür.
    dunya = null;
    if (window.Plan && Plan.secimiOku() === 'plan') {
      var ham = Plan.yukle();
      if (ham) {
        try { dunya = Dunya.kur(null, ham); }
        catch (e) { setTimeout(function () { gunluk('Planın evi kurulamadı (' + e.message + '); hazır ev açıldı.', 'hata'); }, 0); }
      } else setTimeout(function () { gunluk('Kayıtlı plan yok; hazır ev açıldı. Önce plan.html sayfasında evini çiz.', 'hata'); }, 0);
    }
    if (!dunya) dunya = Dunya.kur();
    if (dunya.planUyarilari) dunya.planUyarilari.forEach(function (u) { setTimeout(function () { gunluk('Plan uyarısı: ' + u, 'bilgi'); }, 0); });
    surucu = new SurucuSim.SimSurucu(dunya, {
      ayarlar: function () { return ayarlar; },
      animasyon: animasyon,
      olay: function (m) { gunluk(m, 'bilgi'); },
      iptal: function () { return iptalEdilenKosu === kosuNo; }
    });
    var eksik = Beceriler.surucuDogrula(surucu);
    if (eksik.length) gunluk('Sürücüde eksik metotlar: ' + eksik.join(', '), 'hata');
  }

  // ---------- Komut çalıştırma ----------
  async function komutVer(metin) {
    metin = (metin || '').trim();
    if (!metin) return;
    if (acilDurdu) {
      gunluk('Acil durdurma açık, komut almıyorum. Devam etmek için kırmızı düğmeye tekrar bas.', 'hata');
      return;
    }
    gunluk('> ' + metin, 'adim');
    // "dur" demek acil durdurmayı açar (robot çalışırken de)
    if (Anlayici.anla(metin).dur) { acilDegistir(true); return; }
    if (mesgul) {
      gunluk('Robot şu an çalışıyor. Bitmesini bekle ya da ACİL DURDUR düğmesine bas.', 'hata');
      return;
    }
    mesgul = true;
    kosuNo++;
    arayuzuGuncelle();
    var benimKosum = kosuNo;
    calisanSoz = Yurutucu.komutuCalistir(metin, {
      surucu: surucu,
      ayarlar: function () { return ayarlar; },
      gunluk: gunluk,
      kayitEt: kayitEt,
      planGoster: planGoster,
      adimDurumu: adimDurumu
    }).catch(function (e) {
      gunluk('Beklenmeyen hata: ' + e.message, 'hata');
      if (window.console) console.error(e);
    }).then(function () {
      if (benimKosum === kosuNo) mesgul = false;
      arayuzuGuncelle();
    });
    await calisanSoz;
  }

  function kayitEt(kayit) {
    Depo.kayitEkle(kayit);
    grafigiGuncelle();
    Takim.gonder(kayit, kod).then(function (s) {
      if (!s.basari && !s.atlandi) gunluk('Takım kaydına gönderilemedi: ' + s.hata, 'hata');
      takimGuncelle();
    });
  }

  // ---------- Takım satırı ve grafik ----------
  function takimGuncelle() {
    Takim.sonGorevler(S.TAKIM_SON_N).then(function (s) {
      $('takimSatiri').textContent = Takim.satirMetni(s, S.TAKIM_SON_N);
    });
  }
  function grafigiGuncelle() {
    var k = Depo.kayitlar();
    Grafik.ciz($('grafik'), k);
    $('grafikOzet').textContent = Grafik.ozet(k);
  }

  // ---------- Acil durdurma ----------
  async function acilDegistir(ac) {
    var yeni = typeof ac === 'boolean' ? ac : !acilDurdu;
    if (yeni === acilDurdu) return;
    if (yeni) {
      acilDurdu = true;
      iptalEdilenKosu = kosuNo;                     // çalışan koşu hemen kesilir
      Ses.durdur();
      arayuzuGuncelle();
    } else {
      // Koşu tamamen durana kadar bekle, sonra robotu hizala
      if (calisanSoz) { try { await calisanSoz; } catch (e) { /* yoksay */ } }
      surucu.hizala();
      mesgul = false;
      acilDurdu = false;
      gunluk('Acil durdurma kapatıldı. Robot komut almaya hazır.', 'bilgi');
      arayuzuGuncelle();
      $('komutGirdi').focus();
    }
  }

  function arayuzuGuncelle() {
    var kilit = acilDurdu;
    $('acilBtn').setAttribute('aria-pressed', acilDurdu ? 'true' : 'false');
    $('acilBtn').textContent = acilDurdu ? 'ACİL DURDURMAYI KALDIR' : 'ACİL DURDUR';
    $('acilBilgi').hidden = !acilDurdu;
    $('komutGirdi').disabled = kilit;
    $('gonderBtn').disabled = kilit || mesgul;
    $('sesBtn').disabled = kilit || mesgul;
    $('sifirlaBtn').disabled = mesgul && !acilDurdu;
    document.querySelectorAll('#oneriler button').forEach(function (b) { b.disabled = kilit || mesgul; });
  }

  // ---------- Ayarlar ----------
  function ayarKur(girdiId, degerId, anahtar, bicim) {
    var g = $(girdiId), sn = S.AYAR_SINIRLARI[anahtar];
    g.min = sn.min; g.max = sn.max; g.step = sn.adim; g.value = ayarlar[anahtar];
    function goster() { $(degerId).textContent = bicim(Number(g.value)); }
    g.addEventListener('input', function () {
      ayarlar[anahtar] = Number(g.value);
      Depo.ayarlariKaydet(ayarlar);
      goster();
    });
    goster();
  }
  function virgul(n, b) { return n.toFixed(b).replace('.', ','); }

  // ---------- Ses ----------
  function sesiBaslat() {
    var durumEl = $('sesDurum');
    durumEl.className = 'ses-durum';
    durumEl.textContent = 'Mikrofon açılıyor… tarayıcı izin sorarsa "İzin ver" de.';
    Ses.dinle({
      basladi: function () { durumEl.textContent = 'Dinliyorum… söyle.'; $('sesBtn').textContent = '🎤 Dinliyorum…'; },
      sonuc: function (metin) {
        durumEl.textContent = 'Duydum: "' + metin + '"';
        $('komutGirdi').value = metin;
        komutVer(metin).then(function () { $('komutGirdi').value = ''; });
      },
      hata: function (mesaj) {
        durumEl.className = 'ses-durum hata';
        durumEl.textContent = /yazı/.test(mesaj) ? mesaj : mesaj + ' Yazıyla devam edebilirsin.';
        $('komutGirdi').focus();                      // yazıyla devam
      },
      bitti: function () { $('sesBtn').textContent = '🎤 Sesle söyle'; }
    });
  }

  // ---------- Başlangıç ----------
  // 2D / 3D görünüm düğmeleri; 3D desteklenmiyorsa (WebGL yok) yalnız 2D kalır.
  function gorunumKur(uc) {
    var c2 = $('sahne'), b3 = $('gorunum3d'), b2 = $('gorunum2d'), bs = $('kameraSifirla'), bg = $('robotGozu'), bd = $('duvarYuksek');
    function sec(mod) {
      var u3 = mod === '3d' && !!uc;
      c2.hidden = u3;
      var c3 = $('sahne3d'); if (c3) c3.hidden = !u3;
      b3.setAttribute('aria-pressed', String(u3)); b2.setAttribute('aria-pressed', String(!u3));
      bs.hidden = !u3; bg.hidden = !u3; bd.hidden = !u3;
      try { localStorage.setItem('gorunum', u3 ? '3d' : '2d'); } catch (e) { /* önemli değil */ }
    }
    if (!uc) { b3.hidden = true; b2.hidden = true; bs.hidden = true; bg.hidden = true; bd.hidden = true; c2.hidden = false; return; }
    b3.addEventListener('click', function () { sec('3d'); });
    b2.addEventListener('click', function () { sec('2d'); });
    bs.addEventListener('click', function () { uc.kamerayiSifirla(); });
    // Robotun gözü: açıkken duvarlar zaten yüksek olur, "Duvarları yükselt" düğmesi devre dışı kalır.
    bg.addEventListener('click', function () {
      var ac = bg.getAttribute('aria-pressed') !== 'true';
      uc.robotGozu(ac);
      bg.setAttribute('aria-pressed', String(ac)); bd.disabled = ac;
    });
    bd.addEventListener('click', function () {
      var ac = bd.getAttribute('aria-pressed') !== 'true';
      uc.duvarYuksek(ac); bd.setAttribute('aria-pressed', String(ac));
    });
    var kayit = '3d';
    try { kayit = localStorage.getItem('gorunum') || '3d'; } catch (e) { /* önemli değil */ }
    sec(kayit);
  }

  // ---------- Sensörler ve elle sürüş ----------
  function cmMetni(cm) { return cm < 0 ? 'yok (hata)' : virgul(cm, 1) + ' cm'; }

  function surusuKur() {
    $('elleSurus').addEventListener('change', function () { elle = this.checked; if (!elle && fizik) fizik.setMotors(0, 0); });
    $('isinGoster').addEventListener('change', function () { isinAcik = this.checked; });
    var tusAdi = function (k) {
      var m = { arrowup: 'w', arrowdown: 's', arrowleft: 'a', arrowright: 'd' };
      k = k.toLowerCase(); return m[k] || k;
    };
    window.addEventListener('keydown', function (e) {
      if (!elle || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName) && e.target.type !== 'checkbox') return;
      var k = tusAdi(e.key);
      if ('wasd'.indexOf(k) >= 0 && k.length === 1) { tuslar[k] = true; e.preventDefault(); }
    });
    window.addEventListener('keyup', function (e) { tuslar[tusAdi(e.key)] = false; });
    window.addEventListener('blur', function () { tuslar = {}; });

    var son = performance.now(), okuSayac = 0;
    (function dongu(t) {
      var dt = Math.min(0.1, (t - son) / 1000); son = t;
      if (dunya) {
        if (!fizik || fizik.d !== dunya) fizik = new RobotFizik.RobotFizik(dunya, ayarlar, Math.random);
        fizik.ayar = ayarlar;
        var serbest = (elle || (window.KodArayuz && KodArayuz.aktif())) && !mesgul && !acilDurdu;
        if (serbest && window.KodArayuz && KodArayuz.aktif()) { KodArayuz.adim(dt, fizik); fizik.adim(dt); }
        else if (serbest) {
          var ileri = (tuslar.w ? 1 : 0) - (tuslar.s ? 1 : 0), don = (tuslar.d ? 1 : 0) - (tuslar.a ? 1 : 0);
          fizik.setMotors(ileri * 70 + don * (ileri ? 35 : 55), ileri * 70 - don * (ileri ? 35 : 55));
          fizik.adim(dt);
        } else fizik.setMotors(0, 0);
        if (okuSayac++ % 3 === 0) {                      // sensörleri her 3 karede bir oku
          var o = fizik.hepsiniOku();
          sonIsinlar = Sensor.isinlar(dunya, dunya.robot, o);
          $('snOn').textContent = cmMetni(o[0]); $('snSol').textContent = cmMetni(o[1]); $('snSag').textContent = cmMetni(o[2]);
          $('mtSol').textContent = fizik.sol; $('mtSag').textContent = fizik.sag;
        }
      }
      window.requestAnimationFrame(dongu);
    })(son);
  }

  function baslat() {
    dunyayiKur();
    $('oyuncuKodu').textContent = kod;

    ayarKur('ayarHiz', 'ayarHizDeger', 'hiz', function (n) { return virgul(n, 1); });
    ayarKur('ayarGurultu', 'ayarGurultuDeger', 'gurultu', function (n) { return '%' + Math.round(n * 100); });
    ayarKur('ayarKayma', 'ayarKaymaDeger', 'kayma', function (n) { return '%' + Math.round(n * 100); });
    surusuKur();


    var tikla = function (x, y) {
      if (mesgul || acilDurdu) return;
      if (!Dunya.yurunebilir(dunya, x, y)) return;
      dunya.kullanici.x = x + 0.5; dunya.kullanici.y = y + 0.5;
    };
    var dunyaFn = function () { return dunya; };
    var secenekFn = function () {
      var o = window.OtoArayuz ? OtoArayuz.secenek() : {};
      return { acilDurdu: acilDurdu, isinlar: isinAcik ? sonIsinlar : null, yol: o.yol, odo: o.odo, bilgi: o.bilgi, gorus: o.gorus };
    };
    Cizim.baslat($('sahne'), dunyaFn, secenekFn, tikla);
    var uc = window.Cizim3D ? Cizim3D.baslat($('sahneSarmal'), dunyaFn, secenekFn, tikla) : null;
    gorunumKur(uc);
    if (window.OtoArayuz) OtoArayuz.kur({ dunya: dunyaFn, ayarlar: function () { return ayarlar; }, mesgul: function () { return mesgul; }, gunluk: gunluk, uc: function () { return uc; } });

    $('komutForm').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var m = $('komutGirdi').value;
      $('komutGirdi').value = '';
      komutVer(m);
    });
    $('sesBtn').addEventListener('click', sesiBaslat);
    $('acilBtn').addEventListener('click', function () { acilDegistir(); });
    // Ev seçimi: seçimi kaydedip sayfayı yeniler (ev boyutu değişince 2D/3D sahne baştan kurulur)
    if ($('evSecim')) {
      $('evSecim').value = (window.Plan && Plan.secimiOku()) || 'hazir';
      $('evSecim').addEventListener('change', function () {
        if (mesgul) { this.value = Plan.secimiOku(); return; }
        Plan.secimiKaydet(this.value);
        window.location.reload();
      });
    }
    $('sifirlaBtn').addEventListener('click', function () {
      if (mesgul) return;
      if (window.OtoArayuz) OtoArayuz.dur();
      dunyayiKur();
      if (window.OtoArayuz) { OtoArayuz.bolgeleriKur(); OtoArayuz.degerTablosu(); }
      $('planListesi').innerHTML = '<li class="bos">Henüz plan yok.</li>';
      gunluk('Ev sıfırlandı.', 'bilgi');
    });
    $('kayitSilBtn').addEventListener('click', function () {
      if (window.confirm('Bu tarayıcıdaki görev kayıtları silinsin mi? (Takım kaydındaki satırlar silinmez.)')) {
        Depo.kayitlariSil(); grafigiGuncelle();
      }
    });
    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') acilDegistir(true);   // Esc = acil durdur
    });

    // Örnek komutlar
    ['mutfağa git', 'salona git ve tv yi aç', 'banyonun ışığını kapat', 'tv yi aç',
      'ışığı kapatır mısın', 'yanıma gel', 'beni yatak odasına götür', 'buzdolabına git'].forEach(function (m) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = m;
      b.addEventListener('click', function () { komutVer(m); });
      $('oneriler').appendChild(b);
    });

    // Ses desteği yoksa baştan söyle
    var sesEngel = Ses.engel();
    if (sesEngel) { $('sesDurum').textContent = sesEngel; $('sesDurum').className = 'ses-durum hata'; }

    // Beceri arayüzü listesi (gerçek robota bağlanacak katman)
    Beceriler.katalog().forEach(function (b) {
      var li = document.createElement('li');
      var c = document.createElement('code');
      c.textContent = b.ad + '(' + Object.keys(b.girdi).join(', ') + ')';
      li.appendChild(c); li.appendChild(document.createTextNode(' — ' + b.aciklama));
      $('beceriListe').appendChild(li);
    });

    var tk = Takim.durum();
    if (!tk.hazir && tk.neden !== 'ayar yok') gunluk('Supabase kapalı: ' + tk.neden, 'hata');

    grafigiGuncelle();
    takimGuncelle();
    arayuzuGuncelle();
    gunluk('Merhaba! Robot hazır. Bir komut yaz ya da "Sesle söyle" düğmesine bas. Esc tuşu da acil durdurur.', 'bilgi');
  }

  // Test ve hata ayıklama için dışarıya küçük bir kapı
  window.RobotEvOyunu = {
    komutVer: komutVer,
    durum: function () { return { dunya: dunya, mesgul: mesgul, acilDurdu: acilDurdu }; }
  };

  baslat();
})();
