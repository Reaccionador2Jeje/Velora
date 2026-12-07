import { useEffect, useState } from "react";
import { Github, GitBranch, ExternalLink, RefreshCw, Unplug } from "lucide-react";

const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8787" : "");
type Provider = "github" | "gitlab";
type Integration = { provider: Provider; username: string; connectedAt: string };
type Repository = { id: string; name: string; url: string; private: boolean; defaultBranch: string | null; canWrite: boolean; provider: Provider };

const providers: { id: Provider; name: string; description: string }[] = [
  { id: "github", name: "GitHub", description: "Connect personal, organization and collaborator repositories." },
  { id: "gitlab", name: "GitLab", description: "Connect projects and groups you have permission to access." },
];

export default function RepositorySettings({ signedIn }: { signedIn: boolean }) {
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [repositories, setRepositories] = useState<Repository[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadConnections() {
    if (!signedIn) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/integrations`, { credentials: "include" });
      if (!response.ok) throw new Error(response.status === 401 ? "Sign in to manage repository connections." : "Could not load connected providers.");
      const payload = await response.json() as { integrations: Integration[] };
      setIntegrations(payload.integrations);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load integrations.");
    } finally {
      setLoading(false);
    }
  }

  async function loadRepositories(provider: Provider) {
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/integrations/${provider}/repositories`, { credentials: "include" });
      const payload = await response.json() as { repositories?: Repository[]; error?: string };
      if (!response.ok || !payload.repositories) throw new Error(payload.error ?? "Could not load repositories.");
      setRepositories((current) => [...current.filter((repo) => repo.provider !== provider), ...payload.repositories!]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load repositories.");
    }
  }

  async function disconnect(provider: Provider) {
    setError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/integrations/${provider}`, { method: "DELETE", credentials: "include" });
      if (!response.ok) throw new Error("Could not disconnect provider.");
      setRepositories((current) => current.filter((repo) => repo.provider !== provider));
      await loadConnections();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not disconnect provider.");
    }
  }

  useEffect(() => { void loadConnections(); }, [signedIn]);

  return (
    <section className="repository-settings">
      <div className="welcome-row">
        <div>
          <div className="eyebrow">DEVELOPER CONNECTIONS</div>
          <h1>Repository access<span>.</span></h1>
          <p>Connect your own Git providers and choose repositories to use with Velora Create and OpenCode.</p>
        </div>
        <button className="secondary-button" onClick={() => void loadConnections()} disabled={!signedIn || loading}><RefreshCw size={15} /> Refresh</button>
      </div>
      {!signedIn ? <div className="empty-state"><h3>Sign in to connect repositories</h3><p>Your repository permissions belong to your Velora account.</p></div> : (
        <div className="repository-provider-grid">
          {providers.map((provider) => {
            const connection = integrations.find((item) => item.provider === provider.id);
            return <article className="stat-card repository-provider-card" key={provider.id}>
              <div className="stat-top"><span>{provider.name.toUpperCase()}</span>{provider.id === "github" ? <Github size={20} /> : <GitBranch size={20} />}</div>
              <h2>{provider.name}</h2>
              <p>{provider.description}</p>
              {connection ? <>
                <p className="repository-connected">Connected as <strong>{connection.username}</strong></p>
                <div className="repository-actions">
                  <button className="primary-button" onClick={() => void loadRepositories(provider.id)}>View repositories</button>
                  <button className="secondary-button" onClick={() => void disconnect(provider.id)}><Unplug size={14} /> Disconnect</button>
                </div>
              </> : <a className="primary-button repository-connect" href={`${API_BASE}/api/v1/integrations/${provider.id}/connect`}>Connect {provider.name} <ExternalLink size={14} /></a>}
            </article>;
          })}
        </div>
      )}
      {error && <p className="auth-error" role="alert">{error}</p>}
      {repositories.length > 0 && <section className="projects-section">
        <div className="section-heading"><div><div className="eyebrow">AUTHORIZED PROJECTS</div><h2>Available repositories <span>{repositories.length}</span></h2></div></div>
        <div className="project-grid">
          {repositories.map((repo) => <article className="project-card repository-item" key={repo.provider + ":" + repo.id}>
            <div className="project-card-body">
              <div className="project-meta"><span className="status-dot status-completed" />{repo.provider} <span className="meta-time">{repo.private ? "Private" : "Public"}</span></div>
              <h3>{repo.name}</h3>
              <p>Default branch: {repo.defaultBranch ?? "Not set"} · {repo.canWrite ? "Write access" : "Read access"}</p>
              <div className="project-card-footer"><span><GitBranch size={13} /> {repo.defaultBranch ?? "Repository"}</span><a href={repo.url} target="_blank" rel="noreferrer" aria-label={`Open ${repo.name}`}><ExternalLink size={16} /></a></div>
            </div>
          </article>)}
        </div>
      </section>}
    </section>
  );
}
