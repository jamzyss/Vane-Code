import { useEffect, useState } from "react";
import { Layers3, Plus, X } from "lucide-react";
import { addNote, assignChatSpace, createSpace, deleteNote, getChatSpace, listNotes, listSpaces } from "../lib/bridge";
import type { ProjectSpace } from "../lib/bridge";
import type { ProjectNote } from "../lib/types";

export function MemoryView({ chatId, chatTitle, busy }: { chatId: string; chatTitle: string; busy: boolean }) {
  const [spaces, setSpaces] = useState<ProjectSpace[]>([]);
  const [selected, setSelected] = useState("");
  const [assigned, setAssigned] = useState("");
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    void Promise.all([listSpaces(), getChatSpace(chatId)]).then(([items, space]) => {
      if (!live) return;
      setSpaces(items); setAssigned(space ?? ""); setSelected(space ?? "");
    }).catch(() => { if (live) setNotice("Nie udało się odczytać projektów."); });
    return () => { live = false; };
  }, [chatId]);
  useEffect(() => {
    let live = true;
    setNotes([]); setDraft("");
    void listNotes(selected || undefined).then((items) => { if (live) setNotes(items); })
      .catch(() => { if (live) setNotice("Nie udało się odczytać notatek."); });
    return () => { live = false; };
  }, [selected]);
  const run = async (action: () => Promise<void>) => {
    try { setNotice(""); await action(); } catch { setNotice("Nie udało się zapisać zmiany."); }
  };
  const create = async () => {
    const space = await createSpace(name.trim());
    setSpaces((items) => [...items, space]); setSelected(space.id); setName("");
  };
  const add = async () => {
    const note = await addNote(draft.trim(), selected || undefined);
    setNotes((items) => [note, ...items]); setDraft("");
  };
  const remove = async (id: string) => {
    await deleteNote(id); setNotes((items) => items.filter((item) => item.id !== id));
  };
  return <div className="secondary-view memory-view">
    <div className="secondary-heading"><span className="secondary-icon"><Layers3 size={18} /></span>
      <div><span className="eyebrow">WSPÓLNY KONTEKST</span><h2>Pamięć projektu</h2>
      <p>Rozmowy korzystają z notatek przypisanego projektu.</p></div></div>
    <div className="memory-editor">
      <label className="field-label">Projekt</label>
      <select className="text-input" value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="">Domyślny</option>
        {spaces.map((space) => <option key={space.id} value={space.id}>{space.name}</option>)}
      </select>
      <small>Bieżąca rozmowa „{chatTitle}” należy do {spaces.find((space) => space.id === assigned)?.name ?? "projektu domyślnego"}.</small>
      <button className="secondary-cta" disabled={busy || selected === assigned} onClick={() => void run(async () => {
        await assignChatSpace(chatId, selected || null); setAssigned(selected); setNotice("Przypisano rozmowę.");
      })}>Przypisz bieżącą rozmowę</button>
      <input className="text-input" value={name} maxLength={100} placeholder="Nazwa nowego projektu" onChange={(event) => setName(event.target.value)} />
      <button className="secondary-cta" disabled={!name.trim()} onClick={() => void run(create)}><Plus size={14} />Utwórz projekt</button>
    </div>
    <div className="memory-editor">
      <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Dodaj cel projektu, ustalenie lub preferencję…" />
      <button className="secondary-cta" disabled={!draft.trim()} onClick={() => void run(add)}><Plus size={14} />Zapisz notatkę</button>
    </div>
    {notice && <small role="status">{notice}</small>}
    <div className="notes-list">{notes.map((note) => <article className="note-card" key={note.id}><p>{note.content}</p>
      <button className="icon-button" title="Usuń notatkę" onClick={() => void run(() => remove(note.id))}><X size={14} /></button></article>)}
      {!notes.length && <p className="empty-notes">Brak zapisanych notatek.</p>}</div>
  </div>;
}
