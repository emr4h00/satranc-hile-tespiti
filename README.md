# Proje arayüzü: Çevrim İçi Satrançta Hile Tespiti

Projenin bütün sonuçlarını etkileşimli olarak gösteren ve kendi Lichess oyunlarını projedeki modelle incelemeyi sağlayan tarayıcı arayüzü.

## Nasıl açılır

Canlı sürüm: https://emr4h00.github.io/satranc-hile-tespiti/ — ya da depoyu indirip `index.html` dosyasına çift tıkla. Kurulum, sunucu ya da internet gerekmez (yalnız yazı tipleri ve "Lichess bağlantısı" sekmesi interneti kullanır; internet yoksa sistem yazı tipine düşer). Chrome, Edge ve Firefox'un güncel sürümleriyle denendi.

Sağ üstteki **Açık / Koyu** düğmesiyle iki tema arasında geçilir (A: koyu satranç, B: akademik açık); seçim hatırlanır.

## Bölümler

| # | Bölüm | İçerik |
|---|---|---|
| 1 | Genel bakış | Araştırma sorusu, kısa cevap, 8 temel ölçü, 5 bulgu, tıklanabilir büyük veri hattı |
| 2 | Veri ve büyük veri hattı | Akış ayrıştırma, anonimleştirme kodu, hız dağılımı, süre yüzdelikleri, HyperLogLog ve Count-Min Sketch sonuçları |
| 3 | Keşifsel analiz | Ölçüt ve hız seçilebilen reyting grafiği; hızlı hamlelerin isabeti; naif kural ile reytinge koşullu kuralın karşılaştırması |
| 4 | Anomali modeli (MLlib) | GBT özellik önemleri, **canlı beklenen kayıp hesaplayıcısı** (model tarayıcıda çalışır), KMeans küme profilleri, artık kontrolü |
| 5 | Hile deneyi laboratuvarı | Senaryo × hile oranı × ölçüt seçimli yakalama gücü (güven aralıklarıyla), oran–AUC eğrisi, adalet ısı haritası, hamle sayısına göre güvenilirlik |
| 6 | Derin öğrenme | Transformer reyting tahmini (MAE) ve hile tespitinde MLlib ile karşılaştırma |
| 7 | Türkiye ve gerçek doğrulama | FIDE Türkiye–dünya karşılaştırması, reyting aralıkları, Lichess ToS işaretiyle doğrulama |
| 8 | **Oyun ve oyuncu incele** | Kendi oyunlarını yükle, projedeki modelle incele (aşağıda) |
| 9 | Yöntem, etik, sınırlılıklar | Yöntem özeti, etik ilkeler, bilinen sınırlılıklar |
| 10 | Sözlük | Teknik terimler |

Her bölümün altında önceki/sonraki bölüm düğmeleri vardır; adres çubuğundaki `#model`, `#incele` gibi bağlantılar doğrudan o bölümü açar.

## Oyun ve oyuncu incele

**Hızlı başlangıç (tek kutu):** kutuya şunlardan birini yazıp **İncele**'ye bas ya da Enter'a dokun; araç ne yazıldığını kendisi tanır:

- **Lichess kullanıcı adı** (ya da `lichess.org/@/ad` profil bağlantısı): oyuncunun bilgisayar analizi yapılmış son 10, 30 ya da 60 dereceli oyunu getirilir ve oyuncu otomatik seçilir.
- **Oyun bağlantısı ya da bağlantıları** (`https://lichess.org/AbCdEfGh`, birden çok da olabilir).
- **PGN metni.**

Sonuçların en üstünde, teknik terim kullanmadan yazılmış bir **Kısa sonuç** kartı yer alır: hamle kalitesi, hız ve genel tablo. Veri azsa (5 oyun / 200 hamle altı) araç oyuncu hakkında genel bir yargı cümlesi kurmaz. **Bağlantıyı kopyala** düğmesi aynı incelemeyi açan bir adres üretir (`index.html?incele=kullanici_adi#incele`); bu adres açıldığında inceleme kendiliğinden başlar.

Diğer yükleme yolları:

