/* Proje sonuç bölümleri: genel bakış, veri, keşif, model, deney, derin öğrenme, Türkiye, sözlük. */
(function () {
  "use strict";
  const A = window.Arac, V = window.PROJE_VERI, T = V.tablolar, M = window.Motor;
  const HIZLAR = ["Bullet", "Blitz", "Classical"];
  const KOVALAR = [1000, 1200, 1400, 1600, 1800, 2000, 2200];
  const kovaAd = (k) => (k === 1000 ? "<1200" : k === 2200 ? "≥2200" : `${k}–${k + 199}`);
  const durum = { kesifOlcut: "hizli_oran", kesifHiz: [...HIZLAR], iyiHiz: "Blitz", naifHiz: "Bullet", mlibHiz: "Bullet",
    deneySen: "B", deneyOran: 0.25, deneyOlcut: "auc", deneySen2: "B", adaletSkor: "MLlib yönlü (beklenenden iyi)", adaletOlcut: "fpr", derinSen: "B" };
  const SEN = { A: "A: yalnız hamle kalitesi", B: "B: hamle + sabit süre" };
  const SKOR_KISA = {
    "MLlib yönlü (beklenenden iyi)": "MLlib yönlü", "MLlib anomali skoru (mesafe)": "MLlib mesafe",
    "naif: düşük ortalama kayıp": "Naif: düşük kayıp", "naif: hızlı hamle oranı": "Naif: hızlı hamle",
    "Transformer: beklenenden iyi (z)": "Transformer",
  };
  const kisa = (s) => SKOR_KISA[s] || s;
  const bul = (t, f) => t.find(f) || {};

  function olcuKart(kap, kartlar) {
    const el = document.getElementById(kap);
    if (!el) return;
    el.innerHTML = kartlar.map((k) => `<div class="olcu${k.vurgu ? " vurgulu" : ""}"><div class="ad">${k.ad}</div><div class="deger">${k.deger}</div>${k.alt ? `<div class="alt">${k.alt}</div>` : ""}</div>`).join("");
  }

  // ================================================================ 1. genel
  function genel() {
    const yonlu = bul(T.auc_tpr, (r) => r.senaryo === SEN.B && r.hile_orani === 0.25 && r.skor.startsWith("MLlib yönlü"));
    const tosY = bul(T.tos_auc, (r) => r.skor === "MLlib yönlü");
    const tosN = bul(T.tos_auc, (r) => r.skor.startsWith("naif"));
    const fpr = T.adalet_fpr_tpr.filter((r) => r.skor.startsWith("MLlib yönlü")).map((r) => r.fpr);
    olcuKart("genelOlcu", [
      { ad: "Taranan dereceli oyun", deger: "1.365.617", alt: "2017-05 · ayın ilk 400 MB'ı" },
      { ad: "Analizli ve saatli oyun", deger: "113.832", alt: "%8,3 · 7.294.136 hamle" },
      { ad: "Sentetik hile yakalama (AUC)", deger: A.sayi(yonlu.auc, 2), alt: "MLlib yönlü · %25 motor hamlesi", vurgu: true },
      { ad: "Lichess ToS ile uyum (AUC)", deger: A.sayi(tosY.auc, 2), alt: `[${A.sayi(tosY.auc_alt, 2)}–${A.sayi(tosY.auc_ust, 2)}] · gerçek işaretler`, vurgu: true },
      { ad: "Naif hız kuralı (ToS AUC)", deger: A.sayi(tosN.auc, 2), alt: "şanstan kötü: işaretliler daha yavaş" },
      { ad: "Yanlış alarm, gruplar arası", deger: `${A.yuzde(Math.min(...fpr), 1)}–${A.yuzde(Math.max(...fpr), 1).slice(1)}`, alt: "hedef %5 · MLlib yönlü skor" },
      { ad: "Skorlanan oyuncu × hız", deger: "4.341", alt: "en az 5 oyun, 200 hamle" },
      { ad: "Transformer reyting hatası", deger: "183", alt: "puan (MAE) · temel çizgi 220" },
    ]);
    const bulgular = [
      { b: "Hızlı karar = motor değil", m: "Güçlü oyuncular daha hızlı oynar; hızlı hamle oranı Blitz'de reytingle %22'den %49'a çıkar. Mutlak hıza bakan kural reytingi ölçer.", l: "#kesif" },
      { b: "Bağlama göre değerlendirme işe yarıyor", m: "Beklenen kayıp modeli ve reytinge koşullu z-skor, sentetik hileyi %25 motor hamlesinde AUC 0,89–0,92 ile yakalıyor.", l: "#deney" },
      { b: "Yanlış alarmlar gruplara eşit dağılıyor", m: "Temiz oyuncularda yanlış alarm oranı her hız ve reyting grubunda %2,3–6,6 (hedef %5). Zayıf nokta: yüksek reytingli Blitz ve Classical'da yakalama düşük.", l: "#deney" },
      { b: "Gerçek veriyle mütevazı ama anlamlı uyum", m: "Lichess'in kendi kural ihlali işaretleriyle AUC 0,63; naif hız kuralı 0,40 ile ters yönde.", l: "#turkiye" },
      { b: "Daha karmaşık model daha iyi değil", m: "Transformer reytingi en iyi tahmin eden model (MAE 183) ama hile tespitinde MLlib'den zayıf (AUC 0,67).", l: "#derin" },
    ];
    document.getElementById("genelBulgu").innerHTML = bulgular.map((x, i) =>
      `<div class="kart bulgu" style="margin:0"><div class="numara">${i + 1}</div><div><h4>${x.b}</h4><p>${x.m}</p><a href="${x.l}">Ayrıntı →</a></div></div>`).join("");
    const hat = [
      ["01", "Veri hattı", "zstd akış ayrıştırma, anonimleştirme, Parquet", "veri"],
      ["02", "Keşif", "CPL ve süre, reytinge koşullu dağılımlar, HLL, CMS", "kesif"],
      ["03", "MLlib", "GBT beklenen kayıp, KMeans anomali", "model"],
      ["04", "Hile deneyi", "Sentetik hile, AUC, FPR, adalet", "deney"],
      ["05", "Derin öğrenme", "Transformer ile reyting tahmini", "derin"],
      ["06", "Türkiye", "FIDE, Lichess API, ToS doğrulama", "turkiye"],
    ];
    document.getElementById("genelHat").innerHTML = hat.map((h) =>
      `<button class="hat-adim" type="button" data-git="${h[3]}"><span class="no">NOTEBOOK ${h[0]}</span><b>${h[1]}</b><span>${h[2]}</span></button>`).join("");
    A.$$("#genelHat [data-git]").forEach((b) => b.addEventListener("click", () => (location.hash = b.dataset.git)));
  }

  // ================================================================ 2. veri
  function veri() {
    olcuKart("veriOlcu", [
      { ad: "Taranan oyun", deger: "1.365.617", alt: "ayın ilk 400 MB'ı" },
      { ad: "Tutulan (eval + saat)", deger: "113.832", alt: "%8,3" },
      { ad: "Hamle satırı", deger: "7.294.136", alt: "eksik eval %0,49 · eksik saat %0" },
      { ad: "Ayrıştırma süresi", deger: "57 sn", alt: "Parquet: 39 MB" },
    ]);
    const hiz = [["Blitz", 43935], ["Classical", 41521], ["Bullet", 26525], ["UltraBullet", 1851]];
    A.grafik("gHizDagilim", {
      type: "doughnut",
      data: { labels: hiz.map((h) => h[0]), datasets: [{ data: hiz.map((h) => h[1]), backgroundColor: hiz.map((h, i) => (h[0] === "UltraBullet" ? A.seri(4) : A.hizRenk(h[0]))), borderColor: A.css("--yuzey"), borderWidth: 2 }] },
      options: { cutout: "58%", plugins: { legend: { position: "right" }, tooltip: { callbacks: { label: (c) => ` ${c.label}: ${A.sayi(c.raw)} oyun (${A.yuzde(c.raw / 113832)})` } } } },
    });
    const sure = { UltraBullet: [0, 0, 1, 2], Bullet: [0, 1, 4, 10], Blitz: [1, 3, 13, 37], Classical: [2, 7, 32, 97] };
    A.grafik("gSureYuzdelik", {
      type: "bar",
      data: { labels: Object.keys(sure), datasets: ["%10", "%50 (medyan)", "%90", "%99"].map((ad, i) => ({ label: ad, data: Object.values(sure).map((v) => v[i]), backgroundColor: A.saydam(A.seri(i === 1 ? 0 : 5), 0.35 + i * 0.18) })) },
      options: { scales: { y: A.eksen("Saniye", { type: "logarithmic", min: 0.5, ticks: { callback: (v) => ([1, 2, 5, 10, 20, 50, 100].includes(v) ? v : "") } }), x: A.eksen("") },
        plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.raw} sn` } } } },
    });
    A.tablo("tHll", [{ ad: "Hız", alan: "h" }, { ad: "Tam sayım", alan: "t", sayi: true }, { ad: "HLL tahmini", alan: "e", sayi: true }, { ad: "Hata", alan: "f", sayi: true }], [
      { h: "UltraBullet", t: "974", e: "992", f: "+%1,85" }, { h: "Classical", t: "30.501", e: "30.883", f: "+%1,25" },
      { h: "Bullet", t: "12.336", e: "12.326", f: "−%0,08" }, { h: "Blitz", t: "32.181", e: "32.207", f: "+%0,08" },
      { h: "<b>Toplam</b>", t: "<b>66.197</b>", e: "<b>67.107</b>", f: "<b>+%1,37</b>" }]);
    const ac = [["Van't Kruijs Açılışı", 2028], ["İskandinav: Mieses-Kotroc", 1833], ["Sicilya Savunması", 1613], ["Modern Savunma", 1542], ["Fransız: At Varyantı", 1464],
      ["Sicilya: Bowdler Atağı", 1462], ["Caro-Kann Savunması", 1451], ["Horwitz Savunması", 1266], ["İskandinav Savunması", 1261], ["Owen Savunması", 1124],
      ["Vezir Piyonu: Chigorin", 1123], ["İskoç Oyunu", 1121], ["Philidor Savunması #3", 1071], ["Hint Oyunu", 1034], ["Vezir Piyonu: Mason Atağı", 1010]];
    A.grafik("gAcilis", {
      type: "bar",
      data: { labels: ac.map((a) => a[0]), datasets: [{ label: "Oyun (CMS tahmini = tam sayım)", data: ac.map((a) => a[1]), backgroundColor: A.saydam(A.seri(0), 0.75), borderRadius: 4 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: A.eksen("Oyun sayısı"), y: A.eksen("", { grid: { display: false }, ticks: { font: { size: 11.5 } } }) } },
    });
  }

  // ================================================================ 3. keşif
  const OLCUT = {
    hizli_oran: { ad: "Hızlı hamle oranı", yuzde: true }, kayip_ort: { ad: "Ortalama kayıp (cp)" }, sure_med: { ad: "Medyan süre (sn)" },
    iyi_oran: { ad: "İyi hamle oranı", yuzde: true }, kor_sure_kayip: { ad: "Süre–kayıp korelasyonu", ondalik: 3 },
  };
  function kesifCiz() {
    const o = OLCUT[durum.kesifOlcut];
    A.grafik("gKesif", {
      type: "line",
      data: { labels: KOVALAR.map(kovaAd), datasets: durum.kesifHiz.map((h) => ({
        label: h, data: KOVALAR.map((k) => bul(T.hiz_kova, (r) => r.hiz === h && r.elo_kova === k)[durum.kesifOlcut] ?? null),
        borderColor: A.hizRenk(h), backgroundColor: A.hizRenk(h), tension: 0.25, pointRadius: 4, borderWidth: 2.5 })) },
      options: { interaction: { mode: "index", intersect: false },
        scales: { y: o.yuzde ? A.yuzdeEksen(o.ad) : A.eksen(o.ad), x: A.eksen("Reyting kovası") },
        plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${o.yuzde ? A.yuzde(c.raw) : A.sayi(c.raw, o.ondalik ?? 1)}` } } } },
    });
    const notlar = {
      hizli_oran: "Her hız türünde güçlü oyuncular belirgin biçimde daha hızlı oynar. Bu, hız tabanlı her kuralın aslında reytingi ölçeceği anlamına gelir.",
      kayip_ort: "Ortalama kayıp reytingle tutarlı biçimde azalır: Blitz'de 113 cp'den 49 cp'ye, Classical'da 125 cp'den 41 cp'ye.",
      sure_med: "Medyan süre hız türüne çok bağlıdır (Bullet 1–2 sn, Classical 7–10 sn); her ölçüt hız türü içinde değerlendirilmelidir.",
      iyi_oran: "Motorun en iyi hamlesine çok yakın hamlelerin oranı reytingle artar; güçlü bir oyuncunun 'motor gibi' görünmesi doğaldır.",
      kor_sure_kayip: "Her hücrede pozitif: uzun düşünülen hamleler zor pozisyonlardadır ve daha çok hata içerir.",
    };
    document.getElementById("kesifNot").textContent = notlar[durum.kesifOlcut];
  }
  function iyiCiz() {
    const satir = KOVALAR.map((k) => bul(T.hiz_kova, (r) => r.hiz === durum.iyiHiz && r.elo_kova === k));
    A.grafik("gIyi", {
      type: "bar",
      data: { labels: KOVALAR.map(kovaAd), datasets: [
        { label: "Yavaş hamleler (> 2 sn)", data: satir.map((r) => r.iyi_yavas), backgroundColor: A.saydam(A.seri(5), 0.55), borderRadius: 3 },
        { label: "Hızlı hamleler (≤ 2 sn)", data: satir.map((r) => r.iyi_hizli), backgroundColor: A.seri(1), borderRadius: 3 }] },
      options: { scales: { y: A.yuzdeEksen("İyi hamle oranı", { min: 0 }), x: A.eksen("") }, plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${A.yuzde(c.raw)}` } } } },
    });
  }
  function naifCiz() {
    const satir = KOVALAR.map((k) => bul(T.naif_vs_kosullu, (r) => r.hiz === durum.naifHiz && r.elo_kova === k));
    A.grafik("gNaif", {
      type: "bar",
      data: { labels: KOVALAR.map(kovaAd), datasets: [
        { label: "Naif kural", data: satir.map((r) => r.naif ?? null), backgroundColor: A.css("--tehlike"), borderRadius: 3 },
        { label: "Reytinge koşullu", data: satir.map((r) => r.kosullu ?? null), backgroundColor: A.seri(0), borderRadius: 3 }] },
      options: { scales: { y: A.yuzdeEksen("İşaretlenen oyuncu oranı", { min: 0 }), x: A.eksen("") },
        plugins: { referans: { deger: 0.1, etiket: "%10" }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${A.yuzde(c.raw)} (n = ${satir[c.dataIndex].n_oyuncu ?? "?"})` } } } },
    });
  }
  function kesif() {
    const sel = document.getElementById("kesifOlcut");
    sel.value = durum.kesifOlcut;
    sel.onchange = () => { durum.kesifOlcut = sel.value; kesifCiz(); };
    A.cokluSecimKur(document.getElementById("kesifHiz"), HIZLAR.map((h) => ({ deger: h, ad: h })), durum.kesifHiz, (s) => { durum.kesifHiz = HIZLAR.filter((h) => s.includes(h)); kesifCiz(); });
    A.secimKur(document.getElementById("iyiHiz"), HIZLAR.map((h) => ({ deger: h, ad: h })), durum.iyiHiz, (v) => { durum.iyiHiz = v; iyiCiz(); });
    A.secimKur(document.getElementById("naifHiz"), HIZLAR.map((h) => ({ deger: h, ad: h })), durum.naifHiz, (v) => { durum.naifHiz = v; naifCiz(); });
    kesifCiz(); iyiCiz(); naifCiz();
  }

  // ================================================================ 4. model
  const OZ_AD = { elo: "Reyting", ply: "Hamle sırası", abs_e: "Konum dengesi |değerlendirme|", log_sure: "Harcanan süre (log)", kalan_log: "Kalan süre (log)", hiz_onehot_0: "Hız türü: Blitz", hiz_onehot_1: "Hız türü: Classical" };
  const hesap = { elo: 1600, ply: 30, abs_e: 60, sure: 8, kalan: 180, hiz: "Blitz" };
  function hesapla() {
    const hv = M.hizVektoru(hesap.hiz);
    const y = M.gbtTahmin([hesap.elo, hesap.ply, hesap.abs_e, Math.log1p(hesap.sure), Math.log1p(hesap.kalan), hv[0], hv[1]]);
    const ref = M.hamleReferansi(hesap.hiz, hesap.elo);
    document.getElementById("hesapSonuc").textContent = `${A.sayi(Math.expm1(y), 1)} cp`;
    document.getElementById("hesapAlt").innerHTML = `log ölçeğinde ${A.sayi(y, 3)} · bu kovada gerçekleşen ortalama kayıp ${ref ? A.sayi(ref.kayip_ort, 0) + " cp, medyan " + A.sayi(ref.kayip_med, 0) + " cp" : "–"}. Model tipik (medyana yakın) kaybı tahmin eder; ortalamayı büyük hatalar yukarı çeker.`;
  }
  function model() {
    olcuKart("modelOlcu", [
      { ad: "Test R² (log kayıp)", deger: A.sayi(V.kmeans.r2, 3), alt: "tek hamle doğası gereği gürültülü" },
      { ad: "Test RMSE", deger: A.sayi(V.kmeans.rmse, 3), alt: "sabit tahmin tabanı 1,866" },
      { ad: "GBT", deger: "30 ağaç", alt: "derinlik 5 · 1.890 düğüm · 5,09 M hamle" },
      { ad: "KMeans", deger: "k = 4", alt: `uç eşiği (genel %95): ${A.sayi(V.kmeans.uc_esigi, 2)}` },
    ]);
    const onem = Object.entries(V.gbt.onem).sort((a, b) => b[1] - a[1]);
    A.grafik("gOnem", {
      type: "bar",
      data: { labels: onem.map((o) => OZ_AD[o[0]] || o[0]), datasets: [{ data: onem.map((o) => o[1]), backgroundColor: onem.map((_, i) => A.saydam(A.seri(0), 0.9 - i * 0.1)), borderRadius: 4 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` ${A.yuzde(c.raw)}` } } }, scales: { x: A.yuzdeEksen("Önem"), y: A.eksen("", { grid: { display: false } }) } },
    });
    const kaydirici = [
      ["elo", "Reyting", 800, 2600, 50, (v) => A.sayi(v)], ["ply", "Hamle sırası (yarım hamle)", 11, 120, 1, (v) => `${v} (${Math.ceil(v / 2)}. hamle)`],
      ["abs_e", "Konum dengesi |değerlendirme|", 0, 1000, 10, (v) => `${A.sayi(v / 100, 1)} piyon`], ["sure", "Harcanan süre", 0, 120, 1, (v) => `${v} sn`],
      ["kalan", "Kalan süre", 0, 900, 5, (v) => A.sure(v)],
    ];
    const kap = document.getElementById("hesaplayici");
    kap.innerHTML = kaydirici.map(([k, ad, mn, mx, adim]) =>
      `<label class="kontrol"><span>${ad}: <b id="hk_${k}_d"></b></span><input type="range" id="hk_${k}" min="${mn}" max="${mx}" step="${adim}" value="${hesap[k]}"></label>`).join("") +
      `<label class="kontrol"><span>Hız türü</span><select id="hk_hiz">${HIZLAR.map((h) => `<option ${h === hesap.hiz ? "selected" : ""}>${h}</option>`).join("")}</select></label>`;
    kaydirici.forEach(([k, , , , , f]) => {
      const el = document.getElementById("hk_" + k), d = document.getElementById(`hk_${k}_d`);
      const g = () => { hesap[k] = +el.value; d.textContent = f(hesap[k]); hesapla(); };
      el.addEventListener("input", g); d.textContent = f(hesap[k]);
    });
    document.getElementById("hk_hiz").addEventListener("change", (e) => { hesap.hiz = e.target.value; hesapla(); });
    hesapla();

    const OZ = [["art_ort", "Artık (beklenenden iyi ↓)"], ["log_sure_std", "Süre tutarsızlığı"], ["hizli_oran", "Hızlı hamle oranı"], ["kor_sure_hata", "Süre–hata ilişkisi"]];
    A.tablo("tKume", [{ ad: "Küme", alan: "k" }, ...OZ.map(([c, ad], j) => ({ ad, sayi: true, sinif: "isi", fn: (r) => `<span style="display:inline-block;min-width:54px;padding:2px 6px;border-radius:5px;background:${r.z[j] >= 0 ? A.saydam(A.css("--isaret") || "#e07a3f", Math.min(0.55, Math.abs(r.z[j]) * 0.45)) : A.saydam(A.seri(0), Math.min(0.55, Math.abs(r.z[j]) * 0.45))}">${A.isaretli(r.z[j], 2)}</span>` })),
      { ad: "Oyuncu", alan: "n", sayi: true }, { ad: "Profil", alan: "p" }],
      V.kmeans.merkez.map((z, i) => ({ k: `Küme ${i}`, z, n: A.sayi(V.genel.kume_boyut[i]), p: ["Beklenenden kötü, hızlı, süre–hata ilişkisi güçlü", "Süresi düzensiz, yavaş", "Hızlı, süre–hata ilişkisi zayıf", "<b>Beklenenden iyi, süresi tutarlı</b>"][i] })));

    A.secimKur(document.getElementById("mlibHiz"), HIZLAR.map((h) => ({ deger: h, ad: h })), durum.mlibHiz, (v) => { durum.mlibHiz = v; mlibCiz(); });
    mlibCiz();
    A.grafik("gArtik", {
      type: "bar",
      data: { labels: KOVALAR.map(kovaAd), datasets: HIZLAR.map((h) => ({ label: h, data: KOVALAR.map((k) => bul(T.artik_kontrol, (r) => r.hiz === h && r.elo_kova === k).art_ort_ort ?? null), backgroundColor: A.hizRenk(h), borderRadius: 3 })) },
      options: { scales: { y: A.eksen("Ortalama artık (log)", { suggestedMin: -0.2, suggestedMax: 0.2 }), x: A.eksen("") }, plugins: { referans: { deger: 0 } } },
    });
  }
  function mlibCiz() {
    const satir = KOVALAR.map((k) => bul(T.naif_vs_mlib, (r) => r.hiz === durum.mlibHiz && r.elo_kova === k));
    A.grafik("gMlib", {
      type: "bar",
      data: { labels: KOVALAR.map(kovaAd), datasets: [
        { label: "Naif hız kuralı", data: satir.map((r) => r.naif_hiz_kurali ?? null), backgroundColor: A.css("--tehlike"), borderRadius: 3 },
        { label: "MLlib anomali skoru", data: satir.map((r) => r.mlib_skoru ?? null), backgroundColor: A.seri(0), borderRadius: 3 }] },
      options: { scales: { y: A.yuzdeEksen("En üst %10'a giren oyuncu", { min: 0 }), x: A.eksen("") }, plugins: { referans: { deger: 0.1, etiket: "%10" } } },
    });
  }

  // ================================================================ 5. deney
  function deneySatirlari(sen, oran) {
    const s = T.auc_tpr.filter((r) => r.senaryo === SEN[sen] && r.hile_orani === oran);
    const tr = T.transformer_auc.find((r) => r.senaryo === SEN[sen] && r.hile_orani === oran && r.skor.startsWith("Transformer"));
    return [...s, ...(tr ? [tr] : [])].sort((a, b) => b.auc - a.auc);
  }
  function deneyCiz() {
    const s = deneySatirlari(durum.deneySen, durum.deneyOran);
    const ol = { auc: ["AUC", "auc"], tpr5: ["Yakalama oranı (FPR %5'te)", "tpr_fpr5"], tpr1: ["Yakalama oranı (FPR %1'de)", "tpr_fpr1"] }[durum.deneyOlcut];
    A.grafik("gDeney", {
      type: "bar",
      data: { labels: s.map((r) => kisa(r.skor)), datasets: [{ label: ol[0], data: s.map((r) => r[ol[1]]),
        backgroundColor: s.map((r) => (r.skor.startsWith("naif") ? A.saydam(A.css("--tehlike"), 0.75) : r.skor.startsWith("Transformer") ? A.seri(3) : A.seri(0))),
        hata: durum.deneyOlcut === "auc" ? s.map((r) => [r.auc_alt, r.auc_ust]) : undefined, borderRadius: 4 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false }, referans: durum.deneyOlcut === "auc" ? { deger: 0.5, eksen: "x", etiket: "şans" } : {},
        tooltip: { callbacks: { label: (c) => { const r = s[c.dataIndex]; return durum.deneyOlcut === "auc" ? ` AUC ${A.sayi(r.auc, 3)} [${A.sayi(r.auc_alt, 3)}–${A.sayi(r.auc_ust, 3)}]` : ` ${A.yuzde(c.raw)}`; } } } },
        scales: { x: durum.deneyOlcut === "auc" ? A.eksen("AUC", { min: 0.3, max: 1 }) : A.yuzdeEksen(ol[0], { min: 0, max: 1 }), y: A.eksen("", { grid: { display: false } }) } },
    });
    const en = s[0];
    document.getElementById("deneyNot").innerHTML = `Senaryo ${durum.deneySen}, hamlelerin %${Math.round(durum.deneyOran * 100)}'i motor: en güçlü skor <b>${kisa(en.skor)}</b> (AUC ${A.sayi(en.auc, 2)}, FPR %5'te yakalama ${A.yuzde(en.tpr_fpr5, 0)}). Hata çubukları %95 bootstrap güven aralığı. Transformer satırı farklı bir oyuncu kümesinde (çapraz uydurma) ölçüldü.`;
  }
  function deneyCizgiCiz() {
    const skorlar = ["MLlib yönlü (beklenenden iyi)", "MLlib anomali skoru (mesafe)", "naif: düşük ortalama kayıp", "naif: hızlı hamle oranı"];
    const oranlar = [0.1, 0.25, 0.5];
    const ds = skorlar.map((sk, i) => ({ label: kisa(sk), data: oranlar.map((o) => bul(T.auc_tpr, (r) => r.senaryo === SEN[durum.deneySen2] && r.hile_orani === o && r.skor === sk).auc),
      borderColor: sk.startsWith("naif") ? (i === 3 ? A.css("--tehlike") : A.seri(1)) : A.seri(i === 0 ? 0 : 2), backgroundColor: "transparent", borderDash: sk.startsWith("naif") ? [6, 4] : [], tension: 0.2, pointRadius: 4, borderWidth: 2.4 }));
    ds.push({ label: "Transformer", data: oranlar.map((o) => bul(T.transformer_auc, (r) => r.senaryo === SEN[durum.deneySen2] && r.hile_orani === o && r.skor.startsWith("Transformer")).auc), borderColor: A.seri(3), tension: 0.2, pointRadius: 4, borderWidth: 2.4 });
    A.grafik("gDeneyCizgi", {
      type: "line", data: { labels: ["%10", "%25", "%50"], datasets: ds },
      options: { interaction: { mode: "index", intersect: false }, scales: { y: A.eksen("AUC", { min: 0.3, max: 1 }), x: A.eksen("Motor hamlesiyle değiştirilen hamle oranı") }, plugins: { referans: { deger: 0.5, etiket: "şans" } } },
    });
  }
  function adaletCiz() {
    const gruplar = ["düşük (<1400)", "orta (1400-1799)", "yüksek (≥1800)"];
    const kaynak = durum.adaletSkor === "Transformer" ? T.transformer_adalet : T.adalet_fpr_tpr.filter((r) => r.skor === durum.adaletSkor);
    const ol = durum.adaletOlcut;
    const hucre = (h, g) => kaynak.find((r) => r.hiz === h && r.grup === g);
    const deger = (r) => (r ? r[ol] : null);
    const renk = (v) => (v === null ? "transparent" : ol === "fpr" ? A.isiRenk(Math.abs(v - 0.05), 0, 0.08, false) : A.isiRenk(v, 0, 0.7, true));
    const kap = document.getElementById("tAdalet");
    kap.innerHTML = `<table class="tablo isi-tablo"><thead><tr><th>Hız türü</th>${gruplar.map((g) => `<th class="sayi">${g.replace("-", "–")}</th>`).join("")}</tr></thead><tbody>${HIZLAR.map((h) =>
      `<tr><td><b>${h}</b></td>${gruplar.map((g) => { const r = hucre(h, g); const v = deger(r); return `<td class="isi" style="background:${renk(v)}">${A.yuzde(v, 1)}<br><span style="font-weight:400;font-size:11.5px;color:var(--metin-soluk)">n = ${r ? (ol === "fpr" ? r.n_temiz : r.n_hileci) : "–"}</span></td>`; }).join("")}</tr>`).join("")}</tbody></table>`;
    const tum = kaynak.map((r) => r[ol]);
    document.getElementById("adaletAciklama").innerHTML = ol === "fpr"
      ? `<b>Yanlış alarm oranı</b> (temiz oyuncuların eşiği aşan payı): ${A.yuzde(Math.min(...tum))} – ${A.yuzde(Math.max(...tum))}. Yeşil = hedef %5'e yakın, kırmızı = uzak.`
      : `<b>Yakalama oranı</b> (sentetik hilecilerin eşiği aşan payı): ${A.yuzde(Math.min(...tum), 0)} – ${A.yuzde(Math.max(...tum), 0)}. Yeşil = yüksek, kırmızı = düşük.`;
  }
  function deney() {
    A.secimKur(document.getElementById("deneySen"), [{ deger: "A", ad: "A · yalnız hamle" }, { deger: "B", ad: "B · hamle + süre" }], durum.deneySen, (v) => { durum.deneySen = v; deneyCiz(); });
    A.secimKur(document.getElementById("deneyOran"), [0.1, 0.25, 0.5].map((o) => ({ deger: o, ad: `%${o * 100}` })), durum.deneyOran, (v) => { durum.deneyOran = v; deneyCiz(); });
    A.secimKur(document.getElementById("deneyOlcut"), [{ deger: "auc", ad: "AUC" }, { deger: "tpr5", ad: "TPR @ FPR %5" }, { deger: "tpr1", ad: "TPR @ FPR %1" }], durum.deneyOlcut, (v) => { durum.deneyOlcut = v; deneyCiz(); });
    A.secimKur(document.getElementById("deneySen2"), [{ deger: "A", ad: "Senaryo A" }, { deger: "B", ad: "Senaryo B" }], durum.deneySen2, (v) => { durum.deneySen2 = v; deneyCizgiCiz(); });
    A.secimKur(document.getElementById("adaletSkor"), [{ deger: "MLlib yönlü (beklenenden iyi)", ad: "MLlib yönlü" }, { deger: "naif: hızlı hamle oranı", ad: "Naif hız" }, { deger: "Transformer", ad: "Transformer" }], durum.adaletSkor, (v) => { durum.adaletSkor = v; adaletCiz(); });
    A.secimKur(document.getElementById("adaletOlcut"), [{ deger: "fpr", ad: "Yanlış alarm (FPR)" }, { deger: "tpr", ad: "Yakalama (TPR)" }], durum.adaletOlcut, (v) => { durum.adaletOlcut = v; adaletCiz(); });
    deneyCiz(); deneyCizgiCiz(); adaletCiz();
    A.tablo("tBant", [{ ad: "Skor", fn: (r) => kisa(r.skor) }, { ad: "Analiz hamlesi", alan: "bant" }, { ad: "Temiz", alan: "n_temiz", sayi: true }, { ad: "Yanlış alarm (FPR)", fn: (r) => A.yuzde(r.fpr), sayi: true }, { ad: "Hileci", alan: "n_hileci", sayi: true }, { ad: "Yakalama (TPR)", fn: (r) => A.yuzde(r.tpr), sayi: true }], T.hamle_bandi);
  }

  // ================================================================ 6. derin
  function derin() {
    const mae = T.reyting_mae;
    A.grafik("gMae", {
      type: "bar",
      data: { labels: mae.map((r) => r.model.replace("Transformer, hamle kimliği YOK", "Transformer (hamle kimliği yok)")), datasets: [{ data: mae.map((r) => r.mae_reyting_puani), backgroundColor: mae.map((r, i) => (i === mae.length - 1 ? A.seri(3) : A.saydam(A.seri(0), 0.45 + i * 0.12))), borderRadius: 4 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => ` MAE ${A.sayi(c.raw, 1)} puan · R² ${A.sayi(mae[c.dataIndex].r2, 3)}` } } }, scales: { x: A.eksen("Ortalama mutlak hata (reyting puanı)", { min: 150 }), y: A.eksen("", { grid: { display: false } }) } },
    });
    A.secimKur(document.getElementById("derinSen"), [{ deger: "A", ad: "Senaryo A" }, { deger: "B", ad: "Senaryo B" }], durum.derinSen, (v) => { durum.derinSen = v; derinCiz(); });
    derinCiz();
  }
  function derinCiz() {
    const skorlar = [["Transformer: beklenenden iyi (z)", A.seri(3)], ["MLlib yönlü (beklenenden iyi)", A.seri(0)], ["naif: düşük ortalama kayıp", A.seri(1)]];
    const oranlar = [0.1, 0.25, 0.5];
    A.grafik("gDerin", {
      type: "bar",
      data: { labels: oranlar.map((o) => `%${o * 100} motor hamlesi`), datasets: skorlar.map(([sk, renk]) => {
        const s = oranlar.map((o) => bul(T.transformer_auc, (r) => r.senaryo === SEN[durum.derinSen] && r.hile_orani === o && r.skor === sk));
        return { label: kisa(sk), data: s.map((r) => r.auc), hata: s.map((r) => [r.auc_alt, r.auc_ust]), backgroundColor: renk, borderRadius: 3 };
      }) },
      options: { scales: { y: A.eksen("AUC", { min: 0.4, max: 1 }), x: A.eksen("") }, plugins: { referans: { deger: 0.5, etiket: "şans" } } },
    });
  }

  // ================================================================ 7. türkiye
  function turkiye() {
    const dun = T.fide.find((r) => r.grup === "Dünya"), tur = T.fide.find((r) => r.grup !== "Dünya");
    const tosY = bul(T.tos_auc, (r) => r.skor === "MLlib yönlü");
    olcuKart("trOlcu", [
      { ad: "FIDE reytingli Türk oyuncu", deger: A.sayi(tur.oyuncu), alt: "federasyonlar arasında 10. · dünyanın %2,1'i" },
      { ad: "Aktif medyan yaş", deger: `${tur.aktif_medyan_yas} / ${dun.aktif_medyan_yas}`, alt: "Türkiye / dünya" },
      { ad: "Aktif medyan reyting", deger: `${tur.aktif_medyan_reyting} / ${dun.aktif_medyan_reyting}`, alt: "Türkiye / dünya" },
      { ad: "Lichess ToS ile uyum", deger: A.sayi(tosY.auc, 2), alt: "MLlib yönlü skor · AUC", vurgu: true },
    ]);
    const satirlar = [["Reytingli oyuncu", "oyuncu", (v) => A.sayi(v)], ["Aktif oyuncu", "aktif", (v) => A.sayi(v)], ["Aktif medyan reyting", "aktif_medyan_reyting", (v) => A.sayi(v)],
      ["Aktif %10 / %90", null, (v, r) => `${r["aktif_%10"]} / ${r["aktif_%90"]}`], ["Kadın oranı", "kadin_orani", (v) => A.yuzde(v)], ["Aktif medyan yaş", "aktif_medyan_yas", (v) => A.sayi(v)], ["Unvanlı oranı", "unvanli_orani", (v) => A.yuzde(v)]];
    A.tablo("tFide", [{ ad: "Ölçüt", alan: "o" }, { ad: "Dünya", alan: "d", sayi: true }, { ad: "Türkiye", alan: "t", sayi: true }],
      satirlar.map(([o, k, f]) => ({ o, d: f(k ? dun[k] : null, dun), t: f(k ? tur[k] : null, tur) })));
    const rd = T.reyting_dagilim;
    A.grafik("gReytingAralik", {
      type: "bar",
      data: { labels: rd.map((r) => r.grup.replace(" (aktif)", "").replace("Lichess blitz 2017-05", "Lichess blitz")), datasets: [
        { type: "bar", label: "%10–%90", data: rd.map((r) => [r["%10"], r["%90"]]), backgroundColor: rd.map((r, i) => A.saydam(A.seri(i < 2 ? 0 : 1), i % 2 ? 0.75 : 0.4)), borderRadius: 4, barPercentage: 0.55 },
        { type: "scatter", label: "Medyan", data: rd.map((r, i) => ({ x: i, y: r.medyan })), backgroundColor: A.css("--metin"), pointRadius: 6, pointStyle: "rectRot" }] },
      options: { scales: { y: A.eksen("Reyting", { min: 1000, max: 2300 }), x: A.eksen("", { ticks: { font: { size: 11 } } }) },
        plugins: { tooltip: { callbacks: { label: (c) => (c.dataset.type === "scatter" ? ` Medyan ${c.raw.y} (n = ${A.sayi(rd[c.dataIndex].n)})` : ` %10–%90: ${c.raw[0]}–${c.raw[1]}`) } } } },
    });
    const tos = T.tos_auc;
    document.getElementById("tosRozet").textContent = `${tos[0].n_tos} ToS işaretli · ${A.sayi(tos[0].n_tos + tos[0].n_diger)} hesap`;
    A.grafik("gTosAuc", {
      type: "bar",
      data: { labels: tos.map((r) => r.skor.replace("beklenenden iyi (−z artık)", "Beklenenden iyi (z)").replace("naif: hızlı hamle oranı", "Naif: hızlı hamle")), datasets: [{ data: tos.map((r) => r.auc), hata: tos.map((r) => [r.auc_alt, r.auc_ust]),
        backgroundColor: tos.map((r) => (r.skor.startsWith("naif") ? A.saydam(A.css("--tehlike"), 0.75) : A.seri(0))), borderRadius: 4 }] },
      options: { indexAxis: "y", plugins: { legend: { display: false }, referans: { deger: 0.5, eksen: "x", etiket: "şans" }, tooltip: { callbacks: { label: (c) => ` AUC ${A.sayi(c.raw, 3)} [${A.sayi(tos[c.dataIndex].auc_alt, 3)}–${A.sayi(tos[c.dataIndex].auc_ust, 3)}]` } } },
        scales: { x: A.eksen("AUC", { min: 0.3, max: 0.75 }), y: A.eksen("", { grid: { display: false } }) } },
    });
    const L = V.lichessProfil;
    const genelOran = tos[0].n_tos / (tos[0].n_tos + tos[0].n_diger);
    A.grafik("gTosOndalik", {
      type: "line",
      data: { labels: L.tos_yonlu_ondalik.map((d) => `${d.dilim}.`), datasets: [
        { label: "Beklenenden iyi skoru", data: L.tos_yonlu_ondalik.map((d) => d.tos_orani), borderColor: A.seri(0), backgroundColor: A.seri(0), tension: 0.25, borderWidth: 2.5, pointRadius: 3 },
        { label: "Anomali mesafesi", data: L.tos_mesafe_ondalik.map((d) => d.tos_orani), borderColor: A.seri(2), backgroundColor: A.seri(2), tension: 0.25, borderWidth: 2, pointRadius: 3 },
        { label: "Hızlı hamle oranı (naif)", data: L.tos_hizli_ondalik.map((d) => d.tos_orani), borderColor: A.css("--tehlike"), backgroundColor: A.css("--tehlike"), borderDash: [6, 4], tension: 0.25, borderWidth: 2, pointRadius: 3 }] },
      options: { interaction: { mode: "index", intersect: false }, scales: { y: A.yuzdeEksen("ToS işaretli oranı", { min: 0 }), x: A.eksen("Skor ondalığı (1 = en düşük, 10 = en yüksek)") },
        plugins: { referans: { deger: genelOran, etiket: `genel %${A.sayi(genelOran * 100, 1)}` }, tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${A.yuzde(c.raw)}` } } } },
    });
    const ADLAR = { RU: "Rusya", US: "ABD", FR: "Fransa", DE: "Almanya", BR: "Brezilya", IT: "İtalya", PL: "Polonya", UA: "Ukrayna", TR: "Türkiye", ES: "İspanya", AR: "Arjantin", IR: "İran", _earth: "Dünya bayrağı", CA: "Kanada", GB: "Birleşik Krallık" };
    A.grafik("gBayrak", {
      type: "bar",
      data: { labels: L.bayrak_ilk15.map((b) => ADLAR[b[0]] || b[0]), datasets: [{ data: L.bayrak_ilk15.map((b) => b[1]), backgroundColor: L.bayrak_ilk15.map((b) => (b[0] === "TR" ? A.css("--isaret") : A.saydam(A.seri(0), 0.6))), borderRadius: 4 }] },
      options: { plugins: { legend: { display: false } }, scales: { y: A.eksen("Hesap"), x: A.eksen("", { ticks: { autoSkip: false, maxRotation: 50, font: { size: 11 } } }) } },
    });
  }

  // ================================================================ 10. sözlük
  function sozluk() {
    const terimler = [
      ["Centipawn kaybı (CPL)", "Bir hamlenin, hamle yapan oyuncunun açısından motor değerlendirmesini kaç yüzde piyon düşürdüğü. 0 = motorun bulduğu en iyi hamle kadar iyi. Bu projede ±10 piyonda kırpılır, tek hamlede en çok 1000 cp sayılır."],
      ["İyi hamle", "Kaybı 5 cp ya da daha az olan hamle; motorun en iyi hamlesine çok yakın."],
      ["Hızlı hamle", "2 saniye ya da daha kısa sürede oynanan hamle."],
      ["Analiz hamlesi", "İlk 10 yarım hamleden sonraki, değerlendirmesi ±10 piyonu aşmamış (oyun henüz bitmemiş) ve saat bilgisi olan hamle. Bütün ölçüler bu hamlelerle hesaplanır."],
      ["Beklenen kayıp (GBT)", "Gradient Boosted Trees modelinin, reyting, hamle sırası, konum dengesi, harcanan ve kalan süre ile hız türüne göre tahmin ettiği tipik kayıp."],
      ["Artık", "Gerçek kayıp − beklenen kayıp (log ölçeğinde). Negatif artık, oyuncunun o koşullarda beklenenden iyi oynadığını gösterir."],
      ["z-skor", "Bir değerin kendi grubunun ortalamasından kaç standart sapma uzak olduğu. Bu projede grup, oyuncunun hız türü × reyting kovası hücresidir."],
      ["KMeans anomali skoru (mesafe)", "Oyuncunun dört z-skorunun en yakın küme merkezine Öklid uzaklığı. Büyük mesafe, tipik oyuncu profillerinden uzak demektir."],
      ["Yönlü skor", "Yalnızca beklenenden iyi oynayan (z-artık < 0) oyuncuların mesafesini sayan skor; beklenenden kötü oynayanlar 0 alır."],
      ["Yüzdelik", "Bir değerin, karşılaştırma grubundaki oyuncuların yüzde kaçından büyük olduğu. %95 = grubun en üst %5'inde."],
      ["AUC", "Rastgele seçilen bir hilecinin skorunun rastgele seçilen bir temiz oyuncununkinden yüksek olma olasılığı. 0,5 şans, 1 kusursuz ayırma."],
      ["FPR (yanlış alarm oranı)", "Temiz oyuncuların eşiği aşan, yani yanlışlıkla işaretlenen payı."],
      ["TPR (yakalama oranı)", "Hilecilerin eşiği aşan, yani yakalanan payı."],
      ["Sentetik hile enjeksiyonu", "Gerçek oyuncuların hamlelerinin bir kısmının yapay olarak motor hamlesine (kayıp 0–3 cp) çevrilmesi. Etiket olmadan yöntemi sınamak için kullanılır."],
      ["ToS işareti", "Lichess'in kural ihlali yaptığını belirlediği hesaplara koyduğu işaret. Kesin hile etiketi değildir."],
      ["HyperLogLog (HLL)", "Bir akıştaki farklı eleman sayısını çok küçük sabit bellekle yaklaşık sayan olasılıksal veri yapısı."],
      ["Count-Min Sketch (CMS)", "Bir akıştaki elemanların sıklığını küçük bir sayaç tablosuyla tahmin eden yapı. Tahmin hiçbir zaman gerçek değerin altına düşmez."],
      ["Parquet", "Sütun tabanlı, sıkıştırılmış veri dosyası biçimi; Spark ile dağıtık işlemeye uygundur."],
      ["zstd", "Lichess'in aylık dosyalarında kullandığı sıkıştırma biçimi. Parçalara bölünemediği için akış halinde açılır."],
      ["HMAC-SHA256 anonimleştirme", "Oyuncu adının gizli bir anahtarla geri döndürülemez bir koda çevrilmesi. Aynı ad hep aynı kodu verir, ama koddan ad bulunamaz."],
      ["Transformer", "Bir dizideki öğeler arasındaki ilişkileri dikkat mekanizmasıyla öğrenen derin öğrenme mimarisi. Burada her hamle bir öğedir."],
      ["Çapraz uydurma", "Her oyuncunun skorunun, o oyuncuyu eğitimde hiç görmemiş bir modelle hesaplanması; modelin oyuncuyu ezberlemesini önler."],
    ];
    document.getElementById("sozlukListe").innerHTML = terimler.map(([t, a]) => `<dt>${t}</dt><dd>${a}</dd>`).join("");
  }

  window.Bolumler = { genel, veri, kesif, model, deney, derin, turkiye, sozluk, yontem: () => {} };
})();
