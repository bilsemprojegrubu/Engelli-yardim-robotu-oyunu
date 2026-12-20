/*
 * hafiza.js — Robotun KENDİ haritası. Gerçek dünyayı bilmez; yalnız kamerasından gördüklerini işler.
 * bilgi: 0 bilinmiyor, 1 boş, 2 duvar, 3 eşya. Eşya hücreleri için renk ve desen gözlemi tutulur.
 * Bir eşya taşınırsa, robot o yeri tekrar görünce hücre boş çıkar ve hafızadan silinir ("yeri değişti").
 */
(function (kok) {
  'use strict';
  var Katalog = kok.Katalog || require('./katalog.js');

  function Hafiza(w, h) {
    this.w = w; this.h = h;
    this.bilgi = []; this.gozlem = {};
    for (var y = 0; y < h; y++) { this.bilgi.push([]); for (var x = 0; x < w; x++) this.bilgi[y].push(0); }
    this.degisen = 0;                      // kaç kez "eşya yerinde yok" görüldü
    this.gecici = {};                      // sensörün gördüğü ani engeller: "x,y" → bitiş zamanı
  }

  Hafiza.prototype.isle = function (robot, kare) {
    var self = this;
    kare.forEach(function (r) {
      var dx = Math.cos(r.aci), dy = Math.sin(r.aci), t, son = r.hucre ? r.uz : r.uz;
      for (t = 0.2; t < son - 0.01; t += 0.1) {                      // ışının geçtiği hücreler boş
        var cx = Math.floor(robot.x + dx * t), cy = Math.floor(robot.y + dy * t);
        if (cx < 0 || cy < 0 || cx >= self.w || cy >= self.h) continue;
        if (self.bilgi[cy][cx] === 3) { self.degisen++; delete self.gozlem[cx + ',' + cy]; }   // eşya yerinde değil!
        self.bilgi[cy][cx] = 1;
      }
      if (!r.hucre) return;
      var hx = r.hucre.x, hy = r.hucre.y;
      if (hx < 0 || hy < 0 || hx >= self.w || hy >= self.h) return;
      if (r.tur === 'duvar') { self.bilgi[hy][hx] = 2; delete self.gozlem[hx + ',' + hy]; return; }
      self.bilgi[hy][hx] = 3;
      var k = hx + ',' + hy, g = self.gozlem[k] || (self.gozlem[k] = { r: 0, g: 0, b: 0, n: 0, desen: {} }), c = Katalog.rgb(r.renk);
      g.r += c[0]; g.g += c[1]; g.b += c[2]; g.n++;
      if (r.desen) g.desen[r.desen] = (g.desen[r.desen] || 0) + 1;
    });
  };

  function ortRenk(g) { return Katalog.hexe(g.r / g.n, g.g / g.n, g.b / g.n); }
  function enCokDesen(g) {
    var en = null, s = 0; Object.keys(g.desen).forEach(function (k) { if (g.desen[k] > s) { s = g.desen[k]; en = k; } });
    return en;
  }

  /*
   * Eşya hücrelerini renge göre bölüp (komşu ve benzer renkli hücreler = bir nesne) her nesneye tür tahmini yapar.
   * Dönüş: [{ tur, ad, hucreler:[{x,y}], merkez:{x,y}, kesin: bool (desen görüldü) }]
   */
  Hafiza.prototype.nesneler = function () {
    var self = this, goruldu = {}, liste = [];
    Object.keys(this.gozlem).forEach(function (k) {
      if (goruldu[k]) return;
      var p = k.split(','), kuyruk = [[+p[0], +p[1]]], hucreler = [], i;
      goruldu[k] = true;
      for (i = 0; i < kuyruk.length; i++) {
        var c = kuyruk[i]; hucreler.push({ x: c[0], y: c[1] });
        [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(function (dd) {
          var nk = (c[0] + dd[0]) + ',' + (c[1] + dd[1]), ng = self.gozlem[nk];
          if (!ng || goruldu[nk]) return;
          if (Katalog.renkUzakligi(ortRenk(self.gozlem[c[0] + ',' + c[1]]), ortRenk(ng)) < 40) { goruldu[nk] = true; kuyruk.push([c[0] + dd[0], c[1] + dd[1]]); }
        });
      }
      var top = { r: 0, g: 0, b: 0, n: 0, desen: {} };
      hucreler.forEach(function (h) {
        var g = self.gozlem[h.x + ',' + h.y]; top.r += g.r; top.g += g.g; top.b += g.b; top.n += g.n;
        Object.keys(g.desen).forEach(function (dk) { top.desen[dk] = (top.desen[dk] || 0) + g.desen[dk]; });
      });
      var desen = enCokDesen(top), tn = Katalog.tanimla(ortRenk(top), desen), mx = 0, my = 0;
      hucreler.forEach(function (h) { mx += h.x; my += h.y; });
      liste.push({ tur: tn.tur, ad: tn.ad, hucreler: hucreler, merkez: { x: mx / hucreler.length + 0.5, y: my / hucreler.length + 0.5 }, kesin: !!desen });
    });
    return liste;
  };

  Hafiza.prototype.bul = function (tur) {
    var n = this.nesneler().filter(function (o) { return o.tur === tur; });
    return n;
  };

  // Seçili bölgenin kaç hücresi görüldü (ilerleme çubuğu için; kararlar buna bakmaz)
  Hafiza.prototype.kapsam = function (d, odalar) {
    var Dunya = kok.Dunya || require('./dunya.js'), top = 0, gor = 0, x, y;
    for (y = 0; y < this.h; y++) for (x = 0; x < this.w; x++) {
      if (d.engel[y][x]) continue;
      var o = Dunya.odaBul(d, x, y);
      if (odalar && odalar.length && odalar.indexOf(o) < 0) continue;
      top++; if (this.bilgi[y][x] !== 0) gor++;
    }
    return top ? gor / top : 1;
  };

  // Bir odanın hafızasını siler (yenilenen oda için "yeniden tara")
  Hafiza.prototype.odaUnut = function (d, odalar) {
    var Dunya = kok.Dunya || require('./dunya.js'), x, y;
    for (y = 0; y < this.h; y++) for (x = 0; x < this.w; x++) {
      if (odalar.indexOf(Dunya.odaBul(d, x, y)) < 0) continue;
      this.bilgi[y][x] = 0; delete this.gozlem[x + ',' + y];
    }
  };

  Hafiza.prototype.json = function () { return { w: this.w, h: this.h, bilgi: this.bilgi, gozlem: this.gozlem }; };
  Hafiza.yukle = function (j, w, h) {
    var m = new Hafiza(w, h);
    if (j && j.w === w && j.h === h && Array.isArray(j.bilgi)) { m.bilgi = j.bilgi; m.gozlem = j.gozlem || {}; }
    return m;
  };

  var API = { Hafiza: Hafiza };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.Hafiza = API.Hafiza, kok.HafizaModul = API;
})(typeof window !== 'undefined' ? window : globalThis);
