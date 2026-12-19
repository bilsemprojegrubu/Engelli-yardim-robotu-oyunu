/*
 * plan.js — Gerçek ev planını simülasyonun ızgara dünyasına çevirir (saf veri, çizim yok).
 *
 * Plan JSON'u (1 hücre = 50 cm, koordinatlar hücre cinsinden, sol-üst = 0,0):
 *   { surum:1, ad, genislik, yukseklik,
 *     duvarlar:[{x1,y1,x2,y2}],            // yatay ya da dikey duvar parçaları (uçlar dahil)
 *     kapilar:[{x,y}],                     // duvarın içindeki kapı boşlukları
 *     esyalar:[{tur,ad,x,y,w,h,donus}],    // w,h dönmemiş boyut; donus: 0|90|180|270
 *     hedefler:[{ad,x,y}],                 // isimli noktalar ("Mutfak", "Salon" ...)
 *     robot:{x,y} }                        // robotun başlangıç hücresi
 *
 * Plan.donustur(plan) → Dunya.kur() ile aynı biçimde bir dünya nesnesi verir.
 * Dunya.kur(rastgele, plan) de bunu kullanır (bu dosya Dunya'ya "planKur" ekler).
 */
(function (kok) {
  'use strict';
  var Dunya = kok.Dunya || require('./dunya.js');

  var HUCRE_M = 0.5;                     // bir hücrenin metre karşılığı
  var ANAHTAR = 'robotEviPlan';          // tarayıcıda plan kaydı
  var SECIM = 'robotEviSecim';           // 'plan' ya da 'hazir'

  // Eşya türleri: varsayılan boyut (hücre) ve renk
  var TURLER = {
    buzdolabi: { ad: 'Buzdolabı', w: 2, h: 1, renk: '#dfe5ea' },
    masa:      { ad: 'Masa',      w: 2, h: 1, renk: '#b08a63' },
    koltuk:    { ad: 'Koltuk',    w: 3, h: 1, renk: '#9aa7c7' },
    yatak:     { ad: 'Yatak',     w: 2, h: 2, renk: '#c9a7c9' },
    dolap:     { ad: 'Dolap',     w: 2, h: 1, renk: '#a98f6b' },
    tv:        { ad: 'TV',        w: 2, h: 1, renk: '#2b2f3a' },
    engel:     { ad: 'Genel engel', w: 1, h: 1, renk: '#8a8f98' }
  };

  // Standart oda adları: sesli/yazılı komutlar bunlara bağlı
  var STANDART = [['salon', 'salon'], ['mutfak', 'mutfak'], ['yatak', 'yatak'], ['banyo', 'banyo']];

  // ---------- Yardımcılar ----------
  function sayi(v, a, b, yedek) {
    v = Math.round(+v);
    if (!isFinite(v)) return yedek;
    return Math.max(a, Math.min(b, v));
  }
  function sifirGrid(W, H, v) {
    var g = [];
    for (var y = 0; y < H; y++) { g.push([]); for (var x = 0; x < W; x++) g[y].push(v); }
    return g;
  }

  // Bozuk ya da elle yazılmış bir JSON'u güvenli bir plana çevirir
  function temizle(ham) {
    ham = ham && typeof ham === 'object' ? ham : {};
    var p = {
      surum: 1, ad: String(ham.ad || 'Evim').slice(0, 40),
      genislik: sayi(ham.genislik, 6, 40, 16), yukseklik: sayi(ham.yukseklik, 6, 30, 12),
      duvarlar: [], kapilar: [], esyalar: [], hedefler: [], robot: null
    };
    var W = p.genislik, H = p.yukseklik;
    (Array.isArray(ham.duvarlar) ? ham.duvarlar : []).forEach(function (s) {
      if (!s) return;
      var x1 = sayi(s.x1, 0, W - 1, 0), y1 = sayi(s.y1, 0, H - 1, 0), x2 = sayi(s.x2, 0, W - 1, 0), y2 = sayi(s.y2, 0, H - 1, 0);
      if (x1 !== x2 && y1 !== y2) return;          // çapraz duvar desteklenmiyor
      p.duvarlar.push({ x1: x1, y1: y1, x2: x2, y2: y2 });
    });
    var gorulen = {};
    (Array.isArray(ham.kapilar) ? ham.kapilar : []).forEach(function (k) {
      if (!k) return;
      var x = sayi(k.x, 0, W - 1, -1), y = sayi(k.y, 0, H - 1, -1);
      if (x < 0 || y < 0 || gorulen[x + ',' + y]) return;
      gorulen[x + ',' + y] = true; p.kapilar.push({ x: x, y: y });
    });
    (Array.isArray(ham.esyalar) ? ham.esyalar : []).slice(0, 80).forEach(function (e) {
      if (!e) return;
      var tur = TURLER[e.tur] ? e.tur : 'engel';
      var donus = [0, 90, 180, 270].indexOf(+e.donus) >= 0 ? +e.donus : 0;
      p.esyalar.push({
        tur: tur, ad: String(e.ad || TURLER[tur].ad).slice(0, 30),
        x: sayi(e.x, 0, W - 1, 0), y: sayi(e.y, 0, H - 1, 0),
        w: sayi(e.w, 1, 12, TURLER[tur].w), h: sayi(e.h, 1, 12, TURLER[tur].h), donus: donus
      });
    });
    (Array.isArray(ham.hedefler) ? ham.hedefler : []).slice(0, 20).forEach(function (h) {
      if (!h || !String(h.ad || '').trim()) return;
      p.hedefler.push({ ad: String(h.ad).trim().slice(0, 30), x: sayi(h.x, 0, W - 1, 0), y: sayi(h.y, 0, H - 1, 0) });
    });
    if (ham.robot && isFinite(+ham.robot.x) && isFinite(+ham.robot.y))
      p.robot = { x: sayi(ham.robot.x, 0, W - 1, 0), y: sayi(ham.robot.y, 0, H - 1, 0) };
    return p;
  }

  // Duvar parçalarından hücre haritası (true = duvar)
  function duvarHaritasi(p) {
    var g = sifirGrid(p.genislik, p.yukseklik, false);
    p.duvarlar.forEach(function (s) {
      for (var y = Math.min(s.y1, s.y2); y <= Math.max(s.y1, s.y2); y++)
        for (var x = Math.min(s.x1, s.x2); x <= Math.max(s.x1, s.x2); x++) g[y][x] = true;
    });
    return g;
  }

  // Hücre haritasını (editör) duvar parçalarına (JSON) çevirir: önce yatay, kalanlar dikey
  function segmentle(g) {
    var H = g.length, W = H ? g[0].length : 0, x, y, kullanildi = sifirGrid(W, H, false), liste = [];
    for (y = 0; y < H; y++) {
      x = 0;
      while (x < W) {
        if (!g[y][x]) { x++; continue; }
        var b = x; while (b + 1 < W && g[y][b + 1]) b++;
        if (b > x) { liste.push({ x1: x, y1: y, x2: b, y2: y }); for (var i = x; i <= b; i++) kullanildi[y][i] = true; }
        x = b + 1;
      }
    }
    for (x = 0; x < W; x++) {
      y = 0;
      while (y < H) {
        if (!g[y][x] || kullanildi[y][x]) { y++; continue; }
        var e = y; while (e + 1 < H && g[e + 1][x] && !kullanildi[e + 1][x]) e++;
        liste.push({ x1: x, y1: y, x2: x, y2: e }); y = e + 1;
      }
    }
    return liste;
  }

  // Dönüş uygulanmış (gerçek) boyut
  function boyut(e) { return (e.donus === 90 || e.donus === 270) ? { w: e.h, h: e.w } : { w: e.w, h: e.h }; }

  // ---------- Türkçe oda adı halleri (komut cümleleri için) ----------
  function trHaller(ad) {
    var s = ad.toLocaleLowerCase('tr'), son = s.charAt(s.length - 1);
    if (!/[a-zçğıöşü]/.test(son)) return { yalin: s, yonelme: s + "'e", iyelik: s + "'in", belirtme: s + "'i" };
    var unlu = s.replace(/[^aeıioöuü]/g, ''), ls = unlu.charAt(unlu.length - 1) || 'e';
    var arka = 'aıou'.indexOf(ls) >= 0, unluyle = 'aeıioöuü'.indexOf(son) >= 0;
    var gov = son === 'k' ? s.slice(0, -1) + 'ğ' : s;
    var it = { a: 'ı', 'ı': 'ı', e: 'i', i: 'i', o: 'u', u: 'u', 'ö': 'ü', 'ü': 'ü' }[ls];
    return {
      yalin: s, yonelme: gov + (unluyle ? 'y' : '') + (arka ? 'a' : 'e'),
      iyelik: gov + (unluyle ? 'n' : '') + it + 'n', belirtme: gov + (unluyle ? 'y' : '') + it
    };
  }

  // Hedef adından oda kimliği: "Salon"→salon, "Mutfak"→mutfak ... diğerleri oda_N
  function odaKimlik(ad, kullanilan, sayac) {
    var k = ad.toLocaleLowerCase('tr');
    for (var i = 0; i < STANDART.length; i++)
      if (k.indexOf(STANDART[i][1]) >= 0 && !kullanilan[STANDART[i][0]]) return STANDART[i][0];
    return 'oda_' + sayac;
  }

  // ---------- Ana çevirici ----------
  function donustur(ham, rastgele) {
    rastgele = rastgele || Math.random;
    var p = temizle(ham), W = p.genislik, H = p.yukseklik, uy = [], x, y, i;
    var duvar = duvarHaritasi(p);

    // Kapılar: duvarın içinde olmalı; yönü komşu duvarlardan bulunur
    var kapiGrid = sifirGrid(W, H, false), kapiListe = [];
    function dv(xx, yy) { return xx >= 0 && yy >= 0 && xx < W && yy < H && duvar[yy][xx]; }
    p.kapilar.forEach(function (k) {
      if (!duvar[k.y][k.x]) { uy.push('Bir kapı duvarın içinde değil, yok sayıldı (' + k.x * HUCRE_M + ' m, ' + k.y * HUCRE_M + ' m).'); return; }
      var yon = dv(k.x, k.y - 1) && dv(k.x, k.y + 1) ? 'dikey' : (dv(k.x - 1, k.y) && dv(k.x + 1, k.y) ? 'yatay' : null);
      if (!yon) yon = (dv(k.x, k.y - 1) || dv(k.x, k.y + 1)) ? 'dikey' : 'yatay';
      kapiGrid[k.y][k.x] = true; kapiListe.push({ x: k.x, y: k.y, duvar: yon });
    });

    // Engel haritası: duvar (kapı hariç) + eşyalar
    var engel = sifirGrid(W, H, false);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) engel[y][x] = duvar[y][x] && !kapiGrid[y][x];

    // Eşyalar
    var mobilyalar = [], idSayac = {}, ozelKullanildi = {};
    p.esyalar.forEach(function (e) {
      var b = boyut(e), w = Math.min(b.w, W - e.x), h = Math.min(b.h, H - e.y), tur = e.tur;
      var id = tur;
      if ((tur === 'tv' || tur === 'buzdolabi') && !ozelKullanildi[tur]) ozelKullanildi[tur] = true;
      else { idSayac[tur] = (idSayac[tur] || 1) + 1; id = tur + '_' + idSayac[tur]; }
      var m = { id: id, tur: tur, ad: e.ad, x: e.x, y: e.y, w: w, h: h, renk: TURLER[tur].renk };
      mobilyalar.push(m);
      for (var yy = m.y; yy < m.y + m.h; yy++) for (var xx = m.x; xx < m.x + m.w; xx++) if (!kapiGrid[yy][xx]) engel[yy][xx] = true;
    });

    // Bölgeler: duvar ve kapı hücrelerine geçmeden, her hedef noktasından en yakın hücreler o odanın olur
    var bolge = sifirGrid(W, H, -1), odalar = {}, odaSirasi = [], sayac = 0, kullanilan = {};
    function yeniOda(ad) {
      sayac++;
      var id = odaKimlik(ad, kullanilan, sayac);
      kullanilan[id] = true;
      odalar[id] = { id: id, ad: ad, x0: W, y0: H, x1: -1, y1: -1, anahtar: null, isik: true, hucreler: [] };
      odaSirasi.push(id);
      return odaSirasi.length - 1;
    }
    var D4 = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    var kuyruk = [];
    p.hedefler.forEach(function (h) {
      if (duvar[h.y][h.x]) { uy.push('"' + h.ad + '" hedefi duvarın üstünde, yok sayıldı.'); return; }
      if (bolge[h.y][h.x] >= 0) { uy.push('"' + h.ad + '" hedefi başka bir hedefle aynı noktada, yok sayıldı.'); return; }
      var n = yeniOda(h.ad); bolge[h.y][h.x] = n; kuyruk.push([h.x, h.y]);
    });
    function yay() {
      for (var q = 0; q < kuyruk.length; q++) {
        var c = kuyruk[q];
        for (var k = 0; k < 4; k++) {
          var nx = c[0] + D4[k][0], ny = c[1] + D4[k][1];
          if (nx < 0 || ny < 0 || nx >= W || ny >= H || duvar[ny][nx] || bolge[ny][nx] >= 0) continue;
          bolge[ny][nx] = bolge[c[1]][c[0]]; kuyruk.push([nx, ny]);
        }
      }
      kuyruk = [];
    }
    yay();
    // Hedefi olmayan kapalı bölgeler: "Oda N" olarak otomatik adlandırılır (2 hücreden küçükler atlanır)
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (duvar[y][x] || bolge[y][x] >= 0) continue;
      var parca = [[x, y]], n0 = odaSirasi.length;
      bolge[y][x] = -2;
      for (i = 0; i < parca.length; i++)
        for (var k = 0; k < 4; k++) {
          var qx = parca[i][0] + D4[k][0], qy = parca[i][1] + D4[k][1];
          if (qx < 0 || qy < 0 || qx >= W || qy >= H || duvar[qy][qx] || bolge[qy][qx] !== -1) continue;
          bolge[qy][qx] = -2; parca.push([qx, qy]);
        }
      if (parca.length < 2) { parca.forEach(function (c) { bolge[c[1]][c[0]] = -3; }); continue; }
      var yn = yeniOda('Oda ' + (sayac + 1));
      parca.forEach(function (c) { bolge[c[1]][c[0]] = yn; });
      uy.push('Hedef koymadığın kapalı bir bölge "' + odalar[odaSirasi[yn]].ad + '" olarak adlandırıldı.');
    }

    // Oda kutuları, hücre listeleri ve oda haritası
    var odaHaritasi = sifirGrid(W, H, null);
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      var bi = bolge[y][x];
      if (bi < 0) continue;
      var o = odalar[odaSirasi[bi]];
      o.hucreler.push([x, y]); odaHaritasi[y][x] = o.id;
      o.x0 = Math.min(o.x0, x); o.y0 = Math.min(o.y0, y); o.x1 = Math.max(o.x1, x); o.y1 = Math.max(o.y1, y);
    }
    if (!odaSirasi.length) throw new Error('Planda gezilebilir bir oda yok. Duvarlarla her yeri kapatmış olabilirsin.');

    // Işık anahtarı: odanın ortasına yakın, duvara bitişik boş hücre
    var YONLER = [['k', 0, -1], ['d', 1, 0], ['b', -1, 0], ['g', 0, 1]];
    odaSirasi.forEach(function (id) {
      var o = odalar[id], cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2, en = null, enM = Infinity;
      o.hucreler.forEach(function (c) {
        if (engel[c[1]][c[0]]) return;
        for (var k = 0; k < 4; k++) {
          var nx = c[0] + YONLER[k][1], ny = c[1] + YONLER[k][2];
          if (dv(nx, ny) && !kapiGrid[ny][nx]) {
            var m = Math.abs(c[0] - cx) + Math.abs(c[1] - cy);
            if (m < enM) { enM = m; en = { x: c[0], y: c[1], yon: YONLER[k][0] }; }
            break;
          }
        }
      });
      if (!en) { var c0 = o.hucreler[0]; en = { x: c0[0], y: c0[1], yon: 'k' }; }
      o.anahtar = en;
    });

    // Robotun başlangıcı ve ulaşılabilir hücreler
    var robot = null;
    if (p.robot && !engel[p.robot.y][p.robot.x]) robot = { x: p.robot.x, y: p.robot.y };
    else {
      if (p.robot) uy.push('Robotun başlangıcı bir engelin üstünde, başka bir yere taşındı.');
      else uy.push('Robotun başlangıç noktasını koymadın, otomatik seçildi.');
      var ilk = odalar[odaSirasi[0]].hucreler.filter(function (c) { return !engel[c[1]][c[0]]; })[0];
      if (!ilk) throw new Error('Robotu koyacak boş yer yok.');
      robot = { x: ilk[0], y: ilk[1] };
    }
    var erisim = sifirGrid(W, H, false), kyr = [[robot.x, robot.y]];
    erisim[robot.y][robot.x] = true;
    for (i = 0; i < kyr.length; i++)
      for (var kk = 0; kk < 4; kk++) {
        var ax = kyr[i][0] + D4[kk][0], ay = kyr[i][1] + D4[kk][1];
        if (ax < 0 || ay < 0 || ax >= W || ay >= H || engel[ay][ax] || erisim[ay][ax]) continue;
        erisim[ay][ax] = true; kyr.push([ax, ay]);
      }

    // Standart odalar eksikse komutların çökmemesi için en büyük odanın "takma" kopyası eklenir
    var enBuyuk = odaSirasi.slice().sort(function (a, b) { return odalar[b].hucreler.length - odalar[a].hucreler.length; })[0];
    STANDART.forEach(function (s) {
      if (odalar[s[0]]) return;
      var kaynak = odalar[enBuyuk];
      odalar[s[0]] = Object.assign({}, kaynak, { id: s[0], takma: true, anahtar: Object.assign({}, kaynak.anahtar), isik: true });
      uy.push('"' + Dunya.ODA_ADLARI[s[0]].yalin + '" adlı bir oda tanımlamadın. "' + Dunya.ODA_ADLARI[s[0]].yalin +
        '" komutları şimdilik "' + kaynak.ad + '" odasına gidecek.');
    });
    // Özel odaların Türkçe halleri
    odaSirasi.forEach(function (id) {
      if (!Dunya.ODA_ADLARI[id] || id.indexOf('oda_') === 0) Dunya.ODA_ADLARI[id] = trHaller(odalar[id].ad);
    });

    // Kapılar: iki yanındaki odalar
    function odaOf(xx, yy) { return xx >= 0 && yy >= 0 && xx < W && yy < H ? odaHaritasi[yy][xx] : null; }
    var kapilar = kapiListe.map(function (k, n) {
      var a = k.duvar === 'dikey' ? odaOf(k.x - 1, k.y) : odaOf(k.x, k.y - 1);
      var b = k.duvar === 'dikey' ? odaOf(k.x + 1, k.y) : odaOf(k.x, k.y + 1);
      a = a || b || odaSirasi[0]; b = b || a;
      var acik = rastgele() < 0.5;
      return { id: 'kapi_' + (n + 1), x: k.x, y: k.y, duvar: k.duvar, odalar: [a, b], acik: acik, aci: acik ? 1 : 0 };
    });

    // Aygıtlar
    var aygitlar = { tv: { id: 'tv', ad: 'Televizyon', acik: false }, buzdolabi: null };
    var bd = mobilyalar.filter(function (m) { return m.id === 'buzdolabi'; })[0];
    if (!bd) uy.push('Planda buzdolabı yok; "buzdolabını aç" komutları çalışmaz.');
    if (bd) {
      var on = { x: bd.x, y: bd.y + bd.h };
      if (on.y < H && !engel[on.y][on.x]) {
        aygitlar.buzdolabi = {
          id: 'buzdolabi', ad: 'Buzdolabı', x: bd.x, y: bd.y, w: bd.w, onHucre: on,
          mentese: { x: bd.x + bd.w, y: bd.y + bd.h }, kapiUzunlugu: bd.w, tutacMesafesi: 1.5, aci: 0, acik: false
        };
      } else uy.push('Buzdolabının ALT tarafında boş hücre yok. Kapısı alt taraftan açıldığı için buzdolabı kapısı açılamaz; alt tarafını boş bırak.');
    }

    // Eşyalar: ilgili odada, ulaşılabilir boş hücrelere
    var dolu = {};
    function bosHucre(odaId) {
      var o = odalar[odaId], cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
      var aday = o.hucreler.filter(function (c) { return erisim[c[1]][c[0]] && !dolu[c[0] + ',' + c[1]]; });
      aday.sort(function (a, b) { return (Math.abs(a[0] - cx) + Math.abs(a[1] - cy)) - (Math.abs(b[0] - cx) + Math.abs(b[1] - cy)); });
      var c = aday[0];
      if (!c) {
        for (var yy = 0; yy < H && !c; yy++) for (var xx = 0; xx < W; xx++)
          if (erisim[yy][xx] && !dolu[xx + ',' + yy]) { c = [xx, yy]; break; }
      }
      if (!c) throw new Error('Eşyaları koyacak ulaşılabilir boş yer yok.');
      dolu[c[0] + ',' + c[1]] = true; return { x: c[0], y: c[1] };
    }
    dolu[robot.x + ',' + robot.y] = true;
    var ey = function (id, ad, kisa, tur, oda, ekstra) {
      var c = bosHucre(oda);
      return Object.assign({ id: id, ad: ad, kisa: kisa, tur: tur, x: c.x, y: c.y, tasinan: false }, ekstra);
    };
    var esyalar = {
      su:       ey('su', 'Su şişesi', 'Su', 'sise', 'mutfak', { kapakTorku: Dunya.yeniKapakTorku(rastgele), kapakAcik: false, renk: '#4aa3df' }),
      kumanda:  ey('kumanda', 'Kumanda', 'Ku', 'esya', 'salon', { renk: '#444' }),
      ilac:     ey('ilac', 'İlaç kutusu', 'İl', 'esya', 'yatak', { renk: '#d9534f' }),
      havlu:    ey('havlu', 'Havlu', 'Ha', 'esya', 'banyo', { renk: '#e8a33d' }),
      sandalye: ey('sandalye', 'Tekerlekli sandalye', 'Sa', 'buyuk', 'yatak', { renk: '#6c757d' })
    };

    // Sahip: robotun odasında, en az 2 hücre uzakta, en yakın ulaşılabilir hücre
    var sahip = null, enS = Infinity, rOda = odaHaritasi[robot.y][robot.x];
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
      if (!erisim[y][x] || dolu[x + ',' + y]) continue;
      var dist = Math.max(Math.abs(x - robot.x), Math.abs(y - robot.y));
      if (dist < 2) continue;
      var skor = dist + (odaHaritasi[y][x] === rOda ? 0 : 50);
      if (skor < enS) { enS = skor; sahip = { x: x + 0.5, y: y + 0.5 }; }
    }
    if (!sahip) sahip = { x: robot.x + 0.5, y: robot.y + 0.5 };

    var d = {
      plan: true, planAdi: p.ad, genislik: W, yukseklik: H,
      odalar: odalar, kapilar: kapilar, mobilyalar: mobilyalar, esyalar: esyalar, aygitlar: aygitlar,
      robot: { x: robot.x + 0.5, y: robot.y + 0.5, yon: 0, tuttugu: null }, kullanici: sahip,
      engel: engel, odaHaritasi: odaHaritasi, planUyarilari: uy
    };
    return d;
  }

  // ---------- Kayıt (tarayıcı) ----------
  function depo() { try { return kok.localStorage || null; } catch (e) { return null; } }
  function kaydet(plan) {
    try { var s = depo(); if (!s) return false; s.setItem(ANAHTAR, JSON.stringify(plan)); return true; } catch (e) { return false; }
  }
  function yukle() {
    try {
      var s = depo(); if (!s) return null;
      var m = s.getItem(ANAHTAR); return m ? temizle(JSON.parse(m)) : null;
    } catch (e) { return null; }
  }
  function secimiKaydet(v) { try { var s = depo(); if (s) s.setItem(SECIM, v); } catch (e) { /* kayıt yoksa sorun değil */ } }
  function secimiOku() { try { var s = depo(); return (s && s.getItem(SECIM)) || 'hazir'; } catch (e) { return 'hazir'; } }

  // Başlangıç için örnek ev (8 m × 6 m, dört oda)
  function ornekEv() {
    return temizle({
      ad: 'Örnek ev', genislik: 17, yukseklik: 13,
      duvarlar: [
        { x1: 0, y1: 0, x2: 16, y2: 0 }, { x1: 0, y1: 12, x2: 16, y2: 12 },
        { x1: 0, y1: 0, x2: 0, y2: 12 }, { x1: 16, y1: 0, x2: 16, y2: 12 },
        { x1: 8, y1: 1, x2: 8, y2: 11 }, { x1: 1, y1: 6, x2: 7, y2: 6 }, { x1: 9, y1: 6, x2: 15, y2: 6 }
      ],
      kapilar: [{ x: 8, y: 3 }, { x: 3, y: 6 }, { x: 12, y: 6 }, { x: 8, y: 9 }],
      esyalar: [
        { tur: 'koltuk', x: 2, y: 2, w: 3, h: 1 }, { tur: 'tv', x: 2, y: 1, w: 2, h: 1 },
        { tur: 'buzdolabi', x: 13, y: 1, w: 2, h: 1 }, { tur: 'masa', x: 10, y: 3, w: 2, h: 1 },
        { tur: 'yatak', x: 2, y: 9, w: 2, h: 2 }, { tur: 'dolap', x: 5, y: 11, w: 2, h: 1 }
      ],
      hedefler: [{ ad: 'Salon', x: 4, y: 4 }, { ad: 'Mutfak', x: 12, y: 4 }, { ad: 'Yatak odası', x: 5, y: 9 }, { ad: 'Banyo', x: 12, y: 9 }],
      robot: { x: 6, y: 4 }
    });
  }

  var API = {
    HUCRE_M: HUCRE_M, TURLER: TURLER, temizle: temizle, duvarHaritasi: duvarHaritasi, segmentle: segmentle,
    boyut: boyut, donustur: donustur, kaydet: kaydet, yukle: yukle, secimiKaydet: secimiKaydet, secimiOku: secimiOku,
    ornekEv: ornekEv, trHaller: trHaller
  };
  Dunya.planKur = donustur;                       // Dunya.kur(rastgele, plan) bunu çağırır
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else kok.Plan = API;
})(typeof window !== 'undefined' ? window : globalThis);
