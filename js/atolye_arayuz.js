/*
 * atolye_arayuz.js — Robot Atölyesi arayüzü: parça listesi, özellik formu, three.js 3B görünüm,
 * özet kartı, dosya işlemleri, geri al ve tasarım asistanı. Hesaplar atolye.js'de, asistan atolye_asistan.js'de.
 * 3B eksenler: sahne.x = x, sahne.y = z (yukarı), sahne.z = -y (robotun önü sahnede -z yönüne bakar).
 */
(function () {
  'use strict';
  var A = window.Atolye, Asistan = window.AtolyeAsistan;
  var $ = function (id) { return document.getElementById(id); };

  var tasarim = A.depodanOku() || A.yeniTasarim();
  var seciliId = null, geriYigin = [], girdiDegisti = false, depoUyarildi = false;
  var sahne, kamera, cizici, kontrol, grup, isiklar, meshler = {}, webglVar = true;

  // ---------- Küçük yardımcılar ----------

  // Eleman üretir: el('div', {class:'x'}, 'metin' | [çocuklar]).
  function el(etiket, ozellik, cocuk) {
    var e = document.createElement(etiket);
    if (ozellik) for (var k in ozellik) e.setAttribute(k, ozellik[k]);
    if (typeof cocuk === 'string') e.textContent = cocuk;
    else if (cocuk) cocuk.forEach(function (c) { e.appendChild(c); });
    return e;
  }
  // Seçili parça nesnesi (yoksa null).
  function secili() {
    for (var i = 0; i < tasarim.parcalar.length; i++) if (tasarim.parcalar[i].id === seciliId) return tasarim.parcalar[i];
    return null;
  }
  // Sayıyı kısa yazar (gereksiz sıfır yok).
  function sayiYaz(n) { return String(Math.round(n * 10) / 10); }
  // Dosya durum satırına bilgi yazar.
  function durumYaz(metin) { $('dosyaDurum').textContent = metin; }

  // ---------- Geri al / kaydet ----------

  // Değişiklikten önce mevcut hali geri al yığınına koyar.
  function geriyeKaydet() {
    geriYigin.push(A.tasarimJson(tasarim));
    if (geriYigin.length > 60) geriYigin.shift();
  }
  // Son değişikliği geri alır.
  function geriAl() {
    if (!geriYigin.length) { durumYaz('Geri alınacak bir şey yok.'); return; }
    tasarim = A.tasarimTemizle(geriYigin.pop());
    if (!secili()) seciliId = null;
    yenile(true);
  }
  // Tasarımı tarayıcıya kaydeder; olmazsa (özel mod) bir kez uyarır, çalışmaya devam eder.
  function kaydet() {
    if (!A.depoyaYaz(tasarim) && !depoUyarildi) {
      depoUyarildi = true;
      durumYaz('Tarayıcı kaydı kapalı (özel mod olabilir). Çalışmaya devam edebilirsin; kaybetmemek için “JSON indir” kullan.');
    }
  }

  // ---------- Sol panel ----------

  // Parça ekleme düğmelerini kurar.
  function ekleDugmeleriKur() {
    var kap = $('ekleDugmeler');
    A.TUR_SIRASI.forEach(function (tur) {
      var b = el('button', { type: 'button', 'data-tur': tur }, '+ ' + A.TURLER[tur].ad);
      b.addEventListener('click', function () {
        geriyeKaydet();
        var p = A.parcaEkle(tasarim, tur);
        if (!p) { geriYigin.pop(); durumYaz('En fazla ' + A.MAKS_PARCA + ' parça eklenebilir.'); return; }
        if (tur === 'tekerlek') p.x = 100;                     // tekerlek plakanın yanına gelsin
        seciliId = p.id; yenile(false);
      });
      kap.appendChild(b);
    });
  }
  // Parça listesini çizer.
  function listeCiz() {
    var ul = $('parcaListe'); ul.textContent = '';
    tasarim.parcalar.forEach(function (p) {
      var b = el('button', { type: 'button', 'aria-pressed': String(p.id === seciliId) }, [
        Object.assign(el('span', { class: 'renk-nokta' }), {}), el('span', null, p.ad)]);
      b.firstChild.style.background = p.renk;
      b.addEventListener('click', function () { seciliId = p.id; yenile(false); });
      ul.appendChild(el('li', null, [b]));
    });
    $('parcaSayisi').textContent = '(' + tasarim.parcalar.length + ')';
  }

  // ---------- Sağ panel: özellikler ----------

  // Sayı alanı üretir; yazdıkça değişir, geri al için ilk değişimde kayıt alır.
  function sayiAlani(p, alan, etiket) {
    var giris = el('input', { type: 'number', step: '0.1', 'data-alan': alan, inputmode: 'decimal' });
    giris.value = sayiYaz(A.alanDegeri(p, alan));
    giris.addEventListener('input', function () { alanDegistir(alan, giris.value); });
    giris.addEventListener('change', function () { girdiDegisti = false; });
    return el('label', { class: 'alan' }, [document.createTextNode(etiket), giris]);
  }
  // Seçili parçanın bir alanını değiştirir (ilk değişimde geri al kaydı alınır).
  function alanDegistir(alan, deger) {
    var p = secili();
    if (!p || A.sayiOku(deger) === null && ['ad', 'renk', 'sekil', 'yon'].indexOf(alan) < 0) return;
    if (!girdiDegisti) { geriyeKaydet(); girdiDegisti = true; }
    if (!A.alanDegistir(p, alan, deger)) return;
    var yapi = alan === 'sekil';
    yenile(false, !yapi);
  }
  // Seçili parçanın formunu çizer.
  function ozellikCiz() {
    var kap = $('ozellikler'), p = secili(); kap.textContent = '';
    if (!p) { kap.appendChild(el('p', { class: 'soluk' }, 'Bir parça seç ya da ekle.')); return; }
    var ad = el('input', { type: 'text', maxlength: '40', 'data-alan': 'ad' }); ad.value = p.ad;
    ad.addEventListener('input', function () { alanDegistir('ad', ad.value); });
    ad.addEventListener('change', function () { girdiDegisti = false; });
    kap.appendChild(el('label', { class: 'alan' }, [document.createTextNode('Ad'), ad]));
    kap.appendChild(el('p', { class: 'soluk kucuk' }, A.TURLER[p.tur].ad + ' · yaklaşık ' + sayiYaz(A.parcaAgirlik(p)) + ' g'));

    if (p.tur === 'plaka') {
      var sec = el('select', { 'data-alan': 'sekil' }, [el('option', { value: 'dikdortgen' }, 'Dikdörtgen'), el('option', { value: 'yuvarlak' }, 'Yuvarlak')]);
      sec.value = p.sekil;
      sec.addEventListener('change', function () { girdiDegisti = false; alanDegistir('sekil', sec.value); girdiDegisti = false; });
      kap.appendChild(el('label', { class: 'alan' }, [document.createTextNode('Şekil'), sec]));
    }
    kap.appendChild(el('h3', { class: 'kucuk' }, 'Boyut'));
    var boyut = el('div', { class: 'alan-sira' });
    A.olcuAlanlari(p).forEach(function (a) { boyut.appendChild(sayiAlani(p, a[0], a[1])); });
    kap.appendChild(boyut);
    kap.appendChild(el('h3', { class: 'kucuk' }, 'Konum (parça merkezi) ve dönüş'));
    var konum = el('div', { class: 'alan-sira' });
    [['x', 'x — sağa (mm)'], ['y', 'y — ileri (mm)'], ['z', 'z — yukarı (mm)'], ['donus', 'Döndürme (derece)']].forEach(function (a) { konum.appendChild(sayiAlani(p, a[0], a[1])); });
    kap.appendChild(konum);

    if (p.tur === 'sensor') {
      var yon = el('select', { 'data-alan': 'yon' }, [el('option', { value: 'on' }, 'Ön'), el('option', { value: 'sol' }, 'Sol'),
        el('option', { value: 'sag' }, 'Sağ'), el('option', { value: 'arka' }, 'Arka'), el('option', { value: 'serbest' }, 'Serbest (döndürmeyle)')]);
      yon.value = A.yonTuru(p);
      yon.addEventListener('change', function () { girdiDegisti = false; alanDegistir('yon', yon.value); girdiDegisti = false; });
      kap.appendChild(el('label', { class: 'alan' }, [document.createTextNode('Bakış yönü'), yon]));
      kap.appendChild(sayiAlani(p, 'menzil', 'Menzil (cm, 2–400)'));
      kap.appendChild(el('p', { class: 'soluk kucuk' }, 'HC-SR04: 45 × 20 × 15 mm, ışın konisi yaklaşık ' + A.SENSOR_BILGI.koniDerece + '°, menzil 2–400 cm.'));
    }
    var renk = el('input', { type: 'color', 'data-alan': 'renk' }); renk.value = p.renk;
    renk.addEventListener('input', function () { alanDegistir('renk', renk.value); });
    renk.addEventListener('change', function () { girdiDegisti = false; });
    kap.appendChild(el('label', { class: 'alan' }, [document.createTextNode('Renk'), renk]));

    var sira = el('div', { class: 'dugme-sira' });
    var kop = el('button', { type: 'button', class: 'ikincil' }, 'Kopyala');
    kop.addEventListener('click', function () {
      geriyeKaydet();
      var yeni = A.parcaEkle(tasarim, p.tur, JSON.parse(JSON.stringify(p)));
      if (!yeni) { geriYigin.pop(); return; }
      yeni.x += 20; yeni.y += 20; yeni.ad = p.ad + ' (kopya)';
      seciliId = yeni.id; yenile(false);
    });
    var sil = el('button', { type: 'button', class: 'tehlike' }, 'Sil');
    sil.addEventListener('click', function () {
      geriyeKaydet();
      tasarim.parcalar = tasarim.parcalar.filter(function (q) { return q.id !== p.id; });
      seciliId = null; yenile(false);
    });
    sira.appendChild(kop); sira.appendChild(sil); kap.appendChild(sira);
  }
  // Formdaki sayı kutularını (odaktakiler hariç) güncel değerlerle doldurur: çap ↔ yarıçap eşzamanlı kalır.
  function alanlariTazele() {
    var p = secili(); if (!p) return;
    var girisler = $('ozellikler').querySelectorAll('input[data-alan],select[data-alan]');
    Array.prototype.forEach.call(girisler, function (g) {
      var a = g.getAttribute('data-alan');
      if (g === document.activeElement || a === 'ad' || a === 'renk' || a === 'sekil' || a === 'yon') return;
      g.value = sayiYaz(A.alanDegeri(p, a));
    });
  }

  // ---------- Özet kartı ----------

  // Özeti ve kural kontrollerini yazar.
  function ozetCiz() {
    var o = A.ozet(tasarim), kap = $('ozet'); kap.textContent = '';
    var kutular = [
      ['Gövde boyutu', o.en + ' × ' + o.boy + ' × ' + o.yukseklik + ' mm'], ['Tahmini ağırlık', o.toplamGram + ' g'],
      ['Tekerlek', o.tekerlekSayisi + (o.bilyeSayisi ? ' + ' + o.bilyeSayisi + ' bilye' : '')], ['Sensör (HC-SR04)', String(o.sensorSayisi)],
      ['Tekerlek çapı', o.tekerlekCapiMm ? o.tekerlekCapiMm + ' mm' : '—'], ['İz genişliği', o.izGenisligiMm ? o.izGenisligiMm + ' mm' : '—'],
      ['Ağırlık merkezi', 'x ' + o.agirlikMerkezi.x + ', y ' + o.agirlikMerkezi.y + ' mm']
    ];
    var izgara = el('div', { class: 'ozet-izgara' });
    kutular.forEach(function (k) { izgara.appendChild(el('div', { class: 'ozet-kutu' }, [el('b', null, k[1]), el('span', null, k[0])])); });
    kap.appendChild(izgara);
    kap.appendChild(el('h3', { class: 'kucuk' }, 'Kural kontrolleri'));
    var ul = el('ul', { class: 'kural-liste' });
    o.kurallar.forEach(function (k) { ul.appendChild(el('li', { class: k.seviye }, k.metin)); });
    kap.appendChild(ul);
    if (o.ipuclari.length) {
      kap.appendChild(el('h3', { class: 'kucuk' }, 'Pin ve güç ipuçları'));
      var ip = el('ul', { class: 'ipucu-liste' });
      o.ipuclari.forEach(function (s) { ip.appendChild(el('li', null, s)); });
      kap.appendChild(ip);
    }
  }

  // ---------- 3B görünüm ----------

  // three.js sahnesini kurar; WebGL yoksa kullanıcıya haber verir.
  function sahneKur() {
    var tuval = $('sahne3d');
    try { cizici = new THREE.WebGLRenderer({ canvas: tuval, antialias: true, preserveDrawingBuffer: true }); }
    catch (e) { webglVar = false; $('sahneKap').appendChild(el('p', { class: 'soluk' }, 'Bu tarayıcıda 3B görünüm açılamadı; sol ve sağ paneller yine çalışır.')); return; }
    cizici.setClearColor(0xeef1f5);
    sahne = new THREE.Scene();
    kamera = new THREE.PerspectiveCamera(45, 1, 1, 20000);
    kontrol = new THREE.OrbitControls(kamera, tuval);
    kontrol.enableDamping = false;
    sahne.add(new THREE.AmbientLight(0xffffff, 0.75));
    var d = new THREE.DirectionalLight(0xffffff, 0.6); d.position.set(300, 800, 400); sahne.add(d);
    var izgara = new THREE.GridHelper(1000, 20, 0x8896a6, 0xc5ced8); sahne.add(izgara);
    var ok = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0), 120, 0xd62828, 25, 14); sahne.add(ok);   // ön
    grup = new THREE.Group(); sahne.add(grup);
    var ilkIs = function () { boyutla(); kameraKur('serbest'); };
    ilkIs();
    if (window.ResizeObserver) new ResizeObserver(boyutla).observe($('sahneKap')); else window.addEventListener('resize', boyutla);
    // Tıklayınca seç (sürükleme sayılmaz)
    var bas = null;
    tuval.addEventListener('pointerdown', function (e) { bas = { x: e.clientX, y: e.clientY }; });
    tuval.addEventListener('pointerup', function (e) {
      if (!bas || Math.hypot(e.clientX - bas.x, e.clientY - bas.y) > 5) return;
      bas = null; tikla(e);
    });
    (function don() { kontrol.update(); cizici.render(sahne, kamera); requestAnimationFrame(don); })();
  }
  // Çizim alanını kaba boyutuna uydurur.
  function boyutla() {
    var kap = $('sahneKap'), g = kap.clientWidth, y = kap.clientHeight;
    if (!g || !y) return;
    cizici.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    cizici.setSize(g, y, false);
    kamera.aspect = g / y; kamera.updateProjectionMatrix();
  }
  // Ekrandaki noktaya ışın atıp parça seçer.
  function tikla(e) {
    var r = $('sahne3d').getBoundingClientRect(), rc = new THREE.Raycaster();
    rc.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), kamera);
    var vurus = rc.intersectObjects(grup.children, true);
    for (var i = 0; i < vurus.length; i++) {
      var o = vurus[i].object;
      while (o && !o.userData.id) o = o.parent;
      if (o) { seciliId = o.userData.id; yenile(false); return; }
    }
  }
  // Kamerayı hazır bir bakışa getirir: ust / on / yan / serbest.
  function kameraKur(ad) {
    if (!webglVar) return;
    var k = A.toplamKutu(tasarim.parcalar), cx = 0, cy = 0, cz = 0, boy = 300;
    if (k) { cx = (k.x1 + k.x2) / 2; cz = -(k.y1 + k.y2) / 2; cy = (k.z1 + k.z2) / 2; boy = Math.max(k.x2 - k.x1, k.y2 - k.y1, k.z2 - k.z1, 200); }
    var D = boy * 2.2;
    var yer = { ust: [cx, D * 1.2, cz + D * 0.01], on: [cx, cy, cz - D], yan: [cx + D, cy, cz], serbest: [cx + D * 0.7, D * 0.6, cz - D * 0.7] }[ad];
    kamera.position.set(yer[0], yer[1], yer[2]);
    kontrol.target.set(cx, ad === 'ust' ? 0 : cy, cz);
    kontrol.update();
    Array.prototype.forEach.call(document.querySelectorAll('.gorunum'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-kamera') === ad)); });
  }
  // Parça için three.js nesnesi üretir (yerel eksenler: x = gen, y = yükseklik, z = uzun; ön = -z).
  function parcaNesnesi(p) {
    var renk = new THREE.MeshLambertMaterial({ color: p.renk }), g, m, nesne = new THREE.Group();
    if (p.tur === 'tekerlek') { g = new THREE.CylinderGeometry(p.cap / 2, p.cap / 2, p.gen, 32); m = new THREE.Mesh(g, renk); m.rotation.z = Math.PI / 2; }
    else if (p.tur === 'bilye') { g = new THREE.SphereGeometry(p.cap / 2, 24, 16); m = new THREE.Mesh(g, renk); }
    else if (A.yuvarlakMi(p)) { g = new THREE.CylinderGeometry(p.cap / 2, p.cap / 2, p.yuks, 48); m = new THREE.Mesh(g, renk); }
    else { g = new THREE.BoxGeometry(p.gen, p.yuks, p.uzun); m = new THREE.Mesh(g, renk); }
    nesne.add(m);
    if (p.tur === 'sensor') {                                             // iki "göz": ön yüzde
      [-1, 1].forEach(function (yan) {
        var goz = new THREE.Mesh(new THREE.CylinderGeometry(8, 8, 8, 20), new THREE.MeshLambertMaterial({ color: 0xcfd8dc }));
        goz.rotation.x = Math.PI / 2; goz.position.set(yan * p.gen * 0.27, 0, -p.uzun / 2); nesne.add(goz);
      });
    }
    if (p.id === seciliId) {
      var kenar = new THREE.LineSegments(new THREE.EdgesGeometry(g), new THREE.LineBasicMaterial({ color: 0xff9f1c }));
      kenar.rotation.copy(m.rotation); nesne.add(kenar);
      renk.emissive = new THREE.Color(0x553300);
    }
    nesne.position.set(p.x, p.z, -p.y);
    nesne.rotation.y = -acidanRadyan(p.donus);
    nesne.userData.id = p.id;
    return nesne;
  }
  // Derece → radyan.
  function acidanRadyan(d) { return d * Math.PI / 180; }
  // Yazılı etiket (sprite) üretir; parçanın yerel eksenine eklenir.
  function etiketUret(metin, konum, olcek) {
    var t = document.createElement('canvas'); t.width = 320; t.height = 64;
    var c = t.getContext('2d');
    c.fillStyle = 'rgba(255,255,255,0.92)'; c.fillRect(0, 0, 320, 64); c.strokeStyle = '#c97a00'; c.lineWidth = 3; c.strokeRect(1, 1, 318, 62);
    c.fillStyle = '#1f2933'; c.font = 'bold 28px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(metin, 160, 34);
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(t), depthTest: false, transparent: true }));
    s.scale.set(olcek * 5, olcek, 1); s.position.copy(konum); s.renderOrder = 10;
    return s;
  }
  // Seçili parçaya ölçü etiketleri ekler (çap/yarıçap/genişlik/uzunluk/yükseklik).
  function etiketleriEkle(p, nesne) {
    if (!$('etiketGoster').checked) return;
    var k = A.toplamKutu(tasarim.parcalar), boy = k ? Math.max(k.x2 - k.x1, k.y2 - k.y1) : 200, o = Math.max(14, boy * 0.045), ust = p.yuks / 2 + o;
    var V = function (x, y, z) { return new THREE.Vector3(x, y, z); };
    if (p.tur === 'bilye') nesne.add(etiketUret('Ø ' + sayiYaz(p.cap) + '  r ' + sayiYaz(p.cap / 2) + ' mm', V(0, ust, 0), o));
    else if (p.tur === 'tekerlek') {
      nesne.add(etiketUret('Ø ' + sayiYaz(p.cap) + '  r ' + sayiYaz(p.cap / 2) + ' mm', V(0, ust, 0), o));
      nesne.add(etiketUret('genişlik ' + sayiYaz(p.gen), V(p.gen / 2 + o * 1.5, 0, 0), o));
    } else if (A.yuvarlakMi(p)) {
      nesne.add(etiketUret('Ø ' + sayiYaz(p.cap) + '  r ' + sayiYaz(p.cap / 2) + ' mm', V(0, ust, 0), o));
      nesne.add(etiketUret('kalınlık ' + sayiYaz(p.yuks), V(p.cap / 2 + o * 2, 0, 0), o));
    } else {
      nesne.add(etiketUret('genişlik ' + sayiYaz(p.gen), V(0, ust, p.uzun / 2 + o), o));
      nesne.add(etiketUret('uzunluk ' + sayiYaz(p.uzun), V(p.gen / 2 + o * 2, ust, 0), o));
      nesne.add(etiketUret('yükseklik ' + sayiYaz(p.yuks), V(-p.gen / 2 - o * 2, 0, 0), o));
    }
  }
  // Sahnedeki parçaları yeniden kurar.
  function sahneCiz() {
    if (!webglVar) return;
    while (grup.children.length) {
      var c = grup.children.pop();
      c.traverse(function (n) {
        if (n.geometry) n.geometry.dispose();
        if (n.material) { if (n.material.map) n.material.map.dispose(); n.material.dispose(); }
      });
    }
    tasarim.parcalar.forEach(function (p) {
      var n = parcaNesnesi(p);
      if (p.id === seciliId) etiketleriEkle(p, n);
      grup.add(n);
    });
  }

  // ---------- Dosya işlemleri ----------

  // Tasarımı JSON dosyası olarak indirir.
  function jsonIndir() {
    var blob = new Blob([A.tasarimJson(tasarim)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'robot-tasarim.json' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    durumYaz('JSON indirildi.');
  }
  // Seçilen JSON dosyasını okuyup temizleyerek yükler.
  function jsonYukle(dosya) {
    if (!dosya) return;
    var okuyucu = new FileReader();
    okuyucu.onload = function () {
      var t = A.tasarimTemizle(String(okuyucu.result));
      if (!t.parcalar.length) { durumYaz('Bu dosyada geçerli parça bulunamadı; tasarım değişmedi.'); return; }
      geriyeKaydet(); tasarim = t; seciliId = null; yenile(true);
      durumYaz(t.parcalar.length + ' parça yüklendi.');
    };
    okuyucu.onerror = function () { durumYaz('Dosya okunamadı.'); };
    okuyucu.readAsText(dosya);
  }
  // Tasarımı kaydeder ve simülasyon değerlerini gösterir.
  function simeGonder() {
    kaydet();
    $('simCikti').textContent = JSON.stringify(A.simDegerleri(tasarim), null, 2);
    durumYaz('Tasarım “' + A.ANAHTAR + '” anahtarıyla kaydedildi.');
  }

  // ---------- Asistan ----------

  // Sohbete balon ekler.
  function balon(tur, satirlar) {
    var b = el('div', { class: 'balon ' + tur }, satirlar.map(function (s) { return el('p', null, s); }));
    $('sohbet').appendChild(b); $('sohbet').scrollTop = $('sohbet').scrollHeight;
  }
  // Asistana soru gönderir; tasarım dönerse sahneye yükler.
  function asistanGonder(metin) {
    metin = metin.trim(); if (!metin) return;
    balon('ben', [metin]);
    Asistan.asistanSor(metin).then(function (r) {
      balon('asistan', r.aciklama);
      if (r.tasarim) { geriyeKaydet(); tasarim = A.tasarimTemizle(r.tasarim); seciliId = null; yenile(true); }
    }).catch(function () { balon('asistan', ['Bir hata oldu, tekrar dene.']); });
  }
  // Asistan formunu ve örnek cümle düğmelerini bağlar.
  function asistanKur() {
    balon('asistan', ['Merhaba! Robotunu bana anlat, ben tasarlayayım. Örneğin aşağıdaki cümlelerden birini dene.']);
    $('asistanForm').addEventListener('submit', function (e) {
      e.preventDefault(); var g = $('asistanGirdi'); asistanGonder(g.value); g.value = '';
    });
    Asistan.ORNEKLER.forEach(function (o) {
      var b = el('button', { type: 'button' }, o);
      b.addEventListener('click', function () { asistanGonder(o); });
      $('asistanOrnek').appendChild(b);
    });
  }

  // ---------- Her şeyi yenile ----------

  // Ekranı günceller. kameraSifirla: kamera da yeniden ayarlansın. yalnizDeger: form yeniden kurulmasın.
  function yenile(kameraSifirla, yalnizDeger) {
    listeCiz();
    if (yalnizDeger) alanlariTazele(); else ozellikCiz();
    sahneCiz(); ozetCiz(); kaydet();
    if (kameraSifirla) kameraKur('serbest');
  }

  // Sayfayı başlatır.
  function basla() {
    ekleDugmeleriKur(); asistanKur(); sahneKur();
    Array.prototype.forEach.call(document.querySelectorAll('.gorunum'), function (b) {
      b.addEventListener('click', function () { kameraKur(b.getAttribute('data-kamera')); });
    });
    $('etiketGoster').addEventListener('change', function () { sahneCiz(); });
    $('geriAl').addEventListener('click', geriAl);
    $('ornekYukle').addEventListener('click', function () { geriyeKaydet(); tasarim = A.ornekRobot(); seciliId = null; yenile(true); durumYaz('Örnek robot yüklendi.'); });
    $('temizle').addEventListener('click', function () { if (!tasarim.parcalar.length) return; geriyeKaydet(); tasarim = A.yeniTasarim(); seciliId = null; yenile(true); });
    $('jsonIndir').addEventListener('click', jsonIndir);
    $('jsonYukleDugme').addEventListener('click', function () { $('jsonDosya').click(); });
    $('jsonDosya').addEventListener('change', function (e) { jsonYukle(e.target.files[0]); e.target.value = ''; });
    $('simGonder').addEventListener('click', simeGonder);
    document.addEventListener('keydown', function (e) {
      var h = e.target && e.target.tagName;
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && (e.key === 'z' || e.key === 'Z') && e.target.id !== 'asistanGirdi' && h !== 'TEXTAREA') { e.preventDefault(); geriAl(); }
    });
    yenile(true);
  }
  basla();
})();