1. **PGN yapıştır** ya da `.pgn` dosyası seç (birden çok dosya olabilir).
2. **Lichess bağlantısı**: oyun bağlantılarını ya da 8 karakterlik kimlikleri alt alta yaz. Oyunlar Lichess'in herkese açık dışa aktarma adresinden tek tek, istek sınırına uyularak indirilir.
3. **Örnek oyunlar**: 2017-05 verisinden seçilmiş 6 gerçek oyun (adlar silinmiş) ve 7 oyunluk kurgusal bir oyuncu örneği.

Analiz için oyunun Lichess'te **bilgisayar analizi yapılmış** (`[%eval]`) ve **saatli** (`[%clk]`) olması gerekir; Bullet, Blitz ve Classical (2017 sınıflandırması; bugünkü Rapid de Classical sayılır) desteklenir. Uygun olmayan oyunlar nedeniyle birlikte listelenir.

Araç şunları gösterir:

- **Oyuncu özeti**: analiz hamlesi, ortalama ve medyan kayıp, modelin beklediği kayıp, ortalama artık, iyi/hızlı hamle oranları, medyan süre, süre–hata ilişkisi; her biri oyuncunun reyting grubunun ortalamasıyla birlikte.
- **Güvenilirlik**: en az 5 oyun ve 200 analiz hamlesi yoksa sonuç "ön izleme" olarak işaretlenir.
- **Grup içindeki konum**: oyuncunun anomali skoru ve özellikleri, 2017-05 verisinde aynı hız ve reyting kovasındaki oyuncuların dağılımında yüzdelik olarak; z-skorları ve tarafsız bir yorum.
- **Hamle hamle**: her hamlenin kaybı, modelin beklediği kayıp ve harcanan süre; değerlendirme eğrisi; süre–kayıp dağılımı; ayrıntılı hamle tablosu.
- **"Ne olurdu?" simülatörü**: notebook 04'teki deneyin aynısı; oyuncunun hamlelerinin bir kısmı yapay olarak motor hamlesine çevrilince skorların nasıl değiştiği.
- **Dışa aktarma**: hamle analizi (CSV) ve oyuncu özeti (JSON).

> Araç **hüküm vermez**. Gösterilen değerler istatistiksel sinyallerdir; hile kanıtı değildir ve başkaları hakkında suçlama amacıyla kullanılmamalıdır.

## Model tarayıcıda nasıl çalışıyor

Notebook 03'te Spark MLlib ile eğitilen 30 ağaçlı GBT "beklenen kayıp" modeli, KMeans küme merkezleri, hücre içi ölçekleme değerleri ve hız × reyting hücrelerindeki skor dağılımları (yalnız yüzdelikler, oyuncu bazında veri yok) `js/veri.js` dosyasına aktarıldı. `js/motor.js` PGN ayrıştırma, kayıp/süre hesabı, GBT tahmini ve anomali skorunu notebook'larla aynı kurallarla yapar:

- Kayıp: hamleyi yapanın gözünden değerlendirme düşüşü (cp), ±1000'de kırpılır; ilk 10 yarım hamle ve ±10 piyondan kararlı konumlar analiz dışıdır.
- Harcanan süre: aynı rengin önceki saati + artış − şimdiki saat.
- Anomali skoru: 4 özelliğin (artık, süre tutarsızlığı, hızlı hamle oranı, süre–hata ilişkisi) hız × reyting hücresindeki z-skorlarının en yakın KMeans merkezine uzaklığı.

Doğruluk: tarayıcıdaki GBT, Spark çıktısıyla aynı ağaçları kullanır (özellik önemleri 0,0005 içinde aynı). 2017-05 verisinin 56.712 analiz hamlesinde R² = 0,090 ve RMSE = 1,789 (notebook test kümesi: 0,094 ve 1,777).

## Gerçek etiketle eğitilmiş model

İnceleme aracında ikinci bir kart, Lichess'in kural ihlali (ToS) işaretini gerçek etiket olarak kullanan denetimli bir modelin sonucunu gösterir.

