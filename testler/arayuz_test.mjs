// Uçtan uca arayüz testi (gerçek Chrome, başsız). Her bölümü, her kontrolü, iki temayı, inceleme aracını
// ve mobil görünümü dener; konsol hatası, boş grafik, taşan sayfa gibi sorunları raporlar.
//
// Kullanım:  node testler/arayuz_test.mjs [ekran_goruntusu_klasoru]
// Gerekenler: playwright-core (npm i playwright-core) ve kurulu Google Chrome.
//   PLAYWRIGHT_YOLU  playwright-core'un bulunduğu node_modules üst klasörü (isteğe bağlı)
//   CHROME_YOLU      chrome.exe yolu (varsayılan: C:/Program Files/Google/Chrome/Application/chrome.exe)
//   LICHESS=1        canlı Lichess indirmesini de dene (internet gerekir)
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import fs from "node:fs";

const burasi = path.dirname(fileURLToPath(import.meta.url));
const kok = path.resolve(burasi, "..");
const istek = createRequire(process.env.PLAYWRIGHT_YOLU ? path.join(process.env.PLAYWRIGHT_YOLU, "x.js") : import.meta.url);
const { chromium } = istek("playwright-core");
const CHROME = process.env.CHROME_YOLU || "C:/Program Files/Google/Chrome/Application/chrome.exe";
const ekranKlasoru = process.argv[2] || null;
if (ekranKlasoru) fs.mkdirSync(ekranKlasoru, { recursive: true });
const ADRES = pathToFileURL(path.join(kok, "index.html")).href;
const BOLUMLER = ["genel", "veri", "kesif", "model", "deney", "derin", "turkiye", "incele", "yontem", "sozluk"];

let gecti = 0, kaldi = 0;
const hatalar = [];
async function test(ad, f) {
  try { await f(); gecti++; console.log(`  ok   ${ad}`); }
  catch (e) { kaldi++; hatalar.push(ad); console.log(`  HATA ${ad}\n       ${String(e.message).split("\n")[0]}`); }
}
const dogrula = (k, m) => { if (!k) throw new Error(m); };
const bekle = (ms) => new Promise((c) => setTimeout(c, ms));

const tarayici = await chromium.launch({ executablePath: CHROME, headless: true });
const baglam = await tarayici.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true, locale: "tr-TR", reducedMotion: "reduce" });
const sayfa = await baglam.newPage();
const konsol = [];
// Lichess'in olmayan oyun/kullanıcı yanıtları (404, CORS) beklenen durumlardır; tarayıcı bunları konsola yazar
sayfa.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)|lichess\.org|status of 404|ERR_FAILED/.test(m.text())) konsol.push(m.text()); });
sayfa.on("pageerror", (e) => konsol.push("pageerror: " + e.message));
sayfa.on("requestfailed", (r) => { if (!/fonts\.(googleapis|gstatic)|lichess\.org/.test(r.url())) konsol.push("istek başarısız: " + r.url()); });

const ekran = async (ad, tam = true) => { if (ekranKlasoru) await sayfa.screenshot({ path: path.join(ekranKlasoru, ad + ".png"), fullPage: tam }); };

// Bir bölümün tüm grafiklerini denetler: Chart örneği var mı, boyutu var mı, verisi boş değil mi
async function grafikDenetle(bolum) {
  return sayfa.evaluate((b) => {
    const sorun = [];
    const tuvaller = [...document.querySelectorAll(`#${b} canvas`)].filter((c) => c.offsetParent !== null);
    for (const c of tuvaller) {
      const g = window.Chart.getChart(c);
      if (!g) { sorun.push(`${c.id}: grafik yok`); continue; }
      if (c.width < 50 || c.height < 50) sorun.push(`${c.id}: boyut ${c.width}x${c.height}`);
      const noktalar = g.data.datasets.reduce((a, d) => a + d.data.filter((v) => v !== null && v !== undefined && !(typeof v === "number" && !Number.isFinite(v))).length, 0);
      if (!noktalar) sorun.push(`${c.id}: veri yok`);
    }
    return { n: tuvaller.length, sorun };
  }, bolum);
}
async function bolumeGit(ad) {
  await sayfa.click(`.kenar a[data-bolum="${ad}"]`);
  await sayfa.waitForFunction((b) => document.getElementById(b).classList.contains("etkin"), ad);
  await bekle(450);
}
async function metinDenetle(bolum) {
  return sayfa.evaluate((b) => {
    const t = document.getElementById(b).innerText;
    return { nan: /NaN|undefined|\[object Object\]|Infinity/.test(t), uzunluk: t.length };
  }, bolum);
}

