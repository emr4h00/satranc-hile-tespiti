// Analiz motorunun birim ve doğrulama testleri. Bağımlılık gerektirmez.
// Kullanım: node testler/motor_test.mjs [lichess_2017-05_parca.pgn.zst]
import fs from "fs";
import vm from "vm";
import zlib from "zlib";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

const require = createRequire(import.meta.url);
const KOK = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const kutu = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(KOK, "js/veri.js"), "utf8"), kutu);
vm.runInNewContext(fs.readFileSync(path.join(KOK, "js/ornekler.js"), "utf8"), kutu);
const VERI = kutu.window.PROJE_VERI;
const ORNEK = kutu.window.ORNEK_OYUNLAR;
const Motor = require(path.join(KOK, "js/motor.js"))(VERI);

let gecen = 0, kalan = 0;
function test(ad, fn) {
  try { fn(); gecen++; console.log("  ok  ", ad); }
  catch (e) { kalan++; console.log("  HATA", ad, "->", e.message); }
}
const esit = (a, b, mesaj) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${mesaj || ""} beklenen ${JSON.stringify(b)}, gelen ${JSON.stringify(a)}`); };
const yakin = (a, b, tol, mesaj) => { if (!(Math.abs(a - b) <= tol)) throw new Error(`${mesaj || ""} beklenen ≈${b} (±${tol}), gelen ${a}`); };

console.log("\n1) PGN ayrıştırma");
const ORNEK01 = `[Event "Rated Blitz game"]
[White "Ali"]
[Black "Veli"]
[Result "1-0"]
[WhiteElo "1500"]
[BlackElo "1480"]
[TimeControl "300+3"]

