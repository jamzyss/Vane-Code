import type { CSSProperties } from "react";

// Siatka 24x24, sama linia (Vane Code: przepis na design, sekcja 4).
export const I: Record<string, string> = {
  share: "M12 15V3.5M7.5 8L12 3.5 16.5 8M5 12.5V18a2.5 2.5 0 002.5 2.5h9A2.5 2.5 0 0019 18v-5.5",
  user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5",
  gear: "M4 7h9M17 7h3M4 17h3M11 17h9M15 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM9 19.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z",
  left: "M14.5 6l-6 6 6 6",
  right: "M9.5 6l6 6-6 6",
  side: "M6.5 4h11A3.5 3.5 0 0121 7.5v9a3.5 3.5 0 01-3.5 3.5h-11A3.5 3.5 0 013 16.5v-9A3.5 3.5 0 016.5 4zM9 4v16",
  panel: "M6.5 4h11A3.5 3.5 0 0121 7.5v9a3.5 3.5 0 01-3.5 3.5h-11A3.5 3.5 0 013 16.5v-9A3.5 3.5 0 016.5 4zM15 4v16",
  home: "M4 10.5L12 4l8 6.5V18a2 2 0 01-2 2h-3.5v-4.5a2.5 2.5 0 00-5 0V20H6a2 2 0 01-2-2z",
  bot: "M8 8h8a4 4 0 014 4v3a4 4 0 01-4 4H8a4 4 0 01-4-4v-3a4 4 0 014-4zM12 8V4.5M9 13v1.5M15 13v1.5",
  search: "M10.5 17.5a7 7 0 100-14 7 7 0 000 14zM20.5 20.5l-5-5",
  edit: "M12 5H7a3 3 0 00-3 3v9a3 3 0 003 3h9a3 3 0 003-3v-5M17.5 3.7a2 2 0 012.8 2.8L13 13.8l-3.5.7.7-3.5z",
  plus: "M12 5v14M5 12h14",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  stop: "M8 8h8v8H8z",
  x: "M7 7l10 10M17 7L7 17",
  chev: "M7 10l5 5 5-5",
  folder: "M3 7h6l2 2h10v10H3z",
  copy: "M9 9h11v11H9zM5 15H4V4h11v1",
  redo: "M20 12a8 8 0 11-2.500-5.800M20 4v5h-5",
  check: "M5 12.500l4.500 4.500L19 7",
  // Ikony menu gooey pod „+”.
  files: "M14 3H6v18h12V7zM14 3v4h4",
  cmd: "M8 19l8-14",
  act: "M3 12h4l3-7 4 14 3-7h4",
};

// Glify awatarów agentów.
export const G: Record<string, string> = {
  spark: "M12 4v16M4 12h16M7 7l10 10M17 7L7 17",
  ring: "M12 5a7 7 0 100 14 7 7 0 000-14zM12 10.500v3",
  wave: "M3 14c3-7 6-7 9-2s6 5 9-2",
  fix: "M5 13l5 5L19 6",
  tri: "M12 5l8 14H4z",
  grid: "M6 6h4v4H6zM14 6h4v4h-4zM6 14h4v4H6zM14 14h4v4h-4z",
};

export const GLYPH_KEYS = Object.keys(G);

export function Icon({ n, className = "", style }: { n: string; className?: string; style?: CSSProperties }) {
  return (
    <svg className={`i ${className}`} viewBox="0 0 24 24" style={style} aria-hidden="true">
      <path d={I[n]} />
    </svg>
  );
}

// Ikona docka: ta sama ścieżka pod spodem z fill:currentColor; opacity:.22.
export function DockIcon({ n }: { n: string }) {
  return (
    <svg className="i" viewBox="0 0 24 24" aria-hidden="true">
      <path className="fill" d={I[n]} />
      <path d={I[n]} />
    </svg>
  );
}

export function Glyph({ n }: { n: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={G[n] ?? G.spark} />
    </svg>
  );
}
