"use client";

import { useEffect } from "react";

const ROWS = 'button, a, [role^="menuitem"]';

/** Drives the liquid glass motion in glass.css: the highlight that flows between rows ([data-glass] boxes), the light on
 *  a pane's rim (.glass-rim) near the mouse, and the message box giving a little when you send. */
export function Glass() {
  useEffect(() => {
    let box: HTMLElement | null = null;
    const hide = () => {
      box?.removeAttribute("data-glass-on");
      box = null;
    };
    const show = (row: HTMLElement, next: HTMLElement) => {
      // Where the row really is on screen, also when it's shifted (the "..." button sits half its height higher than its
      // offset says). Divided by the box's own scale, because a menu is still growing when its first row lights up.
      const a = row.getBoundingClientRect();
      const b = next.getBoundingClientRect();
      const top = ((a.top + a.bottom) / 2 - b.top) / (b.height / next.offsetHeight || 1) - row.offsetHeight / 2 - next.clientTop + next.scrollTop;
      const left = ((a.left + a.right) / 2 - b.left) / (b.width / next.offsetWidth || 1) - row.offsetWidth / 2 - next.clientLeft + next.scrollLeft;
      const spot = { gt: top, gl: left, gb: next.clientHeight - top - row.offsetHeight, gr: next.clientWidth - left - row.offsetWidth };
      const was = { top: parseFloat(next.style.getPropertyValue("--gt")), left: parseFloat(next.style.getPropertyValue("--gl")) };
      // Only a neighbour is close enough to flow to. Farther than that it smeared over the rows in between.
      const fresh = box !== next || Math.abs(top - was.top) > row.offsetHeight * 1.6;
      if (box !== next) hide();
      box = next;
      next.dataset.dy = top > was.top ? "down" : "up";
      next.dataset.dx = left > was.left ? "right" : "left";
      // It appears where the mouse came in, instead of flying over from where it was last time.
      next.toggleAttribute("data-glass-still", fresh);
      for (const [k, v] of Object.entries(spot)) next.style.setProperty(`--${k}`, `${v}px`);
      if (fresh) {
        void next.offsetWidth;
        next.removeAttribute("data-glass-still");
      }
      next.setAttribute("data-glass-on", "");
    };
    const find = (target: EventTarget | null) => {
      const row = target instanceof Element ? target.closest<HTMLElement>(ROWS) : null;
      const next = row?.closest<HTMLElement>("[data-glass]");
      return row && next && next.contains(row) && !row.matches(":disabled, [data-disabled]") ? ([row, next] as const) : undefined;
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const hit = find(e.target);
      if (hit) show(...hit);
      // Gaps between rows keep the drop where it is. Leaving the box lets it go.
      else if (box && !(e.target instanceof Node && box.contains(e.target))) hide();
    };
    // Arrow keys in a menu move focus, so the drop follows that too.
    const focus = (e: FocusEvent) => {
      if (!(e.target instanceof Element) || !e.target.matches('[role^="menuitem"]')) return;
      const hit = find(e.target);
      if (hit) show(...hit);
    };

    let frame = 0;
    const move = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const el of document.querySelectorAll<HTMLElement>(".glass-rim")) {
          const r = el.getBoundingClientRect();
          const near = e.clientX > r.left - 80 && e.clientX < r.right + 80 && e.clientY > r.top - 80 && e.clientY < r.bottom + 80;
          el.style.setProperty("--rim", near ? "1" : "0");
          if (!near) continue;
          el.style.setProperty("--mx", `${e.clientX - r.left}px`);
          el.style.setProperty("--my", `${e.clientY - r.top}px`);
        }
      });
    };

    const send = (e: SubmitEvent) => {
      const el = e.target instanceof Element ? e.target.querySelector(".composer") : null;
      if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      el.animate([{ scale: "0.985 0.93" }, { scale: "1 1" }], { duration: 320, easing: getComputedStyle(el).getPropertyValue("--spring-bouncy") || "ease-out" });
    };

    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("pointermove", move, { passive: true });
    document.addEventListener("submit", send, true);
    document.documentElement.addEventListener("pointerleave", hide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("pointermove", move);
      document.removeEventListener("submit", send, true);
      document.documentElement.removeEventListener("pointerleave", hide);
    };
  }, []);
  return null;
}
