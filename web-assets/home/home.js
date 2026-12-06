/* Pakjehap homepage: motion en kleine interacties. Geen externe bibliotheken. */
(() => {
  "use strict";

  // Vul hier de echte storelinks in zodra de app live staat.
  // Leeg = de knop toont "Binnenkort" en is niet klikbaar.
  const STORE_LINKS = {
    ios: "",
    android: ""
  };

  const root = document.documentElement;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const motion = !reduce.matches;

  if (motion) root.classList.add("motion");

  const ready = (fn) => document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", fn) : fn();

  ready(() => {
    setupStores();
    setupHeader();
    setupFilm();
    setupHeroVideo();

    if (!motion) {
      document.querySelectorAll("[data-step]").forEach((s) => s.classList.add("is-active"));
      const steps = document.querySelector("[data-steps]");
      if (steps) steps.style.setProperty("--progress", 1);
      return;
    }

    // Hero komt binnen na de eerste frame, zodat de overgang zichtbaar is.
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add("hero-in")));

    // Logo in de header krijgt één hap bij het laden.
    const headerMark = document.querySelector(".masthead [data-bite]");
    if (headerMark) setTimeout(() => bite(headerMark), 650);

    setupReveal();
    setupSteps();
    setupTilt();
    setupDash();
  });

  /* Storeknoppen */
  function setupStores() {
    document.querySelectorAll("[data-store]").forEach((el) => {
      const url = STORE_LINKS[el.dataset.store];
      if (url) {
        el.href = url;
        el.rel = "noopener";
      } else {
        el.removeAttribute("href");
        el.classList.add("is-soon");
        el.setAttribute("aria-disabled", "true");
        el.setAttribute("aria-label", el.getAttribute("aria-label") + " (binnenkort)");
      }
    });
  }

  /* Header krimpt en krijgt schaduw bij scrollen */
  function setupHeader() {
    const head = document.querySelector("[data-masthead]");
    if (!head) return;
    let ticking = false;
    const update = () => {
      head.classList.toggle("is-scrolled", window.scrollY > 8);
      ticking = false;
    };
    window.addEventListener("scroll", () => {
      if (!ticking) { ticking = true; requestAnimationFrame(update); }
    }, { passive: true });
    update();
  }

  /* De hap: anticipatie, beet, kruimels, naslingeren */
  function bite(el) {
    if (!motion || el.classList.contains("is-biting")) return;
    el.classList.add("is-biting");
    const size = el.getBoundingClientRect().width;
    setTimeout(() => {
      for (let i = 0; i < 6; i++) {
        const c = document.createElement("span");
        c.className = "crumb";
        const a = (-70 + Math.random() * 110) * Math.PI / 180;
        const d = size * (0.35 + Math.random() * 0.5);
        c.style.left = size * 0.7 + "px";
        c.style.top = size * 0.3 + "px";
        c.style.setProperty("--dx", Math.cos(a) * d + "px");
        c.style.setProperty("--dy", Math.sin(a) * d + size * 0.3 + "px");
        el.appendChild(c);
        setTimeout(() => c.remove(), 800);
      }
    }, 90);
  }

  /* Blokken schuiven in beeld bij scrollen (één keer) */
  function setupReveal() {
    const items = document.querySelectorAll("[data-reveal]");
    const groups = new Map();
    items.forEach((el) => {
      const parent = el.parentElement;
      const n = groups.get(parent) || 0;
      el.style.setProperty("--i", n);
      groups.set(parent, n + 1);
    });
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.classList.add("is-in");
        e.target.querySelectorAll("[data-bite-on-view]").forEach((m) => setTimeout(() => bite(m), 450));
        io.unobserve(e.target);
      });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.12 });
    items.forEach((el) => io.observe(el));
  }

  /* Stappen lichten één voor één op terwijl je scrolt */
  function setupSteps() {
    const list = document.querySelector("[data-steps]");
    if (!list) return;
    const steps = [...list.querySelectorAll("[data-step]")];
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) e.target.classList.add("is-active");
      });
      const active = steps.filter((s) => s.classList.contains("is-active")).length;
      list.style.setProperty("--progress", Math.max(0, (active - 1) / (steps.length - 1)));
    }, { rootMargin: "0px 0px -35% 0px", threshold: 1 });
    steps.forEach((s) => io.observe(s));
  }

  /* Telefoon in de hero kantelt licht mee met de muis */
  function setupTilt() {
    const phone = document.querySelector("[data-tilt]");
    if (!phone || !finePointer.matches) return;
    const area = phone.closest(".hero") || document.body;
    area.addEventListener("pointermove", (e) => {
      const r = area.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      phone.style.setProperty("--ry", (x * 8).toFixed(2) + "deg");
      phone.style.setProperty("--rx", (-y * 6).toFixed(2) + "deg");
    });
    area.addEventListener("pointerleave", () => {
      phone.style.setProperty("--ry", "0deg");
      phone.style.setProperty("--rx", "0deg");
    });
  }

  /* Korte, stille lus in de telefoon; pauzeert buiten beeld */
  function setupHeroVideo() {
    const v = document.querySelector("[data-hero-video]");
    if (!v) return;
    if (!motion) return; // poster blijft staan
    v.preload = "auto";
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) v.play().catch(() => {});
      else v.pause();
    }, { threshold: 0.2 });
    io.observe(v);
  }

  /* Volledige film in een venster */
  function setupFilm() {
    const dlg = document.querySelector("[data-film]");
    const open = document.querySelector("[data-film-open]");
    if (!dlg || !open) return;
    const vid = dlg.querySelector("[data-film-video]");
    open.addEventListener("click", () => {
      if (typeof dlg.showModal === "function") {
        dlg.showModal();
        vid.play().catch(() => {});
      } else {
        window.location.href = vid.querySelector("source").src;
      }
    });
    dlg.querySelector("[data-film-close]").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
    dlg.addEventListener("close", () => vid.pause());
  }

  /* Mini-dashboard voor zaken: een bestelling komt binnen en schuift door */
  function setupDash() {
    const dash = document.querySelector("[data-dash]");
    if (!dash) return;
    const toast = dash.querySelector("[data-dash-toast]");
    const count = dash.querySelector("[data-dash-count]");
    const list = dash.querySelector(".dash-list");
    let n = 12, nr = 31, timer = null;
    const labels = [["Nieuw", ""], ["In bereiding", "tag-prep"], ["Klaar voor afhaling", "tag-ready"]];

    const tick = () => {
      // Elke rij schuift één status op, de oudste verdwijnt, een nieuwe komt binnen.
      const rows = [...list.children];
      rows.forEach((row) => {
        const tag = row.querySelector(".tag");
        const i = labels.findIndex(([t]) => t === tag.textContent);
        const next = labels[Math.min(i + 1, labels.length - 1)];
        tag.textContent = next[0];
        tag.className = "tag " + next[1];
      });
      if (rows.length >= 3) rows[rows.length - 1].remove();
      nr += 1; n += 1;
      const mins = 15 + ((nr * 15) % 60);
      const li = document.createElement("li");
      li.className = "dash-row is-new";
      li.innerHTML = `<b>A${nr}</b><span>${12 + Math.floor(mins / 60)}:${String(mins % 60).padStart(2, "0")} · ${1 + (nr % 3)} item${nr % 3 ? "s" : ""}</span><em class="tag">Nieuw</em>`;
      list.prepend(li);
      count.textContent = n;
      toast.textContent = `Nieuwe bestelling A${nr} · betaald`;
      toast.classList.add("is-on");
      setTimeout(() => toast.classList.remove("is-on"), 1600);
    };

    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !timer) {
        setTimeout(() => { toast.classList.add("is-on"); setTimeout(() => toast.classList.remove("is-on"), 1600); }, 500);
        timer = setInterval(tick, 3200);
      } else if (!e.isIntersecting && timer) {
        clearInterval(timer); timer = null;
      }
    }, { threshold: 0.35 });
    io.observe(dash);
  }
})();
