/* Arabic pages: translates whatever site.js draws, as it is drawn. Words come from data/ar.json (built into ar-text.js). */
(() => {
  "use strict";
  const { text, patterns, keep } = window.AR_TEXT;
  const rules = patterns.map(([a, b]) => [new RegExp(`^(?:${a})$`), b]);
  const keepRx = new RegExp(`^(?:${keep})$`);
  const latin = /[A-Za-z]/;
  const arabic = /[\u0600-\u06ff]/;
  const missing = new Set(); // for checking: window.AR_MISSING lists what has no Arabic yet
  window.AR_MISSING = missing;

  // A piece of a longer string: as it is when it needs no Arabic, null when it does and has none
  const part = (x) => (!x ? "" : !latin.test(x) || keepRx.test(x) ? x : tr(x));
  function tr(s) {
    s = s.replace(/\s+/g, " ").trim();
    if (Object.hasOwn(text, s)) return text[s];
    for (const [rx, to] of rules) {
      const m = rx.exec(s);
      if (!m) continue;
      const parts = m.slice(1).map(part);
      if (!parts.includes(null)) return to.replace(/\$(\d)/g, (_, i) => parts[i - 1]);
    }
    return null;
  }
  function swap(s) {
    if (!latin.test(s) || keepRx.test(s.trim())) return s;
    const out = tr(s);
    if (out === null) { if (!arabic.test(s)) missing.add(s.replace(/\s+/g, " ").trim()); return s; }
    return s.match(/^\s*/)[0] + out + s.match(/\s*$/)[0];
  }
  // A WhatsApp message: whole if known, otherwise sentence by sentence
  function message(s) {
    return s.split("\n").map((line) => {
      if (!latin.test(line)) return line;
      const whole = tr(line);
      if (whole !== null) return whole;
      return line.split(/(?<=[.?])\s+(?=[A-Z(])/).map((x) => {
        const t = tr(x);
        if (t === null && !keepRx.test(x) && !/^(https?:|\(Ref)/.test(x)) missing.add(`[wa] ${x}`);
        return t ?? x;
      }).join(" ");
    }).join("\n");
  }
  window.AR_MESSAGE = message;

  const ATTRS = ["alt", "aria-label", "title", "placeholder", "data-caption"];
  function link(a) {
    const href = a.getAttribute("href") || "";
    if (/^\/(?!\/|ar\/|assets\/|data\/|js\/|css\/)/.test(href)) a.setAttribute("href", `/ar${href}`);
  }
  const SKIP = /^(SCRIPT|STYLE|TEXTAREA)$/;
  function node(n) {
    if (n.nodeType === 3) {
      const p = n.parentElement;
      if (!p || SKIP.test(p.tagName) || p.closest('[lang="en"]')) return;
      if (p.tagName === "OPTION" && !p.hasAttribute("value")) p.setAttribute("value", n.data.trim()); // forms keep English values
      const out = swap(n.data);
      if (out !== n.data) n.data = out;
    } else if (n.nodeType === 1) {
      if (SKIP.test(n.tagName)) return;
      ATTRS.forEach((a) => attr(n, a));
      if (n.tagName === "A" && !n.classList.contains("lang")) link(n);
      n.childNodes.forEach(node);
    }
  }
  function attr(n, a) {
    const v = n.getAttribute(a);
    const out = v && swap(v);
    if (v && out !== v) n.setAttribute(a, out);
  }
  new MutationObserver((list) => list.forEach((m) => {
    if (m.type === "childList") m.addedNodes.forEach(node);
    else if (m.type === "characterData") node(m.target);
    else if (m.attributeName === "href") { if (m.target.tagName === "A" && !m.target.classList.contains("lang")) link(m.target); }
    else attr(m.target, m.attributeName);
  })).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS, "href"] });

  // Messages leave in Arabic too
  const waText = (url) => {
    const at = url.indexOf("?text=");
    if (!/^https:\/\/wa\.me\//.test(url) || at < 0) return url;
    return url.slice(0, at + 6) + encodeURIComponent(message(decodeURIComponent(url.slice(at + 6))));
  };
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="https://wa.me/"]');
    if (a) a.href = waText(a.href);
  });
  const open = window.open;
  window.open = (url, ...rest) => open.call(window, waText(String(url)), ...rest);
})();
