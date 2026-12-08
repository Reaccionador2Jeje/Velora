import { useEffect, useMemo, useState, type FormEvent } from "react";
import { GithubAuthProvider, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { firebaseAuth, firebaseConfigured } from "./firebase";
import {
  ArrowDownRight, ArrowUpRight, Bell, Check, ChevronDown, CircleHelp,
  Command, Compass, FolderKanban, Grid2X2, LayoutDashboard, LifeBuoy,
  Menu, Plus, Search, Settings2, Sparkles, Users, X, Zap, Github,
} from "lucide-react";
import { createProject, filterProjects, starterProjects, type Project } from "./model";
import CreateStudio from "./CreateStudio";
import RepositorySettings from "./RepositorySettings";
import Community from "./Community";
import { DiscoverPage, ProjectsPage } from "./WorkspacePages";

const STORAGE_KEY = "velora.projects.v1";
const API_BASE = import.meta.env.VITE_API_URL ?? (import.meta.env.DEV ? "http://localhost:8787" : "");
type AuthUser = { id: string; email: string; displayName: string; createdAt: string };

function loadProjects(): Project[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? JSON.parse(stored) as Project[] : starterProjects;
  } catch {
    return starterProjects;
  }
}

async function requestCloudProjects(): Promise<Project[]> {
  const response = await fetch(`${API_BASE}/api/v1/projects`, { credentials: "include" });
  if (!response.ok) throw new Error("Could not load cloud projects.");
  const payload = await response.json() as { projects: Project[] };
  return payload.projects;
}