1. e4 { [%eval 0.17] [%clk 0:05:00] } 1... e5 { [%eval 0.2] [%clk 0:04:58] } 2. Nf3 { [%eval #3] [%clk 0:04:55] } 2... Nc6?! { [%eval -0.4] [%clk 0:04:50] } 1-0

[Event "Rated Correspondence game"]
[TimeControl "-"]

1. e4 e5 1/2-1/2
`;
test("01'deki test oyunu: hamleler, eval, mat, süre", () => {
  const oyunlar = Motor.pgnAyristir(ORNEK01);
  esit(oyunlar.length, 2, "oyun sayısı");
  const h = oyunlar[0].hamleler;
  esit(h.map((x) => x.san), ["e4", "e5", "Nf3", "Nc6"]);
  esit(h.map((x) => x.eval_cp), [17, 20, 10000, -40]);
  esit(h.map((x) => x.mat), [false, false, true, false]);
  const a = Motor.oyunAnaliz(oyunlar[0]).satirlar;
  esit(a.map((x) => x.harcanan), [null, null, 8, 11], "harcanan süre (01 ile aynı)");
  esit(a[1].kayip, 3, "siyahın 1. hamlesi: +0,17'den +0,20'ye = 3 cp kayıp");
  esit(a[2].kayip, 0, "mat bulan hamle kayıpsız");
});
test("yorumsuz hamleler, varyant, NAG ve sonuç işaretleri", () => {
  const h = Motor.hamleMetniAyristir("1. e4 $1 e5 (1... c5 2. Nf3) 2. Nf3!? {iyi} Nc6 3. Bb5 a6 1-0");
  esit(h.map((x) => x.san), ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6"]);
});
test("çok satıra bölünmüş hamle metni ve art arda oyunlar", () => {
  const o = Motor.pgnAyristir('[Event "a"]\n[TimeControl "60+0"]\n\n1. e4 { [%clk 0:01:00] } 1... e5\n{ [%clk 0:01:00] } 2. Nf3 1-0\n[Event "b"]\n\n1. d4 d5 0-1');
  esit(o.length, 2); esit(o[0].hamleler.length, 3); esit(o[0].hamleler[1].kalan_sn, 60);
});
test("ondalıklı saat ve eksi mat", () => {
  const h = Motor.hamleMetniAyristir("1. e4 { [%eval #-2] [%clk 0:00:09.5] }");
  esit(h[0].eval_cp, -10000); esit(h[0].kalan_sn, 9.5);
});

console.log("\n2) Hız sınıfı, reyting kovası, Lichess kimliği");
test("hız sınıfı (2017 Lichess kuralı)", () => {
  esit(["15+0", "60+0", "120+1", "180+0", "300+3", "600+5", "900+10", "-"].map(Motor.hizSinifi),
    ["UltraBullet", "Bullet", "Bullet", "Blitz", "Blitz", "Classical", "Classical", "Correspondence"]);
});
test("reyting kovası sınırları", () => esit([800, 1199, 1200, 1650, 2199, 2500].map(Motor.eloKova), [1000, 1000, 1200, 1600, 2000, 2200]));
test("Lichess bağlantısından oyun kimliği", () => {
  esit(Motor.lichessKimlik("https://lichess.org/DEOIN4qT"), "DEOIN4qT");
  esit(Motor.lichessKimlik("https://lichess.org/game/DEOIN4qT"), "DEOIN4qT");
  esit(Motor.lichessKimlik("lichess.org/DEOIN4qTabcd/black"), "DEOIN4qT");
  esit(Motor.lichessKimlik("DEOIN4qT"), "DEOIN4qT");
  esit(Motor.lichessKimlik("bir şey değil"), null);
});

console.log("\n3) Taşınan modelin doğruluğu");
test("tek oyunluk anomali hesabı ve güvenilirlik uyarısı", () => {
  const o = Motor.pgnAyristir(ORNEK.tekler[2].pgn)[0];
  const a = Motor.oyunAnaliz(o);
  const oz = Motor.oyuncuOzet(a.satirlar.filter((s) => s.renk === "beyaz"), 1);
  const an = Motor.anomali(oz, a.bilgi.hiz);
  if (!an || !Number.isFinite(an.mesafe)) throw new Error("anomali hesaplanamadı");
  esit(an.guvenilir, false, "tek oyun güvenilir sayılmamalı");
});
test("çoklu örnek: 7 oyun birleştirilir, oyuncu düzeyi skor çıkar", () => {
  const oyunlar = Motor.pgnAyristir(ORNEK.coklu);
  esit(oyunlar.length, 7);
  const satir = oyunlar.flatMap((o) => { const a = Motor.oyunAnaliz(o); const renk = a.bilgi.beyaz === "Örnek Oyuncu" ? "beyaz" : "siyah"; return a.satirlar.filter((s) => s.renk === renk); });
  const oz = Motor.oyuncuOzet(satir, 7);
  const an = Motor.anomali(oz, "Blitz");
  if (!an) throw new Error("anomali yok");
  if (oz.n_hamle < 100) throw new Error("çok az analiz hamlesi: " + oz.n_hamle);
});
test("sentetik hile (%50, B) beklenenden iyi skoru ve yüzdeliği yükseltir", () => {
  const oyunlar = Motor.pgnAyristir(ORNEK.coklu);
  const satir = oyunlar.flatMap((o) => { const a = Motor.oyunAnaliz(o); const renk = a.bilgi.beyaz === "Örnek Oyuncu" ? "beyaz" : "siyah"; return a.satirlar.filter((s) => s.renk === renk); });
  const once = Motor.oyuncuOzet(satir, 7);
  const sonra = Motor.oyuncuOzet(Motor.hileEnjekte(satir, 0.5, true, 7, "Blitz"), 7);
  if (!(sonra.art_ort < once.art_ort - 0.3)) throw new Error(`artık yeterince düşmedi: ${once.art_ort} -> ${sonra.art_ort}`);
  if (!(sonra.kayip_ort < once.kayip_ort)) throw new Error("ortalama kayıp düşmedi");
  const a1 = Motor.anomali(once, "Blitz"), a2 = Motor.anomali(sonra, "Blitz");
  if (!(a2.yuzdelik.yonlu >= a1.yuzdelik.yonlu)) throw new Error(`yönlü yüzdelik artmadı: ${a1.yuzdelik.yonlu} -> ${a2.yuzdelik.yonlu}`);
});


console.log("\n4) Gerçek etiketle eğitilmiş hesap modeli (hesapmodel.js)");
{
  const w = {};
  for (const f of ["vendor/chess.umd.js", "js/model_veri.js"]) vm.runInNewContext(fs.readFileSync(path.join(KOK, f), "utf8"), { window: w });
  const HM = require(path.join(KOK, "js/hesapmodel.js"))(w.ChessJS.Chess);
  const MD = w.HILE_MODELI;
  const kayitlar = (metin, ad) => Motor.pgnAyristir(metin).map((o) => { const an = Motor.oyunAnaliz(o); const renk = an.bilgi.beyaz === ad ? "beyaz" : an.bilgi.siyah === ad ? "siyah" : null; return renk ? HM.oyunKaydi(o, an, renk) : null; }).filter(Boolean);
  test("model dosyası yüklü: ağaç sayıları ve referans dağılımı", () => {
    if (MD.hamle.agac.length < 50 || MD.ust.agac.length < 50) throw new Error("ağaç sayısı az");
    if (MD.ref.temiz_yuzdelik.length !== 201) throw new Error("yüzdelik tablosu 201 nokta olmalı");
    for (let i = 1; i < 201; i++) if (MD.ref.temiz_yuzdelik[i] < MD.ref.temiz_yuzdelik[i - 1]) throw new Error("yüzdelik tablosu artan değil");
  });
  test("LightGBM düğüm kuralı: eksik değer default_left'e gider, eşitlik sola", () => {
    const a = { agac: [{ d: [[0, 0.5, (2 << 1) | 1, -1, -2]], y: [1, -1] }] };
    esit([HM.ham(a, [NaN]), HM.ham(a, [0.5]), HM.ham(a, [0.6])], [1, 1, -1]);
    const b = { agac: [{ d: [[0, 0.5, 0, -1, -2]], y: [1, -1] }] };   // missing_type None: NaN -> 0
    esit(HM.ham(b, [NaN]), 1);
  });
  test("tek oyunla model 'yetersiz' der (en az 3 oyun, 60 hamle)", () => {
    const o = Motor.pgnAyristir(ORNEK.tekler[0].pgn)[0];
    const an = Motor.oyunAnaliz(o);
    const r = HM.degerlendir(MD, [HM.oyunKaydi(o, an, "beyaz")]);
    if (r.yeterli) throw new Error("tek oyunda skor üretmemeli");
  });
  test("çoklu örnekte olasılık 0–1 aralığında ve tekrarlanabilir", () => {
    const k = kayitlar(ORNEK.coklu, "Örnek Oyuncu");
    const r1 = HM.degerlendir(MD, k), r2 = HM.degerlendir(MD, kayitlar(ORNEK.coklu, "Örnek Oyuncu"));
    if (!r1.yeterli) throw new Error("çoklu örnek yeterli olmalı");
    if (!(r1.olasilik > 0 && r1.olasilik < 1)) throw new Error("olasılık " + r1.olasilik);
    esit(r1.olasilik, r2.olasilik);
  });
  test("rakiple reyting farkı > 100 olan oyunlar kullanılmaz", () => {
    const k = kayitlar(ORNEK.coklu, "Örnek Oyuncu");
    const r = HM.degerlendir(MD, k);
    esit(r.disarida, k.filter((x) => Math.abs(x.eloFark) > 100).length);
  });
}

// 2017-05 verisinin bir parçasıyla: model, eğitildiği veriyle aynı hata düzeyini vermeli
const PARCA = process.argv[2];
if (PARCA && fs.existsSync(PARCA)) {
  let ham = fs.readFileSync(PARCA);
  while (ham.length > 8 && (ham.readUInt32LE(0) & 0xfffffff0) === 0x184d2a50) ham = ham.subarray(8 + ham.readUInt32LE(4));
  const metin = await new Promise((coz) => {
    const p = [], a = zlib.createZstdDecompress({ params: { [zlib.constants.ZSTD_d_windowLogMax]: 31 } });
    a.on("data", (x) => p.push(x)); a.on("error", () => coz(Buffer.concat(p).toString())); a.on("end", () => coz(Buffer.concat(p).toString()));
    a.end(ham);
  });
  const oyunlar = Motor.pgnAyristir(metin.slice(0, metin.lastIndexOf("\n[Event ")));
  const hamle = [];
  for (const o of oyunlar) {
    const b = Motor.oyunBilgisi(o);
    if (!b.evalSayisi || !b.saatSayisi || !Motor.sabitler.HIZLAR.includes(b.hiz)) continue;
    if (/BOT/.test((o.basliklar.WhiteTitle || "") + (o.basliklar.BlackTitle || ""))) continue;
    for (const s of Motor.oyunAnaliz(o).satirlar) if (s.artik !== null) hamle.push(s);
  }
  console.log(`\n4) Gerçek veriyle doğrulama: ${hamle.length.toLocaleString("tr-TR")} analiz hamlesi`);
  const ys = hamle.map((s) => s.y), ort = ys.reduce((a, b) => a + b) / ys.length;
  const sst = ys.reduce((a, y) => a + (y - ort) ** 2, 0), sse = hamle.reduce((a, s) => a + s.artik ** 2, 0);
  const r2 = 1 - sse / sst, rmse = Math.sqrt(sse / hamle.length), artOrt = hamle.reduce((a, s) => a + s.artik, 0) / hamle.length;
  console.log(`     R² = ${r2.toFixed(3)} (notebook: ${VERI.kmeans.r2.toFixed(3)}) · RMSE = ${rmse.toFixed(3)} (notebook: ${VERI.kmeans.rmse.toFixed(3)}) · ortalama artık = ${artOrt.toFixed(3)}`);
  test("R² notebook'taki test R²'sine yakın", () => yakin(r2, VERI.kmeans.r2, 0.04));
  test("RMSE notebook'taki test RMSE'sine yakın", () => yakin(rmse, VERI.kmeans.rmse, 0.08));
  test("ortalama artık sıfıra yakın", () => yakin(artOrt, 0, 0.08));
  // 02 tablosu ile hamle düzeyi hız/kova ortalamaları
  const tab = VERI.tablolar.hiz_kova;
  const grup = {};
  for (const o of oyunlar) {
    const b = Motor.oyunBilgisi(o);
    if (!b.evalSayisi || !b.saatSayisi || !Motor.sabitler.HIZLAR.includes(b.hiz)) continue;
    for (const s of Motor.oyunAnaliz(o).satirlar) {
      if (!s.analiz || s.elo === null) continue;
      const k = `${b.hiz}|${Motor.eloKova(s.elo)}`;
      (grup[k] ||= []).push(s);
    }
  }
  let enBuyuk = 0, karsilastirilan = 0;
  for (const r of tab) {
    const g = grup[`${r.hiz}|${r.elo_kova}`];
    if (!g || g.length < 2000) continue;
    const hizli = g.filter((s) => s.hizli).length / g.length;
    enBuyuk = Math.max(enBuyuk, Math.abs(hizli - r.hizli_oran));
    karsilastirilan++;
  }
  console.log(`     02 tablosuyla hızlı hamle oranı: ${karsilastirilan} hücre, en büyük fark ${enBuyuk.toFixed(3)}`);
  test("hızlı hamle oranları 02 tablosuyla uyumlu (aynı veri kaynağının bir parçası)", () => { if (karsilastirilan < 5 || enBuyuk > 0.06) throw new Error(`fark ${enBuyuk}`); });
}

console.log(`\nSonuç: ${gecen} geçti, ${kalan} kaldı`);
process.exit(kalan ? 1 : 0);
