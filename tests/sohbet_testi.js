var S = require('../js/sohbet.js'), gec = 0, kal = 0;
function t(a, o) { if (o) gec++; else { kal++; console.log('BAŞARISIZ: ' + a); } }
t('pin sorusu', /Trig 2/.test(S.yanitla('Pin bağlantısı nasıl?')));
t('sensör sorusu', /400 cm/.test(S.yanitla('HC-SR04 sensör ne kadar görür')));
t('bilinmeyen soru yönlendirir', /bilmiyorum/.test(S.yanitla('xyz')));
t('boş metin', /yaz/.test(S.yanitla('  ')));
S.asistanSor('merhaba').then(function (y) { t('asistanSor Promise döner', /Merhaba/.test(y)); console.log('Sohbet testi: ' + gec + '/' + (gec + kal) + ' geçti'); process.exit(kal ? 1 : 0); });
