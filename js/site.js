/* G Developments homes
   One script, no dependencies. Data lives in /data/*.json. */
(() => {
  "use strict";

  const WA_NUMBER = "201227275122";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nf = new Intl.NumberFormat("en-US");
  const egp = (n) => nf.format(Math.round(n));
  const short = (n) => {
    if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 0 : 2).replace(/\.00$/, "").replace(/(\.\d)0$/, "$1")}M`;
    if (n >= 1e3) return `${Math.round(n / 1e3)}K`;
    return String(Math.round(n));
  };
  // Every WhatsApp message ends with the visit's ref code (see Stats below).
  const wa = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(withRef(text))}`;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ------------------------------------------------------------------ */
  /* Stats: Umami, the Meta Pixel and Meta's Conversions API             */
  /* ------------------------------------------------------------------ */
  // Every visitor action goes to Umami (site stats), to the Meta Pixel in the
  // browser, and to the media-buying dashboard, which passes it on to Meta's
  // Conversions API from its server under the same event id. Meta counts it
  // once, and still gets it when an ad blocker or iPhone privacy stops the Pixel.
  // Nothing goes to Meta from anywhere but the real site (analytics.domains),
  // unless the page was opened with ?track=test, nor once the visitor turns
  // measuring off (see Privacy below).
  const statQueue = [];
  const urlParams = new URLSearchParams(location.search);
  const PROJECT = document.body.dataset.project || "";
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  };
  const randomId = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID().replace(/-/g, "") : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`);

  // Privacy. A one-time notice says what is measured and lets the visitor turn
  // it off (privacy.mode "notice", the default), or measuring waits for a yes
  // (privacy.mode "ask"). The choice is kept in this browser. Turned off: no
  // Pixel, nothing sent to the dashboard or Meta, no Meta cookies, no stored
  // ad source and no ref code in WhatsApp messages.
  const CHOICE_KEY = "gme.privacy"; // "ok" | "off"
  const choice = () => store.get(CHOICE_KEY);
  let privacyMode = "notice";
  let measure = false;

  // Where this visitor came from. Ads carry utm_* tags and ad_id (the URL
  // parameters from the dashboard's Tracked links); a Tracked link carries ref.
  // Kept for 30 days, so someone who taps an ad today and messages next week
  // still counts for that ad.
  const ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "ad_id", "ref", "fbclid"];
  const fromUrl = {};
  ATTR_KEYS.forEach((k) => { const v = (urlParams.get(k) || "").trim().slice(0, 200); if (v) fromUrl[k] = v; });
  let attr = {};
  function loadAttr() {
    if (!measure) { attr = {}; return; }
    if (Object.keys(fromUrl).length) {
      attr = { ...fromUrl, landing: location.pathname, at: Date.now() };
      store.set("gme.attr", attr);
      return;
    }
    const saved = store.get("gme.attr");
    attr = saved && Date.now() - saved.at < 30 * 864e5 ? saved : {};
  }
  // The code every WhatsApp message carries back to the sales desk: a Tracked
  // link's ref as it is, W- and the ad id in base 36 after an ad, WEB otherwise.
  // The dashboard turns it back into the campaign, ad set and ad.
  function refCode() {
    if (/^[A-Za-z0-9-]{2,24}$/.test(attr.ref || "")) return attr.ref.toUpperCase();
    try { if (/^\d{6,20}$/.test(attr.ad_id || "")) return `W-${BigInt(attr.ad_id).toString(36).toUpperCase()}`; } catch { /* very old browser */ }
    return "WEB";
  }
  const REF_TAIL = /\s*\(Ref [A-Z0-9-]+\)\s*$/;
  const withRef = (text) => {
    const bare = String(text).replace(REF_TAIL, "");
    return measure ? `${bare}${bare ? "\n\n" : ""}(Ref ${refCode()})` : bare;
  };
  // WhatsApp links get the current code when they are tapped (or lose it, if
  // measuring was turned off after the page drew them).
  function fixRef(a) {
    try {
      const link = new URL(a.href);
      const text = link.searchParams.get("text") || "Hello";
      const next = withRef(text);
      if (next !== text) a.href = `${link.origin}${link.pathname}?text=${encodeURIComponent(next)}`;
    } catch { /* leave the link as it is */ }
  }
  function visitorId() {
    let v = store.get("gme.vid");
    if (!v) { v = randomId(); store.set("gme.vid", v); }
    return v;
  }

  // Website event -> Meta event. Contact (WhatsApp or call), Lead (brief sent)
  // and ViewContent are standard events Meta can optimise ads for.
  const META_EVENT = {
    "Page view": ["PageView"],
    "Project page": ["ViewContent", { content_type: "project" }],
    "Project opened": ["ViewContent", { content_type: "project" }],
    "Krypton layout viewed": ["ViewContent", { content_type: "floor_plan" }],
    "Film play": ["ViewContent", { content_type: "video" }],
    "Payment plan opened": ["CustomizeProduct"],
    "WhatsApp click": ["Contact", { channel: "whatsapp" }],
    "Call click": ["Contact", { channel: "phone" }],
    "Brief sent": ["Lead"],
    "Brochure download": ["BrochureDownload", {}, true],
  };
  let metaCfg = { live: false, test: false, pixel: false, collect: "" };
  const cookie = (name) => (document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`)) || [])[1] || "";
  // Meta's own browser ids, in Meta's format. The Pixel sets them too; setting
  // them here means server events still match when the Pixel is blocked.
  function metaCookies() {
    const put = (name, value) => { document.cookie = `${name}=${value}; Max-Age=${90 * 86400}; Path=/; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; };
    if (!cookie("_fbp")) put("_fbp", `fb.1.${Date.now()}.${Math.floor(Math.random() * 1e10)}`);
    const clid = urlParams.get("fbclid");
    if (clid && !cookie("_fbc").endsWith(`.${clid}`)) put("_fbc", `fb.1.${Date.now()}.${clid}`);
  }
  function beacon(body) {
    const text = JSON.stringify(body);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(metaCfg.collect, new Blob([text], { type: "text/plain" }))) return;
    } catch { /* fall back to fetch */ }
    fetch(metaCfg.collect, { method: "POST", mode: "cors", keepalive: true, headers: { "Content-Type": "text/plain" }, body: text }).catch(() => {});
  }
  function toMeta(name, data = {}) {
    const m = META_EVENT[name];
    if (!m || !metaCfg.live || !measure) return;
    const [event, base = {}, isCustom = false] = m;
    const custom_data = { ...base };
    const project = data.project || PROJECT;
    if (project && event !== "PageView") custom_data.content_name = String(project).slice(0, 60);
    if (data.place) custom_data.place = String(data.place).slice(0, 60);
    if (data.destination) custom_data.content_category = String(data.destination).slice(0, 60);
    const eventID = `${event.toLowerCase()}.${randomId().slice(0, 20)}`;
    if (metaCfg.pixel && typeof window.fbq === "function") window.fbq(isCustom ? "trackCustom" : "track", event, custom_data, { eventID });
    if (!metaCfg.collect) return;
    const a = {};
    ATTR_KEYS.concat("landing").forEach((k) => { if (attr[k]) a[k] = attr[k]; });
    beacon({
      event_name: event, event_id: eventID, event_time: Math.floor(Date.now() / 1000), url: location.href,
      site_event: name, page: location.pathname, project: project || null, custom_data, ref: refCode(), attr: a,
      visitor: visitorId(), fbp: cookie("_fbp"), fbc: cookie("_fbc"), ...(metaCfg.test ? { test: true } : {}),
    });
  }
  function track(name, data) {
    const send = () => window.umami && typeof window.umami.track === "function" && (data ? window.umami.track(name, data) : window.umami.track(name));
    if (!send() && statQueue.length < 100) statQueue.push([name, data]);
    toMeta(name, data);
  }
  let siteCfg = {};
  let metaStarted = false;
  // Decides whether this visit is measured. Runs before the page draws its
  // WhatsApp links, so they carry the right code from the start.
  function initPrivacy(cfg) {
    siteCfg = cfg || {};
    privacyMode = siteCfg.privacy && siteCfg.privacy.mode === "ask" ? "ask" : "notice";
    const c = choice();
    measure = c === "ok" || (c !== "off" && privacyMode === "notice");
    loadAttr();
  }
  function initAnalytics(cfg) {
    const a = (cfg && cfg.analytics) || {};
    const domains = String(a.domains || "").split(",").map((d) => d.trim()).filter(Boolean);
    const onSite = !domains.length || domains.includes(location.hostname);
    let test = false;
    try {
      if (urlParams.get("track") === "test") sessionStorage.setItem("gme.test", "1");
      test = sessionStorage.getItem("gme.test") === "1";
    } catch { /* private mode */ }
    metaCfg = { live: onSite || test, test, pixel: Boolean(a.metaPixelId) && onSite, pixelId: String(a.metaPixelId || ""), collect: String(a.collectUrl || "") };
    if (measure) startMeta();
    if (!choice()) showPrivacyBar();
    if (!a.umamiWebsiteId || !a.umamiScript) return;
    const sc = document.createElement("script");
    sc.defer = true;
    sc.src = a.umamiScript;
    sc.dataset.websiteId = a.umamiWebsiteId;
    if (a.domains) sc.dataset.domains = a.domains;
    sc.onload = () => {
      const flush = () => {
        if (!(window.umami && window.umami.track)) return setTimeout(flush, 300);
        statQueue.splice(0).forEach(([n, d]) => (d ? window.umami.track(n, d) : window.umami.track(n)));
      };
      flush();
    };
    document.head.appendChild(sc);
  }
  function startMeta() {
    if (!metaCfg.live) return;
    metaCookies();
    if (metaCfg.pixel) {
      if (!window.fbq) {
        /* Standard Meta Pixel bootstrap */
        !(function (f, b, e, v, n, t, s) {
          if (f.fbq) return;
          n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
          if (!f._fbq) f._fbq = n;
          n.push = n; n.loaded = !0; n.version = "2.0"; n.queue = [];
          t = b.createElement(e); t.async = !0; t.src = v;
          s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
        })(window, document, "script", "https://connect.facebook.net/en_US/fbevents.js");
        window.fbq("init", metaCfg.pixelId, { external_id: visitorId() });
      } else window.fbq("consent", "grant");
    }
    if (metaStarted) return;
    metaStarted = true;
    toMeta("Page view");
    if (PROJECT) toMeta("Project page", { project: PROJECT });
  }
  function stopMeta() {
    if (typeof window.fbq === "function") window.fbq("consent", "revoke");
    ["_fbp", "_fbc"].forEach((n) => {
      document.cookie = `${n}=; Max-Age=0; Path=/`;
      document.cookie = `${n}=; Max-Age=0; Path=/; Domain=${location.hostname}`;
    });
    try { ["gme.attr", "gme.vid"].forEach((k) => localStorage.removeItem(k)); } catch { /* private mode */ }
    attr = {};
  }
  function setPrivacy(value) {
    store.set(CHOICE_KEY, value);
    measure = value === "ok";
    if (measure) { loadAttr(); startMeta(); } else stopMeta();
    hidePrivacyBar();
    const dlg = $("[data-privacy-dialog]");
    if (dlg) fillPrivacy(dlg);
  }

  // The notice: once, at the bottom, until the visitor chooses.
  function showPrivacyBar() {
    if ($("[data-privacy-bar]")) return;
    const ask = privacyMode === "ask";
    const bar = document.createElement("div");
    bar.className = "privacy-bar";
    bar.dataset.privacyBar = "";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Privacy");
    bar.innerHTML = `<p>${ask ? "May this site measure" : "This site measures"} visits and taps on its WhatsApp and call buttons, and share${ask ? "" : "s"} them with Meta to measure its ads on Facebook and Instagram${ask ? "?" : "."} Your name and phone number are never sent. <button type="button" class="privacy-bar__more" data-privacy-open>Details</button></p>
      <div class="privacy-bar__actions"><button type="button" class="btn btn--small btn--line" data-privacy-set="off">${ask ? "No" : "Turn off"}</button><button type="button" class="btn btn--small btn--dark" data-privacy-set="ok">${ask ? "Allow" : "OK"}</button></div>`;
    document.body.appendChild(bar);
    // Phones: lift the WhatsApp button above the notice.
    const fit = () => document.documentElement.style.setProperty("--privacy-h", `${bar.offsetHeight + 12}px`);
    fit();
    window.addEventListener("resize", fit);
    bar.fit = fit;
  }
  function hidePrivacyBar() {
    const bar = $("[data-privacy-bar]");
    if (!bar) return;
    window.removeEventListener("resize", bar.fit);
    bar.remove();
    document.documentElement.style.removeProperty("--privacy-h");
  }
  function openPrivacy() {
    let dlg = $("[data-privacy-dialog]");
    if (!dlg) {
      dlg = document.createElement("dialog");
      dlg.className = "privacy-dlg";
      dlg.dataset.privacyDialog = "";
      dlg.setAttribute("aria-label", "Privacy and ad measurement");
      document.body.appendChild(dlg);
      dlg.addEventListener("click", (e) => { if (e.target === dlg || e.target.closest("[data-privacy-close]")) dlg.close(); });
    }
    fillPrivacy(dlg);
    dlg.showModal();
  }
  function fillPrivacy(dlg) {
    const phone = (siteCfg.contact && siteCfg.contact.phoneDisplay) || "+20 122 727 5122";
    const copyKept = Boolean(siteCfg.leadCapture && siteCfg.leadCapture.webhookUrl);
    dlg.innerHTML = `<div class="privacy-dlg__body">
      <button class="privacy-dlg__close" type="button" data-privacy-close>Close</button>
      <h2>Privacy and ad measurement</h2>
      <p><strong>Who.</strong> A salesperson from G Developments runs this site. Questions: WhatsApp or call <span class="nowrap">${esc(phone)}</span>.</p>
      <p><strong>What is measured.</strong> The pages you open and the buttons you tap: WhatsApp, call, payment plans, floor plans, the film and the brief. With each: your browser type, your IP address, and a random number kept in your browser to recognise a return visit.</p>
      <p><strong>Who receives it.</strong> Meta, to measure and improve this site's ads on Facebook and Instagram, under <a href="https://www.facebook.com/privacy/policy/" target="_blank" rel="noopener">Meta's privacy policy</a>. It passes through the advisor's own ads dashboard on the way.</p>
      <p><strong>Cookies and storage.</strong> Meta's <code>_fbp</code> and <code>_fbc</code> cookies (90 days), and the ad that brought you here (30 days), kept in your browser. Homes you save to compare stay in your browser too. Messages you start on WhatsApp from this site end with a short code, such as <code>(Ref WEB)</code>, that says which ad you came from. You can delete it before sending.</p>
      <p><strong>Never sent to Meta.</strong> Your name, your phone number, or anything you write. The brief opens in your own WhatsApp${copyKept ? ", and its answers are also saved for us when you tap Send brief." : ", and nothing reaches the advisor until you press send there."}</p>
      <p class="privacy-dlg__state">Measuring is <strong>${measure ? "on" : "off"}</strong> in this browser.</p>
      <div class="privacy-dlg__actions">${measure ? '<button type="button" class="btn btn--small btn--line" data-privacy-set="off">Turn it off</button>' : '<button type="button" class="btn btn--small btn--dark" data-privacy-set="ok">Turn it on</button>'}<button type="button" class="btn btn--small btn--line" data-privacy-close>Close</button></div>
    </div>`;
  }
  document.addEventListener("click", (e) => {
    const set = e.target.closest("[data-privacy-set]");
    if (set) return setPrivacy(set.dataset.privacySet);
    if (e.target.closest("[data-privacy-open]")) openPrivacy();
  });
  // Where on the page a click happened, for WhatsApp and call events
  const placeOf = (el) => {
    if (el.dataset.wa) return el.dataset.wa;
    if (el.closest(".wa-float")) return "Floating button";
    if (el.closest(".masthead, .mobile-nav")) return "Header";
    if (el.closest(".dossier")) return "Project details";
    const sec = el.closest("section[id]");
    return sec ? sec.id : "Page";
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href]");
    if (!a) return;
    const href = a.getAttribute("href");
    if (href.includes("wa.me/")) {
      fixRef(a);
      track("WhatsApp click", { place: placeOf(a) });
    } else if (href.startsWith("tel:")) track("Call click", { place: placeOf(a) });
    else if (a.hasAttribute("download")) track("Brochure download", { file: href.split("/").pop() });
  }, true);
  const PHONE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.58 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.58 3.6a1 1 0 0 1-.25 1z"/></svg>';
  const WA_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.4.1-.6.3-.2.2-.8.8-.8 2s.8 2.3.9 2.5c.1.2 1.6 2.5 4 3.5 1.5.6 2 .7 2.8.6.4-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.5-.3z"/></svg>';

  const u = (path) => (!path ? "" : /^(\/|https?:)/.test(path) ? path : `/${path}`);
  const PAGE = document.body.dataset.page || "home";
  const RTL = document.documentElement.dir === "rtl"; // the Arabic pages, under /ar/
  const BASE = RTL ? "/ar" : "";
  const picture = (base, alt, sizes = "100vw", eager = false) => {
    if (!base) return "";
    base = u(base);
    return `<img src="${base}.jpg" srcset="${base}-sm.jpg 800w, ${base}.jpg 1800w" sizes="${sizes}" alt="${esc(alt)}" ${eager ? "" : 'loading="lazy"'} decoding="async">`;
  };

  /* ------------------------------------------------------------------ */
  /* Tabs: roving focus, arrow keys, sliding ink                         */
  /* ------------------------------------------------------------------ */
  function initTabs(list, onChange) {
    const tabs = () => $$('[role="tab"]', list);
    let ink = $(".tabs__ink", list);
    if (!ink) { ink = document.createElement("span"); ink.className = "tabs__ink"; ink.setAttribute("aria-hidden", "true"); list.appendChild(ink); }
    const moveInk = (tab) => {
      if (!tab) return;
      ink.style.width = `${tab.offsetWidth}px`;
      ink.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    const select = (tab, focus = false, silent = false) => {
      tabs().forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", String(on));
        t.tabIndex = on ? 0 : -1;
        const panelId = t.getAttribute("aria-controls");
        const panel = panelId && document.getElementById(panelId);
        if (panel) panel.hidden = !on;
      });
      if (focus) tab.focus();
      moveInk(tab);
      if (list.scrollWidth > list.clientWidth) list.scrollTo({ left: tab.offsetLeft - (list.clientWidth - tab.offsetWidth) / 2, behavior: reduceMotion ? "auto" : "smooth" });
      if (!silent && onChange) onChange(tab);
    };
    list.addEventListener("click", (e) => {
      const tab = e.target.closest('[role="tab"]');
      if (tab && list.contains(tab)) select(tab);
    });
    list.addEventListener("keydown", (e) => {
      const all = tabs();
      const i = all.indexOf(document.activeElement);
      if (i < 0) return;
      let next = null;
      if (e.key === (RTL ? "ArrowLeft" : "ArrowRight")) next = all[(i + 1) % all.length];
      if (e.key === (RTL ? "ArrowRight" : "ArrowLeft")) next = all[(i - 1 + all.length) % all.length];
      if (e.key === "Home") next = all[0];
      if (e.key === "End") next = all[all.length - 1];
      if (next) { e.preventDefault(); select(next, true); }
    });
    const current = () => tabs().find((t) => t.getAttribute("aria-selected") === "true") || tabs()[0];
    new ResizeObserver(() => moveInk(current())).observe(list);
    document.fonts && document.fonts.ready.then(() => moveInk(current()));
    requestAnimationFrame(() => moveInk(current()));
    return { select: (tab, silent) => select(tab, false, silent), current, refresh: () => moveInk(current()) };
  }

  // A project's tabs turn on their own while they are on screen, until the visitor picks one.
  // A filling line under the open tab shows when the next one comes; hovering pauses it.
  function autoRotate(list, api, ms = 10000) {
    if (!list || !api || reduceMotion || !("IntersectionObserver" in window)) return;
    const all = () => $$('[role="tab"]', list);
    const panels = all().map((t) => document.getElementById(t.getAttribute("aria-controls"))).filter(Boolean);
    let timer = 0;
    let onScreen = false;
    let hovered = false;
    let stopped = false;
    list.style.setProperty("--auto-ms", `${ms}ms`);
    function arm() {
      clearTimeout(timer);
      list.classList.remove("is-auto");
      if (stopped || !onScreen || hovered || document.hidden) return;
      void list.offsetWidth; // restart the filling line
      list.classList.add("is-auto");
      timer = setTimeout(() => {
        const t = all();
        api.select(t[(t.indexOf(api.current()) + 1) % t.length]);
        arm();
      }, ms);
    }
    function stop() {
      stopped = true;
      clearTimeout(timer);
      list.classList.remove("is-auto");
    }
    // Choosing a tab, or using what is inside a panel, ends the rotation for good
    list.addEventListener("click", stop);
    list.addEventListener("keydown", stop);
    panels.forEach((p) => { p.addEventListener("click", stop); p.addEventListener("keydown", stop); });
    [list, ...panels].forEach((el) => {
      el.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { hovered = true; arm(); } });
      el.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hovered = false; arm(); } });
    });
    document.addEventListener("visibilitychange", arm);
    // Only while the tab strip is fully in view below the top bar
    new IntersectionObserver(([en]) => {
      onScreen = en.intersectionRatio > 0.95;
      arm();
    }, { threshold: [0, 0.95, 1], rootMargin: `-${masthead.offsetHeight}px 0px 0px 0px` }).observe(list);
  }

  // Segmented radio groups
  function initSeg(group, onChange) {
    const btns = () => $$('[role="radio"]', group);
    const set = (btn, silent) => {
      btns().forEach((b) => { b.setAttribute("aria-checked", String(b === btn)); b.tabIndex = b === btn ? 0 : -1; });
      if (!silent && onChange) onChange(btn);
    };
    group.addEventListener("click", (e) => { const b = e.target.closest('[role="radio"]'); if (b) set(b); });
    group.addEventListener("keydown", (e) => {
      const all = btns(); const i = all.indexOf(document.activeElement);
      if (i < 0) return;
      const d = e.key === (RTL ? "ArrowLeft" : "ArrowRight") || e.key === "ArrowDown" ? 1 : e.key === (RTL ? "ArrowRight" : "ArrowLeft") || e.key === "ArrowUp" ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const n = all[(i + d + all.length) % all.length]; n.focus(); set(n);
    });
    btns().forEach((b) => (b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1));
    return { set: (btn, silent) => set(btn, silent), value: () => btns().find((b) => b.getAttribute("aria-checked") === "true") };
  }

  /* ------------------------------------------------------------------ */
  /* Masthead, hero, navigation                                          */
  /* ------------------------------------------------------------------ */
  const masthead = $("[data-masthead]");
  const hero = $("[data-hero]");
  const menuBtn = $("[data-menu]");
  const mobileNav = $("#mobile-nav");
  const areaItems = $$("[data-area]");
  const areaPanel = (item) => $(".areas__panel", item);
  const openAreaItem = () => areaItems.find((item) => !areaPanel(item).hidden);

  function onScroll() {
    const y = window.scrollY;
    const travel = Math.max(1, hero.offsetHeight - window.innerHeight);
    const p = Math.min(1, Math.max(0, y / travel));
    if (!reduceMotion) hero.style.setProperty("--p", p.toFixed(4));
    masthead.classList.toggle("is-solid", y > travel - 40 || !mobileNav.hidden || !!openAreaItem());
  }
  let ticking = false;
  window.addEventListener("scroll", () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { onScroll(); ticking = false; });
  }, { passive: true });
  window.addEventListener("resize", onScroll);
  onScroll();

  // Fit the knockout wordmark to the screen
  const maskWord = $(".hero__mask span");
  function fitMask() {
    if (!maskWord) return;
    maskWord.style.setProperty("--fit", "100px");
    const w = maskWord.getBoundingClientRect().width || 1;
    const byWidth = (100 * window.innerWidth * (window.innerWidth < 760 ? 0.94 : 0.84)) / w;
    const byHeight = window.innerHeight * 0.4;
    maskWord.style.setProperty("--fit", `${Math.min(byWidth, byHeight).toFixed(1)}px`);
  }
  fitMask();
  window.addEventListener("resize", fitMask);
  document.fonts && document.fonts.ready.then(fitMask);

  const heroVideo = $("[data-hero-video]");
  if (reduceMotion && heroVideo) { heroVideo.removeAttribute("autoplay"); heroVideo.pause(); }
  // Pause the hero loop when it is off screen
  if (heroVideo && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => {
      if (reduceMotion) return;
      if (e.isIntersecting) heroVideo.play().catch(() => {}); else heroVideo.pause();
    }).observe(hero);
  }

  function setMenu(open) {
    mobileNav.hidden = !open;
    menuBtn.setAttribute("aria-expanded", String(open));
    menuBtn.textContent = open ? "Close" : "Menu";
    document.body.style.overflow = open ? "hidden" : "";
    onScroll();
  }
  menuBtn.addEventListener("click", () => {
    const open = mobileNav.hidden;
    if (open) closeAreas();
    setMenu(open);
  });
  mobileNav.addEventListener("click", (e) => {
    if (e.target.closest("a")) setMenu(false);
  });

  // Area tabs in the top bar: one dropdown per region, one open at a time
  const fineHover = window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 1181px)");
  let areaTimer = 0;
  let hoverOpenedAt = 0;
  function setArea(item, open) {
    areaPanel(item).hidden = !open;
    $("[data-area-tab]", item).setAttribute("aria-expanded", String(open));
  }
  function closeAreas(except) {
    areaItems.forEach((item) => { if (item !== except) setArea(item, false); });
    onScroll();
  }
  function openArea(item) {
    clearTimeout(areaTimer);
    if (!mobileNav.hidden) setMenu(false);
    closeAreas(item);
    setArea(item, true);
    onScroll();
    // On a phone, bring a tab that is partly off screen into view
    $("[data-area-tab]", item).scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduceMotion ? "auto" : "smooth" });
  }
  areaItems.forEach((item) => {
    const tab = $("[data-area-tab]", item);
    tab.addEventListener("click", () => {
      const isOpen = !areaPanel(item).hidden;
      if (isOpen && Date.now() - hoverOpenedAt < 600) return; // the pointer just opened it
      if (isOpen) closeAreas(); else openArea(item);
    });
    item.addEventListener("mouseenter", () => {
      if (!fineHover.matches) return;
      clearTimeout(areaTimer);
      if (areaPanel(item).hidden) { openArea(item); hoverOpenedAt = Date.now(); }
    });
    item.addEventListener("mouseleave", () => {
      if (!fineHover.matches) return;
      clearTimeout(areaTimer);
      areaTimer = setTimeout(() => { setArea(item, false); onScroll(); }, 220);
    });
    item.addEventListener("focusout", (e) => {
      if (e.relatedTarget && !item.contains(e.relatedTarget)) { setArea(item, false); onScroll(); }
    });
    areaPanel(item).addEventListener("click", (e) => { if (e.target.closest("a")) closeAreas(); });
  });
  document.addEventListener("click", (e) => {
    if (openAreaItem() && !e.target.closest("[data-area]")) closeAreas();
  });
  document.addEventListener("keydown", (e) => {
    const item = e.key === "Escape" && openAreaItem();
    if (!item) return;
    closeAreas();
    $("[data-area-tab]", item).focus();
  });

  // Current section in the nav
  const navLinks = $$(".masthead__nav a");
  if (PAGE === "home" && "IntersectionObserver" in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        // The project list sits under the developer story; both belong to Portfolio
        const id = en.target.id === "projects" ? "portfolio" : en.target.id;
        navLinks.forEach((a) => a.classList.toggle("is-current", a.hash === `#${id}`));
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    if (PAGE === "home") ["payments", "launches", "newkairo", "projects", "portfolio", "brochures", "contact"].forEach((id) => { const s = document.getElementById(id); if (s) io.observe(s); });
  }

  /* ------------------------------------------------------------------ */
  /* Company timeline: a red point travels from period to period          */
  /* ------------------------------------------------------------------ */
  const timeline = $("[data-timeline]");
  if (timeline) {
    const steps = $$(".timeline > li", timeline);
    const last = steps.length - 1;
    const rail = document.createElement("div");
    rail.className = "timeline__track";
    rail.setAttribute("aria-hidden", "true");
    rail.innerHTML = '<span class="timeline__fill"></span><span class="timeline__marker"></span>';
    timeline.appendChild(rail);
    const fill = $(".timeline__fill", rail);
    const marker = $(".timeline__marker", rail);
    const wide = window.matchMedia("(min-width: 961px)");
    const STEP_MS = 5000; // time the point spends on each period during the opening sweep
    let active = 0;
    let chosen = last; // where the point settles after a hover preview: today, or the period clicked
    let sweepTimer = 0;
    let homeTimer = 0;
    let drag = null;
    let stillPointer = null; // after a replay starts, hover is ignored until the mouse really moves

    const hint = document.createElement("p");
    hint.className = "timeline__hint";
    hint.textContent = window.matchMedia("(hover: hover)").matches ? "Click a year, or drag the red point along the line" : "Tap a year, or drag the red point";
    timeline.insertBefore(hint, timeline.firstChild);

    // Centre of a step's dot, relative to the timeline
    const centre = (li) => {
      const box = timeline.getBoundingClientRect();
      const r = li.getBoundingClientRect();
      const dot = getComputedStyle(li, "::before");
      return {
        x: r.left - box.left + parseFloat(dot.left) + parseFloat(dot.width) / 2,
        y: r.top - box.top + parseFloat(dot.top) + parseFloat(dot.height) / 2,
      };
    };
    function mark(i) {
      active = i;
      steps.forEach((li, k) => {
        li.classList.toggle("is-active", k === i);
        li.classList.toggle("is-past", k < i);
        if (k === i) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
      });
    }
    // Put the point (and the red line behind it) at p
    function place(p) {
      const a = centre(steps[0]);
      fill.style.left = `${Math.min(a.x, p.x)}px`;
      fill.style.top = `${a.y}px`;
      fill.style.width = `${Math.abs(p.x - a.x)}px`;
      fill.style.height = `${Math.max(0, p.y - a.y)}px`;
      marker.style.transform = `translate(${p.x}px, ${p.y}px)`;
    }
    function show(i) {
      mark(i);
      place(centre(steps[i]));
    }
    const stopSweep = () => { clearTimeout(sweepTimer); clearTimeout(homeTimer); timeline.classList.remove("is-sweeping"); };
    // The sweep glides slowly; clicks, hovers and drags keep the quicker movement
    function sweep(i) {
      timeline.classList.add("is-sweeping");
      show(i);
      if (i < last) sweepTimer = setTimeout(() => sweep(i + 1), STEP_MS);
      else sweepTimer = setTimeout(() => timeline.classList.remove("is-sweeping"), 2600);
    }
    function choose(i) {
      stopSweep();
      chosen = i;
      show(i);
      track("Timeline", { period: steps[i].querySelector(".timeline__year").textContent });
    }

    timeline.classList.add("is-live");
    show(0);
    steps.forEach((li, i) => {
      // Hover previews a period; a click or tap chooses it and the point stays there
      li.addEventListener("mouseenter", () => { if (wide.matches && !drag && !stillPointer) { stopSweep(); show(i); } });
      li.addEventListener("click", (e) => { if (!e.target.closest("a")) choose(i); });
      li.addEventListener("focus", () => { stopSweep(); chosen = i; show(i); });
      li.addEventListener("keydown", (e) => {
        const to = { ArrowRight: i + (RTL ? -1 : 1), ArrowDown: i + 1, ArrowLeft: i - (RTL ? -1 : 1), ArrowUp: i - 1, Home: 0, End: last }[e.key];
        if (to === undefined || to < 0 || to > last) return;
        e.preventDefault();
        steps[to].focus();
      });
    });
    timeline.addEventListener("mousemove", (e) => {
      if (stillPointer && Math.hypot(e.clientX - stillPointer.x, e.clientY - stillPointer.y) > 6) stillPointer = null;
    });
    timeline.addEventListener("mouseleave", () => {
      if (!wide.matches || drag) return;
      clearTimeout(homeTimer);
      homeTimer = setTimeout(() => show(chosen), 900);
    });

    // The red point: drag it along the line to move through the years; click it to replay the journey
    const nearest = (pos, ax) => {
      const cs = steps.map(centre);
      return cs.reduce((best, c, k) => (Math.abs(c[ax] - pos) < Math.abs(cs[best][ax] - pos) ? k : best), 0);
    };
    marker.addEventListener("pointerdown", (e) => {
      stopSweep();
      drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, near: active };
      marker.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    marker.addEventListener("pointermove", (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) < 5) return;
      drag.moved = true;
      timeline.classList.add("is-dragging");
      const box = timeline.getBoundingClientRect();
      const ax = wide.matches ? "x" : "y";
      const a = centre(steps[0]);
      const b = centre(steps[last]);
      const pos = Math.min(Math.max(a[ax], b[ax]), Math.max(Math.min(a[ax], b[ax]), ax === "x" ? e.clientX - box.left : e.clientY - box.top));
      drag.near = nearest(pos, ax);
      mark(drag.near);
      place(ax === "x" ? { x: pos, y: a.y } : { x: a.x, y: pos });
    });
    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { moved, near } = drag;
      drag = null;
      timeline.classList.remove("is-dragging");
      if (moved) choose(near);
      else { chosen = last; stillPointer = { x: e.clientX, y: e.clientY }; sweep(0); } // a plain click on the point replays from the start
    };
    marker.addEventListener("pointerup", endDrag);
    marker.addEventListener("pointercancel", endDrag);
    // Wide screens: sweep from the first period to today once the timeline is in view
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(([en], obs) => {
        if (!en.isIntersecting || !wide.matches) return;
        obs.disconnect();
        if (reduceMotion) show(last); else sweep(0);
      }, { threshold: 0.5 }).observe(timeline);
      // Phones: the point follows the period in the middle of the screen as you scroll
      const follow = new IntersectionObserver((entries) => {
        if (wide.matches || drag) return;
        entries.forEach((en) => { if (en.isIntersecting) { chosen = steps.indexOf(en.target); show(chosen); } });
      }, { rootMargin: "-40% 0px -50% 0px" });
      steps.forEach((li) => follow.observe(li));
    } else {
      show(last);
    }
    const realign = () => show(active);
    window.addEventListener("resize", realign);
    if (wide.addEventListener) wide.addEventListener("change", realign);
    document.fonts && document.fonts.ready.then(realign);
  }

  /* ------------------------------------------------------------------ */
  /* Film + lightbox                                                     */
  /* ------------------------------------------------------------------ */
  const film = $("[data-film]");
  const filmVideo = $("[data-film-video]");
  if (film) {
    $$("[data-film-open]").forEach((b) => b.addEventListener("click", () => {
      track("Film play", { page: location.pathname });
      film.showModal();
      filmVideo.currentTime = 0;
      filmVideo.play().catch(() => {});
    }));
    $("[data-film-close]").addEventListener("click", () => film.close());
    film.addEventListener("close", () => filmVideo.pause());
    film.addEventListener("click", (e) => { if (e.target === film) film.close(); });
  }

  const lb = $("[data-lightbox-dialog]");
  const lbImg = $("[data-lightbox-img]");
  const lbCap = $("[data-lightbox-cap]");
  let lbList = [], lbIndex = 0;
  function lbShow(i) {
    lbIndex = (i + lbList.length) % lbList.length;
    const it = lbList[lbIndex];
    lbImg.src = it.src; lbImg.alt = it.caption || "";
    lbCap.textContent = it.caption || "";
    $$(".lightbox__nav", lb).forEach((b) => (b.hidden = lbList.length < 2));
  }
  function openLightbox(list, i = 0) { lbList = list; lbShow(i); if (!lb.open) lb.showModal(); }
  $("[data-lightbox-close]").addEventListener("click", () => lb.close());
  $("[data-lightbox-prev]").addEventListener("click", () => lbShow(lbIndex - 1));
  $("[data-lightbox-next]").addEventListener("click", () => lbShow(lbIndex + 1));
  lb.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") lbShow(lbIndex - 1); if (e.key === "ArrowRight") lbShow(lbIndex + 1); });
  lb.addEventListener("click", (e) => { if (e.target === lb || e.target.tagName === "FIGURE") lb.close(); });
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-lightbox]");
    if (!a) return;
    e.preventDefault();
    openLightbox([{ src: a.getAttribute("href"), caption: a.dataset.caption }]);
  });

  /* ------------------------------------------------------------------ */
  /* Data                                                                */
  /* ------------------------------------------------------------------ */
  const load = (f) => fetch(`/data/${f}.json`, { cache: "no-cache" }).then((r) => { if (!r.ok) throw new Error(`${f}.json ${r.status}`); return r.json(); });

  // Arriving from another page at /#portfolio and the like: the browser jumps before the
  // live data has filled the sections above, so land on the section again once it has,
  // unless the visitor has already started scrolling.
  let visitorScrolled = false;
  ["wheel", "touchstart", "keydown"].forEach((ev) => window.addEventListener(ev, () => { visitorScrolled = true; }, { once: true, passive: true }));
  function landOnHash() {
    if (visitorScrolled || location.hash.length < 2) return;
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    if (!target) return;
    const root = document.documentElement;
    const top = target.getBoundingClientRect().top + window.scrollY - masthead.offsetHeight;
    root.style.scrollBehavior = "auto";
    window.scrollTo(0, Math.max(0, top));
    root.style.scrollBehavior = "";
  }

  Promise.all([load("krypton"), load("portfolio"), load("payment_terms"), load("inventory"), load("homes"), load("site_config"), load("launches")])
    .then(([krypton, portfolio, terms, inv, homes, config, launches]) => {
      const units = inv.units.map((u) => Object.fromEntries(inv.fields.map((f, i) => [f, u[i]])));
      const ctx = { krypton, portfolio, terms, inv, units, homes, config, launches: launches.launches };
      ctx.planById = {};
      terms.destinations.forEach((d) => d.phases.forEach((ph) => { ctx.planById[ph.id] = { ...ph, destination: d }; }));
      ctx.planForUnit = (x) => { const ph = ctx.planById[x.plan]; return ph ? ph.plans[0] : null; };
      applyPriceCheck(ctx);
      initPrivacy(config);
      renderStats(ctx);
      renderParcelPrices(ctx);
      initShelf(ctx);
      if ($("[data-kr-tabs]")) renderKrypton(ctx);
      if ($("[data-nk-gallery]")) renderNewkairo(ctx);
      if ($("[data-region-tabs]")) renderAtlas(ctx);
      if ($("[data-pay-tabs]")) renderAtelier(ctx);
      if ($("[data-finder]")) renderFinder(ctx);
      if (PAGE === "project") renderProject(ctx);
      renderLaunches(ctx);
      renderBooks();
      renderContact(ctx);
      initAnalytics(config);
      document.documentElement.classList.add("is-ready");
      landOnHash();
      window.addEventListener("load", landOnHash, { once: true });
    })
    .catch((err) => {
      console.error(err);
      $$("[data-pay-result], [data-atlas-view]").forEach((el) => {
        el.innerHTML = `<p class="muted">Live data could not load. Message a salesperson on WhatsApp for current prices and availability.</p>`;
      });
    });

  /* ------------------------------------------------------------------ */
  /* Payment maths (shared)                                              */
  /* ------------------------------------------------------------------ */
  function schedule(price, plan) {
    if (plan.cashOnly) return { cashOnly: true, total: price };
    const down = plan.down.map((p) => (price * p) / 100);
    const downPct = plan.down.reduce((a, b) => a + b, 0);
    const atDelivery = plan.atDelivery || 0;
    const restPct = 100 - downPct - atDelivery;
    const each = plan.installments ? (price * restPct) / 100 / plan.installments : 0;
    const cashPrice = plan.cash ? price * (1 - plan.cash / 100) : null;
    return { down, downPct, atDelivery, restPct, each, cashPrice };
  }
  const planLabel = (pl) => {
    if (pl.cashOnly) return "Cash payment";
    const d = pl.down.length > 1 ? `${pl.down[0]}% down, ${pl.down[1]}% after 3 months` : pl.down[0] ? `${pl.down[0]}% down` : "No down payment";
    return `${pl.years} years, ${d}`;
  };
  const planSentence = (pl, maint) => {
    if (pl.cashOnly) return `Cash payment${pl.delivery ? `, delivery in ${pl.delivery} months` : ""}.`;
    const parts = [planLabel(pl)];
    parts.push(`${pl.installments} ${pl.annual ? "annual" : "quarterly"} installments`);
    if (pl.atDelivery) parts.push(`${pl.atDelivery}% on delivery`);
    if (pl.delivery) parts.push(`delivery in ${pl.delivery} months`);
    if (pl.cash) parts.push(`${pl.cash}% cash discount`);
    return parts.join(", ") + ".";
  };

  /* ------------------------------------------------------------------ */
  /* Stats                                                               */
  /* ------------------------------------------------------------------ */
  function renderStats({ inv }) {
    const el = $('[data-stat="units"]');
    if (el) el.textContent = nf.format(inv.units.length);
    const note = $('[data-stat="units-note"]');
    const dates = Object.values(inv.projects).map((p) => p.asOf).sort();
    const last = dates[dates.length - 1];
    if (note && last) note.textContent = `units across ${Object.keys(inv.projects).length} destinations, as of ${new Date(last).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}`;
  }

  /* ------------------------------------------------------------------ */
  /* Krypton                                                             */
  /* ------------------------------------------------------------------ */
  function renderKrypton(ctx) {
    autoRotate($("[data-kr-tabs]"), initTabs($("[data-kr-tabs]")));

    mountHomes($("[data-kr-homes]"), ctx, ctx.portfolio.projects.find((x) => x.id === "krypton"), { full: "Krypton, NEWKAIRO", place: "The Boulevard, NEWKAIRO" });

    // Gallery
    const gal = [
      ["kr-dusk", "Krypton's retail street at dusk"], ["kr-aerial", "Aerial view of Krypton and The Boulevard"], ["kr-pool", "Residents' pool and park"],
      ["kr-balcony", "Terrace looking over the park"], ["kr-tram", "Electric tram on The Boulevard"], ["kr-canopy", "The canopy plaza"],
      ["kr-arcade", "Shaded arcade under the residences"], ["kr-garden", "Garden walk between blocks"], ["kr-terraces", "Planted terraces over the shops"],
      ["kr-retail", "Cafés and shops at street level"], ["kr-facade", "Curved façades and deep balconies"], ["kr-park", "Paths through the park"],
      ["kr-terrace", "Rooftop lounge"], ["kr-promenade", "The promenade"], ["kr-aerial-2", "Krypton blocks from above"], ["kr-street-life", "Street life on The Boulevard"],
    ].map(([f, c]) => ({ base: `assets/img/krypton/${f}`, caption: c }));
    const galEl = $("[data-kr-gallery]");
    if (galEl) {
      galEl.innerHTML = gal.map((g, i) => `<button type="button" data-i="${i}" aria-label="Open image: ${esc(g.caption)}">${picture(g.base, g.caption, "(min-width: 900px) 33vw, 100vw")}</button>`).join("");
      galEl.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) openLightbox(gal.map((g) => ({ src: `${u(g.base)}.jpg`, caption: g.caption })), Number(b.dataset.i)); });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Key figures: the numbers a buyer reads first, shown large            */
  /* Mirrors fact_items() in scripts/build_pages.py.                      */
  /* ------------------------------------------------------------------ */
  function factItems(k, v) {
    const kl = k.toLowerCase();
    let m = v.match(/^(\d+(?:\.\d+)?)%(?: \+ (\d+(?:\.\d+)?)%)?, (\d+) years$/);
    if (m) {
      const lead = kl === "plan" ? "" : `${k}: `;
      return [
        { label: `${lead}Down payment`, num: `${m[1]}%`, note: m[2] ? `at signing, then ${m[2]}% three months later` : "at signing" },
        { label: `${lead}Pay over`, num: m[3], unit: "years", note: "equal quarterly instalments" },
      ];
    }
    if (kl === "plan" && (m = v.match(/^(Up to )?(\d+) years$/))) {
      return [{ label: "Pay over", pre: m[1] ? "up to" : "", num: m[2], unit: "years", note: "equal quarterly instalments" }];
    }
    if (kl === "cash" && (m = v.match(/^(Up to )?(\d+(?:\.\d+)?)% off$/))) {
      return [{ label: "Paying in cash", pre: m[1] ? "up to" : "", num: `${m[2]}%`, unit: "off", note: "discount for paying in full" }];
    }
    m = v.match(/^(From |Up to )?(\d[\d.,]*\+?(?:\s*(?:–|-|to)\s*\d[\d.,]*)?(?:%|M|K)?)\s*(.*)$/);
    if (m) return [{ label: k, pre: (m[1] || "").trim().toLowerCase(), num: m[2].replace(/\s+to\s+/, "–"), unit: m[3] }];
    return [{ label: k, text: v }];
  }
  const factHtml = (x) => {
    const note = x.note ? `<em>${esc(x.note)}</em>` : "";
    if (x.num !== undefined) {
      return `<div class="fact"><dt>${esc(x.label)}</dt><dd><span class="fig">${x.pre ? `<small>${esc(x.pre)}</small>` : ""}<b>${esc(x.num)}</b>${x.unit ? ` <span>${esc(x.unit)}</span>` : ""}</span>${note}</dd></div>`;
    }
    return `<div class="fact fact--text"><dt>${esc(x.label)}</dt><dd>${esc(x.text)}${note}</dd></div>`;
  };

  /* ------------------------------------------------------------------ */
  /* Portfolio atlas + dossier                                           */
  /* ------------------------------------------------------------------ */
  const unitsFor = (ctx, p) => {
    if (!p.inventory) return [];
    return ctx.units.filter((u) => u.project === p.inventory.project && (!p.inventory.phases || p.inventory.phases.includes(u.phase)));
  };

  function renderAtlas(ctx) {
    const { portfolio } = ctx;
    const tabList = $("[data-region-tabs]");
    const listEl = $("[data-atlas-list]");
    const view = $("[data-atlas-view]");
    const line = $("[data-region-line]");
    // A city sold in phases (NEWKAIRO) is one entry, and its phases are listed inside it
    const cities = portfolio.cities || {};
    const entries = (region) => [...new Set(portfolio.projects.filter((p) => p.region === region).map((p) => cities[p.parent] || p))];
    const phasesOf = (c) => portfolio.projects.filter((p) => cities[p.parent] === c);
    const regions = portfolio.regions.filter((r) => r.id !== "east"); // NEWKAIRO has its own section above
    tabList.innerHTML = regions.map((r, i) => {
      const n = entries(r.id).length;
      return `<button role="tab" aria-selected="${i === 0}" ${i ? 'tabindex="-1"' : ""} data-region="${r.id}">${esc(r.name)}<small>${n}</small></button>`;
    }).join("");
    let current = null;

    function showRegion(id) {
      const r = portfolio.regions.find((x) => x.id === id);
      line.textContent = r.line;
      const ps = entries(id);
      listEl.innerHTML = ps.map((p) => `
        <li><button type="button" aria-pressed="false" data-project="${p.id}">
          <span class="atlas__name">${esc(p.name)}</span>
          <span class="atlas__status">${esc(p.status)}</span>
          ${p.parent ? `<span class="atlas__parent">${esc(p.parent)}</span>` : ""}
        </button></li>`).join("");
      showProject(ps[0].id);
    }
    function showProject(id) {
      const p = [...Object.values(cities), ...portfolio.projects].find((x) => x.id === id);
      const phases = phasesOf(p);
      current = p;
      $$("button", listEl).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.project === id)));
      const us = unitsFor(ctx, p);
      const min = phases.length ? Math.min(...phases.map((x) => fromPrice(ctx, x)).filter(Boolean)) : fromPrice(ctx, p);
      const pay = p.payment ? ctx.planById[p.payment.phases[0]] : null;
      view.innerHTML = `
        <figure class="atlas__figure">
          ${p.image ? picture(p.image, p.illustrative ? `Illustrative image for ${p.name}` : `${p.name}, ${p.place}`, "(min-width: 960px) 55vw, 100vw") : `<div class="typo-panel" style="--c:${p.theme.dark2};--d:${p.theme.dark3};--a:${p.theme.accent}"><span>${esc(p.name)}</span></div>`}
          ${p.illustrative && p.image ? "<figcaption>Illustrative image</figcaption>" : ""}
        </figure>
        <p class="atlas__place">${esc(p.place)}</p>
        <h3 class="atlas__title">${esc(p.name)}</h3>
        <p class="atlas__intro">${esc(p.intro)}</p>
        <dl class="facts">${[
          min
            ? { label: "Starting price", num: short(min), unit: "EGP", note: `${p.name} starts from ${egp(min)} EGP` }
            : { label: "Starting price", text: "On request", note: "ask a salesperson" },
          ...p.facts.filter(([k]) => k.toLowerCase() !== "from").flatMap(([k, v]) => factItems(k, v)),
        ].map(factHtml).join("")}</dl>
        ${phases.length ? `<ul class="atlas__phases" aria-label="Phases">${phases.map((x) => `<li><a href="/${x.slug}/"><b>${esc(x.name)}</b><span>${esc(x.status)}</span></a></li>`).join("")}</ul>` : ""}
        <p class="muted">Call a salesperson for the exact amount to reserve and today's available units.</p>
        <div class="atlas__actions">
          <a class="btn btn--red" href="tel:+201227275122">${PHONE_ICON} Contact a salesperson</a>
          <a class="btn btn--dark" href="${wa(`Hello, which ${p.parent ? `${p.parent} ${p.name}` : p.name} units and released holds are available right now?`)}" target="_blank" rel="noopener">${WA_ICON} Ask what's available</a>
          <a class="btn btn--line" href="${p.href || `/${p.slug}/`}">Explore ${esc(p.name)}</a>
        </div>`;
    }
    initTabs(tabList, (tab) => showRegion(tab.dataset.region));
    listEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-project]");
      if (!b) return;
      showProject(b.dataset.project);
      track("Project opened", { project: b.dataset.project });
    });
    view.addEventListener("click", (e) => {
      const pl = e.target.closest("[data-see-plan]");
      if (pl) ctx.showPlan && ctx.showPlan(portfolio.projects.find((x) => x.id === pl.dataset.seePlan));
    });
    showRegion(regions[0].id);
  }

  // The residence type a buyer would choose by: bedrooms for apartments, otherwise the kind of home
  function homeGroup(u) {
    const t = u.type || "";
    if (/apartment/i.test(t)) return u.beds ? `${u.beds}-bed apartment` : "Apartments";
    if (/cabana|cabin/i.test(t)) return "Cabanas & cabins";
    if (/beach house/i.test(t)) return "Beach houses";
    if (/chalet/i.test(t)) return "Chalets";
    if (/twin|semi|attached|town ?(house|home)/i.test(t)) return "Townhouses & twins";
    if (/villa|stand ?alone|estate|fairscape/i.test(t)) return "Villas";
    if (/loft|duplex|penthouse/i.test(t)) return "Lofts & duplexes";
    if (/office/i.test(t)) return "Offices";
    if (/clinic/i.test(t)) return "Clinics";
    return t;
  }
  // One entry per residence type with its starting price, cheapest first
  function homeGroups(us) {
    const by = new Map();
    us.forEach((u) => {
      const k = homeGroup(u);
      by.set(k, Math.min(by.get(k) ?? Infinity, u.price));
    });
    return [...by].sort((a, b) => a[1] - b[1]).map(([name, from]) => ({ name, from }));
  }


  /* ------------------------------------------------------------------ */
  /* Parcels, NEWKAIRO and project pages                                 */
  /* ------------------------------------------------------------------ */
  function fromPrice(ctx, p) {
    const prices = [...unitsFor(ctx, p).map((x) => x.price), ...(p.homes || []).map((x) => x.from)];
    return prices.length ? Math.min(...prices) : null;
  }
  function renderParcelPrices(ctx) {
    $$("[data-from]").forEach((el) => {
      const p = ctx.portfolio.projects.find((x) => x.id === el.dataset.from);
      const min = p && fromPrice(ctx, p);
      const unit = min && unitsFor(ctx, p).find((x) => x.price === min);
      const plan = min && p.payment && ctx.planById[(unit && unit.plan) || p.payment.phases[0]];
      const down = plan && !plan.plans[0].cashOnly && plan.plans[0].down[0];
      el.textContent = p && p.eoi ? p.status : min ? `From ${short(min)} EGP${down ? ` · ${down}% down` : ""}` : p ? p.status : "";
    });
  }

  function renderNewkairo() {
    initTabs($('#newkairo [role="tablist"]'));
    const gal = [
      ["newkairo/nk-welcome", "The main gate"], ["newkairo/nk-boulevard", "The Boulevard"], ["newkairo/nk-golf-lake", "NEWKAIRO Golf and the lake"],
      ["newkairo/nk-golf-hotel", "The golf hotel"], ["newkairo/nk-golf-clubhouse", "The golf clubhouse"], ["newkairo/nk-downtown", "The downtown district"],
      ["newkairo/nk-school", "International school"], ["newkairo/nk-sports-club", "Sports club"], ["newkairo/nk-hospitality", "Hospitality"],
      ["krypton/kr-dusk", "Krypton at dusk"], ["golf/golf-estate-2s", "Golf estates"], ["neon/neon-lake", "Neon Views lakes"],
    ].map(([f, c]) => ({ base: `assets/img/${f}`, caption: c }));
    mountGallery($("[data-nk-gallery]"), gal);
  }

  function mountGallery(el, gal) {
    if (!el) return;
    el.innerHTML = gal.map((g, i) => `<button type="button" data-i="${i}" aria-label="Open image: ${esc(g.caption)}">${picture(g.base, g.caption, "(min-width: 900px) 33vw, 100vw")}</button>`).join("");
    el.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) openLightbox(gal.map((g) => ({ src: `${u(g.base)}.jpg`, caption: g.caption })), Number(b.dataset.i)); });
  }

  /* ------------------------------------------------------------------ */
  /* Homes: choose a home type, then a size, and see everything about it  */
  /* ------------------------------------------------------------------ */
  const longDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });

  // Bring the sheet's units up to the latest price check in data/homes.json: units still listed carry
  // its date, units whose price is no longer listed give way to the ones that are, new ones are added.
  function applyPriceCheck(ctx) {
    const hm = ctx.homes;
    const near = 0.06e6;
    ctx.units.forEach((x) => {
      x.sheet = ctx.inv.projects[x.project].asOf;
      const seen = hm.seen[x.project] || {};
      const r = seen[`${x.type}|${x.plan}`] || seen[x.type];
      if (r && x.price >= r[0] * 1e6 - near && x.price <= r[1] * 1e6 + near) x.checked = hm.checkedOn;
      if (hm.phasePlans[x.phase]) x.plan = hm.phasePlans[x.phase];
    });
    const key = (x) => [x.project, x.plan, homeTitle(x)].join("|");
    const current = new Set(ctx.units.filter((x) => x.checked).map(key));
    ctx.units = ctx.units.filter((x) => x.checked || !current.has(key(x)));
    hm.added.forEach((x) => ctx.units.push({ ...x, checked: hm.checkedOn }));
  }

  // A home's name as a buyer would say it, from the price list's type
  function homeTitle(x) {
    const t = (x.type || "").replace(/^Fully Finished\s+/i, "").replace(/^Dwellings\s+\d+\s+/i, "");
    if (/^apartment$/i.test(t)) return x.beds ? `${x.beds}-bedroom apartment` : "Apartment";
    return t.replace(/\s+-\s+[GU]$/, "").replace(/-[a-z]$/i, "")
      .replace(/^Semi Finished Stand Alone$/i, "Stand-alone villa, semi-finished").replace(/^Stand ?alone\b(?!\s+chalet)/i, "Stand-alone villa")
      .replace(/^Single Storey Attached/i, "Single-storey attached villa").replace(/^Fairscapes$/i, "Fairscapes villa")
      .replace(/Stand Alone Chalet/i, "stand-alone chalet").replace(/^Twinchalet$/i, "Twin chalet").replace(/^Lakeside$/i, "Lakeside home")
      .replace(/\bWith Penthouse/i, "with penthouse").replace(/\+ Penthouse/i, "with penthouse").trim();
  }
  const range = (lo, hi, f, unit) => `${f(lo)}${hi > lo ? ` – ${f(hi)}` : ""} ${unit}`;
  const lowest = (xs) => Math.min(...xs);
  const highest = (xs) => Math.max(...xs);

  // Home types for a project, each with the sizes and floors it comes in
  function homeTypes(ctx, p) {
    const types = new Map();
    const kr = p.id === "krypton";
    const list = kr
      ? ctx.krypton.layouts.flatMap((l) => [...new Set([l.sqm, l.sqmMax || l.sqm])].map((m) => ({
        type: "Apartment", beds: l.beds, bua: m, price: m * ctx.homes.kryptonPerSqm, plan: "nk-krypton", finishing: "Fully finished, with air conditioning", status: "sold", checked: ctx.homes.checkedOn, code: l.code,
        sheets: [{ src: l.plan, label: `Layout ${l.code}`, rooms: [["Rooms", l.rooms.map((r) => [r.room, r.dims])]] }],
      })))
      : unitsFor(ctx, p).filter((x) => x.price);
    const plans = new Map();
    list.forEach((x) => { const t = homeTitle(x); plans.set(t, (plans.get(t) || new Set()).add(x.plan)); });
    list.forEach((x) => {
      const t = homeTitle(x);
      const ph = ctx.planById[x.plan];
      const name = plans.get(t).size > 1 && ph ? `${t}, ${ph.name}` : t;
      if (!types.has(name)) types.set(name, { name, kind: kindOf(name.replace(/\s+with penthouse/i, "")), options: new Map() });
      const o = types.get(name).options;
      const k = [x.code || x.type, x.bua, x.floor, x.beds].join("|");
      if (!o.has(k)) o.set(k, []);
      o.get(k).push(x);
    });
    // Published "from" prices fill in where there is no unit sheet
    if (!list.length || p.id === "artlife") (p.homes || []).forEach((h) => {
      const phases = (p.payment && p.payment.phases) || [];
      const plan = phases.find((id) => ctx.planById[id] && h.name.toLowerCase().startsWith(ctx.planById[id].name.toLowerCase())) || phases[0];
      types.set(h.name, { name: h.name, kind: kindOf(h.name) || (/cypher/i.test(h.name) ? "apartment" : null), options: new Map([["0", [{ type: h.name, beds: NUM_WORDS[(/\b(one|two|three|four|five|six) bedrooms?\b/i.exec(h.name) || [])[1]] || null, size: h.size, price: h.from, plan, from: true }]]]) });
    });
    return [...types.values()].map((t) => {
      const options = [...t.options.entries()].map(([key, us]) => {
        const prices = us.filter((x) => x.price).flatMap((x) => [x.price, x.priceMax || x.price]);
        const x = us[0];
        const layout = ctx.homes.layouts.find((l) => l.project === (x.project || p.id) && l.type === x.type && (!l.phase || l.phase === x.phase) && (!l.bua || l.bua.includes(x.bua)) && (!l.floor || l.floor === x.floor));
        return { key, x, us, lo: prices.length ? lowest(prices) : null, hi: prices.length ? highest(prices) : null, sheets: x.sheets || (layout && layout.sheets) || [], photo: layout && layout.photo, building: layout && layout.building, mark: layout && layout.marks && layout.marks[x.bua] };
      }).sort((a, b) => (a.x.bua || 0) - (b.x.bua || 0) || a.lo - b.lo);
      return { ...t, options, lo: summaryOf(options).lo };
    });
  }
  // Starting price, sizes and bedrooms across some of a home type's options
  function summaryOf(options) {
    const ps = options.map((o) => o.lo).filter(Boolean);
    const sizes = options.map((o) => o.x.bua).filter(Boolean);
    const beds = options.map((o) => o.x.beds).filter(Boolean);
    return { lo: ps.length ? lowest(ps) : null,
      size: sizes.length ? range(lowest(sizes), highest(sizes), (n) => nf.format(Math.round(n)), "m²") : options[0].x.size || "",
      beds: beds.length ? `${lowest(beds)}${highest(beds) > lowest(beds) ? `–${highest(beds)}` : ""} bed` : "" };
  }

  // Budget control, shared by the project pages and the home page finder: a slider over the total price
  // or over one quarterly payment. The last stop is "any budget".
  const BUDGETS = {
    price: [8.5, 10, 12, 15, 18, 20, 22, 25, 30, 35, 40, 50, 60, 75, 100, 125, 150, 200].map((n) => n * 1e6),
    quarter: [200, 250, 300, 350, 400, 500, 600, 750, 1000, 1250, 1500, 2000, 2500, 3000, 4000, 5000, 7500].map((n) => n * 1e3),
  };
  const BASES = [["price", "Total price"], ["quarter", "Every 3 months"]];
  const budgetWords = (f) => (!f.max ? "" : f.basis === "quarter" ? `up to ${short(f.max)} EGP every 3 months` : `up to ${short(f.max)} EGP`);
  const budgetQuery = (f) => (!f.max ? "" : f.basis === "quarter" ? `&quarter=${f.max / 1e3}` : `&max=${f.max / 1e6}`);
  const fitsBudget = (x, f) => !f.max || (f.basis === "quarter" ? x.q && x.q.each <= f.max : x.lo && x.lo <= f.max);

  // The smallest quarterly instalment a price can have, and the plan that gives it. Cash and yearly plans have none.
  function quarterOf(ctx, price, planId) {
    const ph = ctx.planById[planId];
    let best = null;
    if (price && ph) ph.plans.forEach((pl, i) => {
      if (pl.cashOnly || pl.annual || !pl.installments) return;
      const { each } = schedule(price, pl);
      if (!best || each < best.each) best = { each, i };
    });
    return best;
  }

  // list: [{ lo, q }]; f: { basis, max }, changed in place
  function mountBudget(el, list, f, onInput, onDone) {
    const values = { price: list.map((x) => x.lo).filter(Boolean), quarter: list.map((x) => x.q && x.q.each).filter(Boolean) };
    const steps = Object.fromEntries(BASES.map(([b]) => [b, values[b].length ? BUDGETS[b].filter((n) => n >= lowest(values[b]) && n < highest(values[b])) : []]));
    const bases = BASES.filter(([b]) => steps[b].length > 1);
    if (!bases.some(([b]) => b === f.basis)) f.basis = bases.length ? bases[0][0] : "price";
    if (!steps[f.basis].includes(f.max)) f.max = null;
    if (!bases.length) { el.hidden = true; return { reset() {} }; }
    const text = (i) => { const s = steps[f.basis]; return i >= s.length ? "Any budget" : `Up to ${short(s[i])} EGP`; };
    el.innerHTML = `<div class="hfilter__set hfilter__set--budget">
      <p><span>Budget</span> <output data-budget-out></output></p>
      ${bases.length > 1 ? `<div class="basis" role="group" aria-label="Budget by">${bases.map(([b, label]) => `<button type="button" data-basis="${b}">${label}</button>`).join("")}</div>` : ""}
      <input type="range" min="0" step="1" aria-label="Highest amount" data-budget></div>`;
    const r = $("[data-budget]", el);
    const paint = () => {
      const s = steps[f.basis];
      const i = Number(r.value);
      $("[data-budget-out]", el).textContent = text(i);
      r.setAttribute("aria-valuetext", text(i));
      r.style.setProperty("--at", `${(i / s.length) * 100}%`);
    };
    const show = () => {
      const s = steps[f.basis];
      r.max = s.length;
      r.value = f.max ? s.indexOf(f.max) : s.length;
      $$("[data-basis]", el).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.basis === f.basis)));
      paint();
    };
    r.addEventListener("input", () => { const s = steps[f.basis]; f.max = s[Number(r.value)] || null; paint(); onInput(); });
    r.addEventListener("change", onDone);
    el.addEventListener("click", (e) => {
      const b = e.target.closest("[data-basis]");
      if (!b || b.dataset.basis === f.basis) return;
      f.basis = b.dataset.basis; f.max = null;
      show(); onInput(); onDone();
    });
    show();
    return { reset() { f.max = null; show(); } };
  }

  const ordinal = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th"}`;
  const floorName = (f) => (!f ? "" : /^(ground|first|second|third|fourth|fifth|loft)$/i.test(f) ? `${f} floor` : f.replace(/^Ground\/first$/i, "Ground and first floor").replace(/^Second\/third$/i, "Second and third floor"));

  function paymentRows(ctx, o, pl, dest) {
    const sum = (pct) => range((o.lo * pct) / 100, (o.hi * pct) / 100, egp, "EGP");
    const rows = [];
    if (pl.cashOnly) rows.push(["Paid in full", "cash contract", sum(100)]);
    else {
      const s = schedule(100, pl);
      if (pl.down[0]) rows.push(["Down payment", `${pl.down[0]}%, at signing`, sum(pl.down[0])]);
      if (pl.down[1]) rows.push(["Second payment", `${pl.down[1]}%, after 3 months`, sum(pl.down[1])]);
      if (pl.installments) {
        const first = pl.down[1] && ctx.homes.firstInstallmentMonths[o.x.project || "newkairo"];
        rows.push([`${pl.installments} ${pl.annual ? "yearly" : "quarterly"} instalments`, `over ${pl.years} years${first ? `, the first ${first} months after contract` : ""}`, `${sum(s.each)} each`, true]);
      }
      if (pl.atDelivery) rows.push(["On delivery", `${pl.atDelivery}%`, sum(pl.atDelivery)]);
    }
    const pct = ctx.homes.phaseMaintenance[o.x.phase] || (dest && dest.maintenance && dest.maintenance.pct);
    if (pct) rows.push(["Maintenance", `${pct}%, ${dest.maintenance.due}`, sum(pct)]);
    if (pl.cash) rows.push(["Or pay in cash", `${pl.cash}% off the price`, sum(100 - pl.cash)]);
    return rows;
  }

  function mountHomes(el, ctx, p, { full, picFor, place }) {
    const types = homeTypes(ctx, p).sort((a, b) => (a.lo || 0) - (b.lo || 0));
    const every = types.flatMap((t) => t.options.map((o) => ({ t, o, beds: o.x.beds || null, kind: t.kind || null, lo: o.lo, q: quarterOf(ctx, o.lo, o.x.plan) })));
    const f = { beds: null, kind: null, basis: "price", max: null };
    const bedsOk = (x, n) => !n || (n === 5 ? x.beds >= 5 : x.beds === n);
    const match = (x, g) => bedsOk(x, g.beds) && (!g.kind || x.kind === g.kind) && fitsBudget(x, g);
    const bedList = BEDS.filter((q) => every.some((x) => bedsOk(x, q.n)));
    const kindList = ORDER.map((id) => KINDS.find((k) => k.id === id)).filter((k) => every.some((x) => x.kind === k.id));
    let shown = types, cur = types[0], opts = cur ? cur.options : [], opt = 0, sheet = 0, planIdx = 0;

    // A shortlist carried over from the home page: /ivy/?beds=3&max=25
    const q = new URLSearchParams(location.search);
    if (bedList.some((x) => x.n === Number(q.get("beds")))) f.beds = Number(q.get("beds"));
    if (kindList.some((k) => k.id === q.get("kind"))) f.kind = q.get("kind");
    if (q.get("quarter")) { f.basis = "quarter"; f.max = Number(q.get("quarter")) * 1e3; } else if (q.get("max")) f.max = Number(q.get("max")) * 1e6;

    el.innerHTML = `
      ${every.length > 1 ? `<div class="hfilter" role="group" aria-label="Find your home">
        ${bedList.length > 1 ? `<div class="hfilter__set"><p>Bedrooms</p><div class="hfilter__chips">${bedList.map((x) => `<button type="button" class="hchip hchip--num" aria-pressed="false" data-f-beds="${x.n}" aria-label="${esc(x.label)}">${x.n === 5 ? "5+" : x.n}</button>`).join("")}</div></div>` : ""}
        ${kindList.length > 1 ? `<div class="hfilter__set"><p>Home type</p><div class="hfilter__chips">${kindList.map((k) => `<button type="button" class="hchip" aria-pressed="false" data-f-kind="${k.id}"><svg viewBox="0 0 24 24" aria-hidden="true">${k.icon}</svg>${esc(k.label)}</button>`).join("")}</div></div>` : ""}
        <div class="hfilter__budget" data-h-budget></div>
        <div class="hfilter__foot"><p data-h-count aria-live="polite"></p><button type="button" class="hfilter__clear" data-f-clear hidden>Clear filters</button></div>
      </div>` : ""}
      <div class="homes homes--picker">
        <div class="homes__pick">
          <p class="homes__band"><strong>Choose a home</strong> to see its plan, price and payments</p>
          <div class="homes__list homes__list--types" data-h-list></div>
        </div>
        <div class="homes__plan" data-h-card aria-live="polite"></div>
      </div>`;
    const card = $("[data-h-card]", el);
    const budgetEl = $("[data-h-budget]", el);
    const budget = budgetEl ? mountBudget(budgetEl, every, f, () => filter(), () => track("Homes filtered", { project: p.id, by: f.basis === "quarter" ? "quarterly payment" : "budget" })) : { reset() {} };
    const keyOf = (o) => homeKey(p, cur, o);

    function draw() {
      const t = cur, o = opts[opt], x = o.x;
      const ph = x.plan && ctx.planById[x.plan];
      const pl = ph && ph.plans[planIdx];
      const sh = o.sheets[sheet];
      const pic = !sh && picFor && picFor(t.name);
      const floor = floorName(x.floor);
      const sizeText = x.bua ? `${nf.format(x.bua)} m²` : x.size || "";
      const rowsOf = [...new Set(o.us.map((q) => Number((/^(\d+)(?:st|nd|rd|th) Row/i.exec(q.view || "") || [])[1])).filter(Boolean))];
      const land = o.us.map((q) => q.land).filter(Boolean);
      const open = o.us.filter((q) => q.status === "available" || q.status === "ready").length;
      const facts = [
        x.beds && ["Bedrooms", x.beds], sizeText && ["Built-up area", sizeText], land.length && ["Land", range(lowest(land), highest(land), (n) => nf.format(Math.round(n)), "m²")],
        floor && ["Floor", floor], o.building && ["Building", o.building.replace("Building ", "")], o.mark && ["On the plan", o.mark],
        rowsOf.length && ["Row", lowest(rowsOf) === highest(rowsOf) ? ordinal(rowsOf[0]) : `${ordinal(lowest(rowsOf))} to ${ordinal(highest(rowsOf))}`],
        x.finishing && ["Finishing", x.finishing], pl && pl.delivery && ["Delivery", `${pl.delivery} months`],
      ].filter(Boolean);
      const stand = p.eoi ? p.eoi.note : x.checked ? `${x.sheet && !open ? `On hold on our ${longDate(x.sheet)} sheet. ` : ""}Price listed on ${longDate(x.checked)}.`
        : x.sheet ? `From our ${longDate(x.sheet)} sheet. Ask us if it is still available.` : "";
      const optLabel = (q) => [q.x.code, q.x.bua ? `${nf.format(q.x.bua)} m²` : q.x.size, floorName(q.x.floor), new Set(t.options.map((z) => z.x.beds)).size > 1 && q.x.beds ? `${q.x.beds} bed` : ""].filter(Boolean).join(" · ");
      const ask = `Hello, I'm looking at ${t.name} at ${full}${sizeText ? `, ${optLabel(o)}` : ""}. ${p.eoi ? "Please tell me how to place an EOI for Block 3 or 4." : "Please send me the available units and the final price."}`;

      card.innerHTML = `
        <article class="plan-card">
          <div class="plan-card__head">
            <h3 class="plan-card__title">${esc(t.name)}</h3>
            <p class="plan-card__meta">${esc(place || full)}</p>
          </div>
          ${opts.length > 1 ? `<div class="home-opts" role="group" aria-label="Size and floor">${opts.map((q, i) => `<button type="button" aria-pressed="${i === opt}" data-opt="${i}">${esc(optLabel(q))}</button>`).join("")}</div>` : ""}
          ${o.photo ? `<button class="home-photo" type="button" data-zoom="${esc(u(o.photo.src))}" data-caption="${esc(o.photo.caption || t.name)}" aria-label="View a larger picture: ${esc(o.photo.caption || t.name)}"><img src="${esc(u(o.photo.src))}" alt="${esc(o.photo.caption || t.name)}, project render" width="${o.photo.w}" height="${o.photo.h}"></button>` : ""}
          <p class="home-price">${o.lo ? `<b>${p.eoi ? "Guide price " : x.from ? "From " : ""}${range(o.lo, o.hi, egp, "")}</b> EGP` : "<b>Price on request</b>"}${stand ? `<small>${esc(stand)}</small>` : ""}</p>
          <div class="home-keep">
            <button type="button" data-keep aria-pressed="false"></button>
            <button type="button" data-share>${SHARE_ICON} Share</button>
          </div>
          <div class="plan-card__body">
            <div class="home-plan">
              ${o.sheets.length > 1 ? `<div class="home-tabs" role="group" aria-label="Floor plan">${o.sheets.map((q, i) => `<button type="button" aria-pressed="${i === sheet}" data-sheet="${i}">${esc(q.label)}</button>`).join("")}</div>` : ""}
              ${sh ? `<button class="plan-card__img" type="button" data-zoom="${esc(u(sh.src))}" data-caption="${esc(`${t.name}, ${sh.label.toLowerCase()}`)}" aria-label="Enlarge the floor plan"><img src="${esc(u(sh.src))}" alt="Floor plan: ${esc(t.name)}, ${esc(sh.label.toLowerCase())}"${sh.w ? ` width="${sh.w}" height="${sh.h}"` : ""}></button>
                <p class="home-note">${esc(sh.label)}. Tap to enlarge.</p>`
              : pic ? `<button class="plan-card__img plan-card__img--photo" type="button" data-zoom="${esc(u(pic.src))}.jpg" data-caption="${esc(pic.caption || full)}" aria-label="View a larger picture: ${esc(pic.caption || full)}">${picture(pic.src, pic.caption || full, "(min-width: 960px) 30vw, 100vw")}${p.illustrative ? "<span>Illustrative image</span>" : pic.caption ? `<span>${esc(pic.caption)}</span>` : ""}</button>` : ""}
              ${sh ? "" : `<p class="home-note">We send the floor plan for this home on WhatsApp.</p>`}
            </div>
            <div>
              ${facts.length ? `<dl class="home-facts">${facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>` : ""}
              ${sh && sh.rooms ? sh.rooms.map(([floorLabel, rs]) => `<details class="home-rooms"${sh.rooms.length === 1 ? " open" : ""}><summary>${esc(floorLabel)} <span>room sizes in metres</span></summary><ul>${rs.map(([a, b]) => `<li><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join("")}</ul></details>`).join("") : ""}
            </div>
          </div>
          ${pl && o.lo ? `<section class="home-pay" aria-label="Payment plan">
            <h4>Payment plan <span>${esc(planLabel(pl))}</span></h4>
            ${ph.plans.length > 1 ? `<div class="home-tabs" role="group" aria-label="Payment plan">${ph.plans.map((q, i) => `<button type="button" aria-pressed="${i === planIdx}" data-payplan="${i}">${esc(planLabel(q))}</button>`).join("")}</div>` : ""}
            <table><tbody>${paymentRows(ctx, o, pl, ph.destination).map(([a, b, c, key]) => `<tr${key ? ' class="is-key"' : ""}><th scope="row">${esc(a)}<small>${esc(b)}</small></th><td>${esc(c)}</td></tr>`).join("")}</tbody></table>
            <p class="home-note">A guide, not an offer. The final price and payments depend on the exact unit and are confirmed when you reserve. Drawings are not to scale.</p>
          </section>` : ""}
          <div class="plan-card__actions">
            <a class="btn btn--red btn--small" href="tel:+201227275122">${PHONE_ICON} Contact a salesperson</a>
            <a class="btn btn--dark btn--small" href="${wa(ask)}" target="_blank" rel="noopener">${WA_ICON} Ask about this home</a>
          </div>
        </article>`;
      paintKeep();
    }
    function paintKeep() {
      const b = $("[data-keep]", card);
      if (!b) return;
      const on = ctx.shelf.has(keyOf(opts[opt]));
      b.setAttribute("aria-pressed", String(on));
      b.innerHTML = `${HEART_ICON} ${on ? "Saved to compare" : "Save and compare"}`;
    }
    ctx.shelf.onChange(paintKeep);
    // Redraw the list for the chosen bedrooms, kind and budget, keeping the open home when it still fits
    function filter() {
      const fits = every.filter((x) => match(x, f));
      const keep = (t) => fits.filter((x) => x.t === t).map((x) => x.o);
      shown = types.filter((t) => keep(t).length);
      const groups = [...ORDER, null].map((id) => ({ label: id ? KINDS.find((k) => k.id === id).label : "Other homes", list: shown.filter((t) => (t.kind || null) === id) })).filter((g) => g.list.length);
      // With a quarterly budget the list shows the instalment instead of the price
      const quarterly = f.basis === "quarter" && ((t) => { const qs = fits.filter((x) => x.t === t && x.q).map((x) => x.q.each); return qs.length ? lowest(qs) : null; });
      $("[data-h-list]", el).innerHTML = groups.map((g) => `
        <h4 class="homes__group">${esc(g.label)}</h4>
        <ul>${g.list.map((t) => {
          const s = summaryOf(keep(t));
          return `<li><button type="button" aria-pressed="false" data-type="${types.indexOf(t)}">
            <span class="homes__code">${esc(t.name)}</span>
            <span class="homes__count">${quarterly && quarterly(t) ? `<b>${short(quarterly(t))}</b> / 3 months` : s.lo ? `from ${short(s.lo)}` : "on request"}</span>
            <span class="homes__size">${esc([/bedroom/i.test(t.name) ? "" : s.beds, s.size].filter(Boolean).join(" · "))}</span>
          </button></li>`;
        }).join("")}</ul>`).join("");
      $$("[data-f-beds]", el).forEach((b) => { const n = Number(b.dataset.fBeds); b.setAttribute("aria-pressed", String(f.beds === n)); b.disabled = f.beds !== n && !every.some((x) => match(x, { ...f, beds: n })); });
      $$("[data-f-kind]", el).forEach((b) => { const k = b.dataset.fKind; b.setAttribute("aria-pressed", String(f.kind === k)); b.disabled = f.kind !== k && !every.some((x) => match(x, { ...f, kind: k })); });
      const any = f.beds || f.kind || f.max;
      const count = $("[data-h-count]", el);
      if (count) {
        count.textContent = fits.length ? `${fits.length} ${fits.length === 1 ? "home" : "homes"} to compare${any ? "" : ", by size and floor"}` : "No home here matches all three choices";
        $("[data-f-clear]", el).hidden = !any;
      }
      if (!shown.length) {
        const others = every.filter((x) => x.lo && match(x, { ...f, max: null }));
        const by = f.basis === "quarter" ? others.filter((x) => x.q).map((x) => x.q.each) : others.map((x) => x.lo);
        const near = by.length ? lowest(by) : null;
        card.innerHTML = `<div class="home-none"><h3>Nothing within this budget here</h3><p>${near ? `The closest match at ${esc(full)} starts from ${egp(near)} EGP${f.basis === "quarter" ? " every 3 months" : ""}.` : `Try fewer choices, or ask us to look across every project.`}</p>
          <a class="btn btn--red btn--small" href="${wa(`Hello, I'm looking for a home at ${full}${f.beds ? ` with ${f.beds}${f.beds === 5 ? " or more" : ""} bedrooms` : ""}${f.max ? `, ${budgetWords(f)}` : ""}. What do you suggest?`)}" target="_blank" rel="noopener">${WA_ICON} Ask for a match</a></div>`;
        return;
      }
      pick(shown.includes(cur) ? cur : groups[0].list[0]);
    }
    function pick(t, byUser) {
      const was = cur === t && opts[opt];
      cur = t;
      opts = every.filter((x) => x.t === t && match(x, f)).map((x) => x.o);
      opt = Math.max(0, opts.indexOf(was)); sheet = 0;
      const best = f.basis === "quarter" && every.find((x) => x.o === opts[opt]).q;
      planIdx = best ? best.i : 0;
      $$("[data-type]", el).forEach((b) => b.setAttribute("aria-pressed", String(types[b.dataset.type] === t)));
      draw();
      if (!byUser) return;
      track("Home type viewed", { project: p.id, home: t.name });
      if (window.matchMedia("(max-width: 960px)").matches) window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY - masthead.offsetHeight - 8, behavior: reduceMotion ? "auto" : "smooth" });
    }
    el.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      const d = b.dataset;
      const redraw = (sel) => { draw(); const n = $(sel, card); if (n) n.focus({ preventScroll: true }); };
      if (d.fBeds !== undefined) { f.beds = f.beds === Number(d.fBeds) ? null : Number(d.fBeds); filter(); track("Homes filtered", { project: p.id, by: "bedrooms" }); }
      else if (d.fKind !== undefined) { f.kind = f.kind === d.fKind ? null : d.fKind; filter(); track("Homes filtered", { project: p.id, by: "type" }); }
      else if (d.fClear !== undefined) { f.beds = f.kind = null; budget.reset(); filter(); }
      else if (d.type !== undefined) pick(types[Number(d.type)], true);
      else if (d.opt !== undefined) { opt = Number(d.opt); sheet = 0; redraw(`[data-opt="${opt}"]`); }
      else if (d.sheet !== undefined) { sheet = Number(d.sheet); redraw(`[data-sheet="${sheet}"]`); }
      else if (d.payplan !== undefined) { planIdx = Number(d.payplan); redraw(`[data-payplan="${planIdx}"]`); }
      else if (d.keep !== undefined) { if (ctx.shelf.toggle(keyOf(opts[opt]), planIdx)) track("Home saved", { project: p.id, home: cur.name }); }
      else if (d.share !== undefined) { const o = opts[opt]; shareLink(`${cur.name} at ${full}${o.lo ? `, ${o.x.from ? "from " : ""}${range(o.lo, o.hi, egp, "EGP")}` : ""}`, homeUrl(p, keyOf(o))); track("Home shared", { project: p.id, home: cur.name }); }
      else if (d.zoom) openLightbox([{ src: d.zoom, caption: `${d.caption || full}${p.illustrative ? " (illustrative image)" : ""}` }]);
    });
    if (types.length) filter();
    // A home opened from a shared link: /ivy/?home=...
    const want = q.get("home") && every.find((x) => homeKey(p, x.t, x.o) === q.get("home"));
    if (want) { f.beds = f.kind = null; budget.reset(); filter(); pick(want.t); opt = opts.indexOf(want.o); draw(); }
    if (want || f.beds || f.kind || f.max) { const tab = $("#pt-homes") || $("#kt-homes"); if (tab) tab.click(); }
  }

  /* ------------------------------------------------------------------ */
  /* Saved homes: keep them, compare them side by side, send them on      */
  /* ------------------------------------------------------------------ */
  const HEART_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.3 4.6 13a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 7 0l.4.5.4-.5a4.9 4.9 0 0 1 7 7z"/></svg>';
  const SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M5 12.5V20h14v-7.5"/></svg>';
  const MAX_SAVED = 6;
  const homeKey = (p, t, o) => [p.id, t.name, o.key].join("~");
  const homeUrl = (p, key) => `${location.origin}${BASE}/${p.slug}/?home=${encodeURIComponent(key)}#${p.id === "krypton" ? "krypton" : "project"}`;
  function shareLink(text, url) {
    if (navigator.share) navigator.share({ title: text, text, url }).catch(() => {});
    else window.open(`https://wa.me/?text=${encodeURIComponent(`${text}\n${url}`)}`, "_blank", "noopener");
  }

  function initShelf(ctx) {
    const KEY = "gme.homes";
    const typesById = new Map();
    const find = (key) => {
      const p = ctx.portfolio.projects.find((x) => x.id === key.split("~")[0]);
      if (!p) return null;
      if (!typesById.has(p.id)) typesById.set(p.id, homeTypes(ctx, p));
      for (const t of typesById.get(p.id)) for (const o of t.options) if (homeKey(p, t, o) === key) return { p, t, o };
      return null;
    };
    const resolve = (list) => list.filter((x) => x && typeof x.k === "string").map((x) => ({ ...x, home: find(x.k) })).filter((x) => x.home);
    const strip = (list) => list.map(({ k, plan }) => ({ k, plan }));
    const stored = store.get(KEY);
    let mine = strip(resolve(Array.isArray(stored) ? stored : []));
    const watchers = [];

    const tray = document.createElement("button");
    tray.type = "button";
    tray.className = "shelf-tray";
    tray.hidden = true;
    const say = document.createElement("p");
    say.className = "sr-only";
    say.setAttribute("role", "status");
    const dlg = document.createElement("dialog");
    dlg.className = "shelf";
    dlg.setAttribute("aria-label", "Your saved homes");
    document.body.append(tray, say, dlg);

    let shared = null; // homes from someone else's link, until the visitor keeps them
    const save = () => { store.set(KEY, mine); changed(); };
    function changed() {
      tray.hidden = !mine.length;
      tray.innerHTML = `${HEART_ICON}<span>${mine.length > 1 ? "Compare homes" : "Saved homes"}</span><b>${mine.length}</b>`;
      watchers.forEach((w) => w());
    }
    ctx.shelf = {
      has: (key) => mine.some((x) => x.k === key),
      onChange: (w) => watchers.push(w),
      toggle(key, plan) {
        if (ctx.shelf.has(key)) { mine = mine.filter((x) => x.k !== key); say.textContent = "Home removed"; save(); return false; }
        if (mine.length >= MAX_SAVED) { open(null, `You can save up to ${MAX_SAVED} homes. Remove one to add another.`); return false; }
        mine.push({ k: key, plan: plan || 0 });
        say.textContent = `Home saved. ${mine.length} of ${MAX_SAVED}`;
        save();
        return true;
      },
    };

    // What one column shows, for the home and its chosen plan
    function column(item) {
      const { p, t, o } = item.home;
      const x = o.x;
      const ph = ctx.planById[x.plan];
      const plans = (ph && ph.plans) || [];
      const pl = plans[item.plan] || plans[0];
      const bua = x.bua || parseFloat(String(x.size || "").replace(/,/g, "")) || null;
      const pays = pl && o.lo ? paymentRows(ctx, o, pl, ph.destination) : [];
      const pay = (test) => { const r = pays.find(([a]) => test.test(a)); return r ? { text: r[2].replace(/ each$/, ""), note: r[1] } : null; };
      const land = o.us.map((q) => q.land).filter(Boolean);
      const inst = pl && !pl.cashOnly && pl.installments && o.lo ? schedule(o.lo, pl).each : null;
      return {
        price: o.lo ? { text: `${x.from ? "From " : ""}${range(o.lo, o.hi, egp, "EGP")}`, note: p.eoi ? "Guide price. EOIs open for Blocks 3 and 4" : "", n: o.lo } : { text: "On request" },
        beds: x.beds ? { text: String(x.beds) } : null,
        size: bua ? { text: `${nf.format(bua)} m²` } : null,
        perM: o.lo && bua ? { text: `${egp(o.lo / bua)} EGP`, n: o.lo / bua } : null,
        land: land.length ? { text: range(lowest(land), highest(land), (n) => nf.format(Math.round(n)), "m²") } : null,
        floor: x.floor ? { text: floorName(x.floor) } : null,
        finish: x.finishing ? { text: x.finishing } : null,
        delivery: pl && pl.delivery ? { text: `${pl.delivery} months`, n: pl.delivery } : null,
        plan: pl ? { html: plans.length > 1 ? `<select data-plan="${esc(item.k)}" aria-label="Payment plan for ${esc(t.name)}">${plans.map((q, i) => `<option value="${i}"${q === pl ? " selected" : ""}>${esc(planLabel(q))}</option>`).join("")}</select>` : esc(planLabel(pl)) } : null,
        down: pay(/^Down payment$|^Paid in full$/),
        second: pay(/^Second payment$/),
        quarter: inst ? { ...pay(/instalments$/), note: `${pl.installments} payments${pl.annual ? ", once a year" : ""}`, n: pl.annual ? null : inst } : null,
        handover: pay(/^On delivery$/),
        care: pay(/^Maintenance$/),
        cash: pay(/^Or pay in cash$/),
      };
    }
    const ROWS = [["price", "Price"], ["beds", "Bedrooms"], ["size", "Built-up area"], ["perM", "Price per m²"], ["land", "Land"], ["floor", "Floor"], ["finish", "Finishing"], ["delivery", "Delivery"], ["plan", "Payment plan"], ["down", "Down payment"], ["second", "Second payment"], ["quarter", "Every 3 months"], ["handover", "On delivery"], ["care", "Maintenance"], ["cash", "Cash price"]];

    function draw(note) {
      const list = resolve(shared || mine);
      const cols = list.map(column);
      const rows = ROWS.filter(([id]) => cols.some((c) => c[id]));
      const best = (id) => {
        if (!["price", "perM", "quarter", "delivery"].includes(id) || list.length < 2) return null;
        const ns = cols.map((c) => c[id] && c[id].n).filter(Boolean);
        return ns.length > 1 && lowest(ns) < highest(ns) ? lowest(ns) : null;
      };
      const label = (id) => (id === "delivery" ? "Soonest" : "Lowest");
      const names = list.map(({ home: { p, t, o } }) => `${t.name}, ${p.name}${o.lo ? `, ${short(o.lo)} EGP` : ""}`);
      dlg.innerHTML = `<div class="shelf__body">
        <div class="shelf__head">
          <div><h2>${shared ? "Homes shared with you" : list.length > 1 ? "Your homes, side by side" : "Your saved homes"}</h2>
            <p>${note ? `<strong>${esc(note)}</strong>` : list.length > 1 ? "Prices and payments for each home, in the same order." : list.length ? "Save a second home to see the two side by side." : "Nothing saved yet. Open a project and tap Save and compare on the homes you like."}</p></div>
          <button type="button" class="shelf__close" data-shelf-close>Close</button>
        </div>
        ${list.length ? `<div class="shelf__scroll" tabindex="0" role="region" aria-label="Comparison"><table style="--n:${list.length}">
          <thead><tr><td></td>${list.map(({ k, home: { p, t, o } }) => {
            const img = o.photo ? u(o.photo.src) : (p.image || p.heroImage) ? `${u(p.image || p.heroImage)}-sm.jpg` : "";
            return `<th scope="col"><a class="shelf__img" href="${esc(homeUrl(p, k))}" tabindex="-1" aria-hidden="true" style="--c:${esc((p.theme && p.theme.dark) || "#421115")}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : ""}</a>
              <a class="shelf__name" href="${esc(homeUrl(p, k))}">${esc(t.name)}</a><span>${esc(p.parent ? `${p.name}, ${p.parent}` : p.name)}</span>
              ${shared ? "" : `<button type="button" data-drop="${esc(k)}" aria-label="Remove ${esc(t.name)}, ${esc(p.name)}">Remove</button>`}</th>`;
          }).join("")}</tr></thead>
          <tbody>${rows.map(([id, name]) => { const b = best(id); return `<tr><th scope="row">${name}</th>${cols.map((c) => { const v = c[id]; return `<td>${v ? `${v.html || esc(v.text)}${v.note ? `<small>${esc(v.note)}</small>` : ""}${b && v.n === b ? `<em>${label(id)}</em>` : ""}` : `<span class="shelf__none">${id === "second" ? "None" : "Not listed"}</span>`}</td>`; }).join("")}</tr>`; }).join("")}</tbody>
        </table></div>
        <p class="home-note">A guide, not an offer. The final price and payments depend on the exact unit and are confirmed when you reserve.</p>` : ""}
        <div class="shelf__actions">${list.length ? `
          ${shared ? '<button type="button" class="btn btn--dark btn--small" data-shelf-keep>Save these homes</button>' : ""}
          <a class="btn ${shared ? "btn--line" : "btn--dark"} btn--small" href="${wa(`Hello, I'm comparing these homes:\n${names.map((n) => `- ${n}`).join("\n")}\nWhich is available, and what do you recommend?`)}" target="_blank" rel="noopener">${WA_ICON} Ask about these homes</a>
          ${shared ? "" : `<button type="button" class="btn btn--line btn--small" data-shelf-share>${SHARE_ICON} Send to family</button>
          <button type="button" class="btn btn--line btn--small" data-shelf-copy>Copy link</button>`}` : ""}
          <a class="shelf__more" href="/#payments" data-shelf-close>Find another home</a>
        </div>
      </div>`;
    }
    const linkTo = () => `${location.origin}${BASE}/?${mine.map((x) => `h=${encodeURIComponent(x.plan ? `${x.k}~~${x.plan}` : x.k)}`).join("&")}`;
    function open(from, note) { shared = from; draw(note); if (!dlg.open) dlg.showModal(); }
    tray.addEventListener("click", () => { open(null); track("Homes compared", { count: mine.length }); });
    dlg.addEventListener("close", () => { shared = null; });
    dlg.addEventListener("change", (e) => {
      const s = e.target.closest("[data-plan]");
      if (!s) return;
      const key = s.dataset.plan;
      (shared || mine).find((x) => x.k === key).plan = Number(s.value);
      if (!shared) store.set(KEY, mine);
      const left = $(".shelf__scroll", dlg).scrollLeft;
      draw();
      $(".shelf__scroll", dlg).scrollLeft = left;
      $$("[data-plan]", dlg).find((x) => x.dataset.plan === key).focus({ preventScroll: true });
    });
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg || e.target.closest("[data-shelf-close]")) return dlg.close();
      const drop = e.target.closest("[data-drop]");
      if (drop) { mine = mine.filter((x) => x.k !== drop.dataset.drop); save(); draw(); $("[data-shelf-close]", dlg).focus(); return; }
      if (e.target.closest("[data-shelf-keep]")) {
        const add = strip(shared).filter((x) => !ctx.shelf.has(x.k));
        const room = MAX_SAVED - mine.length;
        mine = [...mine, ...add.slice(0, room)];
        shared = null; save();
        draw(add.length > room ? `You can save up to ${MAX_SAVED} homes. Remove one to add another.` : "");
        return;
      }
      if (e.target.closest("[data-shelf-share]")) { shareLink("Homes I'm comparing at G Developments", linkTo()); track("Comparison shared", { count: mine.length }); return; }
      const copy = e.target.closest("[data-shelf-copy]");
      if (copy) navigator.clipboard.writeText(linkTo()).then(() => { copy.textContent = "Link copied"; }, () => { copy.textContent = "Could not copy"; });
    });
    changed();
    // A list someone sent: /?h=...&h=...
    const sent = resolve(new URLSearchParams(location.search).getAll("h").slice(0, MAX_SAVED).map((v) => { const [k, plan] = v.split("~~"); return { k, plan: Number(plan) || 0 }; }));
    if (sent.length) open(strip(sent));
  }

  /* ------------------------------------------------------------------ */
  /* Launching soon                                                      */
  /* ------------------------------------------------------------------ */
  function launchWhen(l) {
    if (l.open) return { label: l.open, left: "" };
    if (!l.date) return { label: "Date to be announced", past: false };
    const cairo = new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Cairo" });
    const days = Math.round((Date.parse(l.date) - Date.parse(cairo)) / 864e5);
    if (days < 0) return { label: "Now released", past: true };
    return { label: `Launching ${longDate(l.date)}`, left: days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`, past: false };
  }
  function renderLaunches(ctx) {
    const askFor = (l) => `I'd like to hear first about ${l.name}. Please send me the prices, the payment plan and how to reserve.`;
    const host = $("[data-launches]");
    if (host && ctx.launches.length) {
      host.closest("section").hidden = false;
      host.innerHTML = ctx.launches.map((l) => {
        const w = launchWhen(l);
        return `<article class="launch">
          <div class="launch__img">${picture(l.image, "", "(min-width: 960px) 45vw, 100vw")}${w.left ? `<b>${w.left}</b>` : ""}</div>
          <div class="launch__body">
            <p class="launch__when">${esc(w.label)}</p>
            <h3>${esc(l.name)}</h3>
            <p class="launch__place">${esc(l.place)}</p>
            <p>${esc(l.line)}</p>
            ${l.homes.some((h) => h[2]) ? `<dl class="home-facts">${l.homes.map(([n, m, price]) => `<div><dt>${esc(n)}<small>from ${m} m²</small></dt><dd>from ${egp(price)} EGP</dd></div>`).join("")}</dl>` : ""}
            <p class="launch__terms">${esc(l.terms)}</p>
            <details class="launch__ask"><summary class="btn btn--red btn--small">Register my interest</summary><form class="launch__form" data-launch="${esc(l.id)}" novalidate>
              <label class="field"><span>Your name</span><input name="name" autocomplete="name" required></label>
              <label class="field"><span>Home you want</span><select name="home">${l.homes.map((h) => `<option>${esc(h[0])}</option>`).join("")}<option>Not sure yet</option></select></label>
              <p class="enquiry__error" data-launch-error hidden>Add your name so we know who is writing.</p>
              <button class="btn btn--red btn--small" type="submit">${WA_ICON} Open WhatsApp</button>
              <p class="home-note">Opens WhatsApp with your details filled in. Nothing is sent until you press send there.</p>
            </form></details>
          </div>
        </article>`;
      }).join("");
      host.addEventListener("submit", (e) => {
        e.preventDefault();
        const form = e.target;
        const l = ctx.launches.find((x) => x.id === form.dataset.launch);
        const d = Object.fromEntries(new FormData(form));
        const err = $("[data-launch-error]", form);
        err.hidden = Boolean(d.name.trim());
        if (!err.hidden) { form.elements.name.focus(); return; }
        track("Launch interest", { launch: l.name, home: d.home });
        window.open(wa(`Hello, this is ${d.name.trim()}. ${askFor(l)}\nHome: ${d.home}.`), "_blank", "noopener");
      });
    }
    // On the launch's own project page: one line above the homes
    const at = $("[data-p-homes]") || (PAGE !== "home" && $("[data-kr-homes]"));
    const id = document.body.dataset.project || "krypton";
    const l = at && ctx.launches.find((x) => x.project === id);
    if (l) {
      const w = launchWhen(l);
      const strip = document.createElement("p");
      strip.className = "launch-strip";
      strip.innerHTML = `<span><strong>${esc(l.name)}</strong> ${esc(w.label)}</span><a href="${wa(`Hello, ${askFor(l)}`)}" target="_blank" rel="noopener">Hear about it first</a>`;
      at.before(strip);
    }
  }

  function renderProject(ctx) {
    const p = ctx.portfolio.projects.find((x) => x.id === document.body.dataset.project);
    if (!p) return;
    autoRotate($('#project [role="tablist"]'), initTabs($('#project [role="tablist"]')));

    // Residences: the same layout as Krypton's "Residences & 5% Entry" tab, from this project's data
    const homesEl = $("[data-p-homes]");
    const rows = [...(p.homes || []).map((x) => ({ name: x.name, from: x.from })), ...homeGroups(unitsFor(ctx, p))];
    const full = p.parent ? `${p.parent} ${p.name}` : p.name;
    // Gallery pictures, each with its caption and the homes it shows ("for": words from the home's name)
    const gal = (p.gallery || []).map((g) => (typeof g === "string" ? { src: g } : g));
    const fallback = p.homesFallback === undefined ? p.heroImage : p.homesFallback;
    const picFor = (name) => {
      const n = name.toLowerCase();
      return gal.find((g) => (g.for || []).some((k) => n.includes(k))) || (fallback ? { src: fallback, caption: `${full}, ${p.place}` } : null);
    };
    // The project's official terms: its plan and cash facts, or the down payment from its first payment plan
    const planFacts = p.facts.filter(([k, v]) => /^(plan|cash)$/i.test(k) || /^\d+(?:\.\d+)?%(?: \+ \d+(?:\.\d+)?%)?, \d+ years$/.test(v)).flatMap(([k, v]) => factItems(k, v));
    if (!planFacts.some((x) => /Down payment$/.test(x.label))) {
      const ph = p.payment && ctx.planById[p.payment.phases[0]];
      const d = ph && ph.plans[0].down && ph.plans[0].down[0];
      if (d && d < 100) planFacts.unshift({ label: "Down payment", num: `${d}%`, note: "at signing" });
    }
    planFacts.forEach((x) => { if (/Down payment$/.test(x.label)) x.note = `${x.note}. Call us for the exact amount`; });
    const terms = planFacts.length ? planFacts : p.facts.filter(([k]) => /^terms$/i.test(k)).flatMap(([k, v]) => factItems(k, v));
    const down = (planFacts.find((x) => /Down payment$/.test(x.label)) || {}).num;
    const years = (planFacts.find((x) => /Pay over$/.test(x.label)) || {}).num;

    function showHome(i) {
      const r = rows[i] || { name: full, from: null };
      $("[data-ph-band]", homesEl).innerHTML = r.from
        ? `<strong>${esc(r.name)}</strong> · From <strong>${egp(r.from)} EGP</strong>`
        : `<strong>${esc(r.name)}</strong> · Units and prices on request`;
      $("[data-ph-list]", homesEl).innerHTML = `
        <li class="homes__figures"><dl class="facts facts--dark facts--key">${[
          r.from ? { label: "Starting price", num: short(r.from), unit: "EGP", note: r.name } : { label: "Starting price", text: "On request", note: "ask a salesperson" },
          ...terms,
        ].map(factHtml).join("")}</dl></li>
        <li class="homes__info"><strong>Released units &amp; holds</strong>
          Exact unit numbers, positions and today's released holds are shared directly by phone or WhatsApp.</li>
        <li class="homes__info homes__info--accent"><strong>Compare before you choose</strong>
          ${rows.length ? `Ask us to compare ${esc(r.name)} with the other homes at ${esc(full)} before you decide.` : `Ask us to compare ${esc(full)} with the other G Developments projects before you decide.`}</li>`;
      const pic = picFor(r.name);
      const offer = r.from
        ? `From ${egp(r.from)} EGP${down ? `, with ${down} down` : ""}${years ? ` and up to ${years} years to pay` : ""}. Call us for the exact amount to reserve.`
        : `Call us for the available units, prices and payment plan.`;
      $("[data-ph-plan]", homesEl).innerHTML = `
        <article class="plan-card">
          <div class="plan-card__head">
            <h3 class="plan-card__title">${rows.length ? `${esc(r.name)} <span>/</span> ` : ""}${esc(p.name)}</h3>
            <p class="plan-card__meta">${esc(p.place)}</p>
          </div>
          <div class="plan-card__body">
            ${pic ? `<button class="plan-card__img plan-card__img--photo" type="button" data-zoom="${esc(u(pic.src))}.jpg" data-caption="${esc(pic.caption || full)}" aria-label="View a larger picture: ${esc(pic.caption || full)}">${picture(pic.src, pic.caption || `${p.name}, ${p.place}`, "(min-width: 960px) 30vw, 100vw")}${p.illustrative ? "<span>Illustrative image</span>" : pic.caption ? `<span>${esc(pic.caption)}</span>` : ""}</button>` : ""}
            <div>
              <p class="plan-card__offer">${offer}</p>
              <p class="plan-card__variants">${rows.some((x) => x.from) ? `We hold the full availability sheet for ${esc(full)}: exact units, positions and released holds.` : `Homes at ${esc(full)} are offered on request. We will confirm what is available now.`}</p>
              <p class="plan-card__variants"><strong>Call or message now</strong> to receive the exact available unit numbers, the net cash price and the payment schedule.</p>
            </div>
          </div>
          <div class="plan-card__actions">
            <a class="btn btn--red btn--small" href="tel:+201227275122">${PHONE_ICON} Contact a salesperson</a>
            <a class="btn btn--dark btn--small" href="${wa(`Hello, I'm looking at ${rows.length ? `${r.name} at ` : ""}${full}. Please send me the available units, the price and the amount to reserve.`)}" target="_blank" rel="noopener">${WA_ICON} Unlock Units on WhatsApp</a>
          </div>
        </article>`;
    }

    if (fromPrice(ctx, p)) mountHomes(homesEl, ctx, p, { full, picFor, place: p.place });
    else {
      homesEl.innerHTML = `
        <div class="homes">
          <div class="homes__pick">
            ${rows.length > 1 ? `<div class="seg-scroll"><div class="seg" role="radiogroup" aria-label="Home type" data-ph-switch>${rows.map((r, i) => `<button type="button" role="radio" aria-checked="${i === 0}" data-home="${i}">${esc(r.name)}</button>`).join("")}</div></div>` : ""}
            <p class="homes__band" data-ph-band></p>
            <ul class="homes__list homes__list--info" data-ph-list></ul>
          </div>
          <div class="homes__plan" data-ph-plan aria-live="polite"></div>
        </div>`;
      const phSwitch = $("[data-ph-switch]", homesEl);
      if (phSwitch) initSeg(phSwitch, (b) => showHome(Number(b.dataset.home)));
      $("[data-ph-plan]", homesEl).addEventListener("click", (e) => {
        const z = e.target.closest("[data-zoom]");
        if (z) openLightbox([{ src: z.dataset.zoom, caption: `${z.dataset.caption || full}${p.illustrative ? " (illustrative image)" : ""}` }]);
      });
      showHome(0);
    }

    // Payment, scoped to this project's phases
    const payRoot = $("#project [data-pay-root]");
    if (payRoot) mountPayment(payRoot, ctx, { dest: payRoot.dataset.dest, phases: payRoot.dataset.phases.split(",") });

    // Gallery
    const galEl = $("[data-p-gallery]");
    if (galEl) {
      const items = gal.map((g) => ({ base: g.src, caption: g.caption ? `${g.caption}, ${p.name}` : p.name }));
      if (p.heroImage && !gal.some((g) => g.src === p.heroImage)) items.unshift({ base: p.heroImage, caption: p.illustrative ? `${p.name}, illustrative image` : `${p.name}, ${p.place}` });
      mountGallery(galEl, items);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Payment atelier                                                     */
  /* ------------------------------------------------------------------ */
  const LOG_MIN = Math.log(3e6), LOG_MAX = Math.log(150e6);
  const toSlider = (price) => Math.round(((Math.log(price) - LOG_MIN) / (LOG_MAX - LOG_MIN)) * 1000);
  const fromSlider = (v) => Math.round(Math.exp(LOG_MIN + (v / 1000) * (LOG_MAX - LOG_MIN)) / 10000) * 10000;

  function renderAtelier(ctx) {
    const tabList = $("[data-pay-tabs]");
    const first = ctx.terms.destinations[0];
    tabList.innerHTML = ctx.terms.destinations.map((d, i) => `<button role="tab" aria-selected="${i === 0}" ${i ? 'tabindex="-1"' : ""} data-dest="${d.id}">${esc(d.name)}</button>`).join("");
    const calc = mountPayment($("[data-pay-root]", $("#payments")), ctx, { dest: first.id });
    const tabs = initTabs(tabList, (t) => { calc.setDest(t.dataset.dest); track("Payment plan opened", { destination: t.textContent.trim() }); });
    ctx.showPlan = (p, phaseId) => {
      if (!p.payment) return;
      const phase = p.payment.phases.includes(phaseId) ? phaseId : p.payment.phases[0];
      tabs.select($(`[data-dest="${p.payment.destination}"]`, tabList), true);
      calc.setDest(p.payment.destination, phase);
      (document.getElementById("payment-plan") || document.getElementById("payments")).scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
    };
  }

  /* ------------------------------------------------------------------ */
  /* Your future home: find homes by bedrooms or by kind                 */
  /* ------------------------------------------------------------------ */
  const waves = (y) => `<path d="M2 ${y}c1.7 0 1.7-1.3 3.3-1.3S7 ${y} 8.7 ${y}s1.6-1.3 3.3-1.3S13.7 ${y} 15.3 ${y}s1.7-1.3 3.4-1.3S20.3 ${y} 22 ${y}"/>`;
  // The kinds of home a buyer chooses between, in the order they are offered. `test` reads the home's own name.
  const KINDS = [
    { id: "work", label: "Clinics & offices", one: "clinic or office", test: /clinic|office/i,
      icon: '<rect x="3.5" y="6.5" width="17" height="13.5" rx="2"/><path d="M9 6.5V4h6v2.5M12 10v6M9 13h6"/>' },
    { id: "cabana", label: "Cabanas & cabins", one: "cabana or cabin", test: /cabana|cabin/i,
      icon: '<path d="M3 11.5 12 4l9 7.5z"/><path d="M6 11.5v9M18 11.5v9M3 20.5h18"/>' },
    { id: "beach", label: "Beach houses", one: "beach house", test: /beach house/i,
      icon: '<path d="M3.5 12 10 6.5l6.5 5.5"/><path d="M5.5 10.5V16h9v-5.5"/><circle cx="19" cy="5.5" r="1.8"/>' + waves(20) },
    { id: "chalet", label: "Chalets", one: "chalet", test: /chalet/i,
      icon: '<path d="M12 3.5 4 15.5h16z"/><path d="M10 15.5v-4h4v4"/>' + waves(20) },
    { id: "loft", label: "Duplexes & lofts", one: "duplex or loft", test: /duplex|loft/i,
      icon: '<rect x="3" y="3.5" width="18" height="17" rx="2"/><path d="M6.5 17h3.5v-3.5h3.5V10h3.5V6.5"/>' },
    { id: "villa", label: "Villas", one: "villa", test: /villa|stand ?alone|twin ?house|fairscape|estate|mansion|single storey|attached/i,
      icon: '<path d="M2.5 11 9 5.5l6.5 5.5"/><path d="M4.5 9.5V20h9V9.5M8 20v-4h2.5v4"/><path d="M18.5 20v-4.5"/><circle cx="18.5" cy="12" r="3"/><path d="M1.5 20h21"/>' },
    { id: "apartment", label: "Apartments", one: "apartment", test: /apartment/i,
      icon: '<path d="M5 21V4.5h10V21M15 9.5h4V21M3 21h18M8.5 8h3M8.5 11.5h3M8.5 15h3"/>' },
    { id: "town", label: "Townhouses", one: "townhouse", test: /town ?(house|home)|quay house/i,
      icon: '<path d="M2.5 20.5v-10l4-4 4 4v10M10.5 20.5v-10l4-4 4 4v10M1.5 20.5h21M5.5 20.5v-3h2v3M13.5 20.5v-3h2v3"/>' },
    { id: "penthouse", label: "Penthouses", one: "penthouse", test: /penthouse/i,
      icon: '<path d="M5 21V9.5h14V21M3 21h18M8 9.5V6.5h8v3M9 13h2M13 13h2M9 16.5h2M13 16.5h2M12 2v2.5M10.75 3.25h2.5"/>' },
  ];
  const ORDER = ["apartment", "chalet", "villa", "town", "beach", "loft", "penthouse", "cabana", "work"];
  const BEDS = [
    { n: 1, label: "One bedroom", one: "one-bedroom home", many: "one-bedroom homes" },
    { n: 2, label: "Two bedrooms", one: "two-bedroom home", many: "two-bedroom homes" },
    { n: 3, label: "Three bedrooms", one: "three-bedroom home", many: "three-bedroom homes" },
    { n: 4, label: "Four bedrooms", one: "four-bedroom home", many: "four-bedroom homes" },
    { n: 5, label: "Five or more", one: "home with five bedrooms or more", many: "homes with five bedrooms or more" },
  ];
  const NUM_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
  const COUNT_WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
  const kindOf = (name) => (KINDS.find((k) => k.test.test(name)) || {}).id || null;
  // A home's own name, without the price-list codes (Lagoon Chalet 01A, Grand Beach House 03 - G)
  const tidyName = (t) => t
    .replace(/^Fully Finished\s+/i, "").replace(/^Dwellings\s+\d+\s+/i, "")
    .replace(/\s+\d+[A-Z]?(?:\s*-\s*[A-Z])?$/i, "").replace(/\s+-\s+[A-Z]$/, "").replace(/-[a-z]$/i, "")
    .replace(/\bWith\b/g, "with").replace(/\s+/g, " ").trim();

  // Every home on file for a project: its inventory units, then its published "from" prices
  function homesOf(ctx, p) {
    const list = unitsFor(ctx, p).filter((x) => x.price).map((x) => ({
      name: tidyName(x.type || ""), kind: kindOf(x.type || ""), beds: x.beds || null, price: x.price, plan: x.plan,
    }));
    (p.homes || []).forEach((hm) => {
      if (!hm.from) return;
      const m = hm.name.match(/,?\s*\b(one|two|three|four|five|six)\s+bedrooms?\b/i);
      let name = hm.name.replace(/,?\s*\b(one|two|three|four|five|six)\s+bedrooms?\b/i, "").trim();
      if (!name || /^cypher$/i.test(name)) name = `${name} apartment`.trim();
      name = name.charAt(0).toUpperCase() + name.slice(1);
      const phases = (p.payment && p.payment.phases) || [];
      const plan = phases.find((id) => ctx.planById[id] && hm.name.toLowerCase().startsWith(ctx.planById[id].name.toLowerCase())) || phases[0];
      list.push({ name, kind: kindOf(name), beds: m ? NUM_WORDS[m[1].toLowerCase()] : null, price: hm.from, plan });
    });
    return list;
  }

  function renderFinder(ctx) {
    const root = $("[data-finder]");
    const picksEl = $("[data-finder-picks]", root);
    const summary = $("[data-finder-summary]", root);
    const rail = $("[data-finder-rail]", root);
    const nav = $("[data-finder-nav]", root);
    const bespoke = $("[data-finder-bespoke]", root);
    const regionName = Object.fromEntries(ctx.portfolio.regions.map((r) => [r.id, r.name]));
    const all = ctx.portfolio.projects.map((p) => ({ p, homes: homesOf(ctx, p) })).filter((x) => x.homes.length);

    all.forEach((x) => x.homes.forEach((y) => { y.lo = y.price; y.q = quarterOf(ctx, y.price, y.plan); }));
    const choices = {
      beds: BEDS.map((b) => ({ key: `b${b.n}`, label: b.label, one: b.one, many: b.many, num: b.n === 5 ? "5+" : String(b.n), match: (x) => (b.n === 5 ? x.beds >= 5 : x.beds === b.n) })),
      kind: ORDER.map((id) => KINDS.find((k) => k.id === id)).map((k) => ({ key: k.id, label: k.label, one: k.one, many: k.label.toLowerCase(), icon: k.icon, match: (x) => x.kind === k.id })),
    };
    // The projects offering a choice: their matching homes by name, cheapest first
    const f = { basis: "price", max: null };
    const costOf = (x) => (f.basis === "quarter" ? x.q && x.q.each : x.price);
    const resultsFor = (c) => all.map(({ p, homes }) => {
      const hs = homes.filter((x) => c.match(x) && costOf(x) && fitsBudget(x, f));
      if (!hs.length) return null;
      const by = new Map();
      hs.forEach((x) => { if (!by.has(x.name) || costOf(by.get(x.name)) > costOf(x)) by.set(x.name, x); });
      const names = [...by.values()].sort((a, b) => costOf(a) - costOf(b));
      return { p, from: costOf(names[0]), price: names[0].price, q: names[0].q, plan: names[0].plan, names: names.map((x) => x.name) };
    }).filter(Boolean).sort((a, b) => a.from - b.from);

    // NEWKAIRO is one address, however many of its phases match
    const addresses = (rs) => new Set(rs.map((r) => ((ctx.portfolio.cities || {})[r.p.parent] ? r.p.parent : r.p.id))).size;

    const termsOf = (r) => {
      const ph = ctx.planById[r.plan] || (r.p.payment && ctx.planById[r.p.payment.phases[0]]);
      const pl = ph && ph.plans[f.basis === "quarter" && r.q ? r.q.i : 0];
      if (!pl) return [];
      if (pl.cashOnly) return ["Cash contract"];
      return [r.p.eoi && r.p.eoi.short, f.basis === "quarter" ? `${short(r.price)} EGP in total` : null, `${pl.down[0]}% down`, `${pl.years} years`, pl.cash ? `${pl.cash}% off for cash` : null].filter(Boolean);
    };

    let mode = "beds";
    let current = null;
    const seg = initSeg(picksEl, (btn) => choose(btn.dataset.pick, true));

    function drawPicks() {
      const list = choices[mode].map((c) => ({ c, rs: resultsFor(c) })).filter((x) => x.rs.length);
      picksEl.setAttribute("aria-label", mode === "beds" ? "Bedrooms" : "Home type");
      picksEl.className = `finder__picks finder__picks--${mode}`;
      picksEl.innerHTML = list.map(({ c, rs }) => `
        <button type="button" role="radio" aria-checked="false" class="pick" data-pick="${c.key}">
          <span class="pick__mark">${c.icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${c.icon}</svg>` : `<span class="pick__num">${c.num}</span>`}</span>
          <span class="pick__text">
            <span class="pick__label">${esc(c.label)}</span>
            <span class="pick__meta"><span>From ${short(rs[0].from)} EGP${f.basis === "quarter" ? " / 3 mo" : ""}</span><span>${addresses(rs)} ${addresses(rs) === 1 ? "address" : "addresses"}</span></span>
          </span>
        </button>`).join("");
      const keep = list.find((x) => x.c.key === (current && current.key));
      const first = keep || list.find((x) => x.c.key === "b2") || list[0];
      seg.set($(`[data-pick="${first.c.key}"]`, picksEl), true);
      choose(first.c.key);
    }

    function choose(key, byUser) {
      const c = choices[mode].find((x) => x.key === key);
      current = c;
      const into = `?${mode === "beds" ? "beds" : "kind"}=${mode === "beds" ? c.key.slice(1) : c.key}${budgetQuery(f)}`;
      const rs = resultsFor(c);
      const n = addresses(rs);
      const count = COUNT_WORDS[n] || String(n);
      summary.innerHTML = `
        <p class="finder__count">${count} ${n === 1 ? "address offers" : "addresses offer"} ${esc(c.many)}</p>
        <p class="finder__from">Starting from <b>${short(rs[0].from)}</b> EGP${f.basis === "quarter" ? " every 3 months" : ""}, the most accessible first${f.max ? `, up to ${short(f.max)}` : ""}</p>`;
      rail.innerHTML = rs.map((r, i) => {
        const p = r.p;
        const full = p.parent ? `${p.parent} ${p.name}` : p.name;
        const img = p.image || p.heroImage;
        const shown = r.names.slice(0, 3);
        const more = r.names.length - shown.length;
        return `
        <article class="home-card" style="--i:${i}">
          <a class="home-card__img" href="/${p.slug}/" tabindex="-1" aria-hidden="true">${img ? picture(img, "", "(min-width: 960px) 30vw, 85vw") : `<span class="typo-panel"><span>${esc(p.name)}</span></span>`}
            ${p.illustrative && img ? "<small>Illustrative image</small>" : ""}</a>
          <div class="home-card__body">
            <p class="home-card__place">${esc(regionName[p.region] || "")}${p.parent ? ` · ${esc(p.parent)}` : ""}</p>
            <h3 class="home-card__name"><a href="/${p.slug}/">${esc(p.name)}</a></h3>
            <p class="home-card__types">${shown.map(esc).join('<span aria-hidden="true"> · </span>')}${more > 0 ? ` <em>+${more} more</em>` : ""}</p>
            <p class="home-card__price"><span class="pre">${p.eoi ? "Guide price" : "From"}</span><b>${short(r.from)}</b><span class="u">EGP${f.basis === "quarter" ? " every 3 months" : ""}</span></p>
            <ul class="home-card__terms">${termsOf(r).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
          </div>
          <div class="home-card__actions">
            <a class="btn btn--light btn--small" href="/${p.slug}/${into}#${p.id === "krypton" ? "krypton" : "project"}">See these homes</a>
            <a class="home-card__wa" href="${wa(`Hello, I'm interested in a ${c.one} at ${full}. Please send me the available units, the price and the amount to reserve.`)}" target="_blank" rel="noopener" aria-label="Ask about ${esc(full)} on WhatsApp">${WA_ICON}</a>
          </div>
        </article>`;
      }).join("");
      rail.scrollLeft = 0;
      bespoke.innerHTML = `
        <p><strong>Particular about the view, the floor or the handover date?</strong> Tell us what matters to you and we will prepare a private shortlist of ${esc(c.many)}, with today's released holds.</p>
        <div class="finder__bespoke-actions">
          <a class="btn btn--red btn--small" href="${wa(`Hello, I'm looking for a ${c.one}. Could you prepare a private shortlist for me with prices, payment plans and released holds?`)}" target="_blank" rel="noopener">${WA_ICON} Request a private shortlist</a>
          <a class="btn btn--line-light btn--small" href="tel:+201227275122">${PHONE_ICON} Speak with an advisor</a>
        </div>`;
      requestAnimationFrame(updateNav);
      if (byUser) track("Home finder", { choice: c.label });
    }

    // Arrows when the homes run past the edge
    const step = () => { const card = $(".home-card", rail); return card ? card.offsetWidth + 20 : rail.clientWidth * 0.8; };
    function updateNav() {
      const over = rail.scrollWidth > rail.clientWidth + 4;
      nav.hidden = !over;
      if (!over) return;
      $("[data-finder-prev]", nav).disabled = Math.abs(rail.scrollLeft) <= 4;
      $("[data-finder-next]", nav).disabled = Math.abs(rail.scrollLeft) + rail.clientWidth >= rail.scrollWidth - 4;
    }
    $("[data-finder-prev]", nav).addEventListener("click", () => rail.scrollBy({ left: RTL ? step() : -step(), behavior: reduceMotion ? "auto" : "smooth" }));
    $("[data-finder-next]", nav).addEventListener("click", () => rail.scrollBy({ left: RTL ? -step() : step(), behavior: reduceMotion ? "auto" : "smooth" }));
    rail.addEventListener("scroll", updateNav, { passive: true });
    new ResizeObserver(updateNav).observe(rail);

    rail.addEventListener("click", (e) => {
      const b = e.target.closest("[data-finder-plan]");
      if (!b || !ctx.showPlan) return;
      ctx.showPlan(ctx.portfolio.projects.find((x) => x.id === b.dataset.finderPlan), b.dataset.phase);
    });
    mountBudget($("[data-finder-budget]", root), all.flatMap((x) => x.homes), f, () => drawPicks(), () => track("Home finder", { by: f.basis === "quarter" ? "Quarterly payment" : "Budget" }));
    initSeg($("[data-finder-mode]", root), (btn) => { mode = btn.dataset.mode; current = null; drawPicks(); track("Home finder", { by: btn.textContent.trim() }); });
    drawPicks();
  }

  function mountPayment(root, ctx, opts) {
    const { terms, units } = ctx;
    const phasesEl = $("[data-pay-phases]", root);
    const plansEl = $("[data-pay-plans]", root);
    const priceIn = $("[data-pay-price]", root);
    const range = $("[data-pay-range]", root);
    const note = $("[data-pay-note]", root);
    const result = $("[data-pay-result]", root);
    const allowed = opts.phases || null;
    range.min = 0; range.max = 1000; range.step = 1;

    let dest = terms.destinations[0], phase = dest.phases[0], planIdx = 0, price = 11287500;
    const typical = (ph) => {
      const ps = units.filter((u) => u.plan === ph.id).map((u) => u.price).sort((a, b) => a - b);
      if (ps.length) return ps[Math.floor(ps.length * 0.25)];
      return { "nk-krypton": 11287500, "md-b12": 14400000, "md-b34": 14400000, "al-cypher": 19829000, "pr-all": 15300000, "ng-utilities": 1500000 }[ph.id] || 20000000;
    };

    // Starting price of a plan: the lowest-priced home on file for it. Counts the plan's homes in the
    // inventory and the project's published "from" prices; a project's home types count for the plan
    // they are named after (Cypher ...), or for all its plans when they name none (Meditown clinics).
    const startPrice = (ph) => {
      const ps = units.filter((u) => u.plan === ph.id && u.price).map((u) => u.price);
      ctx.portfolio.projects.forEach((p) => {
        if (!p.payment || !p.payment.phases.includes(ph.id) || !p.homes) return;
        const starts = (h, name) => h.name.toLowerCase().startsWith(name.toLowerCase());
        const named = p.homes.filter((h) => p.payment.phases.some((id) => ctx.planById[id] && starts(h, ctx.planById[id].name)));
        (named.length ? named.filter((h) => starts(h, ph.name)) : p.homes).forEach((h) => { if (h.from) ps.push(h.from); });
      });
      return ps.length ? Math.min(...ps) : null;
    };

    function setDest(id, phaseId, keepPrice) {
      dest = terms.destinations.find((d) => d.id === id);
      const phases = dest.phases.filter((ph) => !allowed || allowed.includes(ph.id));
      phasesEl.innerHTML = `<legend>Phase</legend>${phases.map((ph) => `<button type="button" aria-pressed="false" data-phase="${ph.id}">${esc(ph.name)}</button>`).join("")}`;
      setPhase(phaseId || phases[0].id, keepPrice);
    }
    function setPhase(id, keepPrice) {
      phase = dest.phases.find((p) => p.id === id) || dest.phases[0];
      $$("[data-phase]", phasesEl).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.phase === phase.id)));
      planIdx = 0;
      plansEl.hidden = phase.plans.length < 2;
      plansEl.innerHTML = `<legend>Plan</legend>${phase.plans.map((pl, i) => `<button type="button" aria-pressed="${i === 0}" data-plan="${i}">${esc(planLabel(pl))}</button>`).join("")}`;
      if (!keepPrice) setPrice(typical(phase));
      else draw();
    }
    function setPrice(v, fromRange) {
      price = Math.max(100000, Math.min(500e6, Math.round(v)));
      if (!fromRange) range.value = toSlider(Math.min(Math.max(price, 3e6), 150e6));
      if (document.activeElement !== priceIn) priceIn.value = egp(price);
      draw();
    }
    phasesEl.addEventListener("click", (e) => { const b = e.target.closest("[data-phase]"); if (b) setPhase(b.dataset.phase); });
    plansEl.addEventListener("click", (e) => {
      const b = e.target.closest("[data-plan]"); if (!b) return;
      planIdx = Number(b.dataset.plan);
      $$("[data-plan]", plansEl).forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      draw();
    });
    range.addEventListener("input", () => setPrice(fromSlider(Number(range.value)), true));
    priceIn.addEventListener("input", () => { const n = Number(priceIn.value.replace(/[^\d]/g, "")); if (n >= 100000) setPrice(n); });
    priceIn.addEventListener("blur", () => { priceIn.value = egp(price); });
    priceIn.addEventListener("focus", () => priceIn.select());

    function draw() {
      const pl = phase.plans[planIdx];
      const downFirst = pl.cashOnly ? "Cash" : `${pl.down[0] || 5}%`;
      const secondNote = !pl.cashOnly && pl.down[1] ? `Then ${pl.down[1]}% after 3 months` : "Flexible contract entry";
      const horizon = pl.cashOnly ? "Immediate cash contract" : `Up to ${pl.years} years`;
      const sp = startPrice(phase);

      note.innerHTML = `Exact unit pricing and quarterly instalment schedules for <strong>${esc(dest.name)} (${esc(phase.name)})</strong> are calculated per unit. Speak with a salesperson from G Developments to see today's released holds and compare upgrade options.`;

      result.innerHTML = `
        <dl class="result__lead">
          <div class="is-key"><dt>Starting price</dt>${sp
            ? `<dd><b>${short(sp)}</b><span class="u">EGP</span><small>${esc(phase.name)} starts from ${egp(sp)} EGP</small></dd>`
            : `<dd class="is-text">Price on request<small>Ask a salesperson for ${esc(phase.name)}</small></dd>`}</div>
          <div class="is-key"><dt>Contract entry</dt><dd${pl.cashOnly ? ' class="is-text"' : ""}>${pl.cashOnly ? downFirst : `<b>${downFirst}</b>`}<small>${esc(secondNote)}</small></dd></div>
          <div><dt>Installment horizon</dt>${pl.cashOnly
            ? `<dd class="is-text">${horizon}<small>Priority handover</small></dd>`
            : `<dd><span class="pre">Up to</span><b>${pl.years}</b><span class="u">years</span><small>Equal installments</small></dd>`}</div>
          <div><dt>Paying in cash</dt>${pl.cashOnly
            ? `<dd class="is-text">Cash sale<small>Paid in full at contract</small></dd>`
            : pl.cash
              ? `<dd><b>${pl.cash}%</b><span class="u">off</span><small>Discount for paying in full</small></dd>`
              : `<dd class="is-text">Terms on request<small>No published discount yet: ask a salesperson</small></dd>`}</div>
        </dl>
        <div class="result__cash">
          <strong>Upgrade &amp; cash comparison</strong>
          <p>Before locking a unit from a standard price list, call our desk to check released "Hold" units, corner plots, and how stepping up to the next tier compares on a quarterly basis.</p>
        </div>
        <div class="result__actions">
          <a class="btn btn--red" href="tel:+201227275122">${PHONE_ICON} Contact a salesperson</a>
          <a class="btn btn--light" href="${wa(`Hello, please send me the exact payment sheet, cash discount, and best available units for ${dest.name} (${phase.name}).`)}" target="_blank" rel="noopener">${WA_ICON} Get Custom Sheet on WhatsApp</a>
        </div>`;
    }

    setDest(opts.dest, opts.phase);
    return { setDest };
  }

  /* ------------------------------------------------------------------ */
  /* Library                                                             */
  /* ------------------------------------------------------------------ */
  const LIBRARY = [
    { id: "krypton-block-1", region: "east", title: "Krypton, Block 1", meta: "77 pages · NEWKAIRO. Story, Boulevard renders, floor plates and all 25 serviced residence layouts.", cover: "assets/img/krypton/kr-portrait" },
    { id: "krypton-block-2", region: "east", title: "Krypton, Block 2", meta: "77 pages · NEWKAIRO. Block 2 floor plates with park and Boulevard views.", cover: "assets/img/krypton/kr-lighter" },
    { id: "golf-views", region: "east", title: "NEWKAIRO Golf, Argon Views", meta: "71 pages · NEWKAIRO. Golf estates, Fairscapes, Tee View and twin villas overlooking the 18-hole course.", cover: "assets/img/golf/golf-clubhouse" },
    { id: "neon-views", region: "east", title: "Neon Views", meta: "83 pages · NEWKAIRO. Swimmable lakes, standalone villas, townhouses and floor plans.", cover: "assets/img/neon/neon-cover" },
    { id: "newgiza-hog", region: "west", title: "House of Giza, NEWGIZA", meta: "Conceptual e-brochure · NEWGIZA. Championship golf frontage, clubhouse pavilions and plateau views.", cover: "assets/img/newgiza/ng-hog" },
    { id: "newgiza-kingsrange", region: "west", title: "Kingsrange — Kings Collection RB21", meta: "50 pages · NEWGIZA. Lakefront and golf-side apartment layouts, elevations and floor plates.", cover: "assets/img/newgiza/ng-kingsrange" },
    { id: "artlife-master", region: "west", title: "Artlife, NEWGIZA", meta: "Updated master brochure · NEWGIZA. Open-air dining promenade, branded residences, Twilight and commercial blocks.", cover: "assets/img/artlife/al-promenade" },
    { id: "artlife-cypher", region: "west", title: "Cypher Building C2, Artlife", meta: "E-brochure R2 · NEWGIZA. Residences operated by Autograph Collection Hotels, lagoon court and floor plans.", cover: "assets/img/artlife/al-cypher" },
    { id: "artlife-pixellabs", region: "west", title: "Pixel Labs, Artlife", meta: "Technical brochure · NEWGIZA. Grade-A office floors in Block 13, core specs and floor plates.", cover: "assets/img/artlife/al-pixellabs" },
    { id: "meditown-clinics", region: "west", title: "Meditown Medical District", meta: "E-brochure · NEWGIZA. Fully finished medical clinics beside New Giza Health Park, Blocks B1–B4.", cover: "assets/img/meditown/md-pavilion" },
    { id: "ivy-conceptual", region: "west", title: "IVY New Zayed — Master Brochure", meta: "Conceptual e-brochure · New Zayed. 17-acre lake, IVYPARK sports club and Alchemy Architecture masterplan.", cover: "assets/img/ivy/ivy-hero" },
    { id: "ivy-onestorey", region: "west", title: "IVY One-Storey & Standalone Villas", meta: "Villa e-brochure · New Zayed. Single-storey pool villas, twin & town villas and plot dimensions.", cover: "assets/img/ivy/ivy-pool-villa" },
    { id: "ivy-apartments", region: "west", title: "IVY Garden Apartments", meta: "Apartments e-brochure · New Zayed. Low-rise G+2 finished residences with private gardens and terraces.", cover: "assets/img/ivy/ivy-apartments" },
    { id: "seashell-rah-launch", region: "coast", title: "Seashell Ras El Hekma — New Launch", meta: "August 2025 e-brochure · KM 194. Lagoon View chalets, G Residence lofts & duplexes and masterplan.", cover: "assets/img/seashell-rah/sr-chalets" },
    { id: "seashell-rah-waterfront", region: "coast", title: "Seashell Ras El Hekma — Waterfront Villas", meta: "Phase 2 Villas e-brochure · KM 194. Grand Villas, beachfront standalone homes and private pools.", cover: "assets/img/seashell-rah/sr-grand-villa" },
    { id: "seashell-rah-beach", region: "coast", title: "Seashell Ras El Hekma — Beach Living", meta: "Beach Living presentation · KM 194. Swimmable Crystal Lagoons, sandy islands and G Cabanas.", cover: "assets/img/seashell-rah/sr-hero" },
    { id: "playa-rah-brochure", region: "coast", title: "Playa Ras El Hekma — Updated Brochure", meta: "129 pages · KM 204. 25+ swimmable lagoons, Horizon & Grand Beach Houses and G Hotel serviced chalets.", cover: "assets/img/playa-rah/pr-horizon-beach-house" },
    { id: "playa-rah-twinhouse", region: "coast", title: "Playa Ras El Hekma — Deluxe Twin Houses", meta: "Available twin houses · KM 204. Deluxe Twin Houses with private pools in Phase 3.", cover: "assets/img/playa-rah/pr-deluxe-twin-house" },
    { id: "playa-presentation", region: "coast", title: "Playa Ghazala — Client Presentation", meta: "Ghazala Bay · KM 141. 1.5 km Mediterranean beachfront, Crystal Lagoons, Sports Club and masterplan.", cover: "assets/img/playa/pl-hero" },
    { id: "playa-gvillage", region: "coast", title: "G Village, Playa Ghazala", meta: "E-brochure · Ghazala Bay. Terracotta chalets, garden duplexes and twin villas with 10% down.", cover: "assets/img/playa/pl-gvillage" },
    { id: "playa-cabins", region: "coast", title: "Playa Cabins, Ghazala Bay", meta: "Cabins e-brochure · Ghazala Bay. Beachside archway cabins delivering in 6 months.", cover: "assets/img/playa/pl-cabins" },
    { id: "playa-gvillas", region: "coast", title: "G Villas, Playa Ghazala", meta: "E-brochure, July 2021 · Ghazala Bay. Lagoon-front villas with gardens, beside Playa's beach.", cover: "assets/img/playa/pl-gvillas-lagoon" },
  ];

  function renderBooks() {
    const lib = $("[data-library]");
    const libTabs = $("[data-library-tabs]");
    if (lib) {
      const drawLib = (reg) => {
        const items = (!reg || reg === "all") ? LIBRARY : LIBRARY.filter((b) => b.region === reg);
        lib.innerHTML = items.map(bookRow).join("");
      };
      if (libTabs) {
        initTabs(libTabs, (tab) => drawLib(tab.dataset.libRegion));
        drawLib("east");
      } else {
        drawLib("all");
      }
    }
    $$("[data-p-books]").forEach((el) => {
      const ids = el.dataset.pBooks.split(",");
      el.innerHTML = LIBRARY.filter((b) => ids.includes(b.id)).map(bookCard).join("");
    });
  }
  function bookRow(b) {
    return `<a class="book-row" href="${wa(`Hello, please send me the ${b.title} brochure along with today's available units and cash discount.`)}" target="_blank" rel="noopener"><span>${esc(b.title)}</span>${WA_ICON}</a>`;
  }
  function bookCard(b) {
    return `
      <article class="book">
        <figure class="book__cover">${picture(b.cover, `Cover image for ${b.title}`, "(min-width: 960px) 33vw, 100vw")}</figure>
        <h3>${esc(b.title)}</h3>
        <p>${esc(b.meta)}</p>
        <div class="book__actions">
          <a class="btn btn--light" href="${wa(`Hello, please send me the ${b.title} brochure along with today's available units and cash discount.`)}" target="_blank" rel="noopener">${WA_ICON} Get Brochure &amp; Price List on WhatsApp</a>
          <a class="btn btn--ghost-light" href="tel:+201227275122">Call to Review Layouts</a>
        </div>
      </article>`;
  }

  /* ------------------------------------------------------------------ */
  /* Contact                                                             */
  /* ------------------------------------------------------------------ */
  function renderContact({ config }) {
    const offices = $("[data-offices]");
    if (offices && config.offices) offices.innerHTML = config.offices.map((o) => `<li><strong>${esc(o.area)}</strong>${esc(o.detail)}</li>`).join("");
    if (config.disclaimer) $("[data-disclaimer]").textContent = config.disclaimer;

    const form = $("[data-enquiry]");
    const err = $("[data-enquiry-error]");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(form));
      if (!d.name.trim()) { err.hidden = false; form.elements.name.focus(); return; }
      err.hidden = true;
      const text = [
        `Hello, this is ${d.name.trim()}.`,
        `Interested in: ${d.interest}.`,
        `Budget: ${d.budget}.`,
        `Payment: ${d.terms}.`,
        d.note.trim() ? `Notes: ${d.note.trim()}` : "",
      ].filter(Boolean).join("\n");
      if (config.leadCapture && config.leadCapture.webhookUrl) {
        fetch(config.leadCapture.webhookUrl, { method: "POST", mode: "no-cors", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...d, source: location.href, at: new Date().toISOString() }) }).catch(() => {});
      }
      track("Brief sent", { interest: d.interest, budget: d.budget, terms: d.terms });
      window.open(wa(text), "_blank", "noopener");
    });
  }
})();
