/*
 * otonom.js — Klasik otonom sürüş (yapay zeka beyni değil): A* yol bulma + kameradan kendi haritasını çıkarma.
 *   git(x,y)        hafızadaki bilinen yolla bir hücreye git
 *   ara(tur)        "çamaşır makinesi" gibi bir eşyayı kendi bul: hafızada yoksa keşfeder, varsa gidip DOĞRULAR
 *   tara(odalar)    seçilen odaları gez ve haritala (boş liste = tüm ev)
 * Hep iki motor komutu (setMotors) ve 3 mesafe sensörü kullanır; gerçek robota aynı mantıkla taşınır.
 * Ekransız çalışır: adim(dt) ile ilerletilir.
 */
(function (kok) {
  'use strict';
  var RF = kok.RobotFizik || require('./robot_fizik.js');
  var Gorus = kok.Gorus || require('./gorus.js');
  var Hafiza = kok.Hafiza || require('./hafiza.js').Hafiza;
  var Dunya = kok.Dunya || require('./dunya.js');
  var Katalog = kok.Katalog || require('./katalog.js');
  var RobotFizik = RF.RobotFizik;

  var YONLER = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function norm(a) { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; }

  /*
   * A*: bilgi==1 hücrelerde, duvara bitişik hücreler biraz daha pahalı (robot boyu için pay).
   * Dönüş: başlangıç hariç hücre listesi ya da null.
   */
  function aYildiz(hafiza, gecici, bas, hedefTest, hedefNokta) {
    var W = hafiza.w, H = hafiza.h, g = {}, onceki = {}, acik = [bas], kapali = {}, bk = bas.y * W + bas.x;
    g[bk] = 0;
    function gec(x, y) { return x >= 0 && y >= 0 && x < W && y < H && hafiza.bilgi[y][x] === 1 && !gecici[x + ',' + y]; }
    function pay(x, y) {
      var c = 0;
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) { c = 2; continue; }
        if (hafiza.bilgi[ny][nx] >= 2) c = 2;
      }
      return c;
    }
    function f(c) { var h = hedefNokta ? Math.abs(c.x - hedefNokta.x) + Math.abs(c.y - hedefNokta.y) : 0; return g[c.y * W + c.x] + h; }
    while (acik.length) {
      var en = 0, i;
      for (i = 1; i < acik.length; i++) if (f(acik[i]) < f(acik[en])) en = i;
      var c = acik.splice(en, 1)[0], ck = c.y * W + c.x;
      if (kapali[ck]) continue; kapali[ck] = true;
      if (hedefTest(c.x, c.y)) {
        var yol = [], k = ck;
        while (k !== bk) { yol.unshift({ x: k % W, y: Math.floor(k / W) }); k = onceki[k]; }
        return yol;
      }
      for (i = 0; i < 4; i++) {
        var nx = c.x + YONLER[i][0], ny = c.y + YONLER[i][1];
        if (!gec(nx, ny)) continue;
        var nk = ny * W + nx, ng = g[ck] + 1 + pay(nx, ny);
        if (g[nk] === undefined || ng < g[nk]) { g[nk] = ng; onceki[nk] = ck; acik.push({ x: nx, y: ny }); }
      }
    }
    return null;
  }

  /*
   * ayar: { gurultu, kayma } (sensör ve zemin), hafiza: önceki Hafiza (yoksa boş harita)
   */
  function Otonom(dunya, ayar, rng, hafiza) {
    this.d = dunya; this.ayar = ayar || {}; this.rng = rng || Math.random;
    this.fizik = new RobotFizik(dunya, this.ayar, this.rng);
    this.hafiza = hafiza || new Hafiza(dunya.genislik, dunya.yukseklik);
    this.gorev = null; this.yol = []; this.zaman = 0; this.sonBakis = -1; this.kare = [];
    this.durum = 'bos'; this.bilgi = '';
    this.denenen = {};                           // keşifte vazgeçilen sınır hücreleri
    this.gecici = {};
    this.carpmaBas = 0; this.sonKonum = { x: dunya.robot.x, y: dunya.robot.y, t: 0 };
    this.odo = { x: dunya.robot.x, y: dunya.robot.y, yon: dunya.robot.yon, ol: 0, or: 0 };   // tekerlek sayımından konum tahmini
    this.log = [];
    this._bak();
  }

  Otonom.prototype._yaz = function (m) { this.bilgi = m; this.log.push(m); if (this.log.length > 60) this.log.shift(); };

  Otonom.prototype._bak = function () {
    this.kare = Gorus.bak(this.d, this.d.robot, this.rng, this.ayar);
    this.hafiza.isle(this.d.robot, this.kare);
    this.sonBakis = this.zaman;
  };

  Otonom.prototype.hucre = function () { return { x: Math.floor(this.d.robot.x), y: Math.floor(this.d.robot.y) }; };

  // ---- Görev başlatma ----
  Otonom.prototype.git = function (x, y) { this.gorev = { tip: 'git', x: x, y: y }; this.durum = 'git'; this.yol = []; this._yaz('Hedefe gidiyorum'); };
  Otonom.prototype.tara = function (odalar) {
    this.gorev = { tip: 'tara', odalar: odalar || [] }; this.durum = 'tara'; this.yol = []; this.denenen = {};
    this._yaz('Taramaya başladım' + (odalar && odalar.length ? ' (' + odalar.join(', ') + ')' : ' (tüm ev)'));
  };
  Otonom.prototype.ara = function (tur) {
    this.sonuc = null; this.gorev = { tip: 'ara', tur: tur, dogrulaniyor: false }; this.durum = 'ara'; this.yol = []; this.denenen = {};
    this._yaz((Katalog.TURLER[tur] ? Katalog.TURLER[tur].ad : tur) + ' arıyorum');
  };
  Otonom.prototype.dur = function () { this.gorev = null; this.durum = 'bos'; this.yol = []; this.fizik.setMotors(0, 0); };

  // ---- Yol planlama ----
  Otonom.prototype._planla = function (hedefTest, hedefNokta) {
    this.yol = aYildiz(this.hafiza, this.gecici, this.hucre(), hedefTest, hedefNokta) || [];
    if (this.yol.length > 0) return true;
    var c = this.hucre();
    if (hedefTest(c.x, c.y)) {
      // Zaten hedef hücredeyiz ama bilinmeyen komşu görünmüyor (örn. eşyanın altı): bu hücreyi bir daha deneme
      this.denenen[c.x + ',' + c.y] = true;
      return true;
    }
    return false;
  };

  // Bilinmeyene komşu boş hücre (keşif sınırı), seçili odalarda
  Otonom.prototype._sinir = function (odalar) {
    var h = this.hafiza, self = this;
    return function (x, y) {
      if (self.denenen[x + ',' + y]) return false;
      if (odalar && odalar.length && odalar.indexOf(Dunya.odaBul(self.d, x, y)) < 0) return false;
      for (var i = 0; i < 4; i++) {
        var nx = x + YONLER[i][0], ny = y + YONLER[i][1];
        if (nx >= 0 && ny >= 0 && nx < h.w && ny < h.h && h.bilgi[ny][nx] === 0) return true;
      }
      return false;
    };
  };

  // Bir eşyaya komşu boş hücre
  Otonom.prototype._yanindaTest = function (nesne) {
    var h = this.hafiza, set = {};
    nesne.hucreler.forEach(function (c) { set[c.x + ',' + c.y] = true; });
    return function (x, y) {
      for (var i = 0; i < 4; i++) if (set[(x + YONLER[i][0]) + ',' + (y + YONLER[i][1])]) return h.bilgi[y][x] === 1;
      return false;
    };
  };

  Otonom.prototype._gorevMantigi = function () {
    var g = this.gorev, c = this.hucre(), self = this;
    if (!g) return;
    if (g.tip === 'git') {
      if (c.x === g.x && c.y === g.y) { this._yaz('Hedefe vardım'); g.bitti = true; return this.dur(); }
      if (!this.yol.length && !this._planla(function (x, y) { return x === g.x && y === g.y; }, g)) {
        if (this.hafiza.bilgi[g.y][g.x] === 0) { this._yaz('Hedef bilinmiyor, önce keşfediyorum'); return this._kesif(null); }
        this._yaz('Hedefe yol yok'); g.basarisiz = true; return this.dur();
      }
    } else if (g.tip === 'tara') {
      if (this.yol.length) return;
      if (!this._planla(this._sinir(g.odalar))) {
        if (!this._yolYok()) { this.fizik.setMotors(0, 0); return; }
        this._yaz('Tarama bitti: gidilecek yeni yer kalmadı'); g.bitti = true; return this.dur();
      }
    } else if (g.tip === 'ara') {
      if (this.yol.length) return;
      var adaylar = this.hafiza.bul(g.tur);
      if (adaylar.length) {
        var kesin = adaylar.filter(function (n) { return n.kesin; }), n = (kesin.length ? kesin : adaylar)[0];
        var yanTest = this._yanindaTest(n);
        if (yanTest(c.x, c.y) || (Math.abs(c.x + 0.5 - n.merkez.x) < 1.6 && Math.abs(c.y + 0.5 - n.merkez.y) < 1.6)) {
          // Yanındayız: gözle doğrula
          if (n.kesin) { this._yaz('Buldum: ' + n.ad + ' (' + Math.floor(n.merkez.x) + ',' + Math.floor(n.merkez.y) + ')'); g.bulunan = n; g.bitti = true; this.sonuc = { tur: g.tur, bulunan: n, basarisiz: false }; return this.dur(); }
        }
        if (this._planla(yanTest)) { this._yaz((n.kesin ? 'Gördüğüm ' : 'Olası ') + n.ad.toLowerCase() + ' yerine gidiyorum' + (n.kesin ? '' : ' (desenini görmek için)')); return; }
      }
      if (!this._planla(this._sinir(null))) {
        if (!this._yolYok()) { this.fizik.setMotors(0, 0); return; }
        this._yaz('Aradım ama bulamadım'); this.sonuc = { tur: g.tur, bulunan: null, basarisiz: true }; g.basarisiz = true; return this.dur();
      }
    }
  };

  // Yol bulunamadı: geçici engeller (sensörün gördüğü) varsa bekle, yoksa gerçekten yol yok
  Otonom.prototype._yolYok = function () { return Object.keys(this.gecici).length === 0; };

  Otonom.prototype._kesif = function (odalar) {
    if (!this._planla(this._sinir(odalar))) {
      if (!this._yolYok()) { this.fizik.setMotors(0, 0); return; }   // geçici engel var: süresi dolunca tekrar dene
      this._yaz('Gidilecek yeni yer kalmadı'); this.sonuc = { tur: this.gorev.tur, bulunan: null, basarisiz: true }; this.gorev.basarisiz = true; this.dur(); }
  };

  // ---- Sürüş ----
  Otonom.prototype._surus = function () {
    var f = this.fizik, r = this.d.robot, o = f.hepsiniOku(), self = this;
    // ani engel: ön sensör çok yakın → durup kenara kay ve yolu yeniden planla
    var on = o[0] > 0 ? o[0] : 999;
    if (on < 12) {
      if (this.yol.length) { var s = this.yol[0]; this.gecici[s.x + ',' + s.y] = this.zaman + 6; }
      this.yol = [];
      var sol = o[1] > 0 ? o[1] : 999, sag = o[2] > 0 ? o[2] : 999;
      var yonDon = sol > sag ? -1 : 1;
      f.setMotors(-25 - 20 * yonDon, -25 + 20 * yonDon);
      return;
    }
    if (!this.yol.length) { f.setMotors(0, 0); return; }
    var hd = this.yol[0], tx = hd.x + 0.5, ty = hd.y + 0.5, dx = tx - r.x, dy = ty - r.y, mes = Math.sqrt(dx * dx + dy * dy);
    if (mes < 0.22) { this.yol.shift(); if (!this.yol.length) f.setMotors(0, 0); return; }
    var hata = norm(Math.atan2(dy, dx) - r.yon);
    if (Math.abs(hata) > 0.6) { var d = hata > 0 ? 1 : -1; f.setMotors(40 * d, -40 * d); return; }   // yerinde dön
    var hiz = 70 * (1 - Math.min(1, Math.abs(hata)) * 0.5), duzel = hata * 60;
    // yan sensör duvara çok yakınsa hafifçe uzaklaş
    if (o[1] > 0 && o[1] < 12) duzel += 15;
    if (o[2] > 0 && o[2] < 12) duzel -= 15;
    f.setMotors(Math.max(-100, Math.min(100, hiz + duzel)), Math.max(-100, Math.min(100, hiz - duzel)));
  };

  // Odometri: tekerlek sayacı KOMUT edilen dönüşü ölçer (zemin kaymasını bilmez) → hata zamanla birikir
  Otonom.prototype._odometri = function (dt) {
    var f = this.fizik, od = this.odo, g = 1 + (this.rng() - 0.5) * 0.01;
    var dl = f.sol / 100 * RF.EN_HIZ * dt * g, dr = f.sag / 100 * RF.EN_HIZ * dt * g;
    var ds = (dl + dr) / 2, dy = (dl - dr) / RF.IZ_GENISLIGI;
    od.x += Math.cos(od.yon + dy / 2) * ds; od.y += Math.sin(od.yon + dy / 2) * ds; od.yon += dy;
  };

  // Odometri tahmini ile gerçek konum arasındaki fark (cm)
  Otonom.prototype.odometriHatasi = function () {
    var r = this.d.robot; return Math.round(Math.sqrt(Math.pow(this.odo.x - r.x, 2) + Math.pow(this.odo.y - r.y, 2)) * 50 * 10) / 10;
  };

  Otonom.prototype.adim = function (dt) {
    dt = dt || 0.05; this.zaman += dt;
    for (var k in this.gecici) if (this.gecici[k] < this.zaman) delete this.gecici[k];
    if (this.zaman - this.sonBakis >= 0.2) this._bak();
    if (this.gorev && !this.gorev.bitti) {
      // yol üzerindeki hücre artık boş değilse (yeni engel görüldü) yeniden planla
      var h = this.hafiza;
      if (this.yol.some(function (c) { return h.bilgi[c.y][c.x] !== 1; })) this.yol = [];
      // takılma: 4 sn'de hiç ilerlemediyse
      var r = this.d.robot;
      if (this.zaman - this.sonKonum.t > 4) {
        if (Math.abs(r.x - this.sonKonum.x) + Math.abs(r.y - this.sonKonum.y) < 0.15 && this.yol.length) {
          var s = this.yol[0]; this.gecici[s.x + ',' + s.y] = this.zaman + 8; this.yol = []; this._yaz('Takıldım, başka yol deniyorum');
        }
        this.sonKonum = { x: r.x, y: r.y, t: this.zaman };
      }
      if (!this.yol.length) {
        var onceki = this.durum;
        this._gorevMantigi();
        // Keşifte hedef hücreye varıldığında hâlâ bilinmeyen komşu kalıyorsa tekrar denemeyi bırak
        if (this.gorev && !this.yol.length && (this.gorev.tip === 'tara' || this.gorev.tip === 'ara') && !this.gorev.bitti) {
          var c = this.hucre(); this.denenen[c.x + ',' + c.y] = true;
        }
      }
      if (this.gorev && !this.gorev.bitti) this._surus();
    } else this.fizik.setMotors(0, 0);
    this.fizik.adim(dt);
    this._odometri(dt);
  };

  Otonom.prototype.bittiMi = function () { return !this.gorev || !!this.gorev.bitti || !!this.gorev.basarisiz; };

  var API = { Otonom: Otonom, aYildiz: aYildiz };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.OtonomModul = API;
})(typeof window !== 'undefined' ? window : globalThis);
