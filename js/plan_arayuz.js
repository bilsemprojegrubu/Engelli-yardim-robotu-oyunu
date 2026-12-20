/*
 * plan_arayuz.js — plan.html için ev planı editörü (çizim + araçlar).
 * Veri ve çeviri işi js/plan.js'te; burada sadece ekran ve fare/dokunma var.
 * Ölçü: 1 hücre = 50 cm. Alan değerleri metre olarak girilir, hücreye çevrilir.
 */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var HM = Plan.HUCRE_M;                 // 0.5 m
  var CP = 32;                           // bir hücrenin ekrandaki piksel boyu
  var KENAR = 30;                        // cetvel payı (piksel)
  var ODA_RENKLERI = ['#f3e6d0', '#eef3df', '#ece3f2', '#dfeef5', '#f5e1e1', '#e2f0e8', '#f1ecd0'];

  // ---------- Durum ----------
  var st = null;                         // {ad, W, H, duvar[][], kapi{}, esyalar[], hedefler[], robot}
  var arac = 'duvar';
  var secili = -1;                       // seçili eşyanın sırası
  var geri = [];                         // geri al yığını (JSON metinleri)
  var surukle = null;                    // sürüklenen işlem
  var imlec = null;                      // fare hücresi
  var dogrulama = null;                  // son Plan.donustur sonucu

  var ctx = $('tuval').getContext('2d');

  function bosGrid(W, H) { var g = []; for (var y = 0; y < H; y++) g.push(new Array(W).fill(false)); return g; }

  // plan JSON'u → editör durumu
  function durumdan(ham) {
    var p = Plan.temizle(ham), kapi = {};
    p.kapilar.forEach(function (k) { kapi[k.x + ',' + k.y] = true; });
    return {
      ad: p.ad, W: p.genislik, H: p.yukseklik, duvar: Plan.duvarHaritasi(p), kapi: kapi,
      esyalar: p.esyalar.map(function (e) { return Object.assign({}, e); }),
      hedefler: p.hedefler.map(function (h) { return Object.assign({}, h); }),
      robot: p.robot ? { x: p.robot.x, y: p.robot.y } : null
    };
  }
  // editör durumu → plan JSON
  function planUret() {
    return {
      surum: 1, ad: st.ad, genislik: st.W, yukseklik: st.H,
      duvarlar: Plan.segmentle(st.duvar),
      kapilar: Object.keys(st.kapi).map(function (k) { var a = k.split(','); return { x: +a[0], y: +a[1] }; }),
      esyalar: st.esyalar.map(function (e) { return Object.assign({}, e); }),
      hedefler: st.hedefler.map(function (h) { return Object.assign({}, h); }),
      robot: st.robot ? { x: st.robot.x, y: st.robot.y } : null
    };
  }

  // ---------- Geri al / kaydet ----------
  function anlik() { geri.push(JSON.stringify(planUret())); if (geri.length > 60) geri.shift(); }
  function geriAl() {
    if (!geri.length) return;
    st = durumdan(JSON.parse(geri.pop()));
    secili = -1; yenile(true);
  }
  function kaydet() {
    var ok = Plan.kaydet(planUret());
    $('kayitDurum').textContent = ok
      ? 'Plan bu tarayıcıya kaydedildi.'
      : 'Tarayıcı kaydı kapalı. Planı kaybetmemek için "Planı indir" ile dosya olarak sakla.';
  }

  // ---------- Çizim ----------
  function boyutla() {
    $('tuval').width = KENAR + st.W * CP + 2; $('tuval').height = KENAR + st.H * CP + 2;
  }
  function px(x) { return KENAR + x * CP; }
  function metre(h) { return (h * HM).toString().replace('.', ','); }

  function ciz() {
    var W = st.W, H = st.H, x, y, c = ctx;
    c.clearRect(0, 0, $('tuval').width, $('tuval').height);
    c.fillStyle = '#fff'; c.fillRect(0, 0, $('tuval').width, $('tuval').height);
    // oda renkleri (doğrulama sonucundan)
    if (dogrulama && dogrulama.d && dogrulama.d.odaHaritasi) {
      var oda = dogrulama.d.odaHaritasi, idler = Object.keys(dogrulama.d.odalar);
      for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
        var id = oda[y][x]; if (!id) continue;
        var i = idler.indexOf(id); c.fillStyle = ODA_RENKLERI[(i < 0 ? 0 : i) % ODA_RENKLERI.length];
        c.fillRect(px(x), px(y), CP, CP);
      }
    }
    // ızgara
    c.strokeStyle = '#e3e7ec'; c.lineWidth = 1;
    for (x = 0; x <= W; x++) { c.beginPath(); c.moveTo(px(x) + .5, px(0)); c.lineTo(px(x) + .5, px(H)); c.stroke(); }
    for (y = 0; y <= H; y++) { c.beginPath(); c.moveTo(px(0), px(y) + .5); c.lineTo(px(W), px(y) + .5); c.stroke(); }
    // cetvel: her 1 m'de bir sayı
    c.fillStyle = '#5b6773'; c.font = '11px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (x = 0; x <= W; x += 2) c.fillText(String(x * HM), px(x), 12);
    c.textAlign = 'right';
    for (y = 0; y <= H; y += 2) c.fillText(String(y * HM), KENAR - 4, px(y));
    // duvarlar ve kapılar
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!st.duvar[y][x]) continue;
      c.fillStyle = st.kapi[x + ',' + y] ? '#c8a165' : '#3a3f4a';
      c.fillRect(px(x), px(y), CP, CP);
      if (st.kapi[x + ',' + y]) {                      // kapı: duvar içinde açık renkli boşluk
        c.strokeStyle = '#7a5a2b'; c.lineWidth = 2; c.strokeRect(px(x) + 3, px(y) + 3, CP - 6, CP - 6);
      }
    }
    // eşyalar
    st.esyalar.forEach(function (e, i) {
      var b = Plan.boyut(e), t = Plan.TURLER[e.tur] || Plan.TURLER.engel;
      c.fillStyle = e.renk || t.renk; c.fillRect(px(e.x) + 1, px(e.y) + 1, b.w * CP - 2, b.h * CP - 2);
      c.strokeStyle = i === secili ? '#e11d48' : '#555'; c.lineWidth = i === secili ? 3 : 1.5;
      c.strokeRect(px(e.x) + 1, px(e.y) + 1, b.w * CP - 2, b.h * CP - 2);
      // "ön" tarafı kalın çizgiyle (0° = alt kenar)
      c.strokeStyle = '#222'; c.lineWidth = 4; c.beginPath();
      var x0 = px(e.x) + 3, x1 = px(e.x + b.w) - 3, y0 = px(e.y) + 3, y1 = px(e.y + b.h) - 3;
      if (e.donus === 0) { c.moveTo(x0, y1); c.lineTo(x1, y1); }
      else if (e.donus === 180) { c.moveTo(x0, y0); c.lineTo(x1, y0); }
      else if (e.donus === 90) { c.moveTo(x0, y0); c.lineTo(x0, y1); }
      else { c.moveTo(x1, y0); c.lineTo(x1, y1); }
      c.stroke();
      c.fillStyle = (e.tur === 'tv') ? '#fff' : '#1f2933'; c.font = '11px system-ui'; c.textAlign = 'center';
      c.fillText(e.ad.length > 12 ? e.ad.slice(0, 11) + '…' : e.ad, px(e.x) + b.w * CP / 2, px(e.y) + b.h * CP / 2);
    });
    // hedef noktalar
    st.hedefler.forEach(function (h) {
      var cx = px(h.x) + CP / 2, cy = px(h.y) + CP / 2;
      c.fillStyle = '#2563eb'; c.beginPath(); c.arc(cx, cy, CP * 0.32, 0, 6.283); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 11px system-ui'; c.textAlign = 'center'; c.fillText('H', cx, cy);
      c.fillStyle = '#1e3a8a'; c.font = 'bold 11px system-ui'; c.fillText(h.ad, cx, cy - CP * 0.55);
    });
    // robot başlangıcı
    if (st.robot) {
      var rx = px(st.robot.x) + CP / 2, ry = px(st.robot.y) + CP / 2;
      c.fillStyle = '#1a7f37'; c.beginPath(); c.arc(rx, ry, CP * 0.38, 0, 6.283); c.fill();
      c.fillStyle = '#fff'; c.font = 'bold 11px system-ui'; c.textAlign = 'center'; c.fillText('R', rx, ry);
    }
    // duvar çizerken önizleme + uzunluk
    if (surukle && surukle.tur === 'duvar') {
      var a = surukle.a, b2 = surukle.b;
      c.strokeStyle = 'rgba(245,158,11,.9)'; c.lineWidth = CP * 0.8; c.lineCap = 'square';
      c.beginPath(); c.moveTo(px(a.x) + CP / 2, px(a.y) + CP / 2); c.lineTo(px(b2.x) + CP / 2, px(b2.y) + CP / 2); c.stroke();
      var uz = Math.max(Math.abs(b2.x - a.x), Math.abs(b2.y - a.y)) + 1;
      c.fillStyle = '#92400e'; c.font = 'bold 12px system-ui'; c.textAlign = 'left';
      c.fillText(metre(uz) + ' m', px(b2.x) + CP + 4, px(b2.y) + CP / 2);
    }
    // imleç hücresi
    if (imlec && imlec.x >= 0 && imlec.y >= 0 && imlec.x < W && imlec.y < H) {
      c.strokeStyle = 'rgba(37,99,235,.8)'; c.lineWidth = 2; c.strokeRect(px(imlec.x) + 1, px(imlec.y) + 1, CP - 2, CP - 2);
    }
  }

  // ---------- Kontrol paneli ----------
  function dogrula() {
    try { dogrulama = { d: Plan.donustur(planUret(), false) }; }
    catch (e) { dogrulama = { hata: e.message }; }
    var k = $('kontrol'), html = '';
    if (dogrulama.hata) {
      html = '<p class="sorun">Plan henüz kullanılamıyor:</p><ul><li>' + kacis(dogrulama.hata) + '</li></ul>';
    } else {
      var d = dogrulama.d, satirlar = [];
      Object.keys(d.odalar).forEach(function (id) {
        var o = d.odalar[id]; if (o.takma) return;
        var alan = (o.hucreler ? o.hucreler.length : (o.x1 - o.x0 + 1) * (o.y1 - o.y0 + 1)) * HM * HM;
        satirlar.push('<li>' + kacis(o.ad) + ': ' + alan.toFixed(1).replace('.', ',') + ' m²</li>');
      });
      html = '<p class="tamam">Plan kullanılabilir.</p><ul>' + satirlar.join('') + '</ul>';
      if (d.planUyarilari && d.planUyarilari.length)
        html += '<ul class="uyari">' + d.planUyarilari.map(function (u) { return '<li>' + kacis(u) + '</li>'; }).join('') + '</ul>';
    }
    k.innerHTML = html;
  }
  function kacis(s) { return String(s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }

  // ---------- Yan panel ----------
  function formuDoldur() {
    var f = $('esyaForm');
    if (secili < 0 || !st.esyalar[secili]) { f.hidden = true; return; }
    var e = st.esyalar[secili]; f.hidden = false;
    $('eAd').value = e.ad; $('eX').value = e.x * HM; $('eY').value = e.y * HM;
    $('eW').value = e.w * HM; $('eH').value = e.h * HM; $('eDonus').value = String(e.donus);
    var t = Plan.TURLER[e.tur] || Plan.TURLER.engel;
    $('eRenk').value = e.renk || t.renk; $('eYuk').value = e.yuk || t.yuk;
    // Değerler satırı: robotun gözüyle tanıdığı özellikler
    var d = Katalog.degerler({ tur: e.tur, ad: e.ad, w: e.w * (e.donus % 180 ? e.h / e.w : 1), h: e.h, yuk: e.yuk, renk: e.renk });
    var b = Plan.boyut(e); d.genislikCm = b.w * 50; d.derinlikCm = b.h * 50; d.alanM2 = Math.round(d.genislikCm * d.derinlikCm / 100) / 100;
    $('eDeger').textContent = d.genislikCm + '×' + d.derinlikCm + ' cm, yükseklik ' + d.yukseklikCm + ' cm, alan ' + d.alanM2 + ' m², ~' + d.agirlikKg + ' kg, desen: ' + d.desen;
  }
  function hedefListesi() {
    var ul = $('hedefListe'); ul.innerHTML = '';
    st.hedefler.forEach(function (h, i) {
      var li = document.createElement('li');
      li.textContent = h.ad + ' (' + metre(h.x) + '; ' + metre(h.y) + ' m)';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ikincil'; b.textContent = 'sil';
      b.setAttribute('aria-label', h.ad + ' hedefini sil');
      b.addEventListener('click', function () { anlik(); st.hedefler.splice(i, 1); yenile(true); });
      li.appendChild(b); ul.appendChild(li);
    });
    if (!st.hedefler.length) ul.innerHTML = '<li>Henüz hedef yok.</li>';
  }
  function yenile(kayit) {
    boyutla(); dogrula(); hedefListesi(); formuDoldur(); ciz();
    $('evAd').value = st.ad; $('evGen').value = st.W * HM; $('evYuk').value = st.H * HM;
    if (kayit !== false) kaydet();
  }

  // ---------- Araçlar ----------
  var IPUCU = {
    duvar: 'Duvar: tıkla ya da sürükle. Çizgi yatay ya da dikey olur, uzunluk metre olarak görünür.',
    kapi: 'Kapı: bir duvar karesine tıkla (kapı olur); tekrar tıklarsan duvara döner.',
    esya: 'Eşya: boş yere tıkla, sağdaki listeden seçtiğin tür yerleşir. Eşyaya tıklayıp sürükleyerek taşırsın; ölçüsünü sağdan değiştirirsin.',
    hedef: 'Hedef nokta: sağdaki adı yaz, odanın içine tıkla. Her odaya bir hedef koy.',
    robot: 'Robot başlangıcı: robotun duracağı boş bir kareye tıkla.',
    sil: 'Sil: duvar, kapı, eşya ya da hedefin üstüne tıkla ya da sürükle.'
  };
  function aracSec(a) {
    arac = a;
    Array.prototype.forEach.call(document.querySelectorAll('.arac'), function (b) {
      var s = b.getAttribute('data-arac') === a; b.classList.toggle('secili', s); b.setAttribute('aria-pressed', s);
    });
    $('aracIpucu').textContent = IPUCU[a];
  }
  function icerde(h) { return h.x >= 0 && h.y >= 0 && h.x < st.W && h.y < st.H; }
  function esyaIndeks(h) {
    for (var i = st.esyalar.length - 1; i >= 0; i--) {
      var e = st.esyalar[i], b = Plan.boyut(e);
      if (h.x >= e.x && h.x < e.x + b.w && h.y >= e.y && h.y < e.y + b.h) return i;
    }
    return -1;
  }
  function sinirla(e) {          // eşyayı ev sınırları içinde tut
    var b = Plan.boyut(e);
    e.x = Math.max(0, Math.min(st.W - b.w, e.x)); e.y = Math.max(0, Math.min(st.H - b.h, e.y));
  }
  function siliHucre(h) {
    st.duvar[h.y][h.x] = false; delete st.kapi[h.x + ',' + h.y];
    var i = esyaIndeks(h); if (i >= 0) { st.esyalar.splice(i, 1); secili = -1; }
    st.hedefler = st.hedefler.filter(function (t) { return !(t.x === h.x && t.y === h.y); });
    if (st.robot && st.robot.x === h.x && st.robot.y === h.y) st.robot = null;
  }
  function hucre(ev) {
    var r = $('tuval').getBoundingClientRect();
    var sx = $('tuval').width / r.width, sy = $('tuval').height / r.height;
    return { x: Math.floor(((ev.clientX - r.left) * sx - KENAR) / CP), y: Math.floor(((ev.clientY - r.top) * sy - KENAR) / CP) };
  }

  $('tuval').addEventListener('pointerdown', function (ev) {
    var h = hucre(ev); if (!icerde(h)) return;
    ev.preventDefault(); try { $('tuval').setPointerCapture(ev.pointerId); } catch (e) { /* eski tarayıcı */ }
    if (arac === 'duvar') {
      anlik(); surukle = { tur: 'duvar', a: h, b: h };
    } else if (arac === 'sil') {
      anlik(); siliHucre(h); surukle = { tur: 'sil' }; yenile(true);
    } else if (arac === 'kapi') {
      if (!st.duvar[h.y][h.x]) { $('aracIpucu').textContent = 'Kapı sadece duvar karesine konur. Önce duvar çiz.'; return; }
      anlik(); var k = h.x + ',' + h.y; if (st.kapi[k]) delete st.kapi[k]; else st.kapi[k] = true; yenile(true);
    } else if (arac === 'esya') {
      var i = esyaIndeks(h);
      if (i >= 0) {
        anlik(); secili = i; surukle = { tur: 'esya', dx: h.x - st.esyalar[i].x, dy: h.y - st.esyalar[i].y }; formuDoldur(); ciz();
      } else {
        anlik(); var t = $('esyaTur').value, v = Plan.TURLER[t];
        var yeni = { tur: t, ad: v.ad, x: h.x, y: h.y, w: v.w, h: v.h, donus: 0, renk: v.renk, yuk: v.yuk };
        sinirla(yeni); st.esyalar.push(yeni); secili = st.esyalar.length - 1; yenile(true);
      }
    } else if (arac === 'hedef') {
      var ad = $('hedefAd').value.trim(); if (!ad) { $('aracIpucu').textContent = 'Önce hedefin adını yaz.'; return; }
      if (st.duvar[h.y][h.x]) { $('aracIpucu').textContent = 'Hedef duvarın üstüne konamaz.'; return; }
      anlik();
      var var1 = st.hedefler.filter(function (t) { return t.ad.toLowerCase() === ad.toLowerCase(); })[0];
      if (var1) { var1.x = h.x; var1.y = h.y; } else st.hedefler.push({ ad: ad, x: h.x, y: h.y });
      yenile(true);
    } else if (arac === 'robot') {
      if (st.duvar[h.y][h.x]) { $('aracIpucu').textContent = 'Robot duvarın üstüne konamaz.'; return; }
      anlik(); st.robot = { x: h.x, y: h.y }; yenile(true);
    }
  });
  $('tuval').addEventListener('pointermove', function (ev) {
    var h = hucre(ev); imlec = h;
    $('imlecBilgi').textContent = icerde(h)
      ? 'Konum: ' + metre(h.x) + ' m, ' + metre(h.y) + ' m' + (st.duvar[h.y][h.x] ? ' (duvar)' : '')
      : '\u00a0';
    if (surukle && icerde(h)) {
      if (surukle.tur === 'duvar') {
        var a = surukle.a, dx = Math.abs(h.x - a.x), dy = Math.abs(h.y - a.y);
        surukle.b = dx >= dy ? { x: h.x, y: a.y } : { x: a.x, y: h.y };      // eksene oturt
      } else if (surukle.tur === 'sil') { siliHucre(h); }
      else if (surukle.tur === 'esya' && st.esyalar[secili]) {
        var e = st.esyalar[secili]; e.x = h.x - surukle.dx; e.y = h.y - surukle.dy; sinirla(e); surukle.degisti = true;
      }
    }
    ciz();
  });
  function birak() {
    if (!surukle) return;
    if (surukle.tur === 'duvar') {
      var a = surukle.a, b = surukle.b;
      for (var y = Math.min(a.y, b.y); y <= Math.max(a.y, b.y); y++)
        for (var x = Math.min(a.x, b.x); x <= Math.max(a.x, b.x); x++) st.duvar[y][x] = true;
    }
    surukle = null; yenile(true);
  }
  $('tuval').addEventListener('pointerup', birak);
  $('tuval').addEventListener('pointercancel', function () { surukle = null; ciz(); });
  $('tuval').addEventListener('pointerleave', function () { imlec = null; ciz(); });

  Array.prototype.forEach.call(document.querySelectorAll('.arac'), function (b) {
    b.addEventListener('click', function () { aracSec(b.getAttribute('data-arac')); });
  });
  $('geriAl').addEventListener('click', geriAl);
  document.addEventListener('keydown', function (ev) {
    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); geriAl(); }
  });

  // ---------- Eşya formu ----------
  Object.keys(Plan.TURLER).forEach(function (t) {
    var o = document.createElement('option'); o.value = t; o.textContent = Plan.TURLER[t].ad; $('esyaTur').appendChild(o);
  });
  function formdanEsya() {
    var e = st.esyalar[secili]; if (!e) return;
    anlik();
    e.ad = $('eAd').value.slice(0, 30) || Plan.TURLER[e.tur].ad;
    e.x = Math.round(+$('eX').value / HM) || 0; e.y = Math.round(+$('eY').value / HM) || 0;
    e.w = Math.max(1, Math.min(12, Math.round(+$('eW').value / HM) || 1));
    e.h = Math.max(1, Math.min(12, Math.round(+$('eH').value / HM) || 1));
    e.donus = +$('eDonus').value;
    if (/^#[0-9a-f]{6}$/i.test($('eRenk').value)) e.renk = $('eRenk').value;
    e.yuk = Math.max(10, Math.min(250, Math.round(+$('eYuk').value) || Plan.TURLER[e.tur].yuk));
    sinirla(e); yenile(true);
  }
  ['eAd', 'eX', 'eY', 'eW', 'eH', 'eDonus', 'eRenk', 'eYuk'].forEach(function (id) { $(id).addEventListener('change', formdanEsya); });
  $('eSil').addEventListener('click', function () {
    if (secili < 0) return; anlik(); st.esyalar.splice(secili, 1); secili = -1; yenile(true);
  });

  // ---------- Hedef, ev boyutu, hazır düğmeler ----------
  Array.prototype.forEach.call(document.querySelectorAll('[data-hizli]'), function (b) {
    b.addEventListener('click', function () { $('hedefAd').value = b.getAttribute('data-hizli'); aracSec('hedef'); });
  });
  $('evAd').addEventListener('change', function () { st.ad = this.value.slice(0, 40) || 'Evim'; kaydet(); });
  $('boyutBtn').addEventListener('click', function () {
    var W = Math.round(+$('evGen').value / HM), H = Math.round(+$('evYuk').value / HM);
    W = Math.max(6, Math.min(40, W || st.W)); H = Math.max(6, Math.min(30, H || st.H));
    anlik();
    var g = bosGrid(W, H), kapi = {};
    for (var y = 0; y < Math.min(H, st.H); y++) for (var x = 0; x < Math.min(W, st.W); x++) {
      g[y][x] = st.duvar[y][x]; if (st.kapi[x + ',' + y]) kapi[x + ',' + y] = true;
    }
    st.duvar = g; st.kapi = kapi; st.W = W; st.H = H;
    st.esyalar = st.esyalar.filter(function (e) { var b = Plan.boyut(e); return e.x + b.w <= W && e.y + b.h <= H; });
    st.hedefler = st.hedefler.filter(function (h) { return h.x < W && h.y < H; });
    if (st.robot && (st.robot.x >= W || st.robot.y >= H)) st.robot = null;
    secili = -1; yenile(true);
  });
  $('disDuvarBtn').addEventListener('click', function () {
    anlik();
    for (var x = 0; x < st.W; x++) { st.duvar[0][x] = true; st.duvar[st.H - 1][x] = true; }
    for (var y = 0; y < st.H; y++) { st.duvar[y][0] = true; st.duvar[y][st.W - 1] = true; }
    yenile(true);
  });
  $('ornekBtn').addEventListener('click', function () { anlik(); st = durumdan(Plan.ornekEv()); secili = -1; yenile(true); });
  $('temizBtn').addEventListener('click', function () {
    if (!window.confirm('Çizdiğin her şey silinsin mi? (Geri al ile döndürebilirsin.)')) return;
    anlik(); st = durumdan({ ad: st.ad, genislik: st.W, yukseklik: st.H }); secili = -1; yenile(true);
  });

  // ---------- Dosya: indir / yükle ----------
  $('indirBtn').addEventListener('click', function () {
    var metin = JSON.stringify(planUret(), null, 1);
    var url = URL.createObjectURL(new Blob([metin], { type: 'application/json' }));
    var a = document.createElement('a'); a.href = url; a.download = 'ev_plani.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    $('dosyaSonuc').textContent = 'Plan dosyası indirildi.';
  });
  $('yukleDosya').addEventListener('change', function () {
    var f = this.files && this.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var ham = JSON.parse(String(r.result));
        if (!ham || typeof ham !== 'object') throw new Error('plan değil');
        anlik(); st = durumdan(ham); secili = -1; yenile(true);
        $('dosyaSonuc').textContent = 'Plan yüklendi: ' + st.ad + ' (' + metre(st.W) + ' × ' + metre(st.H) + ' m). Bozuk kısımlar atlandı.';
      } catch (e) { $('dosyaSonuc').textContent = 'Bu dosya okunamadı: geçerli bir plan JSON dosyası değil.'; }
    };
    r.onerror = function () { $('dosyaSonuc').textContent = 'Dosya okunamadı.'; };
    r.readAsText(f); this.value = '';
  });
  // "Oyunda dene" / "Eğitimde kullan": planı ve seçimi kaydedip geçer
  ['oyunLink', 'egitimLink'].forEach(function (id) {
    $(id).addEventListener('click', function () { kaydet(); Plan.secimiKaydet('plan'); });
  });

  // ---------- Başlangıç ----------
  st = durumdan(Plan.yukle() || Plan.ornekEv());
  aracSec('duvar'); yenile(false);
  kaydet();
})();