console.log("1) Açılış");
await sayfa.goto(ADRES);
await sayfa.waitForFunction(() => window.Uygulama && document.querySelector("#genel.etkin"));
await bekle(500);
await test("sayfa açılır, Genel bakış etkin, konsol temiz", async () => {
  dogrula(await sayfa.title() !== "", "başlık boş");
  dogrula(konsol.length === 0, konsol.join(" | "));
});
await test("veri, motor ve yardımcılar yüklü", async () => {
  const r = await sayfa.evaluate(() => [!!window.PROJE_VERI, !!window.Motor, !!window.Arac, !!window.Bolumler, !!window.Incele, !!window.ORNEK_OYUNLAR, !!window.Chart]);
  dogrula(r.every(Boolean), JSON.stringify(r));
});

for (const tema of ["acik", "koyu"]) {
  console.log(`\n2) Bütün bölümler · tema: ${tema}`);
  await sayfa.click(`[data-tema-sec="${tema}"]`);
  await bekle(300);
  await test(`tema "${tema}" uygulanır ve hatırlanır`, async () => {
    const r = await sayfa.evaluate(() => [document.documentElement.dataset.tema, localStorage.getItem("hile-tema"), document.querySelector('[data-tema-sec][aria-pressed="true"]').dataset.temaSec]);
    dogrula(r[0] === tema && r[1] === tema && r[2] === tema, JSON.stringify(r));
  });
  for (const b of BOLUMLER) {
    await bolumeGit(b);
    await test(`${b}: grafikler çizili, metinde NaN/undefined yok`, async () => {
      const g = await grafikDenetle(b);
      dogrula(!g.sorun.length, g.sorun.join("; "));
      const m = await metinDenetle(b);
      dogrula(!m.nan, "metinde NaN/undefined/Infinity var");
      dogrula(m.uzunluk > 200, "bölüm neredeyse boş");
      const gz = await sayfa.evaluate(() => document.getElementById("gezinme").innerText);
      dogrula(gz.length > 3, "önceki/sonraki gezinme boş");
    });
    await ekran(`${tema}_${b}`);
  }
  await test("konsolda hata yok", async () => dogrula(konsol.length === 0, konsol.join(" | ")));
}

