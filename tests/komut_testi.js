/*
 * komut_testi.js — Türkçe komut anlama testi.
 * Çalıştırma:  node tests/komut_testi.js
 * Her satır: [cümle, beklenen görevler]. Beklenenin yazılan alanları tutmalı
 * (yazılmayan alanlar kontrol edilmez). Bazı satırlar "anlaşılmamalı" ya da "dur" bekler.
 */
var Anlayici = require('../js/anlayici.js');

var TESTLER = [
  // --- Işık ---
  ['ışığı kapatır mısın',                     [{ tur: 'isik', oda: 'kullanici', acik: false }]],
  ['IŞIĞI KAPAT',                             [{ tur: 'isik', oda: 'kullanici', acik: false }]],
  ['ışığı aç',                                [{ tur: 'isik', oda: 'kullanici', acik: true }]],
  ['salonun ışığını yak',                     [{ tur: 'isik', oda: 'salon', acik: true }]],
  ['mutfağın ışığını söndür',                 [{ tur: 'isik', oda: 'mutfak', acik: false }]],
  ['yatak odasındaki ışığı kapat',            [{ tur: 'isik', oda: 'yatak', acik: false }]],
  ['tüm ışıkları kapat',                      [{ tur: 'isik', oda: 'hepsi', acik: false }]],
  ['banyonun lambasını aç',                   [{ tur: 'isik', oda: 'banyo', acik: true }]],
  // --- TV ---
  ['tv yi aç',                                [{ tur: 'tv', acik: true }]],
  ["TV'yi kapat",                             [{ tur: 'tv', acik: false }]],
  ['televizyonu açar mısın',                  [{ tur: 'tv', acik: true }]],
  ['televizyonu kapat',                       [{ tur: 'tv', acik: false }]],
  // --- Yeni görevler ---
  ['beni salona götür',                       [{ tur: 'gotur', hedefOda: 'salon' }]],
  ['beni yatak odasına götürür müsün',        [{ tur: 'gotur', hedefOda: 'yatak' }]],
  ['beni mutfağa götür',                      [{ tur: 'gotur', hedefOda: 'mutfak' }]],
  ['beni küvete götür',                       [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'kuvet' } }]],
  ['beni duşa götür',                         [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'kuvet' } }]],
  ['beni kanepeye götür',                     [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'kanepe' } }]],
  ['beni koltuğa götür',                      [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'kanepe' } }]],
  ['beni masaya götür',                       [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'masa' } }]],
  ['beni tuvalete götür',                     [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'klozet' } }]],
  ['beni lavaboya götür',                     [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'lavabo' } }]],
  ['beni televizyona götür',                  [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'tv' } }]],
  ['beni buzdolabına götür',                  [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'buzdolabi' } }]],
  ['beni havluluğa götür',                    [{ tur: 'gotur', hedefYer: { tip: 'aygit', id: 'havluluk' } }]],
  ['küvete git',                              [{ tur: 'git', yer: { tip: 'aygit', id: 'kuvet' } }]],
  ['mutfaktaki masaya git',                   [{ tur: 'git', yer: { tip: 'aygit', id: 'masa' } }]],
  // --- Git / gel ---
  ['mutfağa git',                             [{ tur: 'git', oda: 'mutfak' }]],
  ['banyoya gider misin',                     [{ tur: 'git', oda: 'banyo' }]],
  ['bana gel',                                [{ tur: 'yanimaGel' }]],
  // --- Birden fazla iş ---
  ['tv yi aç sonra ışığı kapat',              [{ tur: 'tv', acik: true }, { tur: 'isik', acik: false }]],
  ['tv ve ışığı kapat',                       [{ tur: 'tv', acik: false }, { tur: 'isik', acik: false }]],
  // --- Eksik kalıplardan sonra eklenenler ---
  ['ışığı kapatır mısın tv yi aç',            [{ tur: 'isik', acik: false }, { tur: 'tv', acik: true }]],
  ['ışıkları söndür',                         [{ tur: 'isik', oda: 'hepsi', acik: false }]],
  ['salona gel',                              [{ tur: 'git', oda: 'salon' }]],
  ['salondaki ışığı kapatsana',               [{ tur: 'isik', oda: 'salon', acik: false }]]
];

