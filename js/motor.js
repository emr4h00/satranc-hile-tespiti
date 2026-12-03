/*
 * Analiz motoru: PGN ayrıştırma, hamle özellikleri, beklenen hata modeli (Spark GBT'nin
 * birebir taşınmış hali), oyuncu özeti, reytinge koşullu z-skor ve KMeans anomali skoru.
 * Notebook 01 ve 03'teki kurallarla aynıdır. Tarayıcıda window.Motor, Node'da module.exports.
 */
(function (kok, fabrika) {
  if (typeof module === "object" && module.exports) module.exports = fabrika;
  else kok.Motor = fabrika(kok.PROJE_VERI);
})(this, function (VERI) {
  "use strict";

  const KITAP_PLY = 10;        // ilk 10 yarım hamle analiz dışı (açılış teorisi)
  const KARARLI_CP = 1000;     // |değerlendirme| bunu aşarsa oyun bitmiş sayılır
  const KAYIP_TAVAN = 1000;    // tek hamlenin en büyük kaybı
  const IYI_HAMLE_CP = 5;      // "motora yakın" eşiği
  const HIZLI_SN = 2.0;        // "hızlı hamle" eşiği
  const MIN_OYUN = 5, MIN_HAMLE = 200;   // 03'teki güvenilirlik şartı
  const HIZLAR = ["Bullet", "Blitz", "Classical"];
  const OZ = ["art_ort", "log_sure_std", "hizli_oran", "kor_sure_hata"];

  // ---------------------------------------------------------------- PGN
  function pgnAyristir(metin) {
    const oyunlar = [];
    let basliklar = {}, hamleSatiri = [], basliktaMi = false;
    const bitir = () => {
      if (Object.keys(basliklar).length || hamleSatiri.length) {
        oyunlar.push({ basliklar, hamleler: hamleMetniAyristir(hamleSatiri.join(" ")) });
      }
      basliklar = {}; hamleSatiri = [];
    };
    for (const ham of String(metin || "").replace(/\r/g, "").split("\n")) {
      const s = ham.trim();
      const b = s.match(/^\[(\w+)\s+"(.*)"\]$/);
      if (b) {
        if (hamleSatiri.length && !basliktaMi) bitir();
        basliklar[b[1]] = b[2].replace(/\\"/g, '"');
        basliktaMi = true;
      } else if (s) {
        hamleSatiri.push(s);
        basliktaMi = false;
      }
    }
    bitir();
    return oyunlar.filter((o) => o.hamleler.length > 0);
  }

  // Standart cebirsel gösterim (SAN): taş hamlesi, piyon hamlesi/terfi, rok, boş hamle
  const SAN = /^(?:[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=?[QRBN])?|O-O(?:-O)?|0-0(?:-0)?|--)[+#]?$/;

  function hamleMetniAyristir(metin) {
    const hamleler = [];
    let i = 0, derinlik = 0;
    const n = metin.length;
    while (i < n) {
      const c = metin[i];
      if (c === "{") {
        const son = metin.indexOf("}", i + 1);
        const yorum = metin.slice(i + 1, son < 0 ? n : son);
        if (derinlik === 0 && hamleler.length) yorumIsle(hamleler[hamleler.length - 1], yorum);
        i = son < 0 ? n : son + 1;
      } else if (c === "(") { derinlik++; i++; }
      else if (c === ")") { derinlik = Math.max(0, derinlik - 1); i++; }
      else if (c === ";") { const son = metin.indexOf("\n", i); i = son < 0 ? n : son + 1; }
      else if (/\s/.test(c)) i++;
      else {
        let j = i;
        while (j < n && !/[\s{}()]/.test(metin[j])) j++;
        const tok = metin.slice(i, j);
        i = j;
        if (derinlik > 0) continue;
        if (/^\d+\.+$/.test(tok) || /^\$\d+$/.test(tok) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(tok)) continue;
        const temiz = tok.replace(/^\d+\.+/, "").replace(/[!?]+$/, "");
        if (!temiz || !SAN.test(temiz)) continue;
        hamleler.push({ ply: hamleler.length + 1, san: temiz, eval_cp: null, mat: null, kalan_sn: null });
      }
    }
    return hamleler;
  }

  function yorumIsle(hamle, yorum) {
    const e = yorum.match(/\[%eval\s+([^\]\s]+)\]/);
    if (e) {
      const v = e[1];
      if (v.startsWith("#")) { const m = parseInt(v.slice(1), 10); if (!Number.isNaN(m)) { hamle.eval_cp = m < 0 ? -10000 : 10000; hamle.mat = true; } }
      else { const f = parseFloat(v); if (Number.isFinite(f)) { hamle.eval_cp = Math.round(f * 100); hamle.mat = false; } }
    }
    const k = yorum.match(/\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/);
    if (k) hamle.kalan_sn = (+k[1]) * 3600 + (+k[2]) * 60 + parseFloat(k[3]);
  }

  // ---------------------------------------------------------------- oyun bilgisi
  function sureKontrolu(tc) {
    const m = String(tc || "").match(/^(\d+)\+(\d+)$/);
    return m ? { baz: +m[1], artis: +m[2] } : null;
  }

  // Lichess'in 2017'deki sınıflandırması: tahmini süre = baz + 40 × artış.
  // 2018'de eklenen "Rapid" bu projede Classical'a düşer (2017 verisinde Rapid yoktu).
  function hizSinifi(tc) {
    const s = sureKontrolu(tc);
    if (!s) return "Correspondence";
    const t = s.baz + 40 * s.artis;
    if (t < 29) return "UltraBullet";
    if (t < 179) return "Bullet";
    if (t < 479) return "Blitz";
    return "Classical";
  }

  function eloKova(elo) {
    return Math.min(2200, Math.max(1000, Math.floor(elo / 200) * 200));
  }

  function oyunBilgisi(oyun) {
    const b = oyun.basliklar;
    const sk = sureKontrolu(b.TimeControl);
    const sayi = (v) => (v && /^\d+$/.test(v) ? +v : null);
    return {
      beyaz: b.White || "Beyaz", siyah: b.Black || "Siyah",
      beyazElo: sayi(b.WhiteElo), siyahElo: sayi(b.BlackElo),
      sonuc: b.Result || "*", tarih: b.UTCDate || b.Date || "", olay: b.Event || "",
      acilis: b.Opening || "", eco: b.ECO || "", bitis: b.Termination || "",
      sure: b.TimeControl || "-", baz: sk ? sk.baz : null, artis: sk ? sk.artis : null,
      hiz: hizSinifi(b.TimeControl), varyant: b.Variant || "Standard",
      evalSayisi: oyun.hamleler.filter((h) => h.eval_cp !== null).length,
      saatSayisi: oyun.hamleler.filter((h) => h.kalan_sn !== null).length,
      plySayisi: oyun.hamleler.length,
      kimlik: b.GameId || (b.Site || "").split("/").pop() || "",
    };
  }

  // ---------------------------------------------------------------- beklenen hata modeli (GBT)
  function hizVektoru(hiz) {
    const i = VERI.gbt.hizEtiket.indexOf(hiz);
    const v = [0, 0];               // OneHotEncoder(dropLast=True): son kategori [0, 0]
    if (i >= 0 && i < 2) v[i] = 1;
    return v;
  }

  function gbtTahmin(x) {
    const { agac, agirlik } = VERI.gbt;
    let top = 0;
    for (let t = 0; t < agac.length; t++) {
      const dugum = agac[t];
      let d = dugum[0];
      while (d[0] >= 0) {
        const deger = x[d[0]];
        const sola = d[2] === -1 ? deger <= d[1] : d[1].indexOf(deger) >= 0;
        d = dugum[sola ? d[3] : d[4]];
      }
      top += agirlik[t] * d[5];
    }
    return top;
  }

  // ---------------------------------------------------------------- hamle özellikleri
  function kirp(v) { return Math.min(KARARLI_CP, Math.max(-KARARLI_CP, v)); }

  /** Bir oyunun her yarım hamlesi için kayıp, süre ve (uygunsa) beklenen kayıp. */
  function oyunAnaliz(oyun) {
    const bilgi = oyunBilgisi(oyun);
    const h = oyun.hamleler;
    const onceki = [bilgi.baz, bilgi.baz];
    const modelUygun = HIZLAR.indexOf(bilgi.hiz) >= 0;
    const hv = hizVektoru(bilgi.hiz);
    const satirlar = h.map((m, idx) => {
      const ply = idx + 1, beyazMi = ply % 2 === 1, renk = beyazMi ? 0 : 1;
      const elo = beyazMi ? bilgi.beyazElo : bilgi.siyahElo;
      const evalOnce = idx > 0 ? h[idx - 1].eval_cp : null;
      const isaret = beyazMi ? 1 : -1;
      const eOnce = evalOnce === null ? null : evalOnce * isaret;
      const eSonra = m.eval_cp === null ? null : m.eval_cp * isaret;
      let harcanan = null;
      if (m.kalan_sn !== null && bilgi.baz !== null) {
        if (ply > 2 && onceki[renk] !== null) harcanan = Math.max(onceki[renk] + bilgi.artis - m.kalan_sn, 0);
        onceki[renk] = m.kalan_sn;
      }
      const kayip = eOnce !== null && eSonra !== null
        ? Math.min(KAYIP_TAVAN, Math.max(0, kirp(eOnce) - kirp(eSonra))) : null;
      const analiz = ply > KITAP_PLY && eOnce !== null && eSonra !== null && Math.abs(eOnce) <= KARARLI_CP
        && harcanan !== null && m.kalan_sn !== null;
      const r = {
        ply, hamleNo: Math.ceil(ply / 2), renk: beyazMi ? "beyaz" : "siyah", san: m.san,
        eval_cp: m.eval_cp, mat: m.mat, kalan_sn: m.kalan_sn, harcanan, eOnce, eSonra, kayip, analiz,
        elo, hizli: harcanan !== null ? harcanan <= HIZLI_SN : null, iyi: kayip !== null ? kayip <= IYI_HAMLE_CP : null,
        y: kayip !== null ? Math.log1p(kayip) : null, beklenen: null, beklenenCp: null, artik: null,
        analizDisiNedeni: null,
      };
      if (!analiz) {
        r.analizDisiNedeni = ply <= KITAP_PLY ? "açılış (ilk 10 yarım hamle)"
          : eOnce === null || eSonra === null ? "motor değerlendirmesi yok"
          : Math.abs(eOnce) > KARARLI_CP ? "oyun zaten kararlı (±10 piyon)"
          : "saat bilgisi yok";
      } else if (modelUygun && elo !== null) {
        const x = [elo, ply, Math.abs(eOnce), Math.log1p(harcanan), Math.log1p(Math.max(m.kalan_sn, 0)), hv[0], hv[1]];
        r.beklenen = gbtTahmin(x);
        r.beklenenCp = Math.expm1(r.beklenen);
        r.artik = r.y - r.beklenen;
      }
      return r;
    });
    return { bilgi, satirlar };
  }

  // ---------------------------------------------------------------- oyuncu özeti
  function ortalama(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : null; }
  function sapma(a) {
    if (a.length < 2) return null;
    const m = ortalama(a);
    return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1));
  }
  function korelasyon(a, b) {
    if (a.length < 3) return null;
    const ma = ortalama(a), mb = ortalama(b);
    let sab = 0, saa = 0, sbb = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
    return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
  }
  function medyan(a) {
    if (!a.length) return null;
    const s = [...a].sort((x, y) => x - y), k = Math.floor(s.length / 2);
    return s.length % 2 ? s[k] : (s[k - 1] + s[k]) / 2;
  }

  /** Analiz hamlelerinden oyuncu özellikleri (03'teki tanımlar). */
  function oyuncuOzet(hamleler, oyunSayisi) {
    const a = hamleler.filter((r) => r.analiz);
    const modelli = a.filter((r) => r.artik !== null);
    const logSure = a.map((r) => Math.log1p(r.harcanan));
    const ys = a.map((r) => r.y);
    const kor = korelasyon(logSure, ys);
    return {
      n_oyun: oyunSayisi, n_hamle: a.length, n_model: modelli.length,
      elo_ort: ortalama(a.filter((r) => r.elo !== null).map((r) => r.elo)),
      kayip_ort: ortalama(a.map((r) => r.kayip)), kayip_med: medyan(a.map((r) => r.kayip)),
      iyi_oran: ortalama(a.map((r) => (r.iyi ? 1 : 0))),
      hizli_oran: ortalama(a.map((r) => (r.hizli ? 1 : 0))),
      sure_med: medyan(a.map((r) => r.harcanan)),
      log_sure_std: sapma(logSure),
      kor_sure_hata: kor === null ? 0 : kor,
      art_ort: ortalama(modelli.map((r) => r.artik)),
      beklenen_kayip_ort: ortalama(modelli.map((r) => r.beklenenCp)),
    };
  }

  // ---------------------------------------------------------------- yüzdelik ve anomali
  /** q: %0, %5, ..., %100 yüzdelik değerleri. Değerin dağılımdaki yüzdelik konumu (0–100). */
  function yuzdelikKonum(deger, q) {
    if (!q || deger === null || deger === undefined || !Number.isFinite(deger)) return null;
    const adim = 100 / (q.length - 1);
    if (deger <= q[0]) return 0;
    if (deger >= q[q.length - 1]) return 100;
    for (let i = 1; i < q.length; i++) {
      if (deger <= q[i]) {
        const alt = q[i - 1], ust = q[i];
        const oran = ust > alt ? (deger - alt) / (ust - alt) : 0.5;
        return (i - 1 + oran) * adim;
      }
    }
    return 100;
  }

  function hucreBul(hiz, kova, kaynak) {
    const anahtar = `${hiz}|${kova}`;
    if (kaynak[anahtar]) return { anahtar, kova, yaklasik: false };
    let en = null;
    for (const k of Object.keys(kaynak)) {
      const [h, kv] = k.split("|");
      if (h !== hiz) continue;
      const fark = Math.abs(+kv - kova);
      if (!en || fark < en.fark) en = { anahtar: k, kova: +kv, fark };
    }
    return en ? { anahtar: en.anahtar, kova: en.kova, yaklasik: true } : null;
  }

  /** 03'ün anomali skoru: hücre z-skorları, en yakın KMeans merkezine uzaklık, yüzdelikler. */
  function anomali(ozet, hiz) {
    if (HIZLAR.indexOf(hiz) < 0 || ozet.elo_ort === null || ozet.art_ort === null || ozet.log_sure_std === null) return null;
    const kova = eloKova(ozet.elo_ort);
    const hucre = hucreBul(hiz, kova, VERI.referans);
    if (!hucre) return null;
    const ref = VERI.referans[hucre.anahtar];
    const z = OZ.map((c) => (ozet[c] - ref[c][0]) / ref[c][1]);
    const merkezler = VERI.kmeans.merkez;
    let kume = 0, mesafe = Infinity;
    merkezler.forEach((m, i) => {
      const d = Math.sqrt(m.reduce((s, v, j) => s + (z[j] - v) ** 2, 0));
      if (d < mesafe) { mesafe = d; kume = i; }
    });
    const yonlu = z[0] < 0 ? mesafe : 0;
    const dag = VERI.dagilim[hucre.anahtar] || {};
    const guvenilir = ozet.n_oyun >= MIN_OYUN && ozet.n_hamle >= MIN_HAMLE;
    return {
      hiz, kova: hucre.kova, istenenKova: kova, yaklasik: hucre.yaklasik, hucreN: ref.n,
      z: Object.fromEntries(OZ.map((c, i) => [c, z[i]])), kume, mesafe, yonlu,
      ucEsigi: VERI.kmeans.uc_esigi, uctaMi: mesafe >= VERI.kmeans.uc_esigi,
      yuzdelik: {
        mesafe: yuzdelikKonum(mesafe, dag.mesafe),
        yonlu: yuzdelikKonum(yonlu, dag.yonlu),
        art_ort: yuzdelikKonum(ozet.art_ort, dag.art_ort),
        kayip_ort: yuzdelikKonum(ozet.kayip_ort, dag.oz_kayip_ort),
        iyi_oran: yuzdelikKonum(ozet.iyi_oran, dag.oz_iyi_oran),
        hizli_oran: yuzdelikKonum(ozet.hizli_oran, dag.oz_hizli_oran),
        log_sure_std: yuzdelikKonum(ozet.log_sure_std, dag.oz_log_sure_std),
      },
      guvenilir, eksikOyun: Math.max(0, MIN_OYUN - ozet.n_oyun), eksikHamle: Math.max(0, MIN_HAMLE - ozet.n_hamle),
    };
  }

  /** Oyunun hız/kova hücresindeki hamle düzeyi ortalamaları (02'nin tablosu). */
  function hamleReferansi(hiz, elo) {
    if (elo === null || HIZLAR.indexOf(hiz) < 0) return null;
    const kova = eloKova(elo);
    const satir = VERI.tablolar.hiz_kova.find((r) => r.hiz === hiz && r.elo_kova === kova);
    return satir ? { ...satir, kova } : null;
  }

  // ---------------------------------------------------------------- sentetik hile (04'teki kural)
  function rastgele(tohum) {       // mulberry32: tekrarlanabilir rastgelelik
    let a = tohum >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(r) { let u = 0, v = 0; while (u === 0) u = r(); while (v === 0) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /** Analiz hamlelerinin p kadarını motor hamlesine çevirir (kayıp 0..3 cp); sureSabit ise süre de sabitlenir. */
  function hileEnjekte(satirlar, p, sureSabit, tohum, hiz) {
    const r = rastgele(tohum || 1);
    const analiz = satirlar.filter((s) => s.analiz);
    const lsOrt = ortalama(analiz.map((s) => Math.log1p(s.harcanan)));
    const hv = hizVektoru(hiz);
    return satirlar.map((s) => {
      if (!s.analiz) return s;
      const degis = r() < p;
      const motorKaybi = Math.floor(r() * 4);
      const gurultu = normal(r);
      if (!degis) return s;
      const yeni = { ...s, enjekte: true };
      yeni.kayip = Math.min(s.kayip, motorKaybi);
      yeni.iyi = yeni.kayip <= IYI_HAMLE_CP;
      yeni.y = Math.log1p(yeni.kayip);
      if (sureSabit) {
        const ls = Math.max(0, lsOrt + 0.15 * gurultu);
        yeni.harcanan = Math.expm1(ls);
        yeni.hizli = yeni.harcanan <= HIZLI_SN;
      }
      if (s.beklenen !== null) {
        const x = [s.elo, s.ply, Math.abs(s.eOnce), Math.log1p(yeni.harcanan), Math.log1p(Math.max(s.kalan_sn, 0)), hv[0], hv[1]];
        yeni.beklenen = gbtTahmin(x);
        yeni.beklenenCp = Math.expm1(yeni.beklenen);
        yeni.artik = yeni.y - yeni.beklenen;
      }
      return yeni;
    });
  }

  // ---------------------------------------------------------------- Lichess
  function lichessKimlik(girdi) {
    const s = String(girdi || "").trim();
    const m = s.match(/lichess\.org\/(?:game\/)?(?:export\/)?([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?(?:\/|$|\?|#)/) || s.match(/^([A-Za-z0-9]{8})(?:[A-Za-z0-9]{4})?$/);
    return m ? m[1] : null;
  }
  function lichessAdres(kimlik) {
    return `https://lichess.org/game/export/${kimlik}?evals=true&clocks=true&literate=false`;
  }
  // Bir kullanıcının son analizli, dereceli oyunları (Bullet/Blitz/Rapid/Classical; Rapid 2017 kuralıyla Classical sayılır)
  function lichessKullaniciAdres(ad, n) {
    return `https://lichess.org/api/games/user/${encodeURIComponent(ad)}?max=${n}&rated=true&analysed=true&evals=true&clocks=true&perfType=bullet,blitz,rapid,classical`;
  }
  const KULLANICI = /^[A-Za-z0-9][A-Za-z0-9_-]{1,29}$/;
  /** Tek kutuya yazılanı tanır: PGN metni, oyun bağlantıları/kimlikleri ya da kullanıcı adı. */
  function girdiTuru(metin) {
    const s = String(metin || "").trim();
    if (!s) return { tur: null };
    if (/\[\w+\s+"[^"]*"\]/.test(s) || /(^|\s)1\.\s*[a-hKQRBNO]/.test(s)) return { tur: "pgn", metin: s };
    const parca = s.split(/[\s,;]+/).filter(Boolean);
    const profil = s.match(/lichess\.org\/@\/([A-Za-z0-9_-]{2,30})/);
    if (profil) return { tur: "kullanici", ad: profil[1] };
    const kimlikler = [...new Set(parca.map(lichessKimlik).filter(Boolean))];
    if (kimlikler.length && kimlikler.length === parca.length) {
      // Çıplak 8 karakter hem oyun kimliği hem kullanıcı adı olabilir: önce oyun denenir
      const belirsiz = parca.length === 1 && !/lichess\.org/.test(s) && KULLANICI.test(s);
      return { tur: "oyun", kimlikler, belirsiz, ad: belirsiz ? s : null };
    }
    if (parca.length === 1 && KULLANICI.test(s)) return { tur: "kullanici", ad: s };
    if (kimlikler.length) return { tur: "oyun", kimlikler, belirsiz: false };
    return { tur: null };
  }

  return {
    sabitler: { KITAP_PLY, KARARLI_CP, KAYIP_TAVAN, IYI_HAMLE_CP, HIZLI_SN, MIN_OYUN, MIN_HAMLE, HIZLAR, OZ },
    pgnAyristir, hamleMetniAyristir, oyunBilgisi, hizSinifi, eloKova, gbtTahmin, hizVektoru,
    oyunAnaliz, oyuncuOzet, anomali, hamleReferansi, yuzdelikKonum, hileEnjekte,
    lichessKullaniciAdres, girdiTuru,
    lichessKimlik, lichessAdres, ortalama, medyan, korelasyon,
  };
});
