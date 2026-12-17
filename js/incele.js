/* "Oyun ve oyuncu incele" aracı: yükleme, oyuncu seçimi, özet, grup içi konum, hamle grafikleri, simülatör. */
(function () {
  "use strict";
  const A = window.Arac, M = window.Motor, V = window.PROJE_VERI;
  const HIZLAR = M.sabitler.HIZLAR;
  const S = { oyunlar: [], oyuncu: null, hiz: null, oyunIndeks: 0, sonuc: null };
  const $ = (id) => document.getElementById(id);
  const kovaAd = (k) => (k === 1000 ? "<1200" : k === 2200 ? "≥2200" : `${k}–${k + 199}`);

  // ---------------------------------------------------------------- yükleme
  // secenek.mesaj: mesajın yazılacağı kutu; secenek.oyuncu: önce seçilecek oyuncu (ör. aranan kullanıcı adı)
  function yukle(metin, kaynakAd, secenek = {}) {
    const kutu = secenek.mesaj || "yukleMesaj";
    if (kutu !== "yukleMesaj") A.mesaj("yukleMesaj");
    if (kutu !== "hizliDurum") A.mesaj("hizliDurum");
    const ham = M.pgnAyristir(metin);
    if (!ham.length) {
      $("sonucAlani").hidden = true;
      A.mesaj(kutu, "hata", "Metinde oyun bulunamadı. PGN'nin <code>[Event ...]</code> başlıkları ve hamlelerle birlikte yapıştırıldığından emin ol.");
      return false;
    }
    S.oyunlar = ham.map((o, i) => {
      const analiz = M.oyunAnaliz(o);
      const b = analiz.bilgi;
      const sorun = b.varyant !== "Standard" && b.varyant !== "" ? "standart olmayan varyant"
        : !HIZLAR.includes(b.hiz) ? `${b.hiz}: model yalnız Bullet, Blitz ve Classical'ı kapsar`
        : b.evalSayisi === 0 ? "motor değerlendirmesi yok (Lichess'te bilgisayar analizi istenmemiş)"
        : b.saatSayisi === 0 ? "saat bilgisi yok"
        : b.beyazElo === null && b.siyahElo === null ? "reyting bilgisi yok" : null;
      return { no: i + 1, oyun: o, analiz, sorun };
    });
    const uygun = S.oyunlar.filter((o) => !o.sorun).length;
    const sorunlu = S.oyunlar.length - uygun;
    const ozet = `${S.oyunlar.length} oyun yüklendi (${A.esc(kaynakAd)}): <b>${uygun}</b> tanesi analize uygun.` + (sorunlu ? ` ${sorunlu} oyun atlandı; nedenleri tabloda.` : "");
    A.mesaj(kutu, uygun ? (sorunlu ? "uyari" : "iyi") : "hata", uygun ? ozet : ozet + " Analizli ve saatli bir Lichess oyunu dene.");
    $("sonucAlani").hidden = !uygun;
    if (!uygun) return false;
    oyuncuSecenekleri(secenek.oyuncu);
    hesaplaVeCiz();
    return true;
  }

  function oyuncuSecenekleri(istenen) {
    const sayac = new Map();
    for (const o of S.oyunlar) {
      if (o.sorun) continue;
      for (const ad of [o.analiz.bilgi.beyaz, o.analiz.bilgi.siyah]) sayac.set(ad, (sayac.get(ad) || 0) + 1);
    }
    const adlar = [...sayac.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "tr"));
    const sec = $("oyuncuSec");
    sec.innerHTML = adlar.map(([ad, n]) => `<option value="${A.esc(ad)}">${A.esc(ad)} · ${n} oyun</option>`).join("");
    const eslesen = istenen && adlar.find(([ad]) => ad.toLowerCase() === String(istenen).toLowerCase());
    S.oyuncu = eslesen ? eslesen[0] : adlar[0][0];
    sec.value = S.oyuncu;
    hizSecenekleri();
  }

  function hizSecenekleri() {
    const sayac = new Map();
    for (const o of S.oyunlar) {
      const b = o.analiz.bilgi;
      if (o.sorun || (b.beyaz !== S.oyuncu && b.siyah !== S.oyuncu)) continue;
      sayac.set(b.hiz, (sayac.get(b.hiz) || 0) + 1);
    }
    const hizlar = [...sayac.entries()].sort((a, b) => b[1] - a[1]);
    $("hizSec").innerHTML = hizlar.map(([h, n]) => `<option value="${h}">${h} · ${n} oyun</option>`).join("");
    S.hiz = hizlar.length ? hizlar[0][0] : null;
    $("hizSec").value = S.hiz;
  }

  // Seçili oyuncunun, seçili hız türündeki oyunları ve o oyunlardaki hamleleri
  function oyuncuVerisi() {
    const oyunlar = S.oyunlar.filter((o) => !o.sorun && o.analiz.bilgi.hiz === S.hiz && (o.analiz.bilgi.beyaz === S.oyuncu || o.analiz.bilgi.siyah === S.oyuncu));
    const hamleler = [];
    for (const o of oyunlar) {
      const renk = o.analiz.bilgi.beyaz === S.oyuncu ? "beyaz" : "siyah";
      o.renk = renk;
      for (const s of o.analiz.satirlar) if (s.renk === renk) hamleler.push({ ...s, oyunNo: o.no });
    }
    return { oyunlar, hamleler };
  }

  // ---------------------------------------------------------------- hesap ve çizim
  function hesaplaVeCiz() {
    const { oyunlar, hamleler } = oyuncuVerisi();
    const ozet = M.oyuncuOzet(hamleler, oyunlar.length);
    const an = M.anomali(ozet, S.hiz);
    S.sonuc = { oyunlar, hamleler, ozet, an };
    if (!oyunlar.some((o) => o.no === S.oyunIndeks)) S.oyunIndeks = oyunlar.length ? oyunlar[0].no : 0;
    oyunTablosu();
    sadeOzetCiz();
    modelCiz();
    ozetCiz();
    konumCiz();
    oyunSecenekleri();
    hamleCiz();
    simCiz();
  }

  function oyunTablosu() {
    $("oyunSayac").textContent = `${S.oyunlar.length} oyun`;
    const secili = new Set(S.sonuc.oyunlar.map((o) => o.no));
    A.tablo($("tOyunlar"), [
      { ad: "#", alan: "no", sayi: true },
      { ad: "Tarih", fn: (o) => A.esc((o.analiz.bilgi.tarih || "–").replace(/\.\?\?/g, "")) },
      { ad: "Hız", fn: (o) => `${o.analiz.bilgi.hiz} <span style="color:var(--metin-soluk)">${A.esc(o.analiz.bilgi.sure)}</span>` },
      { ad: "Beyaz", fn: (o) => `${A.esc(o.analiz.bilgi.beyaz)} <span style="color:var(--metin-soluk)">${o.analiz.bilgi.beyazElo ?? "?"}</span>` },
      { ad: "Siyah", fn: (o) => `${A.esc(o.analiz.bilgi.siyah)} <span style="color:var(--metin-soluk)">${o.analiz.bilgi.siyahElo ?? "?"}</span>` },
      { ad: "Sonuç", fn: (o) => A.esc(o.analiz.bilgi.sonuc) },
      { ad: "Yarım hamle", fn: (o) => o.analiz.bilgi.plySayisi, sayi: true },
      { ad: "Eval / saat", fn: (o) => `${A.yuzde(o.analiz.bilgi.evalSayisi / Math.max(1, o.analiz.bilgi.plySayisi), 0)} / ${A.yuzde(o.analiz.bilgi.saatSayisi / Math.max(1, o.analiz.bilgi.plySayisi), 0)}`, sayi: true },
      { ad: "Durum", fn: (o) => (o.sorun ? `<span class="rozet kirmizi" title="${A.esc(o.sorun)}">atlandı</span> <span style="color:var(--metin-soluk);font-size:12px">${A.esc(o.sorun)}</span>` : secili.has(o.no) ? `<span class="rozet yesil">incelemede</span>` : `<span class="rozet gri">uygun</span>`) },
    ], S.oyunlar, { satirSinif: (o) => (o.no === S.oyunIndeks ? "secili tikla" : "tikla"), satirVeri: true });
    A.$$("#tOyunlar tbody tr").forEach((tr) => tr.addEventListener("click", () => {
      const o = S.oyunlar[+tr.dataset.i];
      if (o.sorun) return;
      const b = o.analiz.bilgi;
      if (b.beyaz !== S.oyuncu && b.siyah !== S.oyuncu) { S.oyuncu = b.beyaz; $("oyuncuSec").value = S.oyuncu; hizSecenekleri(); }
      if (b.hiz !== S.hiz) { S.hiz = b.hiz; $("hizSec").value = S.hiz; }
      S.oyunIndeks = o.no;
      hesaplaVeCiz();
      document.getElementById("gHamle").scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    const n = S.sonuc.oyunlar.length;
    $("secimNot").innerHTML = n
      ? `<b>${A.esc(S.oyuncu)}</b> için ${S.hiz} türündeki ${n} oyun birleştirilerek inceleniyor. Bir satıra tıklayarak o oyunu hamle grafiğinde aç.`
      : "Bu oyuncu için seçili hız türünde uygun oyun yok.";
  }

  // Herkesin anlayacağı dille kısa sonuç (teknik ayrıntılar aşağıdaki kartlarda)
  function sadeOzetCiz() {
    const el = $("sadeOzet");
    if (!el) return;
    const { ozet: o, an } = S.sonuc;
    const ref = M.hamleReferansi(S.hiz, o.elo_ort);
    const bas = `<b>${A.esc(S.oyuncu)}</b> · ${S.hiz} · ${o.n_oyun} oyun · ${A.sayi(o.n_hamle)} analiz hamlesi${o.elo_ort ? ` · ort. reyting ${A.sayi(o.elo_ort)}` : ""}`;
    let rozet;
    const maddeler = [];
    if (!an) {
      rozet = '<span class="rozet gri">Karşılaştırma yapılamadı</span>';
      maddeler.push("Bu seçim için modelin kullanabileceği yeterli analiz hamlesi ya da reyting bilgisi yok. Daha fazla analizli oyun yüklemeyi dene.");
    } else {
      const iyiYuzde = an.yuzdelik.art_ort === null ? null : Math.round(100 - an.yuzdelik.art_ort);
      rozet = !an.guvenilir ? '<span class="rozet sari">Ön izleme · veri az</span>'
        : an.uctaMi ? '<span class="rozet turuncu">Dağılımın ucunda</span>' : '<span class="rozet yesil">Olağan aralıkta</span>';
      if (iyiYuzde !== null) maddeler.push(`<b>Hamle kalitesi:</b> pozisyonun zorluğu, reyting ve kalan süre hesaba katıldığında, aynı reyting grubundaki oyuncuların yaklaşık <b>%${iyiYuzde}</b>'inden daha isabetli oynamış.`);
      maddeler.push(`<b>Hız:</b> hamlelerinin ${A.yuzde(o.hizli_oran, 0)}'ını 2 saniyeden kısa sürede oynamış${ref ? ` (grubun ortalaması ${A.yuzde(ref.hizli_oran, 0)})` : ""}. Hızlı oynamak tek başına bir şey göstermez; güçlü oyuncular doğal olarak hızlıdır.`);
      // Az veriyle oyuncu hakkında genel bir yargı cümlesi kurulmaz (tek oyunda değerler çok oynaktır)
      if (!an.guvenilir) maddeler.push(`<b>Genel tablo çıkarılamaz:</b> oyuncu hakkında bir karşılaştırma yapmak için en az ${M.sabitler.MIN_OYUN} oyun ve ${M.sabitler.MIN_HAMLE} analiz hamlesi gerekir; şu an ${o.n_oyun} oyun ve ${o.n_hamle} hamle var. Tek tek oyunlarda değerler çok oynaktır; iyi bir günde herkes "olağanüstü" görünebilir. Daha fazla oyun için kullanıcı adıyla incele.`);
      else maddeler.push(an.uctaMi
        ? "<b>Genel tablo:</b> bu profil veri setindeki oyuncuların en uç kesiminde. Bu yalnızca bir insanın oyunlara daha yakından bakması için bir sinyal olabilir; <b>hile kanıtı değildir</b>."
        : "<b>Genel tablo:</b> profil, veri setindeki oyuncuların olağan aralığında; dikkat çeken bir istatistiksel sapma yok.");
    }
    const paylas = S.paylasDeger ? '<button class="dugme kucuk" id="paylasDugme" title="Bu incelemeyi açan bağlantıyı kopyala">Bağlantıyı kopyala</button>' : "";
    el.innerHTML = `<div class="kart-bas"><h3>Kısa sonuç</h3><div class="dugme-grup">${rozet}${paylas}</div></div>
      <p style="margin:0 0 10px;color:var(--metin-2)">${bas}</p>
      <ul class="sade-liste">${maddeler.map((m) => `<li>${m}</li>`).join("")}</ul>
      <p class="grafik-not" style="margin-bottom:0">Ayrıntılar, grafikler ve hamle hamle analiz aşağıda. Karşılaştırma grubu: Lichess 2017-05 verisinde aynı hız türü ve reyting aralığındaki oyuncular.</p>`;
    const pd = $("paylasDugme");
    if (pd) pd.addEventListener("click", async () => {
      const u = new URL(location.href);
      u.search = "?incele=" + encodeURIComponent(S.paylasDeger);
      u.hash = "incele";
      try { await navigator.clipboard.writeText(u.href); pd.textContent = "Kopyalandı ✓"; }
      catch (e) { window.prompt("Bağlantıyı kopyala:", u.href); }
      setTimeout(() => { pd.textContent = "Bağlantıyı kopyala"; }, 2000);
    });
  }

  // ---------------------------------------------------------------- denetimli model (gerçek etiketle eğitilmiş)
  const HM = window.HesapModelFabrika && window.ChessJS ? window.HesapModelFabrika(window.ChessJS.Chess) : null;
  const MD = window.HILE_MODELI || null;

  /** Değerin, 201 noktalı yüzdelik tablosundaki konumu (0–100). */
  function tabloKonum(v, t) {
    if (v <= t[0]) return 0;
    if (v >= t[t.length - 1]) return 100;
    for (let i = 1; i < t.length; i++) if (v <= t[i]) { const a = t[i - 1], b = t[i]; return ((i - 1) + (b > a ? (v - a) / (b - a) : 0.5)) * (100 / (t.length - 1)); }
    return 100;
  }

  function modelCiz() {
    const el = $("modelKart");
    if (!el) return;
    if (!HM || !MD) { el.hidden = true; return; }
    el.hidden = false;
    // Hesap modeli hız türünden bağımsızdır: seçili oyuncunun bütün uygun oyunları kullanılır
    const oyunlar = S.oyunlar.filter((o) => !o.sorun && (o.analiz.bilgi.beyaz === S.oyuncu || o.analiz.bilgi.siyah === S.oyuncu));
    const kayitlar = oyunlar.map((o) => {
      const renk = o.analiz.bilgi.beyaz === S.oyuncu ? "beyaz" : "siyah";
      o.modelKayit = o.modelKayit || {};
      if (!(renk in o.modelKayit)) o.modelKayit[renk] = HM.oyunKaydi(o.oyun, o.analiz, renk);
      return o.modelKayit[renk];
    }).filter(Boolean);
    const r = HM.degerlendir(MD, kayitlar);
    const olc = MD.olcum;
    const bas = `<div class="kart-bas"><h3>Gerçek etiketle eğitilmiş model</h3><div class="dugme-grup">ROZET</div></div>`;
    const dipnot = `<p class="grafik-not" style="margin-bottom:0">Model, Lichess'in kural ihlali (ToS) işareti koyduğu ${A.sayi(MD.egitim.tos)} hesap ve ${A.sayi(MD.egitim.hesap - MD.egitim.tos)} işaretsiz hesabın Eylül 2026 oyunlarıyla eğitildi${olc ? `; modelin hiç görmediği Ekim 2026 hesaplarında ayırma gücü (AUC) <b>${A.sayi(olc["yeni model"].auc * 100, 0)}/100</b>` : ""}. Yalnız oyuncunun kendi hamleleri ve saat kullanımı kullanılır; rakip, sonuç ve hesap bilgisi kullanılmaz. Ayrıntılar: Yöntem bölümü.</p>`;
    if (!r.yeterli) {
      el.innerHTML = bas.replace("ROZET", '<span class="rozet gri">Veri yetersiz</span>') +
        `<p style="margin:0 0 8px">Bu model bir hesabın genel davranışına bakar; en az <b>${HM.MIN_OYUN} oyun</b> ve <b>${HM.MIN_HAMLE} analiz hamlesi</b> ister. Şu an kullanılabilen: ${r.oyun} oyun, ${r.hamle} hamle.` +
        (r.disarida ? ` Rakiple reyting farkı ${HM.MAX_FARK}'den büyük ${r.disarida} oyun modelin eğitim koşuluna uymadığı için kullanılmadı.` : "") +
        ` Kullanıcı adıyla incelemek son analizli oyunları birlikte yükler.</p>` + dipnot;
      return;
    }
    const yuzdelik = tabloKonum(r.olasilik, MD.ref.temiz_yuzdelik);
    const rozet = yuzdelik >= 99 ? '<span class="rozet turuncu">Çok uç · üst %1</span>' : yuzdelik >= 95 ? '<span class="rozet sari">Dikkat çekici · üst %5</span>' : '<span class="rozet yesil">Olağan aralıkta</span>';
    const esik = olc && olc.sabit_esikler;
    const bolge = yuzdelik >= 99 && esik ? `Ekim 2026 testinde bu bölgeye (temiz hesapların üst %1'i) işaretsiz hesapların <b>%${A.sayi(esik["ust_%1"].yanlis_alarm * 100, 1)}</b>'i ve işaretli hesapların <b>%${A.sayi(esik["ust_%1"].yakalama * 100, 0)}</b>'i düştü. Gerçek hayatta hile oranı çok düşük olduğu için bu bölgedeki hesapların önemli bir kısmı yine de masumdur.`
      : yuzdelik >= 95 && esik ? `Ekim 2026 testinde üst %5 bölgesine işaretsiz hesapların <b>%${A.sayi(esik["ust_%5"].yanlis_alarm * 100, 1)}</b>'i ve işaretli hesapların <b>%${A.sayi(esik["ust_%5"].yakalama * 100, 0)}</b>'i düştü. Bu düzey tek başına bir şey kanıtlamaz.`
      : "Skor, işaretsiz hesapların büyük çoğunluğunun bulunduğu aralıkta.";
    const T = MD.ref.temiz_medyan, K = MD.ref.tos_medyan, o = r.ozellik;
    const satir = (ad, c, bicim, aciklama) => `<tr><td>${ad}<div class="grafik-not" style="margin:2px 0 0;white-space:normal">${aciklama}</div></td><td class="sayi"><b>${o[c] === null ? "–" : bicim(o[c])}</b></td><td class="sayi">${bicim(T[c])}</td><td class="sayi">${bicim(K[c])}</td></tr>`;
    const yz = (v) => A.yuzde(v, 0), cp = (v) => `${A.sayi(v, 0)} cp`, k2 = (v) => A.sayi(v, 2);
    el.innerHTML = bas.replace("ROZET", rozet) +
      `<p style="margin:0 0 6px">Bu hesabın model skoru, gerçek Lichess verisindeki <b>işaretsiz hesapların %${A.sayi(yuzdelik, 1)}</b>'inden yüksek.</p>` +
      cubuk("Model skorunun işaretsiz hesaplar arasındaki konumu", yuzdelik, `bütün hızlardan ${r.oyun} oyun · ${A.sayi(r.hamle)} analiz hamlesi`, 95) +
      `<p style="margin:12px 0 10px;color:var(--metin-2)">${bolge}${r.disarida ? ` Rakiple reyting farkı ${HM.MAX_FARK}'den büyük ${r.disarida} oyun kullanılmadı.` : ""}</p>` +
      `<details class="aciklama"><summary>Modelin en çok baktığı sinyaller</summary>
        <div class="tablo-kap" style="margin-top:8px"><table class="tablo"><thead><tr><th>Sinyal</th><th class="sayi">Bu hesap</th><th class="sayi">İşaretsiz medyan</th><th class="sayi">İşaretli medyan</th></tr></thead><tbody>
        ${satir("Temiz oyun payı", "oyun_temiz_pay", yz, "Ortalama kaybı ≤ 15 cp olan oyunların oranı (yarı zamanlı yardımın izi)")}
        ${satir("Kazanan konumda ortalama kayıp", "kazanan_kayip", cp, "Üstün durumdayken bile hata yapmak insana özgüdür")}
        ${satir("Süre–hata ilişkisi", "sure_hata_kor", k2, "İnsanlar zor hamlelerde uzun düşünür ve yine hata yapabilir")}
        ${satir("Rakip hatasını cezalandırma", "firsat_cezalandirma", yz, "Rakip hata yaptıktan sonra doğru devamı bulma oranı")}
        ${satir("Zaman baskısında kalite düşüşü", "baski_kayip_fark", cp, "Süre azalınca kayıptaki artış (insanlarda pozitif)")}
        </tbody></table></div></details>` +
      `<div class="not-kutu etik" style="margin-top:12px"><span class="simge">!</span><div>Bu bir hüküm değildir. Skor yalnızca istatistiksel bir konumdur; hesap hakkında karar vermek için kullanılmamalıdır. Lichess'in kendi incelemesi çok daha fazla bilgiye dayanır.</div></div>` + dipnot;
  }

  function kart(ad, deger, alt, vurgu) {
    return `<div class="olcu${vurgu ? " vurgulu" : ""}"><div class="ad">${ad}</div><div class="deger">${deger}</div>${alt ? `<div class="alt">${alt}</div>` : ""}</div>`;
  }

  function ozetCiz() {
    const { ozet: o, an } = S.sonuc;
    const MIN_O = M.sabitler.MIN_OYUN, MIN_H = M.sabitler.MIN_HAMLE;
    $("guvOyun").textContent = `${o.n_oyun} / ${MIN_O}`;
    $("guvHamle").textContent = `${o.n_hamle} / ${MIN_H}`;
    $("guvOyunCubuk").firstElementChild.style.width = `${Math.min(100, (o.n_oyun / MIN_O) * 100)}%`;
    $("guvHamleCubuk").firstElementChild.style.width = `${Math.min(100, (o.n_hamle / MIN_H) * 100)}%`;
    $("guvOyunCubuk").classList.toggle("tamam", o.n_oyun >= MIN_O);
    $("guvHamleCubuk").classList.toggle("tamam", o.n_hamle >= MIN_H);
    const guvenilir = o.n_oyun >= MIN_O && o.n_hamle >= MIN_H;
    $("guvenRozet").innerHTML = guvenilir ? `<span class="rozet yesil">Tam değerlendirme</span>` : `<span class="rozet sari">Ön izleme · veri yetersiz</span>`;
    const ref = M.hamleReferansi(S.hiz, o.elo_ort);
    const kiyas = (deger, refDeger, bicim) => (ref && refDeger !== undefined ? `grup ortalaması ${bicim(refDeger)}` : "grup verisi yok");
    $("ozetOlcu").innerHTML = [
      kart("Analiz hamlesi", A.sayi(o.n_hamle), `${o.n_oyun} oyun · ort. reyting ${A.sayi(o.elo_ort)}`),
      kart("Ortalama kayıp", `${A.sayi(o.kayip_ort, 1)} cp`, `medyan ${A.sayi(o.kayip_med, 0)} cp · ${kiyas(o.kayip_ort, ref?.kayip_ort, (v) => A.sayi(v, 0) + " cp")}`),
      kart("Beklenen tipik kayıp", o.beklenen_kayip_ort === null ? "–" : `${A.sayi(o.beklenen_kayip_ort, 1)} cp`, `aynı koşullarda tipik oyuncu · gerçek medyan ${A.sayi(o.kayip_med, 0)} cp`),
      kart("Ortalama artık", A.isaretli(o.art_ort, 3), o.art_ort === null ? "model uygulanamadı" : o.art_ort < 0 ? "beklenenden iyi (negatif)" : "beklenenden kötü ya da beklendiği gibi", true),
      kart("İyi hamle oranı", A.yuzde(o.iyi_oran), `kayıp ≤ 5 cp · ${kiyas(o.iyi_oran, ref?.iyi_oran, (v) => A.yuzde(v))}`),
      kart("Hızlı hamle oranı", A.yuzde(o.hizli_oran), `≤ 2 sn · ${kiyas(o.hizli_oran, ref?.hizli_oran, (v) => A.yuzde(v))}`),
      kart("Medyan hamle süresi", A.sure(o.sure_med), ref ? `grup medyanı ${A.sure(ref.sure_med)}` : ""),
      kart("Süre–hata ilişkisi", A.sayi(o.kor_sure_hata, 2), "korelasyon · dürüst oyuncularda genelde pozitif"),
    ].join("");
  }

  function cubuk(baslik, yuzdelik, aciklama, esik) {
    if (yuzdelik === null || yuzdelik === undefined) return "";
    const p = Math.max(0, Math.min(100, yuzdelik));
    return `<div style="margin-top:14px"><div style="display:flex;justify-content:space-between;gap:10px;font-size:14px"><b>${baslik}</b><span style="color:var(--metin-2)">${aciklama}</span></div>
      <div class="yuzdelik-cubuk"><div class="serit"></div>${esik ? `<div class="esik" style="left:${esik}%" title="%${esik} eşiği"></div>` : ""}<div class="isaretci" style="left:${p}%" data-etiket="%${Math.round(p)}"></div></div>
      <div class="yuzdelik-olcek"><span>%0</span><span>%50</span><span>%100</span></div></div>`;
  }

  function konumCiz() {
    const { ozet: o, an } = S.sonuc;
    if (!an) {
      $("hucreRozet").textContent = "karşılaştırma yok";
      $("konumAciklama").innerHTML = "Bu seçim için grup karşılaştırması yapılamadı (reyting bilgisi ya da model için yeterli analiz hamlesi yok).";
      $("konumCubuklar").innerHTML = ""; $("yorumListe").innerHTML = "";
      A.grafikSil("gZ");
      return;
    }
    const n = an.hucreN;
    $("hucreRozet").textContent = `${S.hiz} · reyting ${kovaAd(an.kova)} · n = ${A.sayi(n)} oyuncu`;
    $("konumAciklama").innerHTML = `Karşılaştırma grubu: 2017-05 veri setinde <b>${S.hiz}</b> oynayan, reytingi <b>${kovaAd(an.kova)}</b> aralığındaki ${A.sayi(n)} oyuncu (her biri en az 5 oyun ve 200 hamle).` +
      (an.yaklasik ? ` Oyuncunun kovası (${kovaAd(an.istenenKova)}) için yeterli grup olmadığından en yakın kova kullanıldı.` : "") +
      (an.guvenilir ? "" : ` <b>Ön izleme:</b> ${an.eksikOyun ? an.eksikOyun + " oyun" : ""}${an.eksikOyun && an.eksikHamle ? " ve " : ""}${an.eksikHamle ? an.eksikHamle + " analiz hamlesi" : ""} daha gerekiyor; az veriyle konum çok oynaktır.`);
    const y = an.yuzdelik;
    const tersi = (v) => (v === null ? null : 100 - v);
    $("konumCubuklar").innerHTML = [
      cubuk("Anomali skoru (mesafe)", y.mesafe, `${A.sayi(an.mesafe, 2)} · grubun %${Math.round(y.mesafe ?? 0)}'inden yüksek`, 95),
      cubuk("Beklenenden iyi oynama (yönlü)", y.yonlu, an.yonlu > 0 ? `skor ${A.sayi(an.yonlu, 2)}` : "beklenenden iyi değil (skor 0)", 95),
      cubuk("Koşullara göre doğruluk (artık)", tersi(y.art_ort), `grubun %${Math.round(tersi(y.art_ort) ?? 0)}'inden daha iyi`),
      cubuk("Ortalama kayıp (düşük = iyi)", tersi(y.kayip_ort), `grubun %${Math.round(tersi(y.kayip_ort) ?? 0)}'inden düşük`),
      cubuk("Hızlı hamle oranı", y.hizli_oran, `grubun %${Math.round(y.hizli_oran ?? 0)}'inden yüksek`),
    ].join("");

    const zAd = ["Artık", "Süre tutarsızlığı", "Hızlı hamle oranı", "Süre–hata ilişkisi"];
    const z = M.sabitler.OZ.map((c) => an.z[c]);
    A.grafik("gZ", {
      type: "bar",
      data: { labels: zAd, datasets: [{ data: z, backgroundColor: z.map((v) => (Math.abs(v) >= 2 ? A.css("--isaret") : A.saydam(A.seri(0), 0.7))), borderRadius: 4 }] },
      options: { plugins: { legend: { display: false }, referans: { deger: 0 }, tooltip: { callbacks: { label: (c) => ` z = ${A.isaretli(c.raw, 2)}` } } },
        scales: { y: A.eksen("z-skor (grup ortalamasından sapma)", { suggestedMin: -3, suggestedMax: 3 }), x: A.eksen("", { grid: { display: false } }) } },
    });

    const yorum = [];
    yorum.push(an.z.art_ort < -1 ? `Bu koşullarda (reyting, konum, süre) beklenenden belirgin biçimde iyi oynamış (artık z = ${A.isaretli(an.z.art_ort, 1)}).`
      : an.z.art_ort > 1 ? `Bu koşullarda beklenenden daha fazla hata yapmış (artık z = ${A.isaretli(an.z.art_ort, 1)}).`
      : "Hata düzeyi koşullarına göre grubun tipik aralığında.");
    if (an.z.log_sure_std < -1) yorum.push("Hamle süreleri grubuna göre alışılmadık derecede düzenli; dürüst oyuncular zor konumlarda daha uzun düşünme eğilimindedir.");
    if (an.z.kor_sure_hata < -1) yorum.push("Harcanan süre ile hata arasındaki ilişki grubuna göre zayıf.");
    if (an.z.hizli_oran > 1) yorum.push("Grubuna göre hızlı oynuyor. Tek başına bir anlam taşımaz: hızlı oynamak güçlü oyuncuların doğal bir özelliğidir.");
    yorum.push(an.uctaMi
      ? `Anomali skoru genel uç eşiğinin (${A.sayi(an.ucEsigi, 2)}) üstünde: profil dağılımın ucunda. Bu, insan incelemesi için bir sinyal olabilir; <b>hile kanıtı değildir</b>.`
      : `Anomali skoru genel uç eşiğinin (${A.sayi(an.ucEsigi, 2)}) altında: profil, veri setindeki oyuncuların olağan aralığında.`);
    if (!an.guvenilir) yorum.push("Veri yetersiz olduğu için bu yorumlar yalnızca ön izlemedir.");
    $("yorumListe").innerHTML = `<ul style="padding-left:18px;margin:0">${yorum.map((x) => `<li style="margin-bottom:6px">${x}</li>`).join("")}</ul>`;
  }

  function oyunSecenekleri() {
    const sec = $("oyunSec");
    sec.innerHTML = S.sonuc.oyunlar.map((o) => `<option value="${o.no}">#${o.no} · ${A.esc(o.analiz.bilgi.beyaz)} – ${A.esc(o.analiz.bilgi.siyah)} (${A.esc(o.analiz.bilgi.sonuc)})</option>`).join("");
    sec.value = String(S.oyunIndeks);
  }

  function hamleCiz() {
    const o = S.oyunlar.find((x) => x.no === S.oyunIndeks);
    if (!o) { ["gHamle", "gEval", "gDagilim"].forEach(A.grafikSil); $("tHamle").innerHTML = ""; return; }
    const satir = o.analiz.satirlar.filter((s) => s.renk === o.renk);
    const etiket = satir.map((s) => `${s.hamleNo}. ${s.san}`);
    // Süre çizgisi: çubuk renkleriyle (yeşil, mavi/turkuaz, turuncu, kırmızı) çakışmayan mor
    const morRenk = A.css(A.temaAdi() === "koyu" ? "--seri-5" : "--seri-4");
    const renkKayip = (s) => (!s.analiz ? A.saydam(A.css("--metin-soluk"), 0.35) : s.kayip >= 100 ? A.css("--tehlike") : s.kayip >= 30 ? A.css("--uyari") : s.kayip <= 5 ? A.css("--iyi") : A.saydam(A.seri(0), 0.75));
    A.grafik("gHamle", {
      data: { labels: etiket, datasets: [
        { type: "bar", label: "Kayıp (cp)", data: satir.map((s) => (s.kayip === null || (!s.analiz && s.ply > M.sabitler.KITAP_PLY) ? null : Math.min(s.kayip, 600))), backgroundColor: satir.map(renkKayip), yAxisID: "y", order: 2, borderRadius: 2 },
        { type: "line", label: "Beklenen kayıp (model)", data: satir.map((s) => (s.beklenenCp === null ? null : s.beklenenCp)), borderColor: A.css("--metin"), backgroundColor: A.css("--metin"), pointRadius: 0, borderWidth: 2, tension: 0.2, yAxisID: "y", order: 1, spanGaps: false },
        { type: "line", label: "Harcanan süre (sn)", data: satir.map((s) => s.harcanan), borderColor: morRenk, backgroundColor: morRenk, borderDash: [4, 3], pointRadius: 2, borderWidth: 1.6, yAxisID: "y2", order: 0 }] },
      options: { interaction: { mode: "index", intersect: false },
        scales: { y: A.eksen("Kayıp (cp, 600'de kırpılmış)", { min: 0 }), y2: A.eksen("Süre (sn)", { position: "right", min: 0, grid: { display: false } }), x: A.eksen("", { ticks: { maxRotation: 60, autoSkip: true, font: { size: 10.5 } } }) },
        plugins: { legend: { labels: { generateLabels: (g) => { const l = window.Chart.defaults.plugins.legend.labels.generateLabels(g); const k = l.find((x) => x.datasetIndex === 0); if (k) { k.fillStyle = A.saydam(A.seri(0), 0.75); k.strokeStyle = k.fillStyle; } return l; } } },
          tooltip: { callbacks: { afterBody: (c) => { const s = satir[c[0].dataIndex]; return s.analiz ? [`Değerlendirme: ${s.eval_cp === null ? "–" : s.mat ? "mat" : A.isaretli(s.eval_cp / 100, 2)}`, `Artık: ${A.isaretli(s.artik, 2)}`] : [`Analiz dışı: ${s.analizDisiNedeni}`]; } } } } },
    });
    const tum = o.analiz.satirlar;
    A.grafik("gEval", {
      type: "line",
      data: { labels: tum.map((s) => (s.ply % 2 ? `${s.hamleNo}.` : `${s.hamleNo}…`)), datasets: [{ label: "Değerlendirme (piyon, ±10'da kırpılmış)", data: tum.map((s) => (s.eval_cp === null ? null : Math.max(-10, Math.min(10, s.eval_cp / 100)))),
        borderColor: A.css("--metin-2"), backgroundColor: A.saydam(A.seri(0), 0.18), fill: "origin", pointRadius: 0, borderWidth: 1.8, tension: 0.15, spanGaps: true }] },
      options: { plugins: { legend: { display: false }, referans: { deger: 0 } }, scales: { y: A.eksen("Beyaz açısından (piyon)", { min: -10, max: 10 }), x: A.eksen("", { ticks: { maxTicksLimit: 14 } }) } },
    });
    const tumHamle = S.sonuc.hamleler.filter((s) => s.analiz);
    A.grafik("gDagilim", {
      type: "scatter",
      data: { datasets: [
        { label: "Hızlı (≤ 2 sn)", data: tumHamle.filter((s) => s.hizli).map((s) => ({ x: s.harcanan, y: Math.min(s.kayip, 600) })), backgroundColor: A.saydam(A.seri(1), 0.65), pointRadius: 3.5 },
        { label: "Yavaş", data: tumHamle.filter((s) => !s.hizli).map((s) => ({ x: s.harcanan, y: Math.min(s.kayip, 600) })), backgroundColor: A.saydam(A.seri(0), 0.55), pointRadius: 3.5 }] },
      options: { scales: { x: A.eksen("Harcanan süre (sn)", { min: 0 }), y: A.eksen("Kayıp (cp)", { min: 0 }) }, plugins: { tooltip: { callbacks: { label: (c) => ` ${A.sayi(c.raw.x, 1)} sn · ${A.sayi(c.raw.y)} cp` } } } },
    });
    hamleTablosu();
  }

  function hamleSatirlari(yalniz) {
    const o = S.oyunlar.find((x) => x.no === S.oyunIndeks);
    if (!o) return [];
    return o.analiz.satirlar.filter((s) => !yalniz || (s.renk === o.renk && s.analiz));
  }
  function etiketler(s) {
    const e = [];
    if (!s.analiz) e.push(`<span class="rozet gri">${A.esc(s.analizDisiNedeni)}</span>`);
    else {
      if (s.iyi) e.push('<span class="rozet yesil">iyi</span>');
      if (s.kayip >= 100) e.push('<span class="rozet kirmizi">büyük hata</span>');
      else if (s.kayip >= 30) e.push('<span class="rozet sari">hata</span>');
      if (s.hizli) e.push('<span class="rozet mavi">hızlı</span>');
    }
    return `<span class="etiket-hucre">${e.join("")}</span>`;
  }
  function hamleTablosu() {
    const satir = hamleSatirlari($("yalnizAnaliz").checked);
    A.tablo($("tHamle"), [
      { ad: "Hamle", fn: (s) => `${s.hamleNo}${s.renk === "beyaz" ? "." : "…"} <b>${A.esc(s.san)}</b>` },
      { ad: "Renk", alan: "renk" },
      { ad: "Değerlendirme", fn: (s) => (s.eval_cp === null ? "–" : s.mat ? (s.eval_cp > 0 ? "mat (+)" : "mat (−)") : A.isaretli(s.eval_cp / 100, 2)), sayi: true },
      { ad: "Kayıp (cp)", fn: (s) => A.sayi(s.kayip), sayi: true },
      { ad: "Beklenen (cp)", fn: (s) => A.sayi(s.beklenenCp, 1), sayi: true },
      { ad: "Artık", fn: (s) => A.isaretli(s.artik, 2), sayi: true },
      { ad: "Süre", fn: (s) => A.sure(s.harcanan), sayi: true },
      { ad: "Kalan", fn: (s) => A.sure(s.kalan_sn), sayi: true },
      { ad: "Etiket", fn: etiketler },
    ], satir);
  }

  // ---------------------------------------------------------------- simülatör
  function simCiz() {
    const p = +$("simOran").value / 100;
    $("simOranYazi").textContent = `%${Math.round(p * 100)}`;
    const { hamleler, ozet: o, an } = S.sonuc;
    const sahte = M.hileEnjekte(hamleler, p, $("simSure").checked, 20261203, S.hiz);
    const o2 = M.oyuncuOzet(sahte, o.n_oyun);
    const an2 = M.anomali(o2, S.hiz);
    const fark = (a, b, f) => (a === null || b === null || a === undefined || b === undefined ? "–" : f(b - a));
    const satirlar = [
      ["Ortalama kayıp (cp)", o.kayip_ort, o2.kayip_ort, (v) => A.sayi(v, 1), (v) => A.isaretli(v, 1)],
      ["İyi hamle oranı", o.iyi_oran, o2.iyi_oran, (v) => A.yuzde(v), (v) => A.isaretli(v * 100, 1) + " puan"],
      ["Hızlı hamle oranı", o.hizli_oran, o2.hizli_oran, (v) => A.yuzde(v), (v) => A.isaretli(v * 100, 1) + " puan"],
      ["Ortalama artık", o.art_ort, o2.art_ort, (v) => A.isaretli(v, 3), (v) => A.isaretli(v, 3)],
      ["Anomali skoru (mesafe)", an?.mesafe ?? null, an2?.mesafe ?? null, (v) => A.sayi(v, 2), (v) => A.isaretli(v, 2)],
      ["Mesafe yüzdeliği (grup içi)", an?.yuzdelik.mesafe ?? null, an2?.yuzdelik.mesafe ?? null, (v) => "%" + A.sayi(v, 0), (v) => A.isaretli(v, 0) + " puan"],
      ["Yönlü skor yüzdeliği", an?.yuzdelik.yonlu ?? null, an2?.yuzdelik.yonlu ?? null, (v) => "%" + A.sayi(v, 0), (v) => A.isaretli(v, 0) + " puan"],
    ];
    A.tablo($("tSim"), [{ ad: "Ölçüt", alan: 0 }, { ad: "Gerçek oyunlar", fn: (r) => (r[1] === null ? "–" : r[3](r[1])), sayi: true },
      { ad: `Simülasyon (%${Math.round(p * 100)} motor)`, fn: (r) => (r[2] === null ? "–" : r[3](r[2])), sayi: true }, { ad: "Değişim", fn: (r) => fark(r[1], r[2], r[4]), sayi: true }], satirlar);
  }

  // ---------------------------------------------------------------- dışa aktarma
  function csvIndir() {
    const sutun = ["oyun", "ply", "hamle_no", "renk", "san", "eval_cp", "kayip_cp", "beklenen_cp", "artik", "harcanan_sn", "kalan_sn", "analiz", "iyi", "hizli"];
    const satir = S.sonuc.hamleler.map((s) => [s.oyunNo, s.ply, s.hamleNo, s.renk, s.san, s.eval_cp, s.kayip, s.beklenenCp === null ? "" : s.beklenenCp.toFixed(2), s.artik === null ? "" : s.artik.toFixed(4), s.harcanan ?? "", s.kalan_sn ?? "", s.analiz, s.iyi, s.hizli]);
    A.indir("hamle_analizi.csv", [sutun, ...satir].map((r) => r.map((v) => (v === null || v === undefined ? "" : String(v).includes(",") ? `"${v}"` : v)).join(",")).join("\n"), "text/csv");
  }
  function jsonIndir() {
    const { ozet, an } = S.sonuc;
    A.indir("oyuncu_ozeti.json", JSON.stringify({ not: "İstatistiksel özet; hile kanıtı değildir.", hiz: S.hiz, ozet, anomali: an, uretim: new Date().toISOString() }, null, 2), "application/json");
  }

  // ---------------------------------------------------------------- Lichess
  const bekle = (ms) => new Promise((c) => setTimeout(c, ms));
  // Oyun kimliklerini sırayla indirir (Lichess istek sınırına saygı: istekler arası 600 ms)
  async function oyunlariIndir(kimlikler, durum) {
    const pgn = [], hatalar = [];
    let bulunamayan = 0;
    for (let i = 0; i < kimlikler.length; i++) {
      durum(`${i + 1} / ${kimlikler.length} oyun Lichess'ten getiriliyor…`);
      try {
        const r = await fetch(M.lichessAdres(kimlikler[i]), { headers: { Accept: "application/x-chess-pgn" } });
        if (r.status === 429) { hatalar.push("Lichess istek sınırına ulaşıldı; bir dakika sonra tekrar dene."); break; }
        if (!r.ok) { bulunamayan++; hatalar.push(`${A.esc(kimlikler[i])}: oyun bulunamadı (HTTP ${r.status})`); continue; }
        pgn.push(await r.text());
      } catch (e) {
        hatalar.push(`${A.esc(kimlikler[i])}: bağlantı kurulamadı (internet yok ya da tarayıcı engelledi)`);
      }
      if (i < kimlikler.length - 1) await bekle(600);
    }
    return { pgn, hatalar, bulunamayan };
  }
  // Kullanıcının son analizli oyunlarını tek istekte indirir
  async function kullaniciIndir(ad, n, durum) {
    durum(`<b>${A.esc(ad)}</b> için son ${n} analizli dereceli oyun Lichess'ten getiriliyor… (birkaç saniye sürebilir)`);
    let r;
    try { r = await fetch(M.lichessKullaniciAdres(ad, n), { headers: { Accept: "application/x-chess-pgn" } }); }
    catch (e) { return { hata: "Lichess'e bağlanılamadı. İnternet bağlantını kontrol et." }; }
    if (r.status === 404) return { hata: `"${A.esc(ad)}" adlı bir Lichess kullanıcısı bulunamadı.`, bulunamadi: true };
    if (r.status === 429) return { hata: "Lichess istek sınırına ulaşıldı; bir dakika sonra tekrar dene." };
    if (!r.ok) return { hata: `Lichess yanıt vermedi (HTTP ${r.status}).` };
    const metin = await r.text();
    if (!/\[Event/.test(metin)) return { hata: `<b>${A.esc(ad)}</b> için bilgisayar analizi yapılmış dereceli oyun bulunamadı. Lichess'te oyunlarına "Bilgisayar analizi iste" yaptıktan sonra tekrar dene.` };
    return { metin };
  }

  async function lichessGetir() {
    const satirlar = $("lichessGirdi").value.split(/\s+/).map((s) => s.trim()).filter(Boolean);
    const kimlikler = [...new Set(satirlar.map(M.lichessKimlik).filter(Boolean))];
    if (!kimlikler.length) { A.mesaj("yukleMesaj", "hata", "Geçerli bir Lichess oyun bağlantısı ya da 8 karakterlik oyun kimliği bulunamadı."); return; }
    const dugme = $("lichessGetir"), durum = $("lichessDurum");
    dugme.disabled = true;
    const { pgn, hatalar } = await oyunlariIndir(kimlikler, (m) => { durum.innerHTML = `<span class="yukleniyor"></span> ${m}`; });
    dugme.disabled = false;
    durum.textContent = "";
    S.paylasDeger = kimlikler.join(" ");
    if (pgn.length) {
      $("pgnGirdi").value = pgn.join("\n\n");
      yukle(pgn.join("\n\n"), "Lichess");
    }
    if (hatalar.length) $("yukleMesaj").insertAdjacentHTML("beforeend", `<div class="not-kutu uyari"><span class="simge">!</span><div>${hatalar.join("<br>")}</div></div>`);
  }

  // Tek kutu: kullanıcı adı, oyun bağlantısı ya da PGN
  async function hizliIncele() {
    const girdi = $("hizliGirdi").value.trim();
    const t = M.girdiTuru(girdi);
    const dugme = $("hizliDugme");
    const durum = (m) => { $("hizliDurum").innerHTML = `<div class="not-kutu bilgi"><span class="simge"><span class="yukleniyor"></span></span><div>${m}</div></div>`; };
    if (!t.tur) {
      A.mesaj("hizliDurum", "hata", "Bunu tanıyamadım. Bir Lichess kullanıcı adı (ör. <code>kullanici_adi</code>), oyun bağlantısı (ör. <code>https://lichess.org/AbCdEfGh</code>) ya da PGN metni yaz.");
      return;
    }
    S.paylasDeger = null;
    if (t.tur === "pgn") { if (yukle(t.metin, "yapıştırılan PGN", { mesaj: "hizliDurum" })) sonucaKaydir(); return; }
    dugme.disabled = true;
    try {
      const n = +$("hizliSayi").value;
      if (t.tur === "oyun") {
        // Çıplak 8 karakter hem kullanıcı adı hem oyun kimliği olabilir: önce kullanıcı adı denenir
        // (Lichess'in olmayan oyun yanıtı CORS başlığı taşımadığı için tarayıcıda okunamaz; kullanıcı uç noktasınınki okunur)
        if (t.belirsiz) {
          const r = await kullaniciIndir(t.ad, n, durum);
          if (!r.bulunamadi) { await kullaniciSonucu(t.ad, r); return; }
        }
        const { pgn, hatalar } = await oyunlariIndir(t.kimlikler, durum);
        if (!pgn.length) { A.mesaj("hizliDurum", "hata", hatalar.join("<br>") || "Oyun getirilemedi."); return; }
        S.paylasDeger = t.kimlikler.join(" ");
        if (yukle(pgn.join("\n\n"), pgn.length > 1 ? `${pgn.length} Lichess oyunu` : "Lichess oyunu", { mesaj: "hizliDurum" })) sonucaKaydir();
        if (hatalar.length) $("hizliDurum").insertAdjacentHTML("beforeend", `<div class="not-kutu uyari"><span class="simge">!</span><div>${hatalar.join("<br>")}</div></div>`);
      } else await kullaniciAkisi(t.ad, n, durum);
    } finally { dugme.disabled = false; }
  }
  async function kullaniciAkisi(ad, n, durum) {
    return kullaniciSonucu(ad, await kullaniciIndir(ad, n, durum));
  }
  function kullaniciSonucu(ad, r) {
    if (r.hata) { A.mesaj("hizliDurum", "hata", r.hata); return; }
    S.paylasDeger = ad;
    if (yukle(r.metin, `${ad} · son analizli oyunlar`, { mesaj: "hizliDurum", oyuncu: ad })) sonucaKaydir();
  }
  function sonucaKaydir() {
    const el = $("sadeOzet");
    if (el) setTimeout(() => el.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
  }

  // ---------------------------------------------------------------- kurulum
  function kur() {
    A.$$("#incele .sekmeler button").forEach((b) => b.addEventListener("click", () => {
      A.$$("#incele .sekmeler button").forEach((x) => x.setAttribute("aria-selected", String(x === b)));
      A.$$("#incele .sekme-icerik").forEach((x) => x.classList.toggle("etkin", x.id === b.dataset.sekme));
    }));
    $("pgnAnaliz").addEventListener("click", () => { S.paylasDeger = null; yukle($("pgnGirdi").value, "yapıştırılan metin"); });
    $("pgnTemizle").addEventListener("click", () => { $("pgnGirdi").value = ""; A.mesaj("yukleMesaj"); $("sonucAlani").hidden = true; S.oyunlar = []; });
    $("pgnDosya").addEventListener("change", async (e) => {
      const metinler = await Promise.all([...e.target.files].map((f) => f.text()));
      if (!metinler.length) return;
      $("pgnGirdi").value = metinler.join("\n\n");
      yukle($("pgnGirdi").value, `${metinler.length} dosya`);
      e.target.value = "";
    });
    $("lichessGetir").addEventListener("click", lichessGetir);
    $("hizliDugme").addEventListener("click", hizliIncele);
    $("hizliGirdi").addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); hizliIncele(); } });
    A.$$("[data-hizli-ornek]").forEach((b) => b.addEventListener("click", () => {
      const O = window.ORNEK_OYUNLAR, coklu = b.dataset.hizliOrnek === "coklu";
      S.paylasDeger = null;
      $("hizliGirdi").value = "";
      if (yukle(coklu ? O.coklu : O.tekler[3].pgn, coklu ? "7 oyunluk örnek" : "örnek oyun", { mesaj: "hizliDurum" })) sonucaKaydir();
    }));
    // Paylaşılan bağlantı: ?incele=kullanici_adi ya da ?incele=oyun_kimligi
    const paylasilan = new URLSearchParams(location.search).get("incele");
    if (paylasilan) {
      $("hizliGirdi").value = paylasilan;
      if (location.hash !== "#incele") location.hash = "incele";
      setTimeout(hizliIncele, 0);
    }
    const O = window.ORNEK_OYUNLAR;
    $("ornekDugmeler").innerHTML = O.tekler.map((t, i) => `<button class="dugme" data-ornek="${i}">${A.esc(t.ad)}</button>`).join("") +
      `<button class="dugme ana" data-ornek="coklu">7 oyunluk oyuncu örneği</button>`;
    A.$$("#ornekDugmeler [data-ornek]").forEach((b) => b.addEventListener("click", () => {
      const pgn = b.dataset.ornek === "coklu" ? O.coklu : O.tekler[+b.dataset.ornek].pgn;
      S.paylasDeger = null;
      $("pgnGirdi").value = pgn;
      yukle(pgn, b.dataset.ornek === "coklu" ? "7 oyunluk örnek" : "örnek oyun");
    }));
    $("oyuncuSec").addEventListener("change", (e) => { S.oyuncu = e.target.value; hizSecenekleri(); S.oyunIndeks = 0; hesaplaVeCiz(); });
    $("hizSec").addEventListener("change", (e) => { S.hiz = e.target.value; S.oyunIndeks = 0; hesaplaVeCiz(); });
    $("oyunSec").addEventListener("change", (e) => { S.oyunIndeks = +e.target.value; oyunTablosu(); hamleCiz(); });
    $("yalnizAnaliz").addEventListener("change", hamleTablosu);
    $("simOran").addEventListener("input", simCiz);
    $("simSure").addEventListener("change", simCiz);
    $("csvIndir").addEventListener("click", csvIndir);
    $("jsonIndir").addEventListener("click", jsonIndir);
  }

  function yenidenCiz() { if (S.sonuc && S.oyunlar.length) hesaplaVeCiz(); }

  window.Incele = { kur, yenidenCiz, yukle, hizliIncele, durum: S };
})();
