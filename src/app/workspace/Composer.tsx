import { useEffect, useRef, useState } from "react";
import { ArrowUp, Command, FolderPlus, GitCompareArrows, ImagePlus, Mic, Plus, SlidersHorizontal, X } from "lucide-react";

type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechEngine = {
  lang: string; interimResults: boolean; onresult: ((event: SpeechResult) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void;
};
type SpeechConstructor = new () => SpeechEngine;

export function Composer({ initialDraft, onSubmit, busy, canStop, onStop, onCompare, compareMode,
  onSettings, modelLabel, onMcp, mcpCount, mode, profileLabel, projectPath, onProject, draftKey, onRecall }: {
  canStop: boolean; onStop: () => void; initialDraft: string; onSubmit: (text: string, image?: boolean) => void;
  busy: boolean; onCompare: () => void; compareMode: boolean; onSettings: () => void; modelLabel?: string;
  onMcp: () => void; mcpCount: number;
  mode: "code" | "chat"; profileLabel: string; projectPath: string; onProject: () => void; draftKey: string; onRecall: () => string | null;
}) {
  const [value, setValue] = useState(() => {
    if (initialDraft) return initialDraft;
    try { return localStorage.getItem(`vane-code.draft.${draftKey}`) ?? ""; } catch { return ""; }
  });
  const [imageMode, setImageMode] = useState(false);
  const [menu, setMenu] = useState(false);
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [status, setStatus] = useState("");
  const [listening, setListening] = useState(false);
  const lastDraft = useRef(initialDraft);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const dock = useRef<HTMLDivElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const lastSpark = useRef(0);
  const heat = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const speech = useRef<SpeechEngine | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initialDraft && initialDraft !== lastDraft.current) setValue(v => v ? `${v}\n\n${initialDraft}` : initialDraft);
    lastDraft.current = initialDraft;
  }, [initialDraft]);
  useEffect(() => {
    try { const saved = localStorage.getItem(`vane-code.draft.${draftKey}`) ?? ""; setValue(saved); }
    catch { setValue(""); }
  }, [draftKey]);
  useEffect(() => {
    try { if (value) localStorage.setItem(`vane-code.draft.${draftKey}`, value); else localStorage.removeItem(`vane-code.draft.${draftKey}`); }
    catch { /* Draft storage may be unavailable. */ }
  }, [draftKey, value]);
  useEffect(() => () => speech.current?.abort(), []);
  const burst = (count: number, x: number, y: number) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (let index = 0; index < count; index++) {
      const spark = document.createElement("i"); spark.className = "vc-spark";
      spark.style.left = `${x}px`; spark.style.top = `${y}px`;
      const dx = (Math.random() - .5) * 70; const up = 30 + Math.random() * 60;
      spark.style.setProperty("--spark-x", `${dx}px`); spark.style.setProperty("--spark-y", `${-up}px`);
      document.body.append(spark); spark.addEventListener("animationend", () => spark.remove(), { once: true });
    }
  };
  const sparkle = (target: HTMLTextAreaElement) => {
    const now = performance.now(); heat.current = Math.min(1, heat.current + .14);
    dock.current?.style.setProperty("--typing-heat", String(heat.current));
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || now - lastSpark.current < 60) return;
    lastSpark.current = now;
    const bounds = target.getBoundingClientRect();
    const x = bounds.left + Math.min(bounds.width - 24, 24 + target.value.length * 7 % Math.max(1, bounds.width - 48));
    burst(1 + Math.round(heat.current * 2), x, bounds.top + 6);
    window.setTimeout(() => { heat.current *= .65; dock.current?.style.setProperty("--typing-heat", String(heat.current)); }, 350);
  };
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [menu]);
  const submit = () => {
    if ((!value.trim() && !attachment) || busy) return;
    const bounds = sendButton.current?.getBoundingClientRect();
    if (bounds) burst(22, bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
    const text = value.trim() + (attachment ? `\n\nPlik: ${attachment.name}\n${attachment.text}` : "");
    onSubmit(text.trim(), imageMode && !compareMode); setValue(""); setAttachment(null); setStatus("");
    if (textarea.current) textarea.current.style.height = "auto";
  };
  const voice = () => {
    if (listening) { speech.current?.stop(); return; }
    const w = window as unknown as { SpeechRecognition?: SpeechConstructor; webkitSpeechRecognition?: SpeechConstructor };
    const Recognition = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Recognition) { setStatus("Dyktowanie nie jest dostępne w tym środowisku."); return; }
    const instance = new Recognition(); speech.current = instance;
    instance.lang = "pl-PL"; instance.interimResults = false;
    instance.onresult = e => {
      const text = Array.from(e.results).map(r => r[0]?.transcript ?? "").join(" ");
      setValue(v => v ? `${v} ${text}` : text);
    };
    instance.onerror = () => { setListening(false); setStatus("Nie udało się uruchomić dyktowania."); };
    instance.onend = () => setListening(false);
    try { instance.start(); setListening(true); setStatus(""); } catch { setStatus("Dyktowanie jest niedostępne."); }
  };
  return <div className="dock-composer" ref={dock}>
    {attachment && <div className="attachment-chip">{attachment.name}<button aria-label="Usuń załącznik" onClick={() => setAttachment(null)}><X size={13} /></button></div>}
    {status && <p className="composer-status" role="status">{status}</p>}
    <div className="composer-pill">
      <div className="composer-menu-wrap" ref={menuRef}>
        <button className="composer-icon" title="Dodaj lub wybierz narzędzia" aria-label="Dodaj lub wybierz narzędzia" aria-expanded={menu} onClick={() => setMenu(!menu)}><Plus size={19} /></button>
        {menu && <div className="composer-menu">
          <button aria-label="Dodaj plik tekstowy" onClick={() => { file.current?.click(); setMenu(false); }}><Plus size={17} /><span>Dodaj plik tekstowy</span></button>
          <button aria-label="Wybierz model" onClick={() => { onSettings(); setMenu(false); }}><SlidersHorizontal size={17} /><span>Wybierz model</span></button>
          <button aria-label="Narzędzia MCP" onClick={() => { onMcp(); setMenu(false); }}><Command size={17} /><span>Narzędzia MCP</span></button>
          <button aria-label="Repozytorium projektu" onClick={() => { onProject(); setMenu(false); }}><FolderPlus size={17} /><span>Repozytorium projektu</span></button>
          <button aria-label="Generowanie obrazu" onClick={() => { setImageMode(!imageMode); setMenu(false); }}><ImagePlus size={17} /><span>Generowanie obrazu {imageMode && "· aktywne"}</span></button>
          <button aria-label="Porównaj modele" onClick={() => { setImageMode(false); onCompare(); setMenu(false); }}><GitCompareArrows size={17} /><span>Porównaj modele {compareMode && "· aktywne"}</span></button>
        </div>}
      </div>
      <input ref={file} type="file" hidden accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.rs,.py,.toml,.yaml,.yml,.css,.html"
        onChange={async e => {
          const selected = e.target.files?.[0]; e.target.value = "";
          if (!selected) return;
          if (selected.size > 200_000) { setStatus("Plik tekstowy może mieć do 200 KB."); return; }
          try { setAttachment({ name: selected.name, text: await selected.text() }); setStatus(""); }
          catch { setStatus("Nie udało się odczytać pliku."); }
        }} />
      <textarea ref={textarea} value={value} aria-label="Wiadomość" rows={1}
        title="Enter — wyślij · Shift + Enter — nowa linia · / — polecenia · @ — kontekst"
        placeholder={imageMode && !compareMode ? "Opisz obraz…" : "Napisz wiadomość…"}
        onChange={e => { setValue(e.target.value); sparkle(e.target); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
        onKeyDown={e => {
          if (e.key === "ArrowUp" && !value) { const previous = onRecall(); if (previous) { e.preventDefault(); setValue(previous); } }
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
        }} />
      <button className={`composer-icon voice-button ${listening ? "listening" : ""}`} title={listening ? "Zatrzymaj dyktowanie" : "Dyktowanie"}
        aria-label={listening ? "Zatrzymaj dyktowanie" : "Dyktowanie"} onClick={voice}><Mic size={17} /></button>
      <button ref={sendButton} className="composer-send" title={canStop ? "Zatrzymaj" : "Wyślij"} aria-label={canStop ? "Zatrzymaj" : "Wyślij wiadomość"}
        disabled={!canStop && (busy || (!value.trim() && !attachment))} onClick={canStop ? onStop : submit}>
        {canStop ? <span className="stop-square" /> : <ArrowUp size={18} />}</button>
    </div>
    <div className="composer-meta"><div className="composer-meta-left"><button title="Wybierz model i sprawdź jego źródło" onClick={onSettings}>{modelLabel ?? "Auto"} {compareMode ? "· Porównanie" : ""} {mcpCount ? `· MCP ${mcpCount}` : ""}</button>
      <span className="composer-profile">· {profileLabel}</span></div><div className="composer-meta-right"><span className="composer-hints"><kbd>/</kbd> polecenia <kbd>@</kbd> kontekst · Enter wyślij · Shift+Enter nowa linia</span>{mode === "code" && <code className="composer-mode-state" title={projectPath}>{projectPath ? `Code · ${projectPath}` : "Code · folder projektu niewybrany"}</code>}</div></div>
  </div>;
}
