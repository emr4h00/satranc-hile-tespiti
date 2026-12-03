/* Uygulama denetleyicisi: bölüm yönlendirme (#adres), tembel çizim, tema değişimi, mobil menü, önceki/sonraki gezinme. */
(function () {
  "use strict";
  const A = window.Arac;
  const SIRA = ["genel", "veri", "kesif", "model", "deney", "derin", "turkiye", "incele", "yontem", "sozluk"];
  const cizildi = new Set();
  let etkin = null;

  const baslik = (ad) => {
    const a = document.querySelector(`.kenar a[data-bolum="${ad}"]`);
    return a ? a.textContent.replace(/^\d+/, "").trim() : ad;
  };

  function ciz(ad) {
    if (cizildi.has(ad)) return;
    cizildi.add(ad);
    const f = window.Bolumler && window.Bolumler[ad];
    if (typeof f !== "function") return;
    try { f(); } catch (e) {
      console.error(`"${ad}" bölümü çizilemedi:`, e);
      const b = document.getElementById(ad);
      if (b) b.insertAdjacentHTML("afterbegin", `<div class="not-kutu hata"><span class="simge">×</span><div>Bu bölüm çizilirken bir hata oluştu: ${A.esc(e.message)}</div></div>`);
    }
  }

  function gezinmeKur(ad) {
    const i = SIRA.indexOf(ad);
    const onceki = SIRA[i - 1], sonraki = SIRA[i + 1];
    document.getElementById("gezinme").innerHTML =
      (onceki ? `<a class="dugme" href="#${onceki}">← ${A.esc(baslik(onceki))}</a>` : "<span></span>") +
      (sonraki ? `<a class="dugme ana" href="#${sonraki}">${A.esc(baslik(sonraki))} →</a>` : "<span></span>");
  }

  function menuKapat() {
    document.body.classList.remove("menu-acik");
    document.getElementById("menuDugme").setAttribute("aria-expanded", "false");
  }

  function git(ad, kaydir = true) {
    if (!SIRA.includes(ad)) ad = "genel";
    const degisti = ad !== etkin;
    etkin = ad;
    A.$$(".bolum").forEach((b) => b.classList.toggle("etkin", b.id === ad));
    A.$$(".kenar a[data-bolum]").forEach((a) => {
      const bu = a.dataset.bolum === ad;
      a.classList.toggle("etkin", bu);
      if (bu) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    });
    ciz(ad);
    gezinmeKur(ad);
    document.title = `${baslik(ad)} · Satrançta Hile Tespiti`;
    menuKapat();
    if (degisti && kaydir) window.scrollTo({ top: 0, behavior: "auto" });
  }

  function adrestenGit() {
    const ad = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (SIRA.includes(ad)) return git(ad);
    // Bölüm içindeki bir öğeye bağlantı (ör. #hesaplayici): önce bölümünü aç, sonra öğeye kaydır
    const hedef = ad && document.getElementById(ad);
    const bolum = hedef && hedef.closest(".bolum");
    if (bolum) { git(bolum.id, false); setTimeout(() => hedef.scrollIntoView({ behavior: "smooth", block: "start" }), 30); return; }
    git("genel");
  }

  function temaDegistir(tema) {
    if (tema === A.temaAdi()) return;
    A.temaUygula(tema);
    // Grafik renkleri CSS değişkenlerinden okunduğu için çizilmiş bölümler yeniden çizilir
    cizildi.clear();
    ciz(etkin);
    if (window.Incele) window.Incele.yenidenCiz();
  }

  function kur() {
    A.temaUygula(A.temaAdi());
    A.$$("[data-tema-sec]").forEach((b) => b.addEventListener("click", () => temaDegistir(b.dataset.temaSec)));
    const menu = document.getElementById("menuDugme");
    menu.addEventListener("click", () => {
      const acik = document.body.classList.toggle("menu-acik");
      menu.setAttribute("aria-expanded", String(acik));
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") menuKapat(); });
    document.getElementById("icerik").addEventListener("click", () => { if (document.body.classList.contains("menu-acik")) menuKapat(); });
    try { window.Incele.kur(); } catch (e) { console.error("İnceleme aracı kurulamadı:", e); }
    window.addEventListener("hashchange", adrestenGit);
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    adrestenGit();
    // Doğrudan #bolum adresiyle açılınca tarayıcının çapa kaydırmasını geri al
    if (SIRA.includes(location.hash.slice(1))) {
      requestAnimationFrame(() => window.scrollTo(0, 0));
      window.addEventListener("load", () => setTimeout(() => window.scrollTo(0, 0), 0), { once: true });
    }
    // Diğer bölümleri boşta önceden hazırla (ilk geçişte bekleme olmasın)
    const bosta = window.requestIdleCallback || ((f) => setTimeout(f, 200));
    bosta(() => { if (window.Bolumler && window.Bolumler.sozluk) ciz("sozluk"); });
  }

  window.Uygulama = { git, bolumler: SIRA, cizildi };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", kur); else kur();
})();
