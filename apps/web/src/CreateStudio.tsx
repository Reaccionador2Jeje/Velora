import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Bot, Code2, LoaderCircle, Plus, Send, Sparkles, TerminalSquare } from "lucide-react";
import type { Project } from "./model";

const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8787" : "");
type Props = { projects: Project[]; isSignedIn: boolean; initialPrompt?: string };
type StudioPart = { type: string; text?: string };
type StudioMessage = {
  id?: string;
  type?: string;
  role?: string;
  text?: string;
  content?: StudioPart[];
  info?: { id?: string; role?: string };
  parts?: StudioPart[];
};

function messageRole(message: StudioMessage): string {
  return message.info?.role ?? message.role ?? message.type ?? "assistant";
}

function messageId(message: StudioMessage, index: number): string {
  return message.info?.id ?? message.id ?? `message-${index}`;
}

function messageText(message: StudioMessage): string {
  const directText = typeof message.text === "string" ? message.text : "";
  const parts = Array.isArray(message.parts) ? message.parts : Array.isArray(message.content) ? message.content : [];
  const contentText = parts.filter(part => part.type === "text" && typeof part.text === "string").map(part => part.text).join("\n");
  return contentText || directText;
}

export default function CreateStudio({ projects, isSignedIn, initialPrompt = "" }: Props) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [sessionId, setSessionId] = useState("");
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const selectedProject = useMemo(() => projects.find((project) => project.id === projectId), [projects, projectId]);

  useEffect(() => {
    let active = true;
    fetch(API_BASE + "/api/v1/ai/status").then((response) => response.json())
      .then((result: { available?: boolean }) => { if (active) setAvailable(Boolean(result.available)); })
      .catch(() => { if (active) setAvailable(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!projects.length) {
      if (projectId) setProjectId("");
      return;
    }
    if (!projects.some(project => project.id === projectId)) setProjectId(projects[0].id);
  }, [projects, projectId]);

  useEffect(() => { setSessionId(""); setMessages([]); }, [projectId]);

  useEffect(() => { if (initialPrompt) setDraft(initialPrompt); }, [initialPrompt]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    const refresh = async () => {
      try {
        const response = await fetch(API_BASE + "/api/v1/ai/sessions/" + sessionId + "/messages", { credentials: "include" });
        if (!response.ok) return;
        const result = await response.json() as { messages: StudioMessage[] };
        if (active) setMessages(result.messages ?? []);
      } catch { /* Preserve the current transcript during temporary network errors. */ }
    };
    void refresh();
    const timer = window.setInterval(() => { void refresh(); }, 2200);
    return () => { active = false; window.clearInterval(timer); };
  }, [sessionId]);

  async function ensureSession(): Promise<string> {
    if (sessionId) return sessionId;
    if (!projectId) throw new Error("Primero crea o selecciona un proyecto.");
    const response = await fetch(API_BASE + "/api/v1/projects/" + projectId + "/ai/sessions", {
      method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: selectedProject?.name ?? "Nuevo proyecto" }),
    });
    const result = await response.json() as { session?: { id: string }; message?: string };
    if (!response.ok || !result.session) throw new Error(result.message ?? "No se pudo iniciar el espacio de IA.");
    setSessionId(result.session.id);
    return result.session.id;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = draft.trim();
    if (!message || busy) return;
    setBusy(true); setError("");
    try {
      const id = await ensureSession();
      const response = await fetch(API_BASE + "/api/v1/ai/sessions/" + id + "/messages", {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? "OpenCode no pudo recibir el mensaje.");
      setDraft("");
      const history = await fetch(API_BASE + "/api/v1/ai/sessions/" + id + "/messages", { credentials: "include" });
      if (history.ok) {
        const payload = await history.json() as { messages: StudioMessage[] };
        setMessages(payload.messages ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo enviar el mensaje.");
    } finally { setBusy(false); }
  }

  if (!isSignedIn) return (
    <section className="studio-gate"><div className="studio-icon"><Sparkles size={22} /></div><div className="eyebrow">VELORA CREATE</div><h2>Convierte una idea en un proyecto.</h2><p>Inicia sesión para guardar tu espacio de trabajo y sus conversaciones.</p></section>
  );

  return (
    <section className="studio-page">
      <div className="studio-heading">
        <div><div className="eyebrow"><Sparkles size={13} /> VELORA CREATE · POWERED BY OPENCODE</div><h1>¿Qué quieres crear?</h1><p>Descríbelo con tus palabras. No necesitas saber programar.</p></div>
        <div className={"studio-runtime " + (available ? "ready" : "")}><span />{available === null ? "Comprobando IA…" : available ? "OpenCode conectado" : "IA aún no configurada"}</div>
      </div>
      <div className="studio-layout">
        <div className="studio-workspace">
          <div className="studio-workspace-top"><div><Code2 size={17} /><strong>Tu espacio de creación</strong></div><span>PROYECTO</span></div>
          <select value={projectId} onChange={(event) => setProjectId(event.target.value)} disabled={!projects.length}>
            {projects.length ? projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>) : <option value="">No hay proyectos</option>}
          </select>
          <div className="studio-conversation">
            {messages.length ? messages.map((message, index) => {
              const text = messageText(message);
              if (!text) return null;
              return <article className={"studio-message " + (message.type === "user" ? "from-user" : "from-agent")} key={message.id}>
                <div className="studio-message-icon">{message.type === "user" ? "TÚ" : <Bot size={16} />}</div><p>{text}</p>
              </article>;
            }) : <div className="studio-empty"><div className="studio-empty-art"><TerminalSquare size={30} /></div><h3>Empieza con una idea</h3><p>Por ejemplo: “Crea una página para mi club, con calendario de actividades y formulario de contacto”.</p></div>}
          </div>
          <form className="studio-composer" onSubmit={submit}>
            <textarea value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Quiero crear una aplicación que…" rows={3} maxLength={8000} disabled={!available || !projects.length || busy} />
            {error && <p className="studio-error" role="alert">{error}</p>}
            <div><small>OpenCode puede crear y modificar archivos en el proyecto.</small><button type="submit" disabled={!available || !projects.length || busy || !draft.trim()}>{busy ? <LoaderCircle size={16} className="spin" /> : <Send size={15} />} Enviar</button></div>
          </form>
        </div>
        <aside className="studio-side">
          <div className="studio-side-icon"><Sparkles size={18} /></div><h3>De la idea al resultado</h3>
          <ol><li><b>1</b><span>Cuéntale qué quieres construir.</span></li><li><b>2</b><span>OpenCode prepara y modifica el proyecto.</span></li><li><b>3</b><span>Revisa el resultado antes de publicarlo.</span></li></ol>
          {!projects.length && <p className="studio-side-note">Crea primero un proyecto desde “My projects”.</p>}
          {!available && <p className="studio-side-note">La interfaz ya está lista, pero el servidor OpenCode todavía no está conectado.</p>}
          <button className="studio-new-session" onClick={() => { setSessionId(""); setMessages([]); }} disabled={!sessionId}><Plus size={14} /> Nueva conversación</button>
        </aside>
      </div>
    </section>
  );
}
