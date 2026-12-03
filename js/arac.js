/* Ortak yardımcılar: biçimlendirme, tema renkleri, grafikler, seçim düğmeleri, tablolar. */
(function () {
  "use strict";
  const A = {};

  // ---------------------------------------------------------------- biçimlendirme (tr-TR)
  const tr = (b) => new Intl.NumberFormat("tr-TR", { minimumFractionDigits: b, maximumFractionDigits: b });
  A.sayi = (v, b = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : tr(b).format(v));
  A.yuzde = (v, b = 1) => (v === null || v === undefined || !Number.isFinite(v) ? "–" : "%" + tr(b).format(v * 100));
  A.isaretli = (v, b = 2) => (v === null || !Number.isFinite(v) ? "–" : (v > 0 ? "+" : v < 0 ? "−" : "") + tr(b).format(Math.abs(v)));
  A.sure = (sn) => {
    if (sn === null || sn === undefined || !Number.isFinite(sn)) return "–";
    if (sn < 60) return A.sayi(sn, sn < 10 ? 1 : 0) + " sn";
    const d = Math.floor(sn / 60), s = Math.round(sn % 60);
    return `${d}:${String(s).padStart(2, "0")}`;
  };
  A.esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  A.$ = (s, kok = document) => kok.querySelector(s);
  A.$$ = (s, kok = document) => Array.from(kok.querySelectorAll(s));

  // ---------------------------------------------------------------- tema
  A.css = (ad) => getComputedStyle(document.documentElement).getPropertyValue(ad).trim();
  A.seri = (i) => A.css(`--seri-${(i % 6) + 1}`);
  A.HIZ_RENK = { Bullet: 0, Blitz: 1, Classical: 2 };
  A.hizRenk = (h) => A.seri(A.HIZ_RENK[h] ?? 3);
  A.saydam = (renk, a) => {
    const m = renk.match(/^#([0-9a-f]{6})$/i);
    if (!m) return renk;
    const n = parseInt(m[1], 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  };
  A.temaAdi = () => document.documentElement.getAttribute("data-tema") || "acik";

  function grafikVarsayilanlari() {
    if (!window.Chart) return;
    const C = window.Chart;
    C.defaults.font.family = A.css("--govde-font");
    C.defaults.font.size = 12.5;
    C.defaults.color = A.css("--metin-2");
    C.defaults.borderColor = A.css("--cizgi");
    C.defaults.plugins.legend.labels.boxWidth = 12;
    C.defaults.plugins.legend.labels.boxHeight = 12;
    C.defaults.plugins.tooltip.backgroundColor = A.css("--metin");
    C.defaults.plugins.tooltip.titleColor = A.css("--yuzey");
    C.defaults.plugins.tooltip.bodyColor = A.css("--yuzey");
    C.defaults.plugins.tooltip.padding = 10;
    C.defaults.plugins.tooltip.cornerRadius = 6;
    C.defaults.maintainAspectRatio = false;
    // Hareket azaltma tercihine saygı: animasyonsuz çiz
    const azalt = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    C.defaults.animation.duration = azalt ? 0 : 350;
  }

  // Hata çubuğu eklentisi: veri kümesinde hata: [[alt, ust], ...] varsa çizer (dikey ve yatay çubuklar)
  const hataEklentisi = {
    id: "hataCubugu",
    afterDatasetsDraw(chart) {
      const { ctx } = chart;
      const yatay = chart.options.indexAxis === "y";
      chart.data.datasets.forEach((ds, i) => {
        if (!ds.hata) return;
        const meta = chart.getDatasetMeta(i);
        if (meta.hidden) return;
        const olcek = yatay ? chart.scales.x : chart.scales.y;
        ctx.save();
        ctx.strokeStyle = A.css("--metin");
        ctx.lineWidth = 1.4;
        meta.data.forEach((cubuk, j) => {
          const h = ds.hata[j];
          if (!h || h[0] === null) return;
          const a = olcek.getPixelForValue(h[0]), u = olcek.getPixelForValue(h[1]);
          ctx.beginPath();
          if (yatay) { ctx.moveTo(a, cubuk.y); ctx.lineTo(u, cubuk.y); ctx.moveTo(a, cubuk.y - 4); ctx.lineTo(a, cubuk.y + 4); ctx.moveTo(u, cubuk.y - 4); ctx.lineTo(u, cubuk.y + 4); }
          else { ctx.moveTo(cubuk.x, a); ctx.lineTo(cubuk.x, u); ctx.moveTo(cubuk.x - 4, a); ctx.lineTo(cubuk.x + 4, a); ctx.moveTo(cubuk.x - 4, u); ctx.lineTo(cubuk.x + 4, u); }
          ctx.stroke();
        });
        ctx.restore();
      });
    },
  };
  // Yatay referans çizgisi: options.plugins.referans = { deger, eksen: "y" | "x", renk }
  const referansEklentisi = {
    id: "referans",
    afterDraw(chart, args, opt) {
      if (!opt || opt.deger === undefined || opt.deger === null) return;
      const eksen = opt.eksen || "y";
      const olcek = chart.scales[eksen];
      if (!olcek) return;
      const p = olcek.getPixelForValue(opt.deger);
      const { ctx, chartArea: c } = chart;
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = opt.renk || A.css("--metin-soluk");
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      if (eksen === "y") { ctx.moveTo(c.left, p); ctx.lineTo(c.right, p); } else { ctx.moveTo(p, c.top); ctx.lineTo(p, c.bottom); }
      ctx.stroke();
      if (opt.etiket) {
        ctx.setLineDash([]);
        ctx.font = "11px " + A.css("--govde-font");
        const g = ctx.measureText(opt.etiket).width;
        const x = eksen === "y" ? c.right - g - 4 : p + 4, y = eksen === "y" ? p - 5 : c.top + 12;
        // Etiketin altına zemin rengi: çubukların üstünde de okunur kalsın
        ctx.fillStyle = A.saydam(A.css("--yuzey"), 0.85);
        ctx.fillRect(x - 3, y - 10, g + 6, 14);
        ctx.fillStyle = opt.renk || A.css("--metin-soluk");
        ctx.fillText(opt.etiket, x, y);
      }
      ctx.restore();
    },
  };

  const grafikler = new Map();
  A.grafik = (id, ayar) => {
    const tuval = document.getElementById(id);
    if (!tuval || !window.Chart) return null;
    if (grafikler.has(id)) grafikler.get(id).destroy();
    ayar.plugins = [...(ayar.plugins || []), hataEklentisi, referansEklentisi];
    const g = new window.Chart(tuval, ayar);
    grafikler.set(id, g);
    return g;
  };
  A.grafikSil = (id) => { if (grafikler.has(id)) { grafikler.get(id).destroy(); grafikler.delete(id); } };
  A.temaUygula = (tema) => {
    document.documentElement.setAttribute("data-tema", tema);
    try { localStorage.setItem("hile-tema", tema); } catch (e) { /* özel pencere */ }
    A.$$("[data-tema-sec]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.temaSec === tema)));
    grafikVarsayilanlari();
  };
  A.grafikVarsayilanlari = grafikVarsayilanlari;

  // Ortak eksen ayarları
  A.eksen = (baslik, ek = {}) => ({ title: { display: !!baslik, text: baslik, color: A.css("--metin-soluk"), font: { size: 12 } }, grid: { color: A.css("--cizgi") }, ...ek });
  A.yuzdeEksen = (baslik, ek = {}) => A.eksen(baslik, { ticks: { callback: (v) => "%" + Math.round(v * 100) }, ...ek });

  // ---------------------------------------------------------------- seçim düğmeleri
  /** Tek seçimli düğme grubu. secenekler: [{ deger, ad }] */
  A.secimKur = (kap, secenekler, baslangic, degisti) => {
    if (!kap) return;
    kap.innerHTML = "";
    secenekler.forEach((s) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = s.ad;
      b.dataset.deger = s.deger;
      b.setAttribute("aria-pressed", String(s.deger === baslangic));
      b.addEventListener("click", () => {
        A.$$("button", kap).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
        degisti(s.deger);
      });
      kap.appendChild(b);
    });
  };
  /** Çok seçimli onay kutuları. */
  A.cokluSecimKur = (kap, secenekler, secili, degisti) => {
    if (!kap) return;
    kap.innerHTML = "";
    const durum = new Set(secili);
    secenekler.forEach((s) => {
      const l = document.createElement("label");
      l.className = "onay";
      l.innerHTML = `<input type="checkbox" ${durum.has(s.deger) ? "checked" : ""}> ${A.esc(s.ad)}`;
      l.querySelector("input").addEventListener("change", (e) => {
        if (e.target.checked) durum.add(s.deger); else durum.delete(s.deger);
        degisti([...durum]);
      });
      kap.appendChild(l);
    });
  };

  // ---------------------------------------------------------------- tablolar
  /** sutunlar: [{ ad, alan | fn, sayi: true, sinif }] */
  A.tablo = (kap, sutunlar, satirlar, secenek = {}) => {
    const el = typeof kap === "string" ? document.getElementById(kap) : kap;
    if (!el) return;
    const bas = `<thead><tr>${sutunlar.map((s) => `<th class="${s.sayi ? "sayi" : ""}">${s.ad}</th>`).join("")}</tr></thead>`;
    const gov = `<tbody>${satirlar.map((r, i) => `<tr${secenek.satirSinif ? ` class="${secenek.satirSinif(r, i)}"` : ""}${secenek.satirVeri ? ` data-i="${i}"` : ""}>${sutunlar.map((s) => {
      const v = s.fn ? s.fn(r, i) : r[s.alan];
      return `<td class="${s.sayi ? "sayi" : ""} ${s.sinif || ""}">${v ?? "–"}</td>`;
    }).join("")}</tr>`).join("")}</tbody>`;
    const html = `<table class="tablo">${bas}${gov}</table>`;
    if (el.tagName === "TABLE") el.innerHTML = bas + gov; else el.innerHTML = html;
  };

  /** Isı haritası hücresi: hedefe göre sapma (0 = hedef) için arka plan rengi. */
  A.isiRenk = (deger, min, max, ters = false) => {
    const t = Math.max(0, Math.min(1, (deger - min) / (max - min || 1)));
    const k = ters ? 1 - t : t;
    const iyi = A.css("--iyi"), kotu = A.css("--tehlike");
    const r = k < 0.5 ? iyi : kotu;
    const a = Math.abs(k - 0.5) * 1.1;
    return A.saydam(r, Math.min(0.6, 0.08 + a));
  };

  // ---------------------------------------------------------------- dosya indirme
  A.indir = (ad, icerik, tur = "text/plain") => {
    const b = new Blob([icerik], { type: tur + ";charset=utf-8" });
    const u = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = u; a.download = ad;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };

  A.mesaj = (kap, tur, metin) => {
    const el = typeof kap === "string" ? document.getElementById(kap) : kap;
    if (!el) return;
    if (!metin) { el.innerHTML = ""; return; }
    const simge = { bilgi: "i", uyari: "!", hata: "×", iyi: "✓", etik: "!" }[tur] || "i";
    el.innerHTML = `<div class="not-kutu ${tur}"><span class="simge">${simge}</span><div>${metin}</div></div>`;
  };

  window.Arac = A;
})();