// Kolsuz prototip: eşya getirme, kapak/kapı/buzdolabı açma gibi kol gerektiren komutlar
// görev üretmez; robot "kolum yok" diye açıkça söyler (sessizce yanlış iş yapmaz).
var KOLSUZ = [
  'mutfaktan su getir',
  'şişeyi açıp getir',
  'Lütfen bana su şişesini getirir misin?',
  'bana kumandayı getir',
  'ilaç kutusunu getirir misin',
  'ilacı yatak odasından getir',
  'havluyu banyodan getir',
  'salona su getir',
  'kumandayı salondan getir ve tv yi aç',
  'bana su ver',
  'havlu',
  'şişenin kapağını açıp getirir misin',
  'kapağı aç',
  'su şişesinin kapağını açar mısın',
  'şişeyi aç',
  'kapıyı kapat',
  'kapıyı kapatır mısın',
  'banyo kapısını aç',
  'yatak odasının kapısını kapat',
  'kapıyı aç',
  'tekerlekli sandalyeyi getir',
  'sandalyeyi getirir misin',
  'tekerlekli sandalyeyi salona getir',
  'su getir ve beni küvete götür',
  'buzdolabını aç',
  'buzdolabının kapısını aç',
  'buz dolabını açar mısın',
  'havluyu getir ve banyonun ışığını kapat',
  'havlu ve ilaç getir',
  'su getir, havlu getir',
  'kapıyı açıp salona git',
  'mutfağa gidip su getir',
  'televizyonu kapat ve havluyu getir',
  'şişenin kapağını aç ve bana getir',
  'kumandayı getir tv yi aç',
  'kapıyı kapat lütfen',
  'bana bir bardak su getirsene',
  'ilaçlarımı getirir misin lütfen',
  'dolabı aç',
  'havluyu getirip banyonun ışığını kapat'
];

// Anlaşılmaması (görev çıkmaması) gerekenler
var ANLASILMAMALI = [
  'bugün hava nasıl',
  'su getirme',
  'buzdolabını kapat',
  'beni götür',
  '',
  'asdf qwer',
  'beni kumandaya götür',
  'kumandaya git'
];

// Acil durdurma sözcükleri
var DUR = ['dur', 'acil dur', 'durdur', 'iptal'];

var gecen = 0, kalan = [];

function uyusuyor(gercek, beklenen) {
  // İç içe nesneler (hedefYer, yer) de karşılaştırılsın
  return Object.keys(beklenen).every(function (k) { return JSON.stringify(gercek[k]) === JSON.stringify(beklenen[k]); });
}

TESTLER.forEach(function (t) {
  var sonuc = Anlayici.anla(t[0]);
  var ok = sonuc.gorevler.length === t[1].length &&
    t[1].every(function (b, i) { return uyusuyor(sonuc.gorevler[i], b); });
  if (ok) gecen++;
  else kalan.push('"' + t[0] + '"\n   beklenen: ' + JSON.stringify(t[1]) + '\n   bulunan : ' + JSON.stringify(sonuc.gorevler));
});

ANLASILMAMALI.forEach(function (m) {
  var s = Anlayici.anla(m);
  if (s.gorevler.length === 0 && s.mesaj) gecen++;
  else kalan.push('"' + m + '" anlaşılmamalıydı ama: ' + JSON.stringify(s));
});

KOLSUZ.forEach(function (m) {
  var s = Anlayici.anla(m);
  // kolsuz kısım için uyarı verilir; cümlede yapılabilen iş varsa (ışık, tv, git) o çalışır
  var yapilabilir = /ışı|tv|televizyon|götür|gi[td]/i.test(m);
  if (s.mesaj === Anlayici.KOL_YOK_MESAJI && (s.gorevler.length === 0 || yapilabilir)) gecen++;
  else kalan.push('"' + m + '" kolsuz mesajı vermeliydi ama: ' + JSON.stringify(s));
});

DUR.forEach(function (m) {
  var s = Anlayici.anla(m);
  if (s.dur && s.gorevler.length === 0) gecen++;
  else kalan.push('"' + m + '" durdurma olmalıydı ama: ' + JSON.stringify(s));
});

var toplam = TESTLER.length + KOLSUZ.length + ANLASILMAMALI.length + DUR.length;
console.log('Komut anlama testi: ' + gecen + '/' + toplam + ' geçti (' + TESTLER.length + ' komut cümlesi)');
if (kalan.length) { console.log('\nBaşarısız:\n' + kalan.join('\n')); process.exit(1); }
