/*
 * cizim.js — Evi kuş bakışı canvas'a çizer. Oyun mantığı yok, sadece görüntü.
 */
(function (kok) {
  'use strict';
  var Dunya = kok.Dunya;
  var CS = 40;                               // bir hücrenin piksel boyu
  var ZEMIN = { salon: '#f3e6d0', mutfak: '#eef3df', yatak: '#ece3f2', banyo: '#dfeef5' };
  var ZEMIN_YEDEK = ['#f1ead8', '#e6eef3', '#f0e4ea', '#e8f0e0', '#efe9f5'];   // plandaki özel odalar için
  function zeminRengi(id, sira) { return ZEMIN[id] || ZEMIN_YEDEK[sira % ZEMIN_YEDEK.length]; }

  // Eşyanın görünüş işareti (kameranın yakından okuduğu desen)
  function desenCiz(c, desen, x, y, w, h) {
    if (!desen || desen === 'yok' || desen === 'ekran') return;
    c.save(); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.fillStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.5;
    var cx = x + w / 2, cy = y + h / 2, r = Math.min(w, h) * 0.28;
    if (desen === 'daire') { c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke(); }
    else if (desen === 'oval') { c.beginPath(); c.ellipse(cx, cy, w * 0.3, h * 0.25, 0, 0, 7); c.stroke(); }
    else if (desen === 'kare') { c.strokeRect(cx - r, cy - r, r * 2, r * 2); }
    else if (desen === 'serit') { c.beginPath(); c.moveTo(x + w / 2, y + 3); c.lineTo(x + w / 2, y + h - 3); c.stroke(); }
    else if (desen === 'raf') { for (var i = 1; i < 4; i++) { c.beginPath(); c.moveTo(x + 3, y + h * i / 4); c.lineTo(x + w - 3, y + h * i / 4); c.stroke(); } }
    else if (desen === 'cekmece') { c.strokeRect(x + 4, y + 4, w - 8, h * 0.4); c.strokeRect(x + 4, y + h * 0.55, w - 8, h * 0.35); }
    else if (desen === 'kapak') { c.beginPath(); c.moveTo(cx, y + 3); c.lineTo(cx, y + h - 3); c.stroke(); c.fillRect(cx - 4, cy - 2, 3, 4); c.fillRect(cx + 1, cy - 2, 3, 4); }
    else if (desen === 'yastik') { c.strokeRect(x + 5, y + 5, Math.min(w, h) * 0.45, Math.min(w, h) * 0.3); }
    else if (desen === 'dalga') { c.beginPath(); c.moveTo(x + 6, cy); for (var k = 0; k < 4; k++) c.quadraticCurveTo(x + 6 + (k + 0.5) * (w - 12) / 4, cy + (k % 2 ? 5 : -5), x + 6 + (k + 1) * (w - 12) / 4, cy); c.stroke(); }
    else if (desen === 'cizgi') { c.beginPath(); c.moveTo(x + 4, cy); c.lineTo(x + w - 4, cy); c.stroke(); }
    else if (desen === 'yaprak') { c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fillStyle = 'rgba(20,80,30,0.45)'; c.fill(); }
    c.restore();
  }

  function yuvarlakDikdortgen(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.quadraticCurveTo(x + w, y, x + w, y + r);
    c.lineTo(x + w, y + h - r); c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    c.lineTo(x + r, y + h); c.quadraticCurveTo(x, y + h, x, y + h - r);
    c.lineTo(x, y + r); c.quadraticCurveTo(x, y, x + r, y);
    c.closePath();
  }

  function cizSahne(c, d, secenek) {
    var W = d.genislik * CS, H = d.yukseklik * CS;
    c.clearRect(0, 0, W, H);
    c.fillStyle = '#4a4f5c'; c.fillRect(0, 0, W, H);                 // duvarlar

    // Zeminler
    Object.keys(d.odalar).forEach(function (id, sira) {
      var o = d.odalar[id];
      if (o.takma) return;                                   // plan: eksik oda için eklenen kopya çizilmez
      c.fillStyle = zeminRengi(id, sira);
      if (o.hucreler) {                                      // plan: L biçimli odalar hücre hücre çizilir
        c.strokeStyle = 'rgba(0,0,0,0.05)'; c.lineWidth = 1;
        o.hucreler.forEach(function (h) { c.fillRect(h[0] * CS, h[1] * CS, CS, CS); c.strokeRect(h[0] * CS, h[1] * CS, CS, CS); });
        return;
      }
      c.fillRect(o.x0 * CS, o.y0 * CS, (o.x1 - o.x0 + 1) * CS, (o.y1 - o.y0 + 1) * CS);
      c.strokeStyle = 'rgba(0,0,0,0.05)'; c.lineWidth = 1;
      for (var x = o.x0; x <= o.x1 + 1; x++) { c.beginPath(); c.moveTo(x * CS, o.y0 * CS); c.lineTo(x * CS, (o.y1 + 1) * CS); c.stroke(); }
      for (var y = o.y0; y <= o.y1 + 1; y++) { c.beginPath(); c.moveTo(o.x0 * CS, y * CS); c.lineTo((o.x1 + 1) * CS, y * CS); c.stroke(); }
    });

    // Kapılar: kolsuz prototipte hep açık geçit (zemin renginde boşluk + ince eşik çizgisi)
    d.kapilar.forEach(function (k) {
      var px = k.x * CS, py = k.y * CS;
      c.fillStyle = '#d8c7a3'; c.fillRect(px, py, CS, CS);
      c.strokeStyle = 'rgba(139,90,43,0.55)'; c.lineWidth = 2; c.beginPath();
      if (k.duvar === 'dikey') { c.moveTo(px + CS / 2, py + 3); c.lineTo(px + CS / 2, py + CS - 3); }
      else { c.moveTo(px + 3, py + CS / 2); c.lineTo(px + CS - 3, py + CS / 2); }
      c.stroke();
    });

    // Mobilyalar
    d.mobilyalar.forEach(function (m) {
      var x = m.x * CS + 2, y = m.y * CS + 2, w = m.w * CS - 4, h = m.h * CS - 4;
      c.fillStyle = m.renk; yuvarlakDikdortgen(c, x, y, w, h, 6); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1; c.stroke();
      if ((m.tur || m.id) === 'tv') {                                // ekran
        c.fillStyle = d.aygitlar.tv.acik ? '#8fd3ff' : '#11131a';
        c.fillRect(x + 6, y + 5, w - 12, h - 12);
      }
      desenCiz(c, m.desen, x, y, w, h);                              // renk + desen: robot bunlarla tanır
      // Etiket altta durur; üstteki eşya rozetleriyle çakışmasın
      c.fillStyle = (m.tur || m.id) === 'tv' ? (d.aygitlar.tv.acik ? '#0b3a5a' : '#9aa3b2') : 'rgba(0,0,0,0.55)';
      c.font = '9px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
      c.fillText(m.ad, x + w / 2, y + h - 3);
    });

    // Işık anahtarları
    Object.keys(d.odalar).forEach(function (id) {
      var o = d.odalar[id], a = o.anahtar; if (o.takma) return;
      var x = a.x * CS, y = a.y * CS, kx, ky, kw, kh;
      if (a.yon === 'd') { kx = x + CS - 5; ky = y + CS / 2 - 7; kw = 8; kh = 14; }
      else if (a.yon === 'b') { kx = x - 3; ky = y + CS / 2 - 7; kw = 8; kh = 14; }
      else { kx = x + CS / 2 - 7; ky = y - 3; kw = 14; kh = 8; }
      c.fillStyle = o.isik ? '#ffd23f' : '#9a9a9a'; c.fillRect(kx, ky, kw, kh);
      c.strokeStyle = '#333'; c.lineWidth = 1; c.strokeRect(kx, ky, kw, kh);
    });

    // Kullanıcı
    var u = d.kullanici;
    c.fillStyle = '#3a86ff'; c.beginPath(); c.arc(u.x * CS, u.y * CS, 12, 0, 6.283); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 10px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('Sen', u.x * CS, u.y * CS + 1);

    // Robot
    var r = d.robot, rx = r.x * CS, ry = r.y * CS;
    c.save(); c.translate(rx, ry); c.rotate(r.yon);
    c.fillStyle = '#ff9f1c'; c.beginPath(); c.arc(0, 0, 14, 0, 6.283); c.fill();
    c.strokeStyle = '#7a4a00'; c.lineWidth = 2; c.stroke();
    c.fillStyle = '#7a4a00'; c.beginPath(); c.moveTo(18, 0); c.lineTo(9, -6); c.lineTo(9, 6); c.closePath(); c.fill();
    c.restore();
    c.fillStyle = '#4a2c00'; c.font = 'bold 11px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('R', rx, ry + 1);

    // Otonom: bilinmeyen yerleri karart, A* yolunu ve odometri tahminini çiz
    if (secenek && secenek.bilgi) {
      c.fillStyle = 'rgba(20,24,35,0.55)';
      secenek.bilgi.forEach(function (satir, yy) { satir.forEach(function (v, xx) { if (v === 0) c.fillRect(xx * CS, yy * CS, CS, CS); }); });
    }
    if (secenek && secenek.yol && secenek.yol.length) {
      c.strokeStyle = '#7c3aed'; c.lineWidth = 3; c.setLineDash([6, 4]); c.beginPath(); c.moveTo(rx, ry);
      secenek.yol.forEach(function (p) { c.lineTo((p.x + 0.5) * CS, (p.y + 0.5) * CS); });
      c.stroke(); c.setLineDash([]);
    }
    if (secenek && secenek.odo && secenek.gorus) {
      c.strokeStyle = '#2563eb'; c.lineWidth = 2; c.setLineDash([3, 3]);
      c.beginPath(); c.arc(secenek.odo.x * CS, secenek.odo.y * CS, 14, 0, 6.283); c.stroke(); c.setLineDash([]);
    }
    // HC-SR04 ışınları (koni + orta çizgi); hata varsa kırmızı
    if (secenek && secenek.isinlar) secenek.isinlar.forEach(function (s) {
      var renk = s.hata ? '255,59,48' : '0,160,90', ux = s.x * CS, uy = s.y * CS, L = s.uzunluk * CS;
      c.fillStyle = 'rgba(' + renk + ',0.18)'; c.strokeStyle = 'rgba(' + renk + ',0.8)'; c.lineWidth = 1;
      c.beginPath(); c.moveTo(ux, uy);
      c.lineTo(ux + Math.cos(s.aci - s.koni / 2) * L, uy + Math.sin(s.aci - s.koni / 2) * L);
      c.lineTo(ux + Math.cos(s.aci + s.koni / 2) * L, uy + Math.sin(s.aci + s.koni / 2) * L);
      c.closePath(); c.fill();
      c.beginPath(); c.moveTo(ux, uy); c.lineTo(ux + Math.cos(s.aci) * L, uy + Math.sin(s.aci) * L); c.stroke();
    });

    // Işığı kapalı odaları karart
    Object.keys(d.odalar).forEach(function (id) {
      var o = d.odalar[id];
      if (!o.isik && !o.takma) {
        c.fillStyle = 'rgba(15,25,70,0.38)';
        if (o.hucreler) o.hucreler.forEach(function (h) { c.fillRect(h[0] * CS, h[1] * CS, CS, CS); });
        else c.fillRect(o.x0 * CS, o.y0 * CS, (o.x1 - o.x0 + 1) * CS, (o.y1 - o.y0 + 1) * CS);
      }
    });

    // Oda adları
    c.font = 'bold 11px system-ui, sans-serif'; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
    Object.keys(d.odalar).forEach(function (id) {
      var o = d.odalar[id];
      if (o.takma) return;
      c.fillStyle = 'rgba(0,0,0,0.38)';
      c.fillText(o.ad + (o.isik ? '' : ' (ışık kapalı)'), o.x0 * CS + 6, o.y0 * CS + 13);
    });

    if (secenek && secenek.acilDurdu) {
      c.fillStyle = 'rgba(200,0,0,0.14)'; c.fillRect(0, 0, W, H);
      c.strokeStyle = '#c40000'; c.lineWidth = 6; c.strokeRect(3, 3, W - 6, H - 6);
    }
  }

  // Canvas'ı kurar; her karede yeniden çizer. Dönüş: tıklanan hücreyi bildirmek için cb.
  function baslat(canvas, dunyaFn, secenekFn, hucreTiklandi) {
    var d0 = dunyaFn();
    var W = d0.genislik * CS, H = d0.yukseklik * CS;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = W * dpr; canvas.height = H * dpr;
    var c = canvas.getContext('2d');
    function kare() {
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (canvas.offsetParent !== null) cizSahne(c, dunyaFn(), secenekFn());
      window.requestAnimationFrame(kare);
    }
    kare();
    canvas.addEventListener('click', function (ev) {
      var kutu = canvas.getBoundingClientRect();
      var x = Math.floor((ev.clientX - kutu.left) / kutu.width * d0.genislik);
      var y = Math.floor((ev.clientY - kutu.top) / kutu.height * d0.yukseklik);
      hucreTiklandi(x, y);
    });
  }

  kok.Cizim = { baslat: baslat, CS: CS };
})(window);
