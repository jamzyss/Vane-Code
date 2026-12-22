import { useEffect, useState } from "react";
import { deleteTeam, importTeam, listTeams, saveTeam } from "../lib/bridge";
import type { AgentTeam } from "../lib/bridge";
import { makeTeamTemplate, parseTeamTemplate } from "../lib/teamTemplate";
import type { AgentRole } from "../lib/types";

export function TeamRunner({ roles, busy, onRun, onImportedRoles }: {
  roles: AgentRole[]; busy: boolean; onRun: (task: string, team: AgentRole[]) => void;
  onImportedRoles: (roles: AgentRole[]) => void;
}) {
  const [task, setTask] = useState("");
  const [order, setOrder] = useState<string[]>([]);
  const [teams, setTeams] = useState<AgentTeam[]>([]);
  const [selected, setSelected] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [templateText, setTemplateText] = useState("");
  const [importing, setImporting] = useState(false);
  const exportTemplate = async () => {
    try {
      const ordered = order.flatMap((id) => roles.filter((role) => role.id === id));
      const template = makeTeamTemplate(name || "Zespół", ordered);
      await navigator.clipboard.writeText(JSON.stringify(template, null, 2));
      setNotice("Skopiowano szablon zespołu.");
    } catch { setNotice("Nie udało się skopiować szablonu."); }
  };
  const importTemplate = async () => {
    setImporting(true);
    try {
      const template = parseTeamTemplate(templateText);
      const { team, roles: imported } = await importTeam(template);
      onImportedRoles(imported);
      setTeams((items) => [...items, team]); setSelected(team.id); setName(team.name); setOrder(team.roleIds);
      setTemplateText(""); setNotice("Zaimportowano zespół. Modele ról są dobierane automatycznie.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Import nie powiódł się.");
    } finally { setImporting(false); }
  };
  useEffect(() => {
    void listTeams().then(setTeams).catch(() => setNotice("Nie udało się odczytać zespołów."));
  }, []);
  const selectTeam = (id: string) => {
    const team = teams.find((item) => item.id === id);
    setSelected(id); setName(team?.name ?? ""); setConfirmDelete(false); setNotice("");
    setOrder(team?.roleIds.filter((roleId) => roles.some((role) => role.id === roleId)) ?? []);
    if (team?.roleIds.some((roleId) => !roles.some((role) => role.id === roleId))) {
      setNotice("Część ról została usunięta. Zapisz zaktualizowany skład.");
    }
  };
  const save = async () => {
    const team = { id: selected || crypto.randomUUID(), name: name.trim(), roleIds: order };
    try {
      await saveTeam(team);
      setTeams((items) => [...items.filter((item) => item.id !== team.id), team]);
      setSelected(team.id); setNotice("Zapisano zespół.");
    } catch { setNotice("Nie udało się zapisać zespołu."); }
  };
  const remove = async () => {
    try {
      await deleteTeam(selected);
      setTeams((items) => items.filter((item) => item.id !== selected));
      setSelected(""); setName(""); setOrder([]); setConfirmDelete(false); setNotice("Usunięto zespół.");
    } catch { setNotice("Nie udało się usunąć zespołu."); }
  };
  const move = (index: number, direction: number) => {
    const next = [...order];
    [next[index], next[index + direction]] = [next[index + direction], next[index]];
    setOrder(next);
  };
  return <div className="memory-editor"><b>Uruchom zespół</b>
    <small>Wybierz zapisany zespół lub ułóż nową kolejność ról.</small>
    <select className="text-input" value={selected} onChange={(event) => selectTeam(event.target.value)}>
      <option value="">Nowy zespół</option>
      {teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
    </select>
    {roles.map((role) => <label className="model-option" key={role.id}>
      <input type="checkbox" checked={order.includes(role.id)} onChange={(event) => setOrder((current) =>
        event.target.checked ? [...current, role.id] : current.filter((id) => id !== role.id))} />
      <span>{role.name}<small>{order.includes(role.id) ? `Kolejność ${order.indexOf(role.id) + 1}` : role.modelId ?? "Auto"}</small></span>
    </label>)}
    {order.map((id, index) => <div className="note-card ranking-editor-row" key={id}>
      <div><b>{index + 1}. {roles.find((role) => role.id === id)?.name}</b></div>
      <button className="secondary-cta" disabled={index === 0} onClick={() => move(index, -1)}>Wyżej</button>
      <button className="secondary-cta" disabled={index === order.length - 1} onClick={() => move(index, 1)}>Niżej</button>
    </div>)}
    <input className="text-input" value={name} maxLength={100} placeholder="Nazwa zespołu" onChange={(event) => setName(event.target.value)} />
    <button className="secondary-cta" disabled={!name.trim() || !order.length} onClick={() => void save()}>Zapisz zespół</button>
    {selected && (confirmDelete ? <button className="secondary-cta" onClick={() => void remove()}>Potwierdź usunięcie zespołu</button> :
      <button className="secondary-cta" onClick={() => setConfirmDelete(true)}>Usuń zapisany zespół</button>)}
    <textarea value={task} onChange={(event) => setTask(event.target.value)} placeholder="Opisz zadanie zespołu…" />
    <button className="secondary-cta" disabled={busy || !task.trim() || !order.length} onClick={() => {
      const team = order.flatMap((id) => roles.filter((role) => role.id === id));
      onRun(task, team);
    }}>Uruchom wybrane role</button>
    <details>
      <summary>Szablon zespołu</summary>
      <small>Szablon zawiera nazwę i instrukcje ról. Przypisania modeli pozostają lokalne.</small>
      <button className="secondary-cta" disabled={!order.length} onClick={() => void exportTemplate()}>Kopiuj szablon JSON</button>
      <textarea value={templateText} onChange={(event) => setTemplateText(event.target.value)} placeholder="Wklej szablon JSON" />
      <button className="secondary-cta" disabled={!templateText.trim() || importing || busy} onClick={() => void importTemplate()}>Importuj jako nowy zespół</button>
    </details>
    {notice && <small role="status">{notice}</small>}
  </div>;
}
