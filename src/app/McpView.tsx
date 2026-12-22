import { useEffect, useState } from "react";
import { Command, Plus, X } from "lucide-react";
import { callMcpTool, deleteMcpServer, getMcpTools, listMcpServers, saveMcpServer } from "../lib/bridge";
import type { McpServer, McpTool } from "../lib/types";

export function McpView() {
  const [servers, setServers] = useState<McpServer[]>([]);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [tools, setTools] = useState<McpTool[]>([]);
  const [tool, setTool] = useState<McpTool | null>(null);
  const [args, setArgs] = useState("{}");
  const [result, setResult] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { void listMcpServers().then(setServers).catch(() => setNotice("Nie udało się wczytać serwerów.")); }, []);
  const add = async () => {
    try {
      await saveMcpServer({ id: crypto.randomUUID(), name: name.trim(), url: url.trim() });
      setServers(await listMcpServers()); setName(""); setUrl(""); setNotice("Zapisano serwer.");
    } catch (error) { setNotice(typeof error === "string" ? error : "Nie udało się zapisać serwera."); }
  };
  const remove = async (id: string) => {
    try {
      await deleteMcpServer(id); setServers(await listMcpServers());
      if (selected === id) { setSelected(null); setTools([]); setTool(null); }
    } catch { setNotice("Nie udało się usunąć serwera."); }
  };
  const connect = async (id: string) => {
    setBusy(true); setSelected(id); setTools([]); setTool(null); setResult(""); setNotice("");
    try { setTools(await getMcpTools(id)); }
    catch (error) { setNotice(typeof error === "string" ? error : error instanceof Error ? error.message : "Nie udało się pobrać narzędzi."); }
    finally { setBusy(false); }
  };
  const call = async () => {
    if (!selected || !tool) return;
    try {
      const parsed: unknown = JSON.parse(args);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { setNotice("Argumenty muszą być obiektem JSON."); return; }
      setBusy(true); setNotice("");
      setResult(JSON.stringify(await callMcpTool(selected, tool.name, parsed as Record<string, unknown>), null, 2));
    } catch (error) { setNotice(typeof error === "string" ? error : error instanceof Error ? error.message : "Wywołanie nie powiodło się."); }
    finally { setBusy(false); }
  };
  return <div className="secondary-view memory-view"><div className="secondary-heading"><span className="secondary-icon"><Command size={18} /></span><div><span className="eyebrow">NARZĘDZIA</span><h2>Integracje MCP</h2><p>Dodaj adres serwera i przeglądaj udostępnione przez niego narzędzia.</p></div></div>
    <div className="memory-editor"><b>Dodaj serwer</b><input className="text-input" placeholder="Nazwa serwera" value={name} onChange={(event) => setName(event.target.value)} /><input className="text-input" placeholder="http://localhost:8000/mcp" value={url} onChange={(event) => setUrl(event.target.value)} /><button className="secondary-cta" disabled={!name.trim() || !url.trim()} onClick={() => void add()}><Plus size={14} />Dodaj</button></div>
    <div className="notes-list">{servers.map((server) => <div className="note-card ranking-editor-row" key={server.id}><div><b>{server.name}</b><small>{server.url}</small></div><button className="secondary-cta" disabled={busy} onClick={() => void connect(server.id)}>Narzędzia</button><button className="icon-button" title="Usuń wpis serwera" onClick={() => void remove(server.id)}><X size={14} /></button></div>)}</div>
    {selected && <div className="memory-editor"><b>Narzędzia serwera</b>{tools.length === 0 && !busy && <small>Brak narzędzi do wyświetlenia.</small>}{tools.map((item) => <button className="model-option" key={item.name} onClick={() => { setTool(item); setArgs("{}"); setResult(""); }}><Command size={14} /><span>{item.name}<small>{item.description}</small></span></button>)}</div>}
    {tool && <div className="memory-editor"><b>{tool.name}</b><small>{tool.description}</small><pre className="mcp-json">{JSON.stringify(tool.inputSchema ?? {}, null, 2)}</pre><textarea value={args} onChange={(event) => setArgs(event.target.value)} aria-label="Argumenty JSON" /><button className="secondary-cta" disabled={busy} onClick={() => void call()}>Wywołaj narzędzie</button>{result && <pre className="mcp-json whitespace-pre-wrap break-words">{result}</pre>}</div>}
    {notice && <p className="empty-notes">{notice}</p>}</div>;
}
