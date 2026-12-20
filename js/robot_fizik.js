/*
 * robot_fizik.js — Fark sürüşlü (iki motorlu) robotun ekransız fizik çekirdeği.
 *
 * Gerçek robotla aynı iki fonksiyon:
 *   setMotors(sol, sag)  -100..100 (negatif = geri)
 *   mesafeOku(0|1|2)     0 ön, 1 sol, 2 sağ; cm döner (hata: -1)
 * Kodunu Arduino C++'a çevirirken sadece bu iki ismi kullan.
 *
 * Ölçüler gerçek robota yakın: tekerlek aralığı 16 cm, en yüksek hız 40 cm/sn.
 * Dünya hücre biriminde (1 hücre = 50 cm), yön radyan. Duvara/eşyaya girmez (çarpma sayılır).
 */
(function (kok) {
  'use strict';
  var Sensor = kok.Sensor || require('./sensor.js');

  var HUCRE_CM = Sensor.HUCRE_CM;
  var IZ_GENISLIGI = 16 / HUCRE_CM;          // tekerlekler arası (hücre)
  var EN_HIZ = 40 / HUCRE_CM;                // 100 güçte hız (hücre/sn)
  var YARICAP = Sensor.ROBOT_YARICAP;

  function sinirla(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /*
   * ayar: { gurultu:0..1 (sensör), kayma:0..1 (zemin kayması: tekerlek hızı rastgele azalır) }
   */
  function RobotFizik(dunya, ayar, rng) {
    this.d = dunya;
    this.ayar = ayar || {};
    this.rng = rng || Math.random;
    this.sol = 0; this.sag = 0;              // son komutlar (-100..100)
    this.carpma = 0;                          // duvara/eşyaya sürtme sayısı
    this.yol = 0;                             // gerçek gidilen yol (hücre)
    this.okumalar = [-1, -1, -1];
    this.sayac = { sol: 0, sag: 0 };          // tekerlek dönüş sayacı (hücre cinsinden yol) — odometri için
  }

  RobotFizik.prototype.setMotors = function (sol, sag) {
    this.sol = sinirla(Math.round(Number(sol) || 0), -100, 100);
    this.sag = sinirla(Math.round(Number(sag) || 0), -100, 100);
  };

  RobotFizik.prototype.mesafeOku = function (i) {
    var cm = Sensor.mesafeOku(this.d, this.d.robot, i, this.rng, this.ayar);
    this.okumalar[i] = cm;
    return cm;
  };

  RobotFizik.prototype.hepsiniOku = function () {
    return [this.mesafeOku(0), this.mesafeOku(1), this.mesafeOku(2)];
  };

  // Daire robot duvara girer mi? (merkezden 8 noktaya bak)
  RobotFizik.prototype._bos = function (x, y) {
    var d = this.d, a;
    for (a = 0; a < 8; a++) {
      var px = x + Math.cos(a * Math.PI / 4) * YARICAP, py = y + Math.sin(a * Math.PI / 4) * YARICAP;
      var cx = Math.floor(px), cy = Math.floor(py);
      if (cx < 0 || cy < 0 || cx >= d.genislik || cy >= d.yukseklik || d.engel[cy][cx]) return false;
    }
    return true;
  };

  // dt saniye ilerlet
  RobotFizik.prototype.adim = function (dt) {
    var r = this.d.robot, k = this.ayar.kayma || 0;
    var ks = k > 0 ? 1 - k * this.rng() * 0.5 : 1, kg = k > 0 ? 1 - k * this.rng() * 0.5 : 1;   // her tekerlek biraz farklı kayar
    var vs = this.sol / 100 * EN_HIZ * ks, vg = this.sag / 100 * EN_HIZ * kg;
    var v = (vs + vg) / 2, w = (vs - vg) / IZ_GENISLIGI;     // ileri hız, dönüş hızı (rad/sn); y aşağı olduğu için sol hızlıysa sağa (yon artar) döner
    var yeniYon = r.yon + w * dt;
    var nx = r.x + Math.cos(r.yon + w * dt / 2) * v * dt, ny = r.y + Math.sin(r.yon + w * dt / 2) * v * dt;
    r.yon = yeniYon;
    if (this._bos(nx, ny)) { this.yol += Math.abs(v) * dt; r.x = nx; r.y = ny; this.sayac.sol += vs * dt; this.sayac.sag += vg * dt; }
    else if (v !== 0) {                                       // önce tek eksende kaymayı dene (duvar boyunca süzül)
      if (this._bos(nx, r.y)) { r.x = nx; this.carpma++; }
      else if (this._bos(r.x, ny)) { r.y = ny; this.carpma++; }
      else this.carpma++;
    }
  };

  var API = { RobotFizik: RobotFizik, IZ_GENISLIGI: IZ_GENISLIGI, EN_HIZ: EN_HIZ };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.RobotFizik = API;
})(typeof window !== 'undefined' ? window : globalThis);