function App() {
  const [projects, setProjects] = useState<Project[]>(loadProjects);
  const [query, setQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [activeNav, setActiveNav] = useState("Overview");
  const [createPrompt, setCreatePrompt] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [notice, setNotice] = useState("");
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authDisplayName, setAuthDisplayName] = useState("");
  const [authError, setAuthError] = useState("");
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    let active = true;
    async function restoreSession() {
      try {
        const response = await fetch(`${API_BASE}/api/v1/auth/me`, { credentials: "include" });
        if (!response.ok) return;
        const result = await response.json() as { user: AuthUser };
        if (!active) return;
        setAuthUser(result.user);
        const cloudProjects = await requestCloudProjects();
        if (active) setProjects(cloudProjects);
      } catch {
        // The dashboard remains usable locally if the account service is unavailable.
      }
    }
    void restoreSession();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthStatus = params.get("auth");
    if (!oauthStatus) return;
    const messages: Record<string, string> = {
      success: "Signed in with your provider.",
      oauth_account_exists: "An account with this email already exists. Sign in with your Velora password first; account linking will be available in account settings.",
      oauth_cancelled: "Sign-in was cancelled.",
      oauth_state_invalid: "The sign-in session expired or could not be verified. Please try again.",
      oauth_not_configured: "This sign-in provider is not configured yet.",
      oauth_failed: "Could not complete provider sign-in. Please try again.",
      oauth_code_missing: "The provider did not return an authorization code.",
    };
    if (oauthStatus !== "success") {
      setAuthMode("login");
      setAuthModalOpen(true);
      setAuthError(messages[oauthStatus] ?? messages.oauth_failed);
    } else {
      setNotice(messages.success);
      void requestCloudProjects().then(setProjects).catch(() => undefined);
    }
    window.history.replaceState({}, "", window.location.pathname);
  }, []);


  async function signInWithFirebase(providerName: "github" | "google") {
    setAuthBusy(true);
    setAuthError("");
    try {
      if (!firebaseConfigured) throw new Error("Firebase web configuration is missing. Set the VITE_FIREBASE_* values.");
      const provider = providerName === "github" ? new GithubAuthProvider() : new GoogleAuthProvider();
      if (providerName === "github") provider.addScope("user:email");
      const result = await signInWithPopup(firebaseAuth, provider);
      const idToken = await result.user.getIdToken(true);
      const response = await fetch(`${API_BASE}/api/v1/auth/firebase`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      });
      const payload = await response.json() as { user?: AuthUser; error?: string; message?: string };
      if (!response.ok || !payload.user) {
        if (payload.error === "account_link_required") {
          throw new Error("This email already belongs to a Velora account. Sign in with that account first; linking will be added in account settings.");
        }
        throw new Error(payload.message ?? "Firebase could not create a Velora session.");
      }
      setAuthUser(payload.user);
      setProjects(await requestCloudProjects());
      setAuthModalOpen(false);
      setNotice(`Signed in with ${providerName === "github" ? "GitHub" : "Google"} through Firebase.`);
      window.setTimeout(() => setNotice(""), 3200);
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      const message = error instanceof Error ? error.message : "Firebase sign-in failed.";
      setAuthError(code === "auth/unauthorized-domain"
        ? "This website domain is not authorized in Firebase Authentication."
        : message);
    } finally {
      setAuthBusy(false);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthBusy(true);
    setAuthError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/auth/${authMode === "register" ? "register" : "login"}`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(authMode === "register"
          ? { email: authEmail, password: authPassword, displayName: authDisplayName }
          : { email: authEmail, password: authPassword }),
      });
      const payload = await response.json() as { user?: AuthUser; message?: string };
      if (!response.ok || !payload.user) throw new Error(payload.message ?? "Could not authenticate. Check the API connection.");
      setAuthUser(payload.user);
      try {
        setProjects(await requestCloudProjects());
      } catch {
        setAuthError("Signed in, but cloud projects could not be loaded.");
      }
      setAuthModalOpen(false);
      setAuthPassword("");
      setNotice(authMode === "register" ? "Your Velora account is ready." : "Welcome back.");
      window.setTimeout(() => setNotice(""), 3200);
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    try {
      await fetch(`${API_BASE}/api/v1/auth/logout`, { method: "POST", credentials: "include" });
      await signOut(firebaseAuth).catch(() => undefined);
      setAuthUser(null);
      setProjects(loadProjects());
      setNotice("You have signed out.");
    } catch {
      setNotice("Could not reach the account service.");
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const integrationStatus = params.get("integration");
    if (!integrationStatus) return;
    const messages: Record<string, string> = {
      connected: "Repository provider connected.",
      not_configured: "Repository provider credentials are not configured yet.",
      sign_in_required: "Sign in to Velora before connecting a repository provider.",
      authorization_failed: "Repository provider authorization was cancelled or could not be verified.",
      connection_failed: "Could not connect this repository provider. Check its OAuth configuration.",
    };
    setNotice(messages[integrationStatus] ?? "Repository connection updated.");
    setActiveNav("Settings");
    window.history.replaceState({}, "", window.location.pathname);
  }, []);

  useEffect(() => {
    if (!authUser) localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  }, [projects, authUser]);

  const visibleProjects = useMemo(() => filterProjects(projects, query), [projects, query]);

  async function submitProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) return;

    if (authUser) {
      try {
        const response = await fetch(`${API_BASE}/api/v1/projects`, {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, description }),
        });
        const payload = await response.json() as { project?: Project; message?: string };
        if (!response.ok || !payload.project) throw new Error(payload.message ?? "Could not save this project.");
        setProjects((current) => [payload.project!, ...current]);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not save this project.");
        return;
      }
    } else {
      setProjects((current) => [createProject(name, description), ...current]);
    }

    setName("");
    setDescription("");
    setModalOpen(false);
    setNotice(authUser ? "Project saved to your Velora account." : "Project saved on this device. Sign in to sync it.");
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function createProjectDirect(projectName: string, projectDescription: string) {
    if (!projectName.trim()) return;
    if (authUser) {
      try {
        const response = await fetch(`${API_BASE}/api/v1/projects`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: projectName, description: projectDescription }),
        });
        const payload = await response.json() as { project?: Project; message?: string };
        if (!response.ok || !payload.project) throw new Error(payload.message ?? "Could not create this project.");
        setProjects(current => [payload.project!, ...current]);
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not create this project.");
        return;
      }
    } else {
      setProjects(current => [createProject(projectName, projectDescription), ...current]);
    }
    setNotice(authUser ? "Project created in your Velora account." : "Project created on this device. Sign in to sync it.");
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function deleteProject(project: Project) {
    if (!window.confirm(`Delete "${project.name}"? This cannot be undone.`)) return;
    if (authUser) {
      try {
        const response = await fetch(`${API_BASE}/api/v1/projects/${project.id}`, { method: "DELETE", credentials: "include" });
        if (!response.ok) throw new Error("Could not delete this project.");
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not delete this project.");
        return;
      }
    }
    setProjects(current => current.filter(item => item.id !== project.id));
    setNotice("Project deleted.");
    window.setTimeout(() => setNotice(""), 3200);
  }

  async function updateProjectStatus(project: Project) {
    const status = project.status === "Completed" ? "Planning" : "Completed";
    if (authUser) {
      try {
        const response = await fetch(`${API_BASE}/api/v1/projects/${project.id}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const payload = await response.json() as { project?: Project };
        if (!response.ok || !payload.project) throw new Error("Could not update this project.");
        setProjects((current) => current.map((item) => item.id === project.id ? payload.project! : item));
      } catch (error) {
        setNotice(error instanceof Error ? error.message : "Could not update this project.");
      }
      return;
    }
    setProjects((current) => current.map((item) => item.id === project.id ? { ...item, status } : item));
  }

  const navItems = [
    { label: "Overview", icon: LayoutDashboard },
    { label: "My projects", icon: FolderKanban },
    { label: "Create", icon: Sparkles },
    { label: "Discover", icon: Compass },
    { label: "Community", icon: Users },
  ];

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? "sidebar-open" : ""}`}>
        <a className="brand" href="#" onClick={() => setActiveNav("Overview")}>
          <span className="brand-mark"><span /></span>
          <span>velora<span className="brand-period">.</span></span>
        </a>
        <button className="workspace-switcher">
          <span className="workspace-avatar">V</span>
          <span className="workspace-copy"><strong>Personal space</strong><small>Free workspace</small></span>
          <ChevronDown size={15} />
        </button>
        <div className="nav-label">WORKSPACE</div>
        <nav className="main-nav" aria-label="Main navigation">
          {navItems.map(({ label, icon: Icon }) => (
            <button key={label} className={`nav-item ${activeNav === label ? "active" : ""}`} onClick={() => { setActiveNav(label); setMobileNavOpen(false); }}>
              <Icon size={17} strokeWidth={1.8} /> <span>{label}</span>
              {label === "My projects" && <span className="nav-count">{projects.length}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="upgrade-card">
            <div className="upgrade-icon"><Sparkles size={16} /></div>
            <strong>Make room for big ideas.</strong>
            <p>Your next great thing starts with a small step.</p>
            <button onClick={() => setModalOpen(true)}>Create a project <ArrowUpRight size={14} /></button>
          </div>
          <button className={`nav-item muted ${activeNav === "Settings" ? "active" : ""}`} onClick={() => setActiveNav("Settings")}><Settings2 size={17} /> <span>Settings</span></button>
          <button className="nav-item muted" onClick={() => setNotice("Help center is coming in a future release.")}><LifeBuoy size={17} /> <span>Help & support</span></button>
          <div className="profile-row">
            <div className="profile-avatar">{authUser ? authUser.displayName.slice(0, 1).toUpperCase() : "?"}</div>
            <div className="profile-copy"><strong>{authUser?.displayName ?? "Guest account"}</strong><small>{authUser?.email ?? "Sign in or create account"}</small></div>
            {authUser
              ? <button className="icon-button small" aria-label="Sign out" onClick={logout}><X size={15} /></button>
              : <button className="icon-button small" aria-label="Sign in or create account" onClick={() => { setAuthMode("login"); setAuthModalOpen(true); }}><ArrowUpRight size={16} /></button>}
          </div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={19} /></button>
          <div className="breadcrumbs"><span>Workspace</span><span className="crumb-slash">/</span><strong>{activeNav}</strong></div>
          <div className="topbar-actions">
            {!authUser && <>
              <button className="secondary-button top-auth-button" onClick={() => { setAuthMode("login"); setAuthError(""); setAuthModalOpen(true); }}>Sign in</button>
              <button className="primary-button top-auth-button" onClick={() => { setAuthMode("register"); setAuthError(""); setAuthModalOpen(true); }}>Create account</button>
            </>}
            <label className="global-search"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects..." /><kbd><Command size={10} /> K</kbd></label>
            <button className="icon-button notification-button" aria-label="Notifications" onClick={() => setNotice("You're all caught up.")}><Bell size={18} /><i /></button>
            <button className="top-avatar account-top-button" aria-label="Account" onClick={() => { setAuthMode("login"); setAuthModalOpen(true); }}>{authUser ? authUser.displayName.slice(0, 1).toUpperCase() : "?"}</button>
          </div>
        </header>

        <div className="content">
          {activeNav === "Create" ? <CreateStudio projects={projects} isSignedIn={Boolean(authUser)} initialPrompt={createPrompt} /> : activeNav === "Settings" ? <RepositorySettings signedIn={Boolean(authUser)} /> : activeNav === "My projects" ? <ProjectsPage projects={projects} onCreate={() => setModalOpen(true)} onStatus={(project) => { void updateProjectStatus(project); }} onDelete={(project) => { void deleteProject(project); }} /> : activeNav === "Discover" ? <DiscoverPage onUseTemplate={(projectName, projectDescription, prompt) => { void createProjectDirect(projectName, projectDescription); setCreatePrompt(prompt); setActiveNav("Create"); setNotice("Template added to Create. Review the brief and send it to OpenCode."); }} /> : activeNav === "Community" ? <Community isSignedIn={Boolean(authUser)} /> : <>
          <section className="welcome-row">
            <div>
              <div className="eyebrow"><span className="live-dot" /> YOUR CREATIVE SPACE</div>
              <h1>Make something <span>meaningful.</span></h1>
              <p>A little progress every day adds up to something great.</p>
            </div>
            <button className="primary-button" onClick={() => setModalOpen(true)}><Plus size={17} /> New project</button>
          </section>

          <section className="hero-panel">
            <div className="hero-orb orb-one" /><div className="hero-orb orb-two" /><div className="hero-grid" />
            <div className="hero-content">
              <div className="hero-kicker"><Zap size={13} /> A SPACE FOR WHAT'S NEXT</div>
              <h2>Ideas grow better<br />when they have <em>room.</em></h2>
              <p>Bring your projects, people and plans together. Start with one idea and see where it takes you.</p>
              <button className="hero-button" onClick={() => setModalOpen(true)}>Create your first project <ArrowUpRight size={15} /></button>
            </div>
            <div className="hero-art" aria-hidden="true">
              <div className="art-ring ring-a" /><div className="art-ring ring-b" /><div className="art-ring ring-c" />
              <div className="art-core"><span>v.</span></div>
              <div className="art-chip chip-a"><Sparkles size={14} /> Ideas</div>
              <div className="art-chip chip-b"><Users size={14} /> People</div>
              <div className="art-chip chip-c"><Zap size={14} /> Progress</div>
            </div>
          </section>

          <section className="stats-grid" aria-label="Workspace summary">
            <div className="stat-card"><div className="stat-top"><span>YOUR PROJECTS</span><span className="stat-icon purple"><FolderKanban size={16} /></span></div><div className="stat-value">{projects.length}</div><div className="stat-foot"><span className="trend"><ArrowUpRight size={13} /> Your ideas, organized</span></div></div>
            <div className="stat-card"><div className="stat-top"><span>IN PROGRESS</span><span className="stat-icon blue"><Zap size={16} /></span></div><div className="stat-value">{projects.filter((project) => project.status === "In progress").length}</div><div className="stat-foot">Keep the momentum going</div></div>
            <div className="stat-card"><div className="stat-top"><span>COMPLETED</span><span className="stat-icon green"><Check size={16} /></span></div><div className="stat-value">{projects.filter((project) => project.status === "Completed").length}</div><div className="stat-foot">Every finish is a beginning</div></div>
          </section>

          <section className="projects-section">
            <div className="section-heading"><div><div className="eyebrow">YOUR WORK</div><h2>Recent projects <span>{projects.length}</span></h2></div><button className="text-button" onClick={() => setActiveNav("My projects")}>View all <ArrowUpRight size={14} /></button></div>
            {visibleProjects.length > 0 ? (
              <div className="project-grid">
                {visibleProjects.map((project) => (
                  <article className="project-card" key={project.id}>
                    <div className={`project-cover cover-${project.color}`}><div className="cover-shape shape-one" /><div className="cover-shape shape-two" /><span className="cover-symbol">{project.name.slice(0, 1).toUpperCase()}</span><button className="card-menu" aria-label={`Options for ${project.name}`} onClick={() => { void updateProjectStatus(project); }}> <Check size={15} /></button></div>
                    <div className="project-card-body"><div className="project-meta"><span className={`status-dot status-${project.status.toLowerCase().replace(" ", "-")}`} />{project.status}<span className="meta-time">{project.updatedAt}</span></div><h3>{project.name}</h3><p>{project.description}</p><div className="project-card-footer"><span><Grid2X2 size={13} /> Personal project</span><button aria-label={`Open ${project.name}`} onClick={() => setNotice(`${project.name} is ready for your next update.`)}><ArrowUpRight size={16} /></button></div></div>
                  </article>
                ))}
              </div>
            ) : <div className="empty-state"><div className="empty-icon"><Search size={22} /></div><h3>No projects found</h3><p>Try another search, or create a new project.</p><button className="secondary-button" onClick={() => { setQuery(""); setModalOpen(true); }}>Create a project</button></div>}
          </section>

          </>}
          <footer className="footer"><span>© 2026 Velora by AtDev</span><span><a href="https://github.com/Reaccionador2Jeje/Velora" target="_blank" rel="noreferrer">Open source</a><span className="footer-sep">·</span><span>Made for people who make things.</span></span></footer>
        </div>
      </main>

      {notice && <div className="toast" role="status"><Check size={16} />{notice}<button aria-label="Dismiss notification" onClick={() => setNotice("")}><X size={15} /></button></div>}


      {authModalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthModalOpen(false); }}>
        <form className="project-modal auth-modal" onSubmit={submitAuth}>
          <div className="modal-heading"><div><div className="eyebrow">YOUR VELORA IDENTITY</div><h2>{authMode === "register" ? "Create your account." : "Welcome back."}</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => setAuthModalOpen(false)}><X size={18} /></button></div>
          <p className="modal-intro">One independent account for your projects and creative spaces.</p>
          <div className="oauth-buttons">
            <button type="button" className="oauth-button" disabled={authBusy} onClick={() => void signInWithFirebase("github")}><Github size={17} /> Continue with GitHub</button>
            <button type="button" className="oauth-button" disabled={authBusy} onClick={() => void signInWithFirebase("google")}><span className="google-mark">G</span> Continue with Google</button>
          </div>
          <div className="auth-divider"><span>OR CONTINUE WITH EMAIL</span></div>
          {authMode === "register" && <label className="field-label">Display name<input autoComplete="name" required minLength={2} maxLength={48} value={authDisplayName} onChange={(event) => setAuthDisplayName(event.target.value)} placeholder="How should we call you?" /></label>}
          <label className="field-label">Email<input autoComplete="email" type="email" required maxLength={254} value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} placeholder="you@example.com" /></label>
          <label className="field-label">Password<input autoComplete={authMode === "register" ? "new-password" : "current-password"} type="password" required minLength={authMode === "register" ? 12 : 1} maxLength={128} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} placeholder={authMode === "register" ? "At least 12 characters" : "Your password"} /></label>
          {authError && <p className="auth-error" role="alert">{authError}</p>}
          <div className="auth-switch">{authMode === "register" ? "Already have an account?" : "New to Velora?"} <button type="button" onClick={() => { setAuthMode(authMode === "register" ? "login" : "register"); setAuthError(""); }}>{authMode === "register" ? "Sign in" : "Create an account"}</button></div>
          <div className="modal-actions"><button type="submit" className="primary-button" disabled={authBusy}>{authBusy ? "Please wait..." : authMode === "register" ? "Create account" : "Sign in"}</button></div>
        </form>
      </div>}

      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setModalOpen(false); }}>
        <form className="project-modal" onSubmit={submitProject}>
          <div className="modal-heading"><div><div className="eyebrow">NEW WORKSPACE PROJECT</div><h2>Start with an idea.</h2></div><button type="button" className="icon-button" aria-label="Close dialog" onClick={() => setModalOpen(false)}><X size={18} /></button></div>
          <p className="modal-intro">Give your project a name. You can shape the details as you go.</p>
          <label className="field-label">Project name<input autoFocus required maxLength={60} value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. My next big idea" /></label>
          <label className="field-label">Short description <span>OPTIONAL</span><textarea maxLength={180} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What would you like to make?" /></label>
          <div className="modal-actions"><button type="button" className="secondary-button" onClick={() => setModalOpen(false)}>Cancel</button><button type="submit" className="primary-button"><Plus size={16} /> Create project</button></div>
        </form>
      </div>}
    </div>
  );
}

export default App;
