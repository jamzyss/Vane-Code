import { useEffect, useState } from "react";
import { Layers3, Plus, X } from "lucide-react";
import { addNote, assignChatSpace, createSpace, deleteNote, deleteSpace, getChatSpace, listNotes, listSpaces, renameSpace } from "../lib/bridge";
import type { ProjectSpace } from "../lib/bridge";
import type { ProjectNote } from "../lib/types";

export function MemoryView({ chatId, chatTitle, busy, draftSpace, onDraftSpaceChange, onSpacesChanged }: {
  chatId: string; chatTitle: string; busy: boolean; draftSpace?: string | null;
  onDraftSpaceChange?: (spaceId: string | null) => void; onSpacesChanged?: () => void;
}) {
  const [spaces, setSpaces] = useState<ProjectSpace[]>([]);
  const [selected, setSelected] = useState("");
  const [assigned, setAssigned] = useState("");
  const [notes, setNotes] = useState<ProjectNote[]>([]);
  const [draft, setDraft] = useState("");
  const [name, setName] = useState("");
  const [editName, setEditName] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    let live = true;
    void Promise.all([listSpaces(), draftSpace !== undefined ? Promise.resolve(draftSpace) : getChatSpace(chatId)]).then(([items, space]) => {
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
  useEffect(() => {
    setEditName(spaces.find((space) => space.id === selected)?.name ?? "");
  }, [selected, spaces]);
  const run = async (action: () => Promise<void>) => {
    try { setNotice(""); await action(); }
    catch (error) {
      setNotice(error instanceof Error ? error.message : typeof error === "string" ? error : "Nie udało się zapisać zmiany.");
    }
  };
  const create = async () => {
    const space = await createSpace(name.trim());
    setSpaces((items) => [...items, space]); setSelected(space.id); setName("");
    setNotice("Utworzono projekt."); onSpacesChanged?.();
  };
  const rename = async () => {
    const updated = await renameSpace(selected, editName.trim());
    setSpaces((items) => items.map((item) => item.id === updated.id ? updated : item));
    setNotice("Zmieniono nazwę projektu."); onSpacesChanged?.();
  };
  const removeSpace = async () => {
    await deleteSpace(selected);
    setSpaces((items) => items.filter((item) => item.id !== selected));
    if (assigned === selected) setAssigned("");
    setSelected("");
    setNotice("Usunięto projekt. Rozmowy zostały w projekcie domyślnym."); onSpacesChanged?.();
  };
  const add = async () => {
    const note = await addNote(draft.trim(), selected || undefined);
    setNotes((items) => [note, ...items]); setDraft("");
  };
  const remove = async (id: string) => {
    await deleteNote(id); setNotes((items) => items.filter((item) => item.id !== id));
  };
  const currentSpace = spaces.find((space) => space.id === selected);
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
        if (draftSpace !== undefined) onDraftSpaceChange?.(selected || null);
        else await assignChatSpace(chatId, selected || null);
        setAssigned(selected); setNotice("Przypisano rozmowę.");
      })}>Przypisz bieżącą rozmowę</button>
      {currentSpace && <>
        <label className="field-label">Nazwa wybranego projektu</label>
        <input className="text-input" value={editName} maxLength={100} placeholder="Nazwa projektu" onChange={(event) => setEditName(event.target.value)} />
        <div className="row-actions">
          <button className="secondary-cta" disabled={!editName.trim() || editName.trim() === currentSpace.name} onClick={() => void run(rename)}>Zmień nazwę</button>
          <button className="secondary-cta remove-key" disabled={busy} onClick={() => void run(removeSpace)}>Usuń projekt</button>
        </div>
      </>}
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
