import { useEffect, useRef, useState } from "react";
import { ArrowUp, Braces, Check, Command, GitCompareArrows, ImagePlus, MessageSquare, Mic, Plus, SlidersHorizontal, X } from "lucide-react";

type SpeechResult = { results: ArrayLike<ArrayLike<{ transcript: string }>> };
type SpeechEngine = {
  lang: string; interimResults: boolean; onresult: ((event: SpeechResult) => void) | null;
  onerror: (() => void) | null; onend: (() => void) | null; start: () => void; stop: () => void; abort: () => void;
};
type SpeechConstructor = new () => SpeechEngine;

export function Composer({ initialDraft, onSubmit, busy, canStop, onStop, onCompare, compareMode,
  onSettings, modelLabel, onMcp, mcpCount, mode, onMode, profileLabel }: {
  canStop: boolean; onStop: () => void; initialDraft: string; onSubmit: (text: string, image?: boolean) => void;
  busy: boolean; onCompare: () => void; compareMode: boolean; onSettings: () => void; modelLabel?: string;
  onMcp: () => void; mcpCount: number;
  mode: "code" | "chat"; onMode: (mode: "code" | "chat") => void; profileLabel: string;
}) {
  const [value, setValue] = useState(initialDraft);
  const [imageMode, setImageMode] = useState(false);
  const [menu, setMenu] = useState(false);
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [status, setStatus] = useState("");
  const [listening, setListening] = useState(false);
  const lastDraft = useRef(initialDraft);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const speech = useRef<SpeechEngine | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (initialDraft && initialDraft !== lastDraft.current) setValue(v => v ? `${v}\n\n${initialDraft}` : initialDraft);
    lastDraft.current = initialDraft;
  }, [initialDraft]);
  useEffect(() => () => speech.current?.abort(), []);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [menu]);
  const submit = () => {
    if ((!value.trim() && !attachment) || busy) return;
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
  return <div className="dock-composer">
    {attachment && <div className="attachment-chip">{attachment.name}<button aria-label="Usuń załącznik" onClick={() => setAttachment(null)}><X size={13} /></button></div>}
    {status && <p className="composer-status" role="status">{status}</p>}
    <div className="composer-pill">
      <div className="composer-menu-wrap" ref={menuRef}>
        <button className="composer-icon" title="Dodaj lub wybierz narzędzia" aria-label="Dodaj lub wybierz narzędzia" aria-expanded={menu} onClick={() => setMenu(!menu)}><Plus size={19} /></button>
        {menu && <div className="composer-menu">
          <button onClick={() => { file.current?.click(); setMenu(false); }}><Plus size={15} />Dodaj plik tekstowy</button>
          <button onClick={() => { onSettings(); setMenu(false); }}><SlidersHorizontal size={15} />Wybierz model</button>
          <button onClick={() => { onMcp(); setMenu(false); }}><Command size={15} />Narzędzia MCP</button>
          <button onClick={() => { setImageMode(!imageMode); setMenu(false); }}><ImagePlus size={15} />Generowanie obrazu {imageMode && <Check size={13} />}</button>
          <button onClick={() => { setImageMode(false); onCompare(); setMenu(false); }}><GitCompareArrows size={15} />Porównaj modele {compareMode && <Check size={13} />}</button>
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
        onChange={e => { setValue(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`; }}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} />
      <button className={`composer-icon voice-button ${listening ? "listening" : ""}`} title={listening ? "Zatrzymaj dyktowanie" : "Dyktowanie"}
        aria-label={listening ? "Zatrzymaj dyktowanie" : "Dyktowanie"} onClick={voice}><Mic size={17} /></button>
      <button className="composer-send" title={canStop ? "Zatrzymaj" : "Wyślij"} aria-label={canStop ? "Zatrzymaj" : "Wyślij wiadomość"}
        disabled={!canStop && (busy || (!value.trim() && !attachment))} onClick={canStop ? onStop : submit}>
        {canStop ? <span className="stop-square" /> : <ArrowUp size={18} />}</button>
    </div>
    <div className="composer-meta"><div className="composer-meta-left"><button onClick={onSettings}><span className="model-indicator" />{modelLabel ?? "Auto"} {compareMode ? "· Porównanie" : ""} {mcpCount ? `· MCP ${mcpCount}` : ""}</button>
      <span className="composer-profile">· {profileLabel}</span></div><div className="composer-meta-right"><span className="composer-hints"><kbd>/</kbd> polecenia <kbd>@</kbd> kontekst</span><span>Enter — wyślij · Shift + Enter — nowa linia</span><div className="composer-mode"><button className={mode === "code" ? "active" : ""} onClick={() => onMode("code")} title="Tryb Code"><Braces size={12} />Code</button><button className={mode === "chat" ? "active" : ""} onClick={() => onMode("chat")} title="Tryb Chat"><MessageSquare size={12} />Chat</button></div></div></div>
  </div>;
}
