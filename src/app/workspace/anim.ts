// Funkcje animacji z przepisu (sekcje 6.1, 6.4, 6.6, 6.8).

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// 6.4 Number pop-in
export function popIn(el: HTMLElement | null, text: string, prev = "") {
  if (!el) return;
  el.textContent = "";
  el.setAttribute("aria-label", text);
  [...text].forEach((ch, i) => {
    const d = document.createElement("span");
    d.textContent = ch;
    if (ch !== prev[i] || text.length !== prev.length) {
      d.className = "dg";
      d.style.setProperty("--i", String(prev ? 0 : i));
    }
    el.append(d);
  });
}

// 6.1 Powiększanie docka
export function dockMagnify(dock: HTMLElement): () => void {
  const items = [...dock.querySelectorAll<HTMLElement>(".dock-item")];
  const size = items.map(() => 44);
  let mx: number | null = null;
  let raf = 0;
  function tick() {
    let moving = false;
    const goal = items.map((i) => {
      const r = i.getBoundingClientRect();
      return mx === null
        ? 44
        : 44 + 32 * Math.pow(Math.max(0, 1 - Math.abs(mx - r.x - r.width / 2) / 130), 1.6);
    });
    items.forEach((i, n) => {
      size[n] += (goal[n] - size[n]) * 0.25;
      if (Math.abs(goal[n] - size[n]) > 0.3) moving = true;
      i.style.width = i.style.height = size[n] + "px";
    });
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  const move = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    mx = e.clientX;
    if (!raf) tick();
  };
  const leave = () => {
    mx = null;
    if (!raf) tick();
  };
  dock.addEventListener("pointermove", move);
  dock.addEventListener("pointerleave", leave);
  return () => {
    dock.removeEventListener("pointermove", move);
    dock.removeEventListener("pointerleave", leave);
    if (raf) cancelAnimationFrame(raf);
  };
}

// 6.6 Iskry
export function spark(x: number, y: number, power = 1) {
  if (reducedMotion()) return;
  const s = document.createElement("i");
  s.className = "spark";
  s.style.left = x + "px";
  s.style.top = y + "px";
  document.body.append(s);
  const dx = (Math.random() - 0.5) * 70 * power;
  const up = (30 + Math.random() * 60) * power;
  const anim = s.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx * 0.6}px,${-up}px)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px,${-up * 0.6}px) scale(0)`, opacity: 0 },
    ],
    { duration: 600 + Math.random() * 500, easing: "ease-out" },
  );
  anim.onfinish = () => s.remove();
}

// 6.3 Menu modelu wyrasta z przycisku
export function morph(menu: HTMLElement | null, btn: HTMLElement | null, open: boolean) {
  if (!menu || !btn || !menu.parentElement) return;
  menu.classList.toggle("open", open);
  if (reducedMotion()) {
    menu.style.visibility = open ? "visible" : "hidden";
    menu.style.opacity = open ? "1" : "0";
    return;
  }
  const a = menu.parentElement.getBoundingClientRect();
  const b = btn.getBoundingClientRect();
  menu.style.left = b.left - a.left + "px";
  menu.style.bottom = a.bottom - b.bottom + "px";
  menu.getAnimations().forEach((x) => x.cancel());
  const small = {
    width: b.width + "px",
    height: b.height + "px",
    borderRadius: "9px",
    visibility: "visible",
    opacity: 1,
  };
  const big = {
    width: menu.offsetWidth + "px",
    height: menu.offsetHeight + "px",
    borderRadius: "14px",
    visibility: "visible",
    opacity: 1,
  };
  menu.animate(open ? [small, big] : [big, { ...small, opacity: 0 }], {
    duration: open ? 520 : 260,
    easing: open ? "cubic-bezier(.3,1.35,.5,1)" : "cubic-bezier(.4,0,.2,1)",
    fill: open ? "none" : "forwards",
  });
}

// 6.8 FLIP
export function flip(el: HTMLElement | null, from: DOMRect | null) {
  if (!el || !from || reducedMotion()) return;
  const b = el.getBoundingClientRect();
  el.animate(
    [
      { transform: `translate(${from.left - b.left}px,${from.top - b.top}px)` },
      { transform: "none" },
    ],
    { duration: 620, easing: "cubic-bezier(.22,1,.36,1)" },
  );
}

// 6.8 Podświetlenie wybranego czatu jedzie za wyborem
export function placeGlide(list: HTMLElement | null, glide: HTMLElement | null) {
  if (!list || !glide) return;
  const a = list.querySelector<HTMLElement>('.item[aria-current="true"]');
  glide.style.opacity = a ? "1" : "0";
  if (a) {
    glide.style.height = a.offsetHeight + "px";
    glide.style.transform = `translateY(${a.offsetTop}px)`;
  }
}