- **Eğitim:** Eylül 2026'da oynanmış analizli dereceli oyunlar; 2.080 hesap (331 ToS), ~2 milyon hamle.
- **Model:** İki katmanlı LightGBM. Hamle modeli (250 ağaç) her hamleye pozisyon karmaşıklığı (chess.js ile yasal hamle sayısı, şah, alış, malzeme), süre ve saat bilgisiyle bir puan verir. Hesap modeli (300 ağaç) bu puanların özetlerini 41 davranış özelliğiyle birleştirir.
- **Sızıntı önlemleri:** İşaretli rakiple oynanan oyunlar (işaret sonrası eşleşme), oyun/hamle sayısı, sonuç ve reyting farkı kullanılmaz; yalnız rakiple reyting farkı ≤ 100 olan oyunlar alınır. Etiket karıştırma testinde AUC 0,50.
- **Kilitli test (Ekim 2026, modelin hiç görmediği 471 hesap):** AUC 0,84 [0,79–0,90]; eski skor 0,73. Temiz hesapların üst %1 eşiğinde ToS hesaplarının %48'i yakalanır, temiz hesapların %1,0'ı yanlış işaretlenir.
- **Tarayıcıda:** `js/hesapmodel.js` eğitim betikleriyle aynı kodu çalıştırır; `js/model_veri.js` ağaçları ve işaretsiz hesapların skor dağılımını içerir. Python ile tarayıcı arasındaki en büyük olasılık farkı 400 hesapta 1·10⁻¹⁰.
- Kart hüküm vermez; skorun işaretsiz hesaplar arasındaki yüzdelik konumunu ve o bölgedeki ölçülmüş yakalama/yanlış alarm oranlarını gösterir.

## Testler

```
node testler/motor_test.mjs [parca.pgn.zst]     # motorun birim testleri (15 test), isteğe bağlı gerçek veri doğrulaması
node testler/arayuz_test.mjs [ekran_klasoru]     # gerçek Chrome'da uçtan uca test (75 test; LICHESS=1 ile 78)
```

`arayuz_test.mjs` için `npm i playwright-core` ve kurulu Google Chrome gerekir (`PLAYWRIGHT_YOLU`, `CHROME_YOLU`, canlı Lichess indirmesi için `LICHESS=1` ortam değişkenleri). Kullanıcı adıyla getirme otomatik testte sınanmaz, çünkü Lichess başsız (headless) tarayıcılara 404 döndürür; bu akış gerçek tarayıcıda elle denenmiştir. Test bütün bölümleri iki temada açar, her grafiğin çizildiğini ve metinde NaN/undefined olmadığını, bütün düğme ve kaydırıcıları, inceleme aracının bütün yükleme yollarını, simülatörü, CSV/JSON indirmeyi, mobil görünümde yatay taşma olmadığını ve yazdırma görünümünü denetler.

## Dosyalar

```
index.html            Sayfa iskeleti ve metinler
css/stil.css          İki tema, bileşenler, mobil ve yazdırma düzeni
js/veri.js            Notebook çıktılarından üretilen model ve toplu sonuçlar
js/ornekler.js        Örnek oyunlar (adlar silinmiş)
js/motor.js           PGN ayrıştırma, kayıp/süre, GBT, anomali skoru, hile simülasyonu
js/arac.js            Biçimlendirme, grafik, tablo yardımcıları
js/bolumler.js        Sonuç bölümlerinin grafik ve tabloları
js/incele.js          Oyun ve oyuncu inceleme aracı
js/hesapmodel.js      Gerçek etiketli model: özellikler, LightGBM değerlendirici (eğitimle ortak kod)
js/model_veri.js      Eğitilmiş model ağaçları ve referans dağılımları
js/uygulama.js        Gezinme, tema, mobil menü
vendor/               Chart.js 4.4.1 (MIT lisansı), chess.js 1.4.0 (BSD-2 lisansı)
testler/              Birim ve uçtan uca testler
```

Veri: Lichess açık veri tabanı (CC0) ve FIDE reyting listesi. Arayüzde oyuncu adı, hesap adı ya da oyuncu bazında skor bulunmaz.
