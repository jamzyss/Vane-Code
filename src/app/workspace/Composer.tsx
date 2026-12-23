import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { ImageAttachment, ModelOption } from "../../lib/types";
import { flip, morph, popIn, reducedMotion, spark } from "./anim";
import { I, Icon } from "./icons";

const COMMANDS: [string, string][] = [
  ["/nowy", "Nowy czat"],
  ["/wyczysc", "Wyczyść czat"],
  ["/pauza", "Zatrzymaj agenta"],
  ["/aktywnosc", "Panel aktywności"],
  ["/panel", "Pokaż lub ukryj listę"],
  ["/goal", "Plan + Build: zaplanuj, wdroż i sprawdź zadanie"],
];

export function Composer({ initialDraft, onSubmit, busy, canStop, onStop, onCompare, compareMode,
  onSettings, modelLabel, onMcp, mcpCount, mode, profileLabel, projectPath, onProject, draftKey, onRecall,
  models, onPickModel, selectedModel, onActivity, flipFrom, onFlipped }: {
  canStop: boolean; onStop: () => void; initialDraft: string; onSubmit: (text: string, image?: boolean, attachments?: ImageAttachment[]) => void;
  busy: boolean; onCompare: () => void; compareMode: boolean; onSettings: () => void; modelLabel?: string;
  onMcp: () => void; mcpCount: number; mode: "code" | "chat"; profileLabel: string; projectPath: string; onProject: () => void;
  draftKey: string; onRecall: () => string | null; models: ModelOption[]; onPickModel: (model: ModelOption | null) => void;
  selectedModel: ModelOption | null; onActivity: () => void; flipFrom?: DOMRect | null; onFlipped?: () => void;
}) {
  const [value, setValue] = useState(() => {
    if (initialDraft) return initialDraft;
    try { return localStorage.getItem(`vane-code.draft.${draftKey}`) ?? ""; } catch { return ""; }
  });
  const [imageMode, setImageMode] = useState(false);
  const [attachment, setAttachment] = useState<{ name: string; text: string } | null>(null);
  const [images, setImages] = useState<ImageAttachment[]>([]);
  const [status, setStatus] = useState("");
  const [plusOpen, setPlusOpen] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);

  const lastDraft = useRef(initialDraft);
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const sendButton = useRef<HTMLButtonElement>(null);
  const plusWrap = useRef<HTMLDivElement>(null);
  const modelBtn = useRef<HTMLButtonElement>(null);
  const modelMenu = useRef<HTMLDivElement>(null);
  const countRef = useRef<HTMLSpanElement>(null);
  const prevCount = useRef("");
  const lastSpark = useRef(0);
  const heat = useRef(0);
  const heatRaf = useRef(0);
  const file = useRef<HTMLInputElement>(null);
  const mounted = useRef(false);

  // FLIP: pole tekstowe płynie między środkiem a dołem.
  useEffect(() => {
    flip(rootRef.current, flipFrom ?? null);
    onFlipped?.();
    mounted.current = true;
    if (textarea.current && value) resize(textarea.current);
  }, []);

  useEffect(() => {
    if (initialDraft && initialDraft !== lastDraft.current) setValue((v) => (v ? `${v}\n\n${initialDraft}` : initialDraft));
    lastDraft.current = initialDraft;
  }, [initialDraft]);
  useEffect(() => {
    try { setValue(localStorage.getItem(`vane-code.draft.${draftKey}`) ?? ""); } catch { setValue(""); }
  }, [draftKey]);
  useEffect(() => {
    try { if (value) localStorage.setItem(`vane-code.draft.${draftKey}`, value); else localStorage.removeItem(`vane-code.draft.${draftKey}`); }
    catch { /* Draft storage may be unavailable. */ }
  }, [draftKey, value]);

  // Licznik znaków z number pop-in (tylko zmienione cyfry).
  useEffect(() => {
    const text = `${value.length} zn.`;
    popIn(countRef.current, text, prevCount.current);
    prevCount.current = text;
  }, [value.length]);

  // 6.3 Menu modelu wyrasta z przycisku.
  useLayoutEffect(() => {
    if (!mounted.current) return;
    morph(modelMenu.current, modelBtn.current, modelOpen);
  }, [modelOpen]);

  // Zamykanie po kliknięciu obok i Esc.
  useEffect(() => {
    if (!plusOpen && !modelOpen && !cmdOpen) return;
    const close = (e: MouseEvent) => {
      const target = e.target as Node;
      if (plusOpen && !plusWrap.current?.contains(target)) setPlusOpen(false);
      if (modelOpen && !modelMenu.current?.contains(target) && !modelBtn.current?.contains(target)) setModelOpen(false);
      if (cmdOpen && !(e.target as HTMLElement).closest?.(".cmd-pop,.cmd-btn")) setCmdOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setPlusOpen(false); setModelOpen(false); setCmdOpen(false); } };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", key); };
  }, [plusOpen, modelOpen, cmdOpen]);

  // 6.6 Rozgrzewanie pola i iskry.
  const cool = () => {
    heat.current *= 0.97;
    rootRef.current?.style.setProperty("--heat", heat.current.toFixed(3));
    heatRaf.current = heat.current > 0.01 ? requestAnimationFrame(cool) : 0;
  };
  const onInput = (target: HTMLTextAreaElement) => {
    if (reducedMotion()) return;
    heat.current = Math.min(1, heat.current + 0.14);
    rootRef.current?.style.setProperty("--heat", heat.current.toFixed(3));
    if (!heatRaf.current) heatRaf.current = requestAnimationFrame(cool);
    if (performance.now() - lastSpark.current < 60) return;
    lastSpark.current = performance.now();
    const r = boxRef.current?.getBoundingClientRect();
    if (!r) return;
    const x = r.left + 24 + ((target.value.length * 7.5) % Math.max(1, r.width - 48));
    for (let i = 0; i < 1 + heat.current * 2; i++) spark(x, r.top);
  };
  const onSendClick = () => {
    if (sendButton.current?.classList.contains("run")) return;
    const r = sendButton.current?.getBoundingClientRect();
    if (!r) return;
    for (let i = 0; i < 22; i++) spark(r.left + 18, r.top + 18, 1.7);
  };

  const resize = (el: HTMLTextAreaElement) => {
    el.style.height = "auto";
    el.style.height = `${Math.max(58, Math.min(190, el.scrollHeight))}px`;
  };
  const submit = () => {
    if ((!value.trim() && !attachment && images.length === 0) || busy) return;
    const text = value.trim() + (attachment ? `\n\nPlik: ${attachment.name}\n${attachment.text}` : "") || (images.length ? "Przeanalizuj załączony obraz." : "");
    try { localStorage.removeItem(`vane-code.draft.${draftKey}`); } catch { /* ignore */ }
    onSubmit(text.trim(), imageMode && !compareMode, images);
    setValue(""); setAttachment(null); setImages([]); setStatus("");
    if (textarea.current) textarea.current.style.height = "";
  };
  const readImages = async (files: File[]) => {
    const chosen = files.filter((item) => item.type.startsWith("image/"));
    if (!chosen.length) return;
    if (images.length + chosen.length > 6) { setStatus("Możesz dodać maksymalnie 6 obrazów."); return; }
    const results = await Promise.all(chosen.map(async (item): Promise<ImageAttachment | null> => {
      if (item.size > 8_000_000) { setStatus(`Obraz ${item.name} przekracza limit 8 MB.`); return null; }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error("read")); reader.readAsDataURL(item);
      }).catch(() => "");
      const match = dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,(.+)$/);
      return match ? { name: item.name || "Wklejony obraz", mimeType: match[1], data: match[2] } : null;
    }));
    const valid = results.filter((item): item is ImageAttachment => item !== null);
    const bytes = [...images, ...valid].reduce((total, item) => total + Math.floor(item.data.length * 3 / 4), 0);
    if (bytes > 16_000_000) { setStatus("Łączny rozmiar obrazów może wynosić do 16 MB."); return; }
    if (valid.length) { setImages((current) => [...current, ...valid]); setStatus(""); }
    if (valid.length !== chosen.length) setStatus((current) => current || "Obsługiwane formaty obrazów: PNG, JPEG, WebP i GIF.");
  };
  const parts = (modelLabel ?? "Auto · router").split(" · ");
  const modelName = parts[0];
  const modelSub = parts.slice(1).join(" · ");
  const isAuto = !selectedModel;
  const cmd = (name: string) => {
    setValue(name + " "); setCmdOpen(false);
    window.setTimeout(() => textarea.current?.focus(), 0);
  };

  return (
    <div className="composer" ref={rootRef}>
      {attachment && <div className="attachment-chip">{attachment.name}<button aria-label="Usuń załącznik" onClick={() => setAttachment(null)}><Icon n="x" /></button></div>}
      {!!images.length && <div className="image-attachments">{images.map((image, index) => <figure key={`${image.name}-${index}`}><img src={`data:${image.mimeType};base64,${image.data}`} alt={image.name} /><figcaption>{image.name}</figcaption><button aria-label={`Usuń ${image.name}`} onClick={() => setImages((current) => current.filter((_, itemIndex) => itemIndex !== index))}><Icon n="x" /></button></figure>)}</div>}
      {status && <p className="composer-status" role="status">{status}</p>}
      <div className="composer-box" ref={boxRef}>
        <textarea ref={textarea} value={value} aria-label="Wiadomość" rows={1}
          title="Enter — wyślij · Shift + Enter — nowa linia · / — polecenia · strzałka w górę — ostatnia wiadomość"
          placeholder={imageMode && !compareMode ? "Opisz obraz…" : mode === "code" ? "Opisz zadanie…" : "Napisz wiadomość…"}
          onChange={(e) => { setValue(e.target.value); resize(e.target); onInput(e.target); }}
          onPaste={(event) => { const files = [...event.clipboardData.items].filter((item) => item.type.startsWith("image/")).map((item) => item.getAsFile()).filter((item): item is File => !!item); if (files.length) { event.preventDefault(); void readImages(files); } }}
          onKeyDown={(e) => {
            if (e.key === "ArrowUp" && !value) { const previous = onRecall(); if (previous) { e.preventDefault(); setValue(previous); } }
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); }
          }} />
        <div className="composer-row">
          <div className="goo-wrap" ref={plusWrap}>
            <div className={`goo ${plusOpen ? "open" : ""}`} aria-hidden="true">
              {[0, 1, 2, 3].map((i) => <b key={i} style={{ "--i": i } as CSSProperties} />)}
            </div>
            <div className={`gooi ${plusOpen ? "open" : ""}`}>
              <button style={{ "--i": 1 } as CSSProperties} aria-label="Dodaj pliki" onClick={() => { file.current?.click(); setPlusOpen(false); }}>
                <svg className="i" viewBox="0 0 24 24"><path d={I.files} /></svg><span>Dodaj pliki</span>
              </button>
              <button style={{ "--i": 2 } as CSSProperties} aria-label="Polecenia" onClick={() => { setCmdOpen(true); setPlusOpen(false); }}>
                <svg className="i" viewBox="0 0 24 24"><path d={I.cmd} /></svg><span>Polecenia</span>
              </button>
              <button style={{ "--i": 3 } as CSSProperties} aria-label="Aktywność" onClick={() => { onActivity(); setPlusOpen(false); }}>
                <svg className="i" viewBox="0 0 24 24"><path d={I.act} /></svg><span>Aktywność</span>
              </button>
            </div>
            <button className={`attach ${plusOpen ? "on" : ""}`} aria-label="Dodaj lub wybierz narzędzia" aria-expanded={plusOpen}
              onClick={() => { setPlusOpen((v) => !v); setModelOpen(false); setCmdOpen(false); }}><Icon n="plus" /></button>
          </div>
          <input ref={file} type="file" hidden multiple accept="image/png,image/jpeg,image/webp,image/gif,.txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.rs,.py,.toml,.yaml,.yml,.css,.html"
            onChange={async (e) => {
              const selectedFiles = [...(e.target.files ?? [])]; e.target.value = "";
              const selectedImages = selectedFiles.filter((item) => item.type.startsWith("image/"));
              if (selectedImages.length) { await readImages(selectedImages); return; }
              const selected = selectedFiles[0];
              if (!selected) return;
              if (selected.size > 200_000) { setStatus("Plik tekstowy może mieć do 200 KB."); return; }
              try { setAttachment({ name: selected.name, text: await selected.text() }); setStatus(""); }
              catch { setStatus("Nie udało się odczytać pliku."); }
            }} />
          <div className="model-wrap">
            <button className="model-btn" ref={modelBtn} aria-expanded={modelOpen} title="Model"
              onClick={() => { setModelOpen((v) => !v); setPlusOpen(false); setCmdOpen(false); }}>
              <b>{modelName}</b><span>{modelSub}</span><Icon n="chev" />
            </button>
            <div className={`model-menu ${modelOpen ? "open" : ""}`} ref={modelMenu} role="menu" aria-label="Model i narzędzia">
              <button role="menuitemradio" aria-selected={isAuto} onClick={() => { onPickModel(null); setModelOpen(false); }}>
                <Icon n="spark" /><span>Auto<small>Router wybiera model</small></span>
              </button>
              {models.slice(0, 40).map((model) => {
                const active = selectedModel?.modelId === model.modelId && selectedModel.providerId === model.providerId;
                return <button key={`${model.providerId}:${model.modelId}`} role="menuitemradio" aria-selected={active}
                  onClick={() => { onPickModel(model); setModelOpen(false); }}>
                  <Icon n="bot" /><span className="truncate">{model.modelId}<small>{model.providerId}</small></span>
                </button>;
              })}
              {!models.length && <p className="mm-note">Brak modeli z rankingu. Wybierz dostawcę w ustawieniach.</p>}
              <hr />
              <button role="menuitem" onClick={() => { onCompare(); setModelOpen(false); }}>
                <Icon n="panel" /><span>{compareMode ? "Wyłącz porównanie" : "Porównaj modele"}</span>
              </button>
              <button role="menuitem" onClick={() => { setImageMode((v) => !v); setModelOpen(false); }}>
                <Icon n="edit" /><span>{imageMode ? "Wyłącz generowanie obrazu" : "Generowanie obrazu"}</span>
              </button>
              <button role="menuitem" onClick={() => { onMcp(); setModelOpen(false); }}>
                <Icon n="cmd" /><span>Narzędzia MCP{mcpCount ? ` · ${mcpCount}` : ""}</span>
              </button>
              <button role="menuitem" onClick={() => { onProject(); setModelOpen(false); }}>
                <Icon n="folder" /><span className="truncate">Repozytorium projektu{projectPath ? " · połączone" : ""}</span>
              </button>
              <button role="menuitem" onClick={() => { onSettings(); setModelOpen(false); }}>
                <Icon n="gear" /><span>Wszystkie modele…</span>
              </button>
              <p className="mm-note">{profileLabel} · tryb {mode === "code" ? "Kod" : "Czat"}{mode === "code" ? ` · ${projectPath || "folder niewybrany"}` : ""}</p>
            </div>
          </div>
          <span className="count" ref={countRef} />
          <span className="grow" />
          <button className="cmd-btn" title="Polecenia" aria-expanded={cmdOpen} onClick={() => { setCmdOpen((v) => !v); setPlusOpen(false); setModelOpen(false); }}>/ polecenia</button>
          {cmdOpen && <div className="cmd-pop" role="menu">
            {COMMANDS.map(([name, label]) => <button key={name} role="menuitem" onClick={() => cmd(name)}><code>{name}</code><small>{label}</small></button>)}
          </div>}
          <button ref={sendButton} className={`send ${canStop ? "run" : ""}`} title={canStop ? "Zatrzymaj" : "Wyślij"} aria-label={canStop ? "Zatrzymaj" : "Wyślij wiadomość"}
            disabled={!canStop && (busy || (!value.trim() && !attachment))} onClickCapture={onSendClick} onClick={canStop ? onStop : submit}>
            <Icon n="up" /><i className="sq" />
          </button>
        </div>
      </div>
      {(compareMode || (imageMode && !compareMode) || mcpCount > 0) && <div className="chip-row">
        {compareMode && <span className="chip on">Porównanie modeli<button aria-label="Wyłącz porównanie" onClick={onCompare}><Icon n="x" /></button></span>}
        {imageMode && !compareMode && <span className="chip on">Generowanie obrazu<button aria-label="Wyłącz obraz" onClick={() => setImageMode(false)}><Icon n="x" /></button></span>}
        {mcpCount > 0 && <span className="chip">MCP {mcpCount}</span>}
      </div>}
    </div>
  );
}
