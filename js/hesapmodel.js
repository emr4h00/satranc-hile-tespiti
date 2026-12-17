/* Denetimli hesap modeli: gerçek Lichess etiketiyle (ToS işareti) eğitilmiş yığınlı LightGBM.
 * Bu dosya hem tarayıcıda hem de eğitim betiklerinde (Node) AYNEN kullanılır; böylece eğitimdeki özellikler ile
 * arayüzdeki özellikler aynı koddan gelir.
 *   Tarayıcı: window.HesapModel = HesapModelFabrika(window.ChessJS.Chess)
 *   Node:     require("./hesapmodel.js")(Chess)
 */
(function (kok, fabrika) {
  if (typeof module === "object" && module.exports) module.exports = fabrika;
  else kok.HesapModelFabrika = fabrika;
})(typeof self !== "undefined" ? self : this, function (Chess) {
  "use strict";

  const MAX_FARK = 100;          // eğitimde yalnız rakiple reyting farkı ≤ 100 olan oyunlar kullanıldı
  const MIN_OYUN = 3, MIN_HAMLE = 60;
  const DEG = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const HAMLE_SUT = ["elo", "bullet", "classical", "ply", "e_once", "e_abs", "kayip", "y", "bek", "artik",
    "sure_rel", "sure_log", "kalan_oran", "onceki_sure_rel", "rakip_hata", "e_degisim2", "yasal", "sah_altinda",
    "alis_var", "alis_sayisi", "oynanan_alis", "oynanan_sah", "malzeme", "malzeme_fark", "tek_hamle", "rakip_kalan_oran", "saat_fark", "oyun_ilerleme"];
  const HESAP_OZ = ["kayip_ort", "kayip_p90", "iyi", "cok_iyi", "hata100", "hata300", "art_ort", "art_sd", "elo",
    "dengeli_kayip", "dengeli_iyi", "kaybeden_kayip", "kazanan_kayip", "firsat_cezalandirma", "zor_art", "zor_iyi", "kolay_art", "baski_pay", "baski_kayip_fark",
    "sure_logsd", "sure_cv", "sure_med", "sure_p90_p10", "ani", "dengeli_ani", "sure_zorluk_kor", "sure_hata_kor", "sure_eval_kor", "sure_oto_kor", "oyun_ici_sure_sd",
    "oyun_acpl_sd", "oyun_temiz_pay", "oyun_art_p25", "oyun_art_pay", "oyun_art_cok_pay", "oyun_iyi_pay", "oyun_art_med", "oyun_art_sd", "oyun_acpl_p25", "pay_bullet", "pay_classical"];
  const TOPLAM_AD = ["h_logit_ort", "h_logit_med", "h_logit_p90", "h_pay05", "h_pay07", "h_oyun_p75", "h_oyun_sd", "h_oyun_poz_pay", "h_karmasik_ort", "h_baski_ort"];

  // ------------------------------------------------------------ oyun kaydı (motor.oyunAnaliz çıktısından)
  /** an: Motor.oyunAnaliz(oyun); oyun: Motor.pgnAyristir öğesi; renk: "beyaz" | "siyah".
   *  Dönen kayıt hem hesap özellikleri hem hamle vektörleri için kullanılır. Uygun değilse null. */
  function oyunKaydi(oyun, an, renk) {
    const bi = an.bilgi, b = oyun.basliklar || {};
    const elo = renk === "beyaz" ? bi.beyazElo : bi.siyahElo, rElo = renk === "beyaz" ? bi.siyahElo : bi.beyazElo;
    if (!bi.baz || elo === null || rElo === null) return null;
    const sonuc = renk === "beyaz" ? (b.Result === "1-0" ? 1 : b.Result === "0-1" ? 0 : 0.5) : (b.Result === "0-1" ? 1 : b.Result === "1-0" ? 0 : 0.5);
    const s = an.satirlar;
    // Karmaşıklık: yalnız bu tarafın analiz hamlelerinde (tahta yeniden oynanır)
    const gerek = new Set();
    s.forEach((r, i) => { if (r.renk === renk && r.analiz) gerek.add(i); });
    const poz = [];
    if (Chess) {
      const c = new Chess();
      for (let i = 0; i < oyun.hamleler.length; i++) {
        if (gerek.has(i)) {
          const yasal = c.moves();
          let mal = 0, malFark = 0;
          const fen = c.fen(), tahta = fen.split(" ")[0], sira = fen.split(" ")[1];
          for (const ch of tahta) { const d = DEG[ch.toLowerCase()]; if (d === undefined) continue; mal += d; const beyaz = ch === ch.toUpperCase(); malFark += ((beyaz ? "w" : "b") === sira ? 1 : -1) * d; }
          let alis = 0; for (const m of yasal) if (m.includes("x")) alis++;
          const san = oyun.hamleler[i].san;
          poz[i] = { yasal: yasal.length, sah: c.inCheck() ? 1 : 0, alis, mal, malFark, oAlis: san.includes("x") ? 1 : 0, oSah: /[+#]/.test(san) ? 1 : 0 };
        }
        try { c.move(oyun.hamleler[i].san); } catch (e) { break; }
      }
    }
    const tip = bi.baz / 40 + bi.artis;
    const hamleler = [];
    let oncekiRel = null;
    for (let i = 0; i < s.length; i++) {
      const r = s[i];
      if (r.renk !== renk) continue;
      const rel = r.harcanan !== null ? r.harcanan / tip : null;
      if (r.analiz) {
        const p = poz[i];
        const e2 = i >= 2 && s[i - 2].eOnce !== null ? r.eOnce - s[i - 2].eOnce : 0;
        const v = p ? [elo, bi.hiz === "Bullet" ? 1 : 0, bi.hiz === "Classical" ? 1 : 0, r.ply, r.eOnce, Math.abs(r.eOnce),
          r.kayip, r.y, r.beklenenCp ?? NaN, r.artik ?? NaN, rel, Math.log1p(rel), r.kalan_sn / bi.baz, oncekiRel ?? NaN,
          i > 0 && s[i - 1].kayip !== null ? s[i - 1].kayip : NaN, e2, p.yasal, p.sah, p.alis > 0 ? 1 : 0, p.alis, p.oAlis, p.oSah, p.mal, p.malFark, p.yasal === 1 ? 1 : 0,
          i > 0 && s[i - 1].kalan_sn !== null ? s[i - 1].kalan_sn / bi.baz : NaN, i > 0 && s[i - 1].kalan_sn !== null ? (r.kalan_sn - s[i - 1].kalan_sn) / bi.baz : NaN, r.ply / s.length] : null;
        hamleler.push({ kayip: r.kayip, y: r.y, artik: r.artik, bek: r.beklenenCp, sure: r.harcanan, kalan: r.kalan_sn,
          eOnce: r.eOnce, ply: r.ply, rakipHata: i > 0 ? s[i - 1].kayip : null, v });
      }
      oncekiRel = rel;
    }
    return { hiz: bi.hiz, sonuc, elo, eloFark: elo - rElo, baz: bi.baz, artis: bi.artis, hamleler };
  }

  // ------------------------------------------------------------ yardımcılar
  const ort = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const sd = (a) => { if (a.length < 2) return null; const m = ort(a); return Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (a.length - 1)); };
  const kor = (a, b) => {
    if (a.length < 5) return null;
    const ma = ort(a), mb = ort(b); let s = 0, sa = 0, sb = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; s += x * y; sa += x * x; sb += y * y; }
    return sa > 0 && sb > 0 ? s / Math.sqrt(sa * sb) : null;
  };
  const sira = (a) => { const i = a.map((v, j) => [v, j]).sort((p, q) => p[0] - q[0]); const r = new Array(a.length); i.forEach(([, j], k) => (r[j] = k)); return r; };
  const spearman = (a, b) => (a.length < 5 ? null : kor(sira(a), sira(b)));
  const yuzde = (a, q) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
  const oran = (a, f) => (a.length ? a.filter(f).length / a.length : null);

  // ------------------------------------------------------------ hesap özellikleri
  /** oyunlar: oyunKaydi çıktıları (aynı hesap). Yetersiz veride null. */
  function hesapOzellikleri(oyunlar) {
    const tum = oyunlar.flatMap((g) => g.hamleler.map((h) => ({ ...h, g })));
    if (oyunlar.length < MIN_OYUN || tum.length < MIN_HAMLE) return null;
    const kay = tum.map((h) => h.kayip);
    const mod = tum.filter((h) => h.artik !== null);
    const goreli = (h) => h.sure / (h.g.baz / 40 + h.g.artis);
    const rel = tum.map(goreli);
    const logRel = rel.map((v) => Math.log1p(v));
    const kalanOran = (h) => h.kalan / h.g.baz;
    const dengeli = tum.filter((h) => Math.abs(h.eOnce) <= 100);
    const kaybeden = tum.filter((h) => h.eOnce < -150);
    const kazanan = tum.filter((h) => h.eOnce > 150);
    const firsat = tum.filter((h) => h.rakipHata !== null && h.rakipHata >= 100);
    const zorEsik = yuzde(mod.map((h) => h.bek), 0.67);
    const zor = mod.filter((h) => h.bek >= zorEsik);
    const kolay = mod.filter((h) => h.bek < yuzde(mod.map((x) => x.bek), 0.33));
    const baski = tum.filter((h) => kalanOran(h) < 0.1);
    const rahat = tum.filter((h) => kalanOran(h) > 0.4);
    const oyunOz = oyunlar.filter((g) => g.hamleler.length >= 12).map((g) => {
      const k = g.hamleler.map((h) => h.kayip), a = g.hamleler.filter((h) => h.artik !== null).map((h) => h.artik);
      const r = g.hamleler.map((h) => Math.log1p(h.sure / (g.baz / 40 + g.artis)));
      return { acpl: ort(k), art: a.length ? ort(a) : null, iyi: oran(g.hamleler, (h) => h.kayip <= 5), sureSd: sd(r) };
    });
    const acpl = oyunOz.map((o) => o.acpl), garr = oyunOz.filter((o) => o.art !== null).map((o) => o.art);
    const ardisik = []; for (const g of oyunlar) for (let i = 1; i < g.hamleler.length; i++) ardisik.push([Math.log1p(goreli({ ...g.hamleler[i - 1], g })), Math.log1p(goreli({ ...g.hamleler[i], g }))]);
    return {
      n_oyun: oyunlar.length, n_hamle: tum.length,
      elo: ort(oyunlar.filter((g) => g.elo !== null).map((g) => g.elo)),
      elo_fark: ort(oyunlar.filter((g) => g.eloFark !== null).map((g) => g.eloFark)),
      skor: ort(oyunlar.map((g) => g.sonuc)),
      pay_bullet: oran(oyunlar, (g) => g.hiz === "Bullet"), pay_classical: oran(oyunlar, (g) => g.hiz === "Classical"),
      kayip_ort: ort(kay), kayip_p90: yuzde(kay, 0.9), iyi: oran(tum, (h) => h.kayip <= 5), cok_iyi: oran(tum, (h) => h.kayip === 0),
      hata100: oran(tum, (h) => h.kayip >= 100), hata300: oran(tum, (h) => h.kayip >= 300),
      art_ort: mod.length ? ort(mod.map((h) => h.artik)) : null,
      art_sd: mod.length > 2 ? sd(mod.map((h) => h.artik)) : null,
      dengeli_kayip: dengeli.length >= 10 ? ort(dengeli.map((h) => h.kayip)) : null,
      dengeli_iyi: dengeli.length >= 10 ? oran(dengeli, (h) => h.kayip <= 5) : null,
      kaybeden_kayip: kaybeden.length >= 8 ? ort(kaybeden.map((h) => h.kayip)) : null,
      kazanan_kayip: kazanan.length >= 8 ? ort(kazanan.map((h) => h.kayip)) : null,
      firsat_cezalandirma: firsat.length >= 5 ? oran(firsat, (h) => h.kayip <= 20) : null,
      zor_art: zor.length >= 10 ? ort(zor.map((h) => h.artik)) : null,
      zor_iyi: zor.length >= 10 ? oran(zor, (h) => h.kayip <= 5) : null,
      kolay_art: kolay.length >= 10 ? ort(kolay.map((h) => h.artik)) : null,
      baski_pay: oran(tum, (h) => kalanOran(h) < 0.1),
      baski_kayip_fark: baski.length >= 8 && rahat.length >= 8 ? ort(baski.map((h) => h.kayip)) - ort(rahat.map((h) => h.kayip)) : null,
      sure_logsd: sd(logRel), sure_cv: ort(rel) ? sd(rel) / ort(rel) : null,
      sure_med: yuzde(rel, 0.5), sure_p90_p10: yuzde(rel, 0.9) / Math.max(1e-3, yuzde(rel, 0.1)),
      ani: oran(tum, (h) => h.sure <= 0.5), dengeli_ani: dengeli.length >= 10 ? oran(dengeli, (h) => h.sure <= 1) : null,
      sure_zorluk_kor: spearman(mod.map((h) => goreli(h)), mod.map((h) => h.bek)),
      sure_hata_kor: spearman(rel, kay),
      sure_eval_kor: spearman(rel, tum.map((h) => Math.abs(h.eOnce))),
      sure_oto_kor: kor(ardisik.map((p) => p[0]), ardisik.map((p) => p[1])),
      oyun_ici_sure_sd: ort(oyunOz.filter((o) => o.sureSd !== null).map((o) => o.sureSd)),
      oyun_acpl_min: acpl.length ? Math.min(...acpl) : null,
      oyun_acpl_sd: sd(acpl),
      oyun_temiz_pay: acpl.length ? acpl.filter((v) => v <= 15).length / acpl.length : null,
      oyun_art_min: garr.length ? Math.min(...garr) : null,
      oyun_art_p25: garr.length ? yuzde(garr, 0.25) : null,
      oyun_iyi_max: oyunOz.length ? Math.max(...oyunOz.map((o) => o.iyi)) : null,
      oyun_art_pay: garr.length ? garr.filter((v) => v <= -0.5).length / garr.length : null,
      oyun_art_cok_pay: garr.length ? garr.filter((v) => v <= -0.8).length / garr.length : null,
      oyun_iyi_pay: oyunOz.length ? oyunOz.filter((o) => o.iyi >= 0.6).length / oyunOz.length : null,
      oyun_art_med: garr.length ? yuzde(garr, 0.5) : null,
      oyun_art_sd: garr.length > 2 ? sd(garr) : null,
      oyun_acpl_p25: acpl.length ? yuzde(acpl, 0.25) : null,
    };
  }

  // ------------------------------------------------------------ LightGBM ağaç değerlendirici
  // Ağaç: d = [[özellik, eşik, bayrak, sol, sağ], ...], y = yaprak değerleri; çocuk < 0 ise ~çocuk yaprak indeksi.
  // bayrak: bit0 default_left; bit1-2 missing_type (0 None, 1 Zero, 2 NaN). LightGBM'in NumericalDecision kuralı.
  function agac(a, x) {
    if (!a.d.length) return a.y[0];
    let i = 0;
    for (;;) {
      const n = a.d[i];
      let v = x[n[0]];
      if (v === null || v === undefined) v = NaN;
      const mt = n[2] >> 1;
      if (Number.isNaN(v) && mt !== 2) v = 0;
      let git;
      if ((mt === 1 && Math.abs(v) <= 1e-35) || (mt === 2 && Number.isNaN(v))) git = n[2] & 1 ? n[3] : n[4];
      else git = v <= n[1] ? n[3] : n[4];
      if (git < 0) return a.y[~git];
      i = git;
    }
  }
  function ham(model, x) { let s = 0; for (const a of model.agac) s += agac(a, x); return s; }
  const sigmoid = (z) => 1 / (1 + Math.exp(-z));

  // numpy.percentile (doğrusal) ve medyan
  function npYuzde(a, q) {
    const s = Float64Array.from(a).sort(); const k = (s.length - 1) * q / 100, f = Math.floor(k), c = Math.min(f + 1, s.length - 1);
    return s[f] + (s[c] - s[f]) * (k - f);
  }

  /** Hamle puanlarından hesap toplamları (eğitimdeki yigin.py toplamlar() ile aynı). */
  function toplamlar(hamleModel, oyunlar) {
    const ll = [], pp = [], oy = [], kk = [], bb = [];
    const iY = HAMLE_SUT.indexOf("yasal"), iE = HAMLE_SUT.indexOf("e_abs"), iK = HAMLE_SUT.indexOf("kalan_oran");
    oyunlar.forEach((g, gi) => {
      for (const h of g.hamleler) {
        if (!h.v) continue;
        const x = h.v.map((v) => (v === null || v === undefined ? NaN : Math.fround(v))); // eğitim verisi Float32 idi
        const p = sigmoid(ham(hamleModel, x));
        const pc = Math.min(Math.max(p, 1e-4), 1 - 1e-4), qc = Math.min(Math.max(1 - p, 1e-4), 1);
        ll.push(Math.log(pc / qc)); pp.push(p); oy.push(gi);
        kk.push(x[iY] >= 30 && x[iE] <= 150); bb.push(x[iK] < 0.15);
      }
    });
    if (!ll.length) return TOPLAM_AD.map(() => NaN);
    const oyunlarSirali = [...new Set(oy)].sort((a, b) => a - b);
    const oyunOrt = oyunlarSirali.map((g) => { let s = 0, n = 0; for (let i = 0; i < ll.length; i++) if (oy[i] === g) { s += ll[i]; n++; } return s / n; });
    const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
    const std0 = (a) => { const u = m(a); return Math.sqrt(a.reduce((x, y) => x + (y - u) ** 2, 0) / a.length); };
    const kl = ll.filter((_, i) => kk[i]), bl = ll.filter((_, i) => bb[i]);
    return [m(ll), npYuzde(ll, 50), npYuzde(ll, 90), m(pp.map((p) => (p > 0.5 ? 1 : 0))), m(pp.map((p) => (p > 0.7 ? 1 : 0))),
      npYuzde(oyunOrt, 75), oyunOrt.length > 1 ? std0(oyunOrt) : 0, m(oyunOrt.map((v) => (v > 0 ? 1 : 0))),
      kl.length >= 10 ? m(kl) : NaN, bl.length >= 10 ? m(bl) : NaN];
  }

  /** Bir hesabın uygun oyun kayıtlarından model sonucu.
   *  M: { hamle, ust, temiz_dagilim:[%0..%100 eşikleri], ... } (model_veri.js). */
  function degerlendir(M, kayitlar) {
    const oyunlar = kayitlar.filter((k) => k && Math.abs(k.eloFark) <= MAX_FARK);
    const oz = hesapOzellikleri(oyunlar);
    if (!oz) return { yeterli: false, oyun: oyunlar.length, hamle: oyunlar.reduce((s, g) => s + g.hamleler.length, 0), disarida: kayitlar.length - oyunlar.length };
    const top = toplamlar(M.hamle, oyunlar);
    const x = HESAP_OZ.map((c) => (oz[c] === null || oz[c] === undefined ? NaN : oz[c])).concat(top);
    const olasilik = sigmoid(ham(M.ust, x));
    return { yeterli: true, oyun: oyunlar.length, hamle: oz.n_hamle, disarida: kayitlar.length - oyunlar.length, olasilik, ozellik: oz, toplam: Object.fromEntries(TOPLAM_AD.map((k, i) => [k, top[i]])) };
  }

  return { MAX_FARK, MIN_OYUN, MIN_HAMLE, HAMLE_SUT, HESAP_OZ, TOPLAM_AD, oyunKaydi, hesapOzellikleri, toplamlar, degerlendir, ham, sigmoid };
});