console.log("\n3) Etkileşimli kontroller");
await sayfa.click('[data-tema-sec="acik"]');
await bolumeGit("genel");
await test("genel: büyük veri hattı düğmesi ilgili bölüme götürür", async () => {
  const n = await sayfa.$$eval("#genelHat [data-git]", (x) => x.length);
  dogrula(n >= 4, "hat düğmesi az: " + n);
  await sayfa.click("#genelHat [data-git] >> nth=1");
  await bekle(400);
  const h = await sayfa.evaluate(() => document.querySelector(".bolum.etkin").id);
  dogrula(h !== "genel", "bölüm değişmedi");
});
await bolumeGit("kesif");
await test("keşif: ölçüt seçimi ve hız onay kutuları grafiği değiştirir", async () => {
  const secenek = await sayfa.$$eval("#kesifOlcut option", (o) => o.map((x) => x.value));
  dogrula(secenek.length >= 4, "ölçüt sayısı " + secenek.length);
  for (const s of secenek) {
    await sayfa.selectOption("#kesifOlcut", s);
    await bekle(120);
    const g = await grafikDenetle("kesif");
    dogrula(!g.sorun.length, `${s}: ${g.sorun.join("; ")}`);
  }
  const once = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gKesif")).data.datasets.length);
  await sayfa.click("#kesifHiz label >> nth=0");
  await bekle(150);
  const sonra = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gKesif")).data.datasets.length);
  dogrula(sonra === once - 1, `seri sayısı ${once} → ${sonra}`);
  await sayfa.click("#kesifHiz label >> nth=0");
});
for (const kap of ["iyiHiz", "naifHiz"]) {
  await test(`keşif: ${kap} düğmeleri`, async () => {
    const n = await sayfa.$$eval(`#${kap} button`, (x) => x.length);
    dogrula(n === 3, "düğme sayısı " + n);
    for (let i = 0; i < n; i++) {
      await sayfa.click(`#${kap} button >> nth=${i}`);
      await bekle(100);
      const p = await sayfa.$$eval(`#${kap} button`, (x) => x.map((b) => b.getAttribute("aria-pressed")));
      dogrula(p[i] === "true" && p.filter((v) => v === "true").length === 1, JSON.stringify(p));
    }
    const g = await grafikDenetle("kesif");
    dogrula(!g.sorun.length, g.sorun.join("; "));
  });
}
await bolumeGit("model");
await test("model: beklenen kayıp hesaplayıcısı kaydırıcılara tepki verir", async () => {
  const deger = async () => sayfa.$eval("#hesapSonuc", (e) => e.textContent);
  const ilk = await deger();
  dogrula(/\d/.test(ilk), "sonuç yok: " + ilk);
  const ayarla = (id, v) => sayfa.$eval(id, (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  await ayarla("#hk_abs_e", 900); await ayarla("#hk_sure", 0); await ayarla("#hk_kalan", 5);
  const zor = await deger();
  await ayarla("#hk_abs_e", 0); await ayarla("#hk_sure", 60); await ayarla("#hk_kalan", 600);
  const kolay = await deger();
  dogrula(zor !== kolay, `değer değişmedi: ${zor}`);
  for (const h of ["Bullet", "Blitz", "Classical"]) { await sayfa.selectOption("#hk_hiz", h); await bekle(50); dogrula(/\d/.test(await deger()), h + " için sonuç yok"); }
  const m = await metinDenetle("model");
  dogrula(!m.nan, "NaN");
});
await test("model: MLlib hız düğmeleri", async () => {
  for (let i = 0; i < 3; i++) { await sayfa.click(`#mlibHiz button >> nth=${i}`); await bekle(100); }
  const g = await grafikDenetle("model");
  dogrula(!g.sorun.length, g.sorun.join("; "));
});
await bolumeGit("deney");
await test("deney: senaryo × oran × ölçüt bütün birleşimleri", async () => {
  for (let s = 0; s < 2; s++) for (let o = 0; o < 3; o++) for (let k = 0; k < 3; k++) {
    await sayfa.click(`#deneySen button >> nth=${s}`);
    await sayfa.click(`#deneyOran button >> nth=${o}`);
    await sayfa.click(`#deneyOlcut button >> nth=${k}`);
    await bekle(40);
    const g = await grafikDenetle("deney");
    dogrula(!g.sorun.length, `${s}/${o}/${k}: ${g.sorun.join("; ")}`);
  }
  for (let s = 0; s < 2; s++) { await sayfa.click(`#deneySen2 button >> nth=${s}`); await bekle(60); }
  const m = await metinDenetle("deney");
  dogrula(!m.nan, "NaN");
});
await test("deney: adalet tablosu skor × ölçüt", async () => {
  for (let s = 0; s < 3; s++) for (let k = 0; k < 2; k++) {
    await sayfa.click(`#adaletSkor button >> nth=${s}`);
    await sayfa.click(`#adaletOlcut button >> nth=${k}`);
    await bekle(40);
    const satir = await sayfa.$$eval("#tAdalet tbody tr", (x) => x.length);
    dogrula(satir >= 3, `${s}/${k}: satır ${satir}`);
    const t = await sayfa.$eval("#tAdalet", (e) => e.innerText);
    dogrula(!/NaN|undefined/.test(t), "tabloda NaN");
  }
});
await bolumeGit("derin");
await test("derin öğrenme: senaryo düğmeleri", async () => {
  for (let s = 0; s < 2; s++) { await sayfa.click(`#derinSen button >> nth=${s}`); await bekle(80); }
  const g = await grafikDenetle("derin");
  dogrula(!g.sorun.length, g.sorun.join("; "));
});
await test("doğrudan adres: #hesaplayici ilgili bölümü açar", async () => {
  await sayfa.evaluate(() => { location.hash = "hesaplayici"; });
  await bekle(400);
  const id = await sayfa.evaluate(() => document.querySelector(".bolum.etkin").id);
  dogrula(id === "model", "etkin bölüm " + id);
});
await test("tarayıcı geri tuşu önceki bölüme döner", async () => {
  await bolumeGit("turkiye");
  await bolumeGit("yontem");
  await sayfa.goBack();
  await bekle(400);
  const id = await sayfa.evaluate(() => document.querySelector(".bolum.etkin").id);
  dogrula(id === "turkiye", "etkin bölüm " + id);
});

console.log("\n4) Oyun ve oyuncu incele");
await bolumeGit("incele");
const durum = () => sayfa.evaluate(() => ({
  gorunur: !document.getElementById("sonucAlani").hidden,
  mesaj: document.getElementById("yukleMesaj").innerText,
  oyun: document.querySelectorAll("#tOyunlar tbody tr").length,
  kart: document.querySelectorAll("#ozetOlcu .olcu").length,
  cubuk: document.querySelectorAll("#konumCubuklar .yuzdelik-cubuk").length,
  hamle: document.querySelectorAll("#tHamle tbody tr").length,
  sim: document.querySelectorAll("#tSim tbody tr").length,
  rozet: document.getElementById("guvenRozet").innerText,
  metin: document.getElementById("incele").innerText,
}));
const hizli = () => sayfa.evaluate(() => ({
  gorunur: !document.getElementById("sonucAlani").hidden,
  durum: document.getElementById("hizliDurum").innerText,
  sade: document.getElementById("sadeOzet").innerText,
  madde: document.querySelectorAll("#sadeOzet .sade-liste li").length,
  oyuncu: document.getElementById("oyuncuSec").value,
}));
await test("hızlı başlangıç: tanınmayan girdi açıklayıcı hata verir", async () => {
  await sayfa.fill("#hizliGirdi", "bu bir satranç oyunu değil");
  await sayfa.click("#hizliDugme");
  const d = await hizli();
  dogrula(/tanıyamadım/.test(d.durum), d.durum);
});
await test("hızlı başlangıç: örnek bağlantıları sade sonuç kartını doldurur", async () => {
  await sayfa.click('[data-hizli-ornek="tek"]');
  await bekle(400);
  let d = await hizli();
  dogrula(d.gorunur && d.madde >= 3, `madde ${d.madde}`);
  dogrula(/Genel tablo çıkarılamaz/.test(d.sade) && /Ön izleme/.test(d.sade), "tek oyunda genel yargı kurulmamalı: " + d.sade.slice(0, 200));
  dogrula(!/en uç kesiminde/.test(d.sade), "tek oyunda 'uç' yargısı var");
  await sayfa.click('[data-hizli-ornek="coklu"]');
  await bekle(400);
  d = await hizli();
  dogrula(/Genel tablo:/.test(d.sade) && /Olağan aralıkta|Dağılımın ucunda/.test(d.sade), d.sade.slice(0, 200));
  dogrula(!/NaN|undefined/.test(d.sade), "sade özette NaN");
  dogrula(!(await sayfa.$("#paylasDugme")), "örnekte paylaş düğmesi olmamalı");
});
await test("gerçek etiketli model kartı: tek oyunda 'veri yetersiz', çoklu örnekte yüzdelik konum", async () => {
  await sayfa.click('[data-hizli-ornek="tek"]');
  await bekle(400);
  let m = await sayfa.evaluate(() => ({ gizli: document.getElementById("modelKart").hidden, metin: document.getElementById("modelKart").innerText }));
  dogrula(!m.gizli && /Veri yetersiz/.test(m.metin), "tek oyun: " + m.metin.slice(0, 160));
  await sayfa.click('[data-hizli-ornek="coklu"]');
  await bekle(600);
  m = await sayfa.evaluate(() => ({ gizli: document.getElementById("modelKart").hidden, metin: document.getElementById("modelKart").innerText,
    satir: document.querySelectorAll("#modelKart table.tablo tbody tr").length, isaretci: !!document.querySelector("#modelKart .isaretci") }));
  dogrula(!m.gizli && /işaretsiz hesapların %[\d,]+'/.test(m.metin), "çoklu: " + m.metin.slice(0, 200));
  dogrula(/Olağan aralıkta|Dikkat çekici|Çok uç/.test(m.metin), "rozet yok");
  dogrula(m.satir === 5 && m.isaretci, `sinyal satırı ${m.satir}`);
  dogrula(/hüküm değildir/.test(m.metin), "etik uyarı yok");
  dogrula(!/NaN|undefined|null/.test(m.metin), "model kartında NaN/undefined");
});
await test("hızlı başlangıç: kutuya PGN yapıştırılınca da çalışır (Enter ile)", async () => {
  const pgn = await sayfa.evaluate(() => window.ORNEK_OYUNLAR.tekler[0].pgn);
  await sayfa.fill("#hizliGirdi", pgn);
  await sayfa.focus("#hizliGirdi");
  await sayfa.keyboard.press("Enter");
  await bekle(400);
  const d = await hizli();
  dogrula(d.gorunur && /yapıştırılan PGN/.test(d.durum), d.durum);
});
if (process.env.LICHESS === "1") {
  await test("hızlı başlangıç: Lichess oyun bağlantısı (internet)", async () => {
    await sayfa.fill("#hizliGirdi", process.env.LICHESS_OYUN || "https://lichess.org/q7ZvsdUF");
    await sayfa.click("#hizliDugme");
    await sayfa.waitForFunction(() => !document.getElementById("hizliDugme").disabled && !document.querySelector("#hizliDurum .yukleniyor"), null, { timeout: 30000 });
    const d = await hizli();
    dogrula(d.gorunur && /Lichess oyunu/.test(d.durum), d.durum);
    dogrula(!!(await sayfa.$("#paylasDugme")), "paylaş düğmesi yok");
    console.log("       → " + d.sade.split("\n").slice(0, 2).join(" | ").slice(0, 160));
  });
  // Kullanıcı adı akışı otomasyonla sınanmaz: Lichess başsız tarayıcılara 404 döndürür. Elle, gerçek tarayıcıda denenir.
  await test("hızlı başlangıç: olmayan kullanıcı adı anlaşılır hata verir (internet)", async () => {
    await sayfa.fill("#hizliGirdi", "bu_kullanici_kesin_yok_9z8x7q");
    await sayfa.click("#hizliDugme");
    await sayfa.waitForFunction(() => !document.getElementById("hizliDugme").disabled && !document.querySelector("#hizliDurum .yukleniyor"), null, { timeout: 30000 });
    const d = await hizli();
    dogrula(/bulunamadı/.test(d.durum), d.durum);
  });
}
await test("hatalı girdi anlaşılır hata verir, sonuç alanı gizli kalır", async () => {
  await sayfa.fill("#pgnGirdi", "bu bir satranç oyunu değil");
  await sayfa.click("#pgnAnaliz");
  const d = await durum();
  dogrula(!d.gorunur && /bulunamadı/.test(d.mesaj), JSON.stringify(d.mesaj));
});
await test("analizsiz oyun atlanır ve nedeni söylenir", async () => {
  await sayfa.fill("#pgnGirdi", '[Event "Rated Blitz game"]\n[White "a"]\n[Black "b"]\n[WhiteElo "1500"]\n[BlackElo "1500"]\n[TimeControl "300+0"]\n\n1. e4 { [%clk 0:05:00] } e5 { [%clk 0:05:00] } 2. Nf3 { [%clk 0:04:58] } 1-0');
  await sayfa.click("#pgnAnaliz");
  const d = await durum();
  dogrula(!d.gorunur && /0 tanesi/.test(d.mesaj), d.mesaj);
});
await sayfa.click("#tabOrnek");
const ornekSayisi = await sayfa.$$eval("#ornekDugmeler [data-ornek]", (x) => x.length);
await test("örnek oyun düğmeleri listelenir (6 tek + 1 çoklu)", async () => dogrula(ornekSayisi === 7, "düğme " + ornekSayisi));
for (let i = 0; i < ornekSayisi; i++) {
  const ad = await sayfa.$eval(`#ornekDugmeler [data-ornek] >> nth=${i}`, (e) => e.textContent).catch(() => null)
    ?? await sayfa.evaluate((i) => document.querySelectorAll("#ornekDugmeler [data-ornek]")[i].textContent, i);
  await test(`örnek: ${ad}`, async () => {
    await sayfa.evaluate((i) => document.querySelectorAll("#ornekDugmeler [data-ornek]")[i].click(), i);
    await bekle(500);
    const d = await durum();
    dogrula(d.gorunur, "sonuç alanı açılmadı: " + d.mesaj);
    dogrula(d.kart === 8, "özet kartı " + d.kart);
    dogrula(d.cubuk >= 4, "yüzdelik çubuğu " + d.cubuk);
    dogrula(d.hamle > 5, "hamle tablosu " + d.hamle);
    dogrula(d.sim === 7, "simülatör satırı " + d.sim);
    dogrula(!/NaN|undefined|Infinity|\[object/.test(d.metin), "metinde NaN/undefined");
    const g = await grafikDenetle("incele");
    dogrula(g.n === 4 && !g.sorun.length, `grafik ${g.n}: ${g.sorun.join("; ")}`);
    if (i === ornekSayisi - 1) {
      dogrula(d.oyun === 7, "oyun tablosu " + d.oyun);
      dogrula(/Tam değerlendirme/.test(d.rozet), "7 oyunlukta güvenilirlik rozeti: " + d.rozet);
    } else dogrula(/Ön izleme/.test(d.rozet), "tek oyunda ön izleme beklenir: " + d.rozet);
    await ekran(`incele_ornek_${i}`);
  });
}
await test("oyuncu ve oyun seçimi; tablo satırına tıklama", async () => {
  const oyuncular = await sayfa.$$eval("#oyuncuSec option", (o) => o.map((x) => x.value));
  dogrula(oyuncular[0] === "Örnek Oyuncu", "ilk oyuncu " + oyuncular[0]);
  await sayfa.selectOption("#oyuncuSec", oyuncular[1]);
  await bekle(300);
  let d = await durum();
  dogrula(/Ön izleme/.test(d.rozet), "rakip tek oyunda ön izleme olmalı");
  await sayfa.selectOption("#oyuncuSec", oyuncular[0]);
  await bekle(300);
  const oyunlar = await sayfa.$$eval("#oyunSec option", (o) => o.map((x) => x.value));
  dogrula(oyunlar.length === 7, "oyun seçeneği " + oyunlar.length);
  await sayfa.selectOption("#oyunSec", oyunlar[3]);
  await bekle(300);
  const ilk = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gHamle")).data.labels.join());
  await sayfa.click("#tOyunlar tbody tr >> nth=5");
  await bekle(500);
  const ikinci = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gHamle")).data.labels.join());
  dogrula(ilk !== ikinci, "satır tıklaması hamle grafiğini değiştirmedi");
  dogrula(await sayfa.$eval("#oyunSec", (e) => e.value) === "6", "oyun seçimi eşitlenmedi");
});
await test("hamle tablosu: yalnız analiz hamleleri / tüm hamleler", async () => {
  const a = (await durum()).hamle;
  await sayfa.click("#incele details.aciklama:has(#tHamle) > summary");
  dogrula(await sayfa.isVisible("#tHamle"), "hamle tablosu açılmadı");
  await sayfa.uncheck("#yalnizAnaliz");
  const b = (await durum()).hamle;
  await sayfa.check("#yalnizAnaliz");
  dogrula(b > a, `${a} → ${b}`);
});
await test("simülatör: oran arttıkça artık düşer, yönlü yüzdelik yükselir", async () => {
  const oku = () => sayfa.$$eval("#tSim tbody tr", (x) => x.map((r) => [...r.children].map((c) => c.textContent)));
  const ayarla = (v) => sayfa.$eval("#simOran", (e, v) => { e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })); }, v);
  await ayarla(0);
  const s0 = await oku();
  dogrula(s0.every((r) => r[1] === r[2]), "%0'da simülasyon gerçekle aynı olmalı: " + JSON.stringify(s0));
  await ayarla(60);
  const s60 = await oku();
  const sayi = (t) => parseFloat(t.replace("%", "").replace("−", "-").replace(/\./g, "").replace(",", "."));
  dogrula(sayi(s60[3][2]) < sayi(s60[3][1]), "artık düşmedi: " + s60[3].join(" | "));
  dogrula(sayi(s60[6][2]) >= sayi(s60[6][1]), "yönlü yüzdelik düşmüş: " + s60[6].join(" | "));
  dogrula((await sayfa.$eval("#simOranYazi", (e) => e.textContent)) === "%60", "oran yazısı");
  await sayfa.uncheck("#simSure");
  const s60b = await oku();
  dogrula(s60b[2][2] === s60b[2][1], "süre sabitlenmeyince hızlı oran değişmemeli");
  await sayfa.check("#simSure");
  await ayarla(25);
});
await test("CSV ve JSON indirme", async () => {
  const [csv] = await Promise.all([sayfa.waitForEvent("download"), sayfa.click("#csvIndir")]);
  const csvYol = await csv.path();
  const icerik = fs.readFileSync(csvYol, "utf8").split("\n");
  dogrula(csv.suggestedFilename() === "hamle_analizi.csv", csv.suggestedFilename());
  dogrula(icerik[0].startsWith("oyun,ply") && icerik.length > 200, `satır ${icerik.length}`);
  const [js] = await Promise.all([sayfa.waitForEvent("download"), sayfa.click("#jsonIndir")]);
  const j = JSON.parse(fs.readFileSync(await js.path(), "utf8"));
  dogrula(j.ozet && j.anomali && /kanıtı değildir/.test(j.not), "JSON alanları eksik");
});
await test("PGN yapıştırma: 01 test oyunu biçimi", async () => {
  await sayfa.click("#tabYapistir");
  const pgn = await sayfa.evaluate(() => window.ORNEK_OYUNLAR.tekler[2].pgn);
  await sayfa.fill("#pgnGirdi", pgn);
  await sayfa.click("#pgnAnaliz");
  await bekle(400);
  const d = await durum();
  dogrula(d.gorunur && d.oyun === 1 && /1 tanesi/.test(d.mesaj), d.mesaj);
});
await test("dosyadan yükleme (.pgn, birden çok dosya)", async () => {
  const tmp = path.join(fs.mkdtempSync(path.join(process.env.TEMP || "/tmp", "pgn-")), "a.pgn");
  const tmp2 = tmp.replace("a.pgn", "b.pgn");
  const O = await sayfa.evaluate(() => window.ORNEK_OYUNLAR.tekler.map((t) => t.pgn));
  fs.writeFileSync(tmp, O[0]); fs.writeFileSync(tmp2, O[3]);
  await sayfa.setInputFiles("#pgnDosya", [tmp, tmp2]);
  await bekle(600);
  const d = await durum();
  dogrula(d.gorunur && d.oyun === 2, `oyun ${d.oyun}: ${d.mesaj}`);
});
await test("Lichess sekmesi: geçersiz bağlantı uyarısı", async () => {
  await sayfa.click("#tabLichess");
  await sayfa.fill("#lichessGirdi", "merhaba dünya");
  await sayfa.click("#lichessGetir");
  await bekle(200);
  const d = await durum();
  dogrula(/Geçerli bir Lichess/.test(d.mesaj), d.mesaj);
});
if (process.env.LICHESS === "1") {
  await test("Lichess: canlı oyun indirme (internet)", async () => {
    await sayfa.fill("#lichessGirdi", process.env.LICHESS_OYUN || "https://lichess.org/q7ZvsdUF");
    await sayfa.click("#lichessGetir");
    await sayfa.waitForFunction(() => !document.getElementById("lichessGetir").disabled, null, { timeout: 30000 });
    const d = await durum();
    dogrula(/oyun yüklendi|bulunamadı|istek sınırı/.test(d.mesaj), d.mesaj);
    console.log("       → " + d.mesaj.replace(/\s+/g, " ").slice(0, 160));
  });
}
await test("temizle düğmesi sonucu gizler", async () => {
  await sayfa.click("#tabYapistir");
  await sayfa.click("#pgnTemizle");
  const d = await durum();
  dogrula(!d.gorunur && d.mesaj === "", JSON.stringify(d.mesaj));
});
await test("tema değişince inceleme grafikleri yeniden çizilir", async () => {
  await sayfa.click("#tabOrnek");
  await sayfa.evaluate(() => document.querySelector('#ornekDugmeler [data-ornek="coklu"]').click());
  await bekle(400);
  const once = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gEval")).data.datasets[0].borderColor);
  await sayfa.click('[data-tema-sec="koyu"]');
  await bekle(400);
  const sonra = await sayfa.evaluate(() => window.Chart.getChart(document.getElementById("gEval")).data.datasets[0].borderColor);
  dogrula(once !== sonra, `renk aynı kaldı: ${once}`);
  await ekran("koyu_incele_coklu");
  await sayfa.click('[data-tema-sec="acik"]');
  await bekle(300);
  await ekran("acik_incele_coklu");
});
await test("konsolda hata yok", async () => dogrula(konsol.length === 0, konsol.join(" | ")));

console.log("\n5) Mobil görünüm (390×844)");
const mobil = await baglam.newPage();
await mobil.setViewportSize({ width: 390, height: 844 });
mobil.on("pageerror", (e) => konsol.push("mobil pageerror: " + e.message));
await mobil.goto(ADRES + "#genel");
await mobil.waitForFunction(() => window.Uygulama);
await bekle(400);
await test("menü düğmesi görünür, kenar çubuğu kapalı", async () => {
  dogrula(await mobil.isVisible("#menuDugme"), "menü düğmesi görünmüyor");
  const x = await mobil.$eval("#kenar", (e) => e.getBoundingClientRect().right);
  dogrula(x <= 1, "kenar çubuğu açık: " + x);
});
await test("menü açılır, bölüm seçilince kapanır", async () => {
  await mobil.click("#menuDugme");
  await bekle(300);
  dogrula(await mobil.evaluate(() => document.body.classList.contains("menu-acik")), "açılmadı");
  await mobil.click('.kenar a[data-bolum="deney"]');
  await bekle(400);
  const r = await mobil.evaluate(() => [document.body.classList.contains("menu-acik"), document.querySelector(".bolum.etkin").id]);
  dogrula(!r[0] && r[1] === "deney", JSON.stringify(r));
});
for (const b of BOLUMLER) {
  await test(`mobil ${b}: yatay taşma yok`, async () => {
    await mobil.evaluate((b) => { location.hash = b; }, b);
    await bekle(450);
    if (b === "incele") { await mobil.click("#tabOrnek"); await mobil.evaluate(() => document.querySelector('#ornekDugmeler [data-ornek="coklu"]').click()); await bekle(500); }
    const r = await mobil.evaluate(() => {
      const w = document.documentElement.clientWidth;
      const tasan = [...document.querySelectorAll(".bolum.etkin *")].filter((e) => {
        if (e.closest(".tablo-kap, .isi-tablo, pre, .sekmeler")) return false;
        const k = e.getBoundingClientRect();
        return k.width > 0 && k.right > w + 2;
      }).map((e) => e.tagName.toLowerCase() + (e.id ? "#" + e.id : e.className ? "." + String(e.className).split(" ")[0] : ""));
      return { genis: document.documentElement.scrollWidth, w, tasan: tasan.slice(0, 5) };
    });
    dogrula(r.genis <= r.w + 1 && !r.tasan.length, `sayfa ${r.genis}px > ${r.w}px; taşan: ${r.tasan.join(", ")}`);
    if (ekranKlasoru) await mobil.screenshot({ path: path.join(ekranKlasoru, `mobil_${b}.png`), fullPage: false });
  });
}

console.log("\n6) Yazdırma (PDF) görünümü");
await test("yazdırma stilinde menü gizli, içerik görünür", async () => {
  await sayfa.emulateMedia({ media: "print" });
  const r = await sayfa.evaluate(() => [getComputedStyle(document.querySelector(".kenar")).display, getComputedStyle(document.querySelector(".bolum.etkin")).display]);
  await sayfa.emulateMedia({ media: "screen" });
  dogrula(r[0] === "none" && r[1] !== "none", JSON.stringify(r));
});

await test("tüm test boyunca konsol hatası yok", async () => dogrula(konsol.length === 0, konsol.slice(0, 5).join(" | ")));
await tarayici.close();
console.log(`\nSonuç: ${gecti} geçti, ${kaldi} kaldı${kaldi ? "\nKalanlar: " + hatalar.join(" · ") : ""}`);
process.exit(kaldi ? 1 : 0);
