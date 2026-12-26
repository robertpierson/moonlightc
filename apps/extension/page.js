// Injected into a shared tab. Reads the page, performs one action, and shows that the AI is there: a banner with Stop,
// a blue edge while it works, and a pointer that moves to whatever it clicks.
// Risky actions come back as needsConfirm; background.js asks the person and only then repeats them.
// Kept as one function so background.js can pass it to chrome.scripting.executeScript.
export function pageAgent(cmd) {
  // What kind of risky step a label is (the same words as the web app's lib/agent-level.ts).
  const KINDS = [
    ["money", /\b(buy|purchase|pay|order|checkout|check out|place order|subscribe|transfer|donate|add card|upgrade)\b/i],
    ["delete", /\b(delete|remove|erase|discard|empty trash|close account|deactivate|uninstall)\b/i],
    ["install", /\b(install|add to chrome|add extension)\b/i],
    ["send", /\b(send|post|publish|submit|reply|comment|share|sign up|register|confirm|tweet)\b/i],
  ];
  const kindOf = (label) => KINDS.find(([, re]) => re.test(label))?.[0];
  const CONTROLS = "a[href], button, input, textarea, select, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=option], [role=checkbox], [role=radio], [role=switch], [role=combobox], [contenteditable=true]";
  const IDLE = "MoonlightC can see and use this tab";
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const nameOf = (el) => (el.getAttribute("aria-label") || el.innerText || el.value || el.placeholder || el.title || el.name || "").trim().replace(/\s+/g, " ").slice(0, 80);
  const controls = () => [...document.querySelectorAll(CONTROLS)].filter(visible);
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  /** The banner, edge and pointer. Kept in this script's own world, so the page can't reach inside. */
  function overlay() {
    const kept = globalThis.mooncOverlay;
    if (kept?.host.isConnected) return kept;
    document.getElementById("moonc-shared-banner")?.remove();
    const host = document.createElement("div");
    host.id = "moonc-shared-banner";
    host.setAttribute("aria-live", "polite");
    host.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none";
    const root = host.attachShadow({ mode: "closed" });
    root.innerHTML = `<style>
      .edge{position:absolute;inset:0;opacity:0;transition:opacity .25s;box-shadow:inset 0 0 0 3px #2f6bff,inset 0 0 36px 4px rgba(47,107,255,.55)}
      .on .edge{opacity:1;animation:breathe 2s ease-in-out infinite}
      @keyframes breathe{50%{opacity:.55}}
      .bar{pointer-events:auto;position:absolute;top:10px;left:50%;transform:translateX(-50%);max-width:92vw;display:flex;gap:10px;align-items:center;padding:7px 8px 7px 14px;border-radius:999px;font:500 13px system-ui;color:#fff;background:#1640c4;box-shadow:0 4px 16px rgba(0,0,0,.3)}
      .bar span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      button{all:unset;cursor:pointer;padding:2px 10px;border-radius:999px;background:#fff;color:#1640c4;font-weight:600}
      button:focus-visible{outline:2px solid #fff;outline-offset:2px}
      .dot{position:absolute;left:0;top:0;width:22px;height:22px;opacity:0;transition:transform .35s cubic-bezier(.2,.8,.2,1),opacity .2s;filter:drop-shadow(0 2px 4px rgba(0,0,0,.4))}
      .on .dot.seen{opacity:1}
      .ring{position:absolute;border:2px solid #2f6bff;border-radius:8px;opacity:0;transition:opacity .2s}
      .ring.seen{opacity:1}
      @media (prefers-reduced-motion:reduce){.on .edge{animation:none}.dot{transition:none}}
    </style><div class="all"><div class="edge"></div><div class="ring"></div><svg class="dot" viewBox="0 0 22 22"><path d="M3 2l15 8-6.5 1.8L8.5 18z" fill="#2f6bff" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg><div class="bar"><span></span><button>Stop</button></div></div>`;
    root.querySelector("button").addEventListener("click", (e) => {
      if (e.isTrusted) chrome.runtime.sendMessage({ from: "page", method: "stop" });
    });
    root.querySelector(".bar span").textContent = IDLE;
    document.documentElement.append(host);
    const $ = (s) => root.querySelector(s);
    return (globalThis.mooncOverlay = { host, all: $(".all"), label: $(".bar span"), dot: $(".dot"), ring: $(".ring") });
  }

  /** Blue edge on while the AI works. It goes off by itself if the answer never says it ended (the panel was closed). */
  function working(on, doing) {
    const o = overlay();
    clearTimeout(o.timer);
    o.all.classList.toggle("on", on);
    o.host.dataset.working = String(on);
    o.label.textContent = on ? doing || "MoonlightC is working in this tab" : IDLE;
    if (on) o.timer = setTimeout(() => working(false), 120_000);
    else for (const el of [o.dot, o.ring]) el.classList.remove("seen");
  }

  /** Shows where it's about to act, long enough to follow. */
  async function pointAt(el, doing) {
    el.scrollIntoView({ block: "center", behavior: "instant" });
    working(true, doing);
    const { dot, ring } = overlay();
    const r = el.getBoundingClientRect();
    dot.style.transform = `translate(${r.left + r.width / 2}px, ${r.top + r.height / 2}px)`;
    Object.assign(ring.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
    for (const x of [dot, ring]) x.classList.add("seen");
    await wait(400);
  }

  /** A full press, not only "click": many menus open on pointerdown. */
  function press(el) {
    const r = el.getBoundingClientRect();
    const at = { bubbles: true, cancelable: true, composed: true, view: window, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    const pointer = { ...at, pointerId: 1, isPrimary: true, pointerType: "mouse" };
    el.dispatchEvent(new PointerEvent("pointerover", pointer));
    el.dispatchEvent(new MouseEvent("mouseover", at));
    el.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, buttons: 1 }));
    el.dispatchEvent(new MouseEvent("mousedown", { ...at, buttons: 1 }));
    el.focus?.({ preventScroll: true });
    el.dispatchEvent(new PointerEvent("pointerup", pointer));
    el.dispatchEvent(new MouseEvent("mouseup", at));
    el.click();
  }

  function fill(el, value) {
    if (el.tagName === "SELECT") {
      const want = value.trim().toLowerCase();
      const o = [...el.options].find((x) => x.text.trim().toLowerCase() === want || x.value.toLowerCase() === want) ?? [...el.options].find((x) => x.text.toLowerCase().includes(want));
      if (!o) return `No option called "${value}". The options are: ${[...el.options].map((x) => x.text.trim()).slice(0, 40).join(", ")}`;
      el.value = o.value;
    } else if (el.isContentEditable) {
      // Rich editors keep their own copy of the text, so it has to arrive as typing. execCommand sends those events.
      getSelection().selectAllChildren(el);
      if (!document.execCommand("insertText", false, value)) el.innerText = value;
      return;
    } else {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")?.set;
      setter ? setter.call(el, value) : (el.value = value);
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const find = ({ ref, text }) => {
    if (ref) return document.querySelector(`[data-moonc-ref="${CSS.escape(String(ref))}"]`);
    const t = String(text ?? "").trim().toLowerCase();
    if (!t) return undefined;
    return controls().find((el) => nameOf(el).toLowerCase() === t) ?? controls().find((el) => nameOf(el).toLowerCase().includes(t));
  };

  return (async () => {
    if (cmd.type === "banner") {
      if (cmd.on) return working(!!cmd.working);
      document.getElementById("moonc-shared-banner")?.remove();
      return;
    }
    if (cmd.type === "read") {
      working(true, "MoonlightC is reading this page");
      let n = 0;
      const items = controls()
        .slice(0, 300)
        .map((el) => {
          el.dataset.mooncRef = String(++n);
          return { ref: String(n), kind: el.getAttribute("role") || el.tagName.toLowerCase(), name: nameOf(el) };
        });
      return { title: document.title, url: location.href, text: document.body.innerText.slice(0, 30000), controls: items };
    }
    if (cmd.type === "scroll") {
      working(true, "MoonlightC is scrolling");
      // The page itself, or the biggest box in it that scrolls (many apps scroll a panel, not the page).
      const page = document.scrollingElement;
      const area = (el) => el.clientWidth * el.clientHeight;
      const box =
        page.scrollHeight > page.clientHeight + 4
          ? page
          : [...document.querySelectorAll("main, div, section, ul, article")].filter((el) => el.scrollHeight > el.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(el).overflowY)).sort((a, b) => area(b) - area(a))[0];
      if (!box) return { error: "Nothing on this page scrolls." };
      const from = box.scrollTop;
      box.scrollBy({ top: (cmd.direction === "up" ? -0.85 : 0.85) * box.clientHeight, behavior: "instant" });
      await wait(500);
      return { scrolled: cmd.direction === "up" ? "up" : "down", atEnd: box.scrollTop === from };
    }
    const el = find(cmd);
    if (!el) return { error: "Couldn't find that on the page. Read the tab again to get fresh refs." };
    const label = nameOf(el) || el.tagName.toLowerCase();
    if (cmd.type === "click") {
      const form = el.closest("form");
      const risk = kindOf(label) ?? (el.type === "submit" && !!form ? "send" : undefined);
      await pointAt(el, `Clicking "${label.slice(0, 40)}"`);
      // Risky steps (every step, at "Ask every step") are decided in background.js and confirmed in the extension's
      // own window, which this page can't draw over or click.
      if ((risk || cmd.askAll) && !cmd.confirmed) return { needsConfirm: `click "${label}"`, risk };
      press(el);
      return { clicked: label };
    }
    if (cmd.type === "type") {
      await pointAt(el, `Typing in "${label.slice(0, 40)}"`);
      const risk = el.type === "password" ? "secret" : cmd.submit ? "send" : undefined;
      if ((risk || cmd.askAll) && !cmd.confirmed)
        return { needsConfirm: el.type === "password" ? `type a password into "${label}"` : cmd.submit ? `type into "${label}" and submit it` : `type into "${label}"`, risk };
      el.focus();
      const error = fill(el, cmd.value);
      if (error) return { error };
      if (cmd.submit) {
        if (el.form) el.form.requestSubmit();
        else for (const type of ["keydown", "keyup"]) el.dispatchEvent(new KeyboardEvent(type, { key: "Enter", code: "Enter", keyCode: 13, bubbles: true, cancelable: true }));
      }
      return { typed: label };
    }
    return { error: "Unknown action." };
  })();
}
