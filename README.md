# Robot Ev Oyunu

Engelli ve yaşlı kişilere ev işlerinde yardım eden bir robot için **tarayıcıda çalışan** simülasyon oyunu
(TÜBİTAK ve TEKNOFEST projesi). Amaç: robotun "üst beynini" (komutu anlama, plan yapma, beceri seçme)
önce bu oyunda geliştirmek, sonra **aynı beyni gerçek robota taşımak**.

- Sadece HTML, CSS ve düz JavaScript. Framework, derleme aracı, npm yok.
- Arka uç isteğe bağlı: Supabase (REST, kütüphanesiz). Ayar boşsa oyun yine çalışır.
- GitHub Pages'te yayınlanır.

## İçindekiler

1. [Çalıştırma](#çalıştırma)
2. [Nasıl oynanır](#nasıl-oynanır)
3. [Nasıl çalışıyor (mimari)](#nasıl-çalışıyor-mimari)
4. [Gerçek robota taşıma](#gerçek-robota-taşıma)
5. [Varsayımlar](#varsayımlar)
6. [Supabase kurulumu](#supabase-kurulumu)
7. [GitHub Pages yayını](#github-pages-yayını)
8. [Testler](#testler)
9. [Katkı kuralları](#katkı-kuralları)
10. [Bilinen sınırlar](#bilinen-sınırlar)

## Çalıştırma

Kurulum gerekmez. Depoyu indirip bir yerel sunucu başlatman yeterli:

```bash
git clone https://github.com/bilsemprojegrubu/engelli-yardim-robotu-oyunu.git
cd engelli-yardim-robotu-oyunu
python3 -m http.server 8000
```

Sonra tarayıcıda `http://localhost:8000` adresini aç.

`index.html` dosyasını çift tıklayıp doğrudan açmak da çalışır. Ama **sesle komut** için `localhost` ya da
`https` adresi daha güvenilirdir (mikrofon izni için). En iyi deneyim: Chrome ya da Edge.

## Nasıl oynanır

Ev 4 odalıdır: **salon, mutfak, yatak odası, banyo**. Kapılar hep açık geçittir (prototip robotun kolu olmadığı için kapı açıp kapatma yok).
Mavi daire sensin (haritada boş bir yere tıklayarak yerini değiştirebilirsin), turuncu daire robot.

Komutu yazabilir ya da **🎤 Sesle söyle** düğmesine basıp söyleyebilirsin. Örnekler:

| Komut | Ne olur |
|---|---|
| `ışığı kapatır mısın` | Bulunduğun odanın ışığını kapatır |
| `tv yi aç` | Televizyonun yanına gidip açar |
| `beni salona götür` | Yanına gelir, seni salona götürür |
| `beni küvete götür`, `beni masaya götür`, `küvete git` | Evdeki **her mobilyayı** tanır (liste `js/dunya.js` içindeki `MOBILYALAR`'dan gelir); o şeyin yanına gider ya da seni götürür |
| `kalem getir`, `bahçeye git` | Tanımadığı şeyi söyler ve bildiklerini sıralar |
| `su getir`, `kumandayı getir`, `şişeyi aç`, `buzdolabını aç`, `kapıyı aç`, `sandalyeyi getir` | **Artık yok:** prototip robotun kolu yok, "bu robot kol gerektiren işleri yapamıyor" der. Tam robotta ileride eklenecek |
| `mutfağa git`, `bana gel` | Robotu gönderir / çağırır |
| `tüm ışıkları kapat` | Bütün odaların ışığını kapatır |

**Acil durdur:** kırmızı düğme (ya da `Esc` tuşu, ya da "dur" komutu). Basınca robot ve plan **hemen** durur,
tekrar basılana kadar komut almaz. Acil durdurma bir beceri hatası sayılmaz; o görev için kayıt yazılmaz.

**Ayarlar:**

- **Oyun hızı:** animasyon hızı.

**Başarı kaydı ve grafik:** her görevden sonra kayıt tutulur. "Gelişim grafiği", görev sayısına göre *toplam*
(birikimli) başarı oranını gösterir. Kayıtlar tarayıcıda saklanır; Supabase ayarlıysa ayrıca takım kaydına gider.

## Nasıl çalışıyor (mimari)

```
 "beni yatak odasına götür ve tv yi aç"
          │
 ┌────────▼─────────┐
 │ 1. ANLAYICI      │  js/anlayici.js    Türkçe metin -> görev listesi (kural tabanlı)
 └────────┬─────────┘
 ┌────────▼─────────┐
 │ 2. PLANLAYICI    │  js/planlayici.js  görev -> beceri adımları (donanımdan bağımsız)
 └────────┬─────────┘
 ┌────────▼─────────┐
 │ 3. BECERİLER     │  js/beceriler.js   git, eslikEt, isik, tv  (ad + girdi şeması)
 └────────┬─────────┘
 ┌────────▼─────────┐
 │ SÜRÜCÜ ARAYÜZÜ   │  js/surucu_sim.js  şimdi: simülasyon.  Sonra: gerçek robot.
 └──────────────────┘
```

`js/yurutucu.js` bu zinciri çalıştırır: görevleri sırayla planlar, adımları yürütür, görev bitince başarı kaydı üretir.

| Dosya | Görevi |
|---|---|
| `js/sabitler.js` | **Tüm varsayımlar ve sabitler tek yerde**, adı ve açıklamasıyla |
| `js/dunya.js` | Ev, odalar, açık geçitler, mobilyalar, cihazlar (veri) |
| `js/yolbul.js` | Izgarada BFS ile yol bulma |
| `js/anlayici.js` | Katman 1: Türkçe komutu anlama |
| `js/planlayici.js` | Katman 2: planı adımlara bölme |
| `js/beceriler.js` | Katman 3: beceriler + sürücü arayüzü tanımı |
| `js/surucu_sim.js` | Beceri arayüzünün simülasyon gerçeklemesi (yürüme, düğmeye basma) |
| `js/yurutucu.js` | Katmanları birbirine bağlar |
| `js/depo.js` | Tarayıcı kaydı (oyuncu kodu, ayarlar, görev kayıtları) |
| `js/takim.js` | Supabase ile takım kaydı (fetch) |
| `js/grafik.js` | Gelişim grafiği |
| `js/ses.js` | Sesle komut (Web Speech API, tr-TR) |
| `js/cizim.js`, `js/oyun.js`, `index.html`, `style.css` | Arayüz |
| `supabase/kurulum.sql` | Tablo + satır güvenliği |
| `tests/` | Testler |

### Komut anlama nasıl çalışıyor?

Yapay zekâ modeli yok; **kural tabanlı**. Metin önce "katlanır" (küçük harf; ç→c, ğ→g, ı→i, ö→o, ş→s, ü→u),
kelimelere ve parçalara bölünür (`ve`, `sonra`, virgül, `-ıp` gibi bağlaçlardan). Her parçada fiil, nesne ve
oda eki (`salona` = oraya, `mutfaktan` = oradan) aranır. "Havlu ve ilaç getir" gibi fiili olmayan parçalar
sonraki parçanın fiilini alır; "kapağını aç ve bana getir" gibi eşya adı olmayan parçalar bir önceki eşyayı kullanır.
Anlaşılmayan ya da olumsuz ("getirme") komut yapılmaz, nedeni söylenir.

Eksik bir kalıp bulursan: `tests/komut_testi.js` içine cümleyi ekle, testin kırıldığını gör, sonra `js/anlayici.js`'i düzelt.

## Gerçek robota taşıma

"Üst beyin" (anlayıcı + planlayıcı + beceriler) donanım bilmez. Donanıma tek kapı, `js/beceriler.js` başındaki
**sürücü arayüzü**dür. Gerçek robota geçmek için:

1. `js/surucu_gercek.js` yaz ve `SimSurucu`daki metotların aynılarını gerçekle:

   | Metot | Ne yapar |
   |---|---|
   | `algi()` | Dünyanın gözlemini ver (robot konumu, mobilyalar, aygıtlar). Gerçek robotta harita + algılayıcılar. |
   | `ilerle(x, y, {eslik})` | Yan hücreye bir adım (ya da gezinti yığınına hedef ver) |
   | `dugmeBas(hedef, acik)` | `'tv'` ya da `'isik:<oda>'` |

2. Her metot bir `Promise` döndürür: `{basari: true}` ya da `{basari: false, neden: '...'}`.
   Acil durdurmada `acilDurdurma: true` işaretli bir `Error` fırlat.
3. `Beceriler.surucuDogrula(surucu)` eksik metotları listeler.
4. `oyun.js` içinde `SimSurucu` yerine yeni sürücüyü ver. Anlayıcı, planlayıcı ve beceriler **değişmez**.

Kol, tutaç, tork ve kapı/buzdolabı metotları prototipten çıkarıldı. Tam robot için ileride yeniden eklenecek.

## Varsayımlar

Bunlar **gerçek ölçümle değişecek** ve kodda **tek yerde** (`js/sabitler.js`) durur. Oyunda da
"Varsayımlar" bölümünde listelenir.

| Sabit | Değer | Açıklama |
|---|---|---|
Kol/tork/çekiş gibi kol işlerine ait varsayımlar prototipten çıkarıldı. Kalan sayılar `sabitler.js`'tedir.

## Supabase kurulumu

Supabase **isteğe bağlıdır**. `config.js` boşsa oyun çalışır; sayfada "Takım kaydı: kapalı" yazar.

1. [supabase.com](https://supabase.com) üzerinde ücretsiz bir proje aç.
2. Panelde **SQL Editor → New query** aç, [`supabase/kurulum.sql`](supabase/kurulum.sql) dosyasının içeriğini yapıştır, **Run**'a bas.
   Bu, `task_logs` tablosunu kurar, **satır güvenliğini (RLS) açar** ve anonim kullanıcıya **sadece ekleme ve okuma**
   yetkisi verir (silme ve değiştirme yok).
3. **Project Settings → API** sayfasından iki şeyi kopyala:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** anahtarı (yeni projelerde "publishable" anahtar)
4. `config.js` dosyasına yaz:

   ```js
   window.YAPILANDIRMA = {
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: 'buraya-anon-anahtarı'
   };
   ```

> ⚠️ **Sadece `anon` anahtarını yaz.** `service_role` anahtarı her şeye yetkilidir; `config.js` herkese açık
> yayınlandığı için oraya konursa herkes veritabanını silebilir. Oyun, `service_role` anahtarı görürse onu
> **kullanmayı reddeder** ve günlüğe uyarı yazar. Yine de koyma.

**Tablo alanları (`task_logs`):** oyuncu kodu (rastgele, kişisel bilgi yok), komut, başarı, kavrama torku,
hata yüzdesi, kapak torku, zaman. "Komut" alanına, yazdığın ham cümle değil, anlaşılan görevin **temiz özeti**
yazılır (ör. `havluyu getir`). Böylece yanlışlıkla yazılan kişisel bilgi veritabanına gitmez.

**Doğrulama (isteğe bağlı):** ekleme çalışmalı, silme çalışmamalı.

```bash
curl -s -o /dev/null -w "ekleme: %{http_code}\n" -X POST "$URL/rest/v1/task_logs" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON" -H "Content-Type: application/json" \
  -d '{"oyuncu_kodu":"OYN-TEST1234","komut":"deneme","basari":true,"kavrama_torku":3.5,"hata_yuzdesi":5}'
```

```bash
curl -s -w "\nsilme: %{http_code}\n" -X DELETE "$URL/rest/v1/task_logs?oyuncu_kodu=eq.OYN-TEST1234" \
  -H "apikey: $ANON" -H "Authorization: Bearer $ANON"
```

İlkinde `201`, ikincisinde `401`/`403` ("permission denied") beklenir. Kayıt yine de duruyor olmalı.

Bu satırlar `tests/takim_testi.js` ile *sahte sunucuya karşı* denenmiştir; kendi projende yukarıdaki kontrolü bir kez çalıştır.

## GitHub Pages yayını

1. Kodu GitHub'a it ve `main` dalına birleştir.
2. Depoda **Settings → Pages → Build and deployment → Source: Deploy from a branch**.
3. Dal olarak `main`, klasör olarak `/ (root)` seç, **Save**.
4. Birkaç dakika sonra oyun `https://<kullanıcı-adı>.github.io/<depo-adı>/` adresinde yayında olur.

`https` olduğu için sesle komut (mikrofon) orada çalışır. `config.js` içindeki anon anahtarı herkes görebilir; bu normaldir
ve güvenlidir, çünkü yetkiyi RLS sınırlar (bkz. Supabase kurulumu).

## Testler

Tarayıcı ve npm gerekmez, sadece Node.js:

```bash
node tests/komut_testi.js     # 36 Türkçe cümle: komut anlama
node tests/senaryo_testi.js   # uçtan uca: götürme, ışık/tv, acil durdurma, 300 rastgele komut
node tests/ogrenme_testi.js   # pekiştirmeli öğrenme: robot gerçekten öğreniyor mu?
node tests/plan_testi.js      # ev planı editörü
node tests/takim_testi.js     # Supabase modülü (sahte fetch) + gizli anahtar kontrolü
```

## Katkı kuralları

- **Sadece HTML, CSS ve düz JavaScript.** Framework, derleme aracı ya da npm bağımlılığı ekleme.
- **Yorumlar ve arayüz metinleri Türkçe**, sade ve günlük dille.
- **Gizli anahtar koyma.** `config.js`'e sadece Supabase anon anahtarı yazılabilir. `service_role` asla.
- **Varsayımlı sayıları** (tork, kuvvet, kütle...) koda dağıtma; `js/sabitler.js`'e adı ve açıklamasıyla ekle.
- **Becerilerin adı ve girdileri** gerçek robota bağlanacağı için kıymetlidir. Bir becerinin adını ya da
  girdisini değiştirirsen README'deki sürücü tablosunu ve testleri de güncelle.
- **Yeni komut kalıbı:** önce `tests/komut_testi.js`'e cümleyi ekle, sonra düzelt.
- **Commit'ler küçük ve açıklamalı** olsun; mesajı Türkçe yaz, *ne* ve *neden* değiştiğini söyle.
- Göndermeden önce üç testi çalıştır; üçü de geçmeli.
- Aynı katman kuralına uy: anlayıcı donanım bilmez, planlayıcı sürücü çağırmaz, beceriler dünyaya doğrudan dokunmaz (sadece sürücüden).

## Bilinen sınırlar

- Komut anlama kural tabanlıdır; çok serbest ya da çok karmaşık cümleleri anlamaz (anlamadığında söyler).
- Ses tanıma tarayıcının servisine bağlıdır: internet ister, Firefox'ta yoktur. Çalışmazsa nedeni yazılır, yazıyla devam edilir.
- Prototip robotun kolu yok: eşya getirme, kapak/kapı/buzdolabı açma, eşya ve sandalye itme **çıkarıldı**; tam robot için ileride eklenecek.
- Kullanıcı ve robot ızgarada birbirine engel olmaz. Fizik basittir; gerçek robotun dinamiğini yansıtmaz.
- Supabase bağlantısı gerçek bir projeyle henüz denenmedi; sahte sunucu testleri vardır.

## 3D görünüm

Oyun varsayılan olarak Three.js ile gerçek 3D açılır (sürükle: döndür, tekerlek/iki parmak: yakınlaştır, zemine tıkla: kendini taşı). "2D" düğmesi eski kuş bakışı görünüme döner; tarayıcıda WebGL yoksa 2D otomatik kalır.
Three.js r128 ve OrbitControls (MIT lisanslı) `js/vendor/` altında depodadır, bu yüzden internetsiz de çalışır.

## Eğitim Laboratuvarı (`egitim.html`)

Robotun karar veren kısmı **kural değil, küçük ve hafızalı bir sinir ağıdır** (`js/ogrenme.js`, sürüm 2). Ağ, simülasyonda binlerce denemeyle ödül/ceza alarak öğrenir (evrim stratejisi, pekiştirmeli öğrenme). Hedefe gitmek ve evi süpürge gibi taramak iki görevdir. Robotun özellikleri ve sınırları için: `ROBOT_OZELLIKLERI.md`.

- **Gerçek robota benzer hareket:** ileri, geri, sola dön, sağa dön (iki motorlu tekerlek; yan yan gidemez). Kamera ve ön tampon önde (~200°); arkada sensör yok. Geri gitmek cezalı, hiç görmediği yere geri girmek daha cezalı; sayfada geri gitme oranı gösterilir ve geri gitmeyi alışkanlık edinmiş beyin için uyarı çıkar.
- **Hafıza:** ağ bir önceki adımdaki iç durumunu, son hareketini ve takılıp takılmadığını bilir. İleri-geri gidip gelmek, boşa dönmek ve yerinde fırıldak gibi dönmek ceza alır. 25 adım aynı yerde takılı kalan robot durur ve "takıldım" der (gerçekte sahibine haber verir).
- **Eğitim hızı:** eğitim ayrı bir arka plan işçisinde (Web Worker) koşar, sayfa donmaz; eğitim sürerken ekranın kapanması engellenmeye çalışılır (Wake Lock). Sayfa açıkken bilgisayarda dakikada yüzlerce nesil eğitilir. Telefonda ekran kapanınca ya da tarayıcı arka plana geçince işletim sistemi sayfayı yavaşlatır/dondurur, eğitim neredeyse durur; bu bir web sayfasında engellenemez. Sayfada hız göstergesi ve arka plan uyarısı var.
- **Eğittiğin beyin kalır:** eğitim sırasında birkaç saniyede bir ve sayfa kapanırken bu cihazdaki tarayıcıya kaydedilir; kapatıp açınca o gelir. Başka cihaz için "Beyni indir / yükle".
- **Bebek beyin:** hazır beyin yok; robot yeni doğmuş gibi başlar, simülasyonda kendi öğrenir ve beyni bu tarayıcıda otomatik kaydedilir (indir/yükle ile taşınır).
- **Ezber yok:** her bölümde başlangıç, yön, hedef, kapı durumu ve engeller rastgele; tekerlek patinajı ve sensör gürültüsü de rastgeleleştirilir.
- **Süpürge gibi tarama:** robot evi başta bilmez; kendi haritasını çıkarır, mobilyaların ve odaların yerini öğrenir. Her bölümde harita sıfırdan başlar. Tarama ancak robotun ulaşabildiği her kare görülünce "başardı" sayılır (köşe arasından görülen ulaşılmaz kareler sayılmaz).
- **Canlı denetim:** gerçek ev, robotun kafasındaki harita, karar olasılıkları, hafıza hücreleri ve ileri-geri sayacı adım adım izlenir. Ödül/ceza tablosu sayfada koddaki sayılarla gösterilir.

### Kol becerileri (çıkarıldı)

Kapak açma, eşya itme ve görev zincirleri (`js/beceri.js`) prototip robotun kolu olmadığı için kaldırıldı; tam robot aşamasında yeniden yazılacak. Hazır beyin yalnızca hedefe gitme ve ev tarama içindir.

Ölçüm (hazır beyin, eğitimde görülmeyen 100 bölüm): hedefe gitme %100, tarama kapsamı %97,9, ileri-geri bölüm başına 0,54, takılıp durma %0; 1.700 ek denemede hiç yerinde dönüp durmadı; kayma+gürültüde hedefe gitme %100, tarama %97,9. Eğitimsiz beyinde ileri-geri bölüm başına ~14–58.

Dürüst sınırlar: girdilerin bir kısmı robotun kendi haritasından çıkan yön ipuçlarıdır (algı katmanı). Simülasyon basit bir ızgaradır; ödül sayıları ve ölçüler varsayımdır. Gerçek robota aktarım ayrıca gerçek testle doğrulanmalıdır.

## Ev planı editörü (`plan.html`)

Kendi evinin planını yukarıdan çiz: duvar, kapı, eşya (buzdolabı, masa, koltuk, yatak, dolap, TV, genel engel), isimli hedef noktalar ve robot başlangıcı. 1 kare = 50 cm. Plan tarayıcıya kaydedilir, JSON olarak indirilip yüklenebilir.
Çizilen plan `js/plan.js` ile ızgara dünyasına çevrilir. Oyunda (Ayarlar → Ev) ve eğitim laboratuvarında (Ev eğitim ortamı) "Gerçek evim (plan)" seçilir; hazır evler yanında durur. Test: `node tests/plan_testi.js`.
Sınırlama: sesli/yazılı komutlar Salon, Mutfak, Yatak odası ve Banyo adlarını tanır; başka adlı odalar şimdilik sadece planda görünür.

## Otonom robot, kod alanı, atölye ve asistan

- **Otonom robot (`otonom.js`, `gorus.js`, `hafiza.js`):** Robot eşyanın yerini bilmez. Kamera benzeri ışınlarla renk + desen görür, kendi haritasını (hafıza) çıkarır, A* ile gider. Eşya taşınırsa eski yere gitmez, yeniden arar. "Evi tara" tüm evi ya da seçilen odaları gezer. Simülasyonda ESP32-CAM benzeri düşük çözünürlüklü bir görüş varsayılmıştır; HC-SR04 tek başına renk/şekil göremez.
- **Eşya kataloğu (`katalog.js`):** 21 tür, her birinin boyut, ağırlık, renk ve desen değerleri görünür; plan editöründe ince ayar yapılır.
- **Kod alanı (`kod_alani.js`):** `setup()` / `loop()` yazılır, `mesafeOku(0|1|2)` ve `setMotors(sol, sag)` çağrılır. Arduino C++ yazımı JavaScript'e çevrilir. `delay()` robotu durdurmaz, `loop()`'u geciktirir.
- **Robot atölyesi (`atolye.html`):** plaka, tekerlek, sensör ve pin ipuçları; cümleyle tasarım yapan kural tabanlı asistan (`asistanSor`).
- **Sohbet (`sohbet.js`):** `asistanSor(metin)` şimdilik hazır yanıt verir; gerçek yapay zekaya bağlanacak yer burasıdır.
- **Bebek beyin:** Hazır beyin yok; eğitim sıfırdan başlar.
- **Bilinen sınırlar:** Atölyede tasarlanan ölçüler simülasyon robotuna henüz otomatik uygulanmıyor (oyun sabit robot yarıçapıyla çalışır). Eşyanın rengi değiştirilirse robot yanlış tanıyabilir. Kod alanındaki örnek, dar kapı köşelerinde sıkışabilir.
