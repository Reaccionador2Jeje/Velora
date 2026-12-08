import { useMemo, useState } from "react";
import { ArrowUpRight, Code2, Compass, Filter, FolderKanban, Plus, Search, Sparkles, Trash2 } from "lucide-react";
import type { Project, ProjectStatus } from "./model";

type Template = { id: string; name: string; category: string; description: string; prompt: string; color: string };
const templates: Template[] = [
  { id:"portfolio", name:"Creator portfolio", category:"Web", description:"A personal portfolio with projects, about page and contact form.", prompt:"Build a responsive creator portfolio with a project gallery, about section and contact form.", color:"violet" },
  { id:"community", name:"Community hub", category:"Community", description:"A home for members, announcements and discussions.", prompt:"Build a community hub with member profiles, announcements, discussion topics and a welcoming landing page.", color:"blue" },
  { id:"dashboard", name:"Analytics dashboard", category:"Productivity", description:"A dashboard with useful metrics, activity and clear navigation.", prompt:"Build a responsive analytics dashboard with metric cards, charts, filters and recent activity.", color:"green" },
  { id:"store", name:"Small online store", category:"Commerce", description:"A product catalogue, product details and shopping flow UI.", prompt:"Build a small online store with product catalogue, product detail pages, search and a shopping cart interface.", color:"orange" },
  { id:"docs", name:"Documentation site", category:"Developer tools", description:"Searchable documentation with navigation and code examples.", prompt:"Build a documentation website with sidebar navigation, searchable articles and code examples.", color:"blue" },
  { id:"mobile", name:"App landing page", category:"Web", description:"A polished landing page for a mobile or desktop application.", prompt:"Build a product landing page for an app with features, screenshots placeholders, FAQ and a clear call to action.", color:"violet" },
];

type WorkspacePagesProps = {
  projects: Project[];
  onCreate: (name: string, description: string) => void;
  onStatus: (project: Project) => void;
  onDelete: (project: Project) => void;
};

export function ProjectsPage({ projects, onCreate, onStatus, onDelete }: WorkspacePagesProps) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<"All" | ProjectStatus>("All");
  const filtered = useMemo(() => projects.filter((project) =>
    (status === "All" || project.status === status) &&
    (project.name + " " + project.description).toLowerCase().includes(query.trim().toLowerCase())
  ), [projects, query, status]);
  return <section className="workspace-page">
    <div className="workspace-page-heading"><div><div className="eyebrow"><FolderKanban size={13}/> YOUR WORKSPACE</div><h1>My projects</h1><p>All your ideas, organized in one place.</p></div><button className="primary-button" onClick={() => onCreate("Untitled project", "A new project space.")}><Plus size={16}/> New project</button></div>
    <div className="workspace-toolbar"><label className="workspace-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search your projects"/></label><label className="workspace-filter"><Filter size={14}/><select value={status} onChange={e=>setStatus(e.target.value as typeof status)}><option>All</option><option>Planning</option><option>In progress</option><option>Completed</option></select></label></div>
    {filtered.length ? <div className="project-grid">{filtered.map(project=><article className="project-card" key={project.id}><div className={"project-cover cover-"+project.color}><div className="cover-shape shape-one"/><div className="cover-shape shape-two"/><span className="cover-symbol">{project.name.slice(0,1).toUpperCase()}</span></div><div className="project-card-body"><div className="project-meta"><span className={"status-dot status-"+project.status.toLowerCase().replace(" ","-")}/>{project.status}<span className="meta-time">{project.updatedAt}</span></div><h3>{project.name}</h3><p>{project.description}</p><div className="project-card-footer"><button className="project-action" onClick={()=>onStatus(project)}>Change status</button><button className="project-delete" aria-label={"Delete "+project.name} onClick={()=>onDelete(project)}><Trash2 size={14}/></button></div></div></article>)}</div> : <div className="empty-state"><div className="empty-icon"><FolderKanban size={22}/></div><h3>No projects here yet</h3><p>Create a project or change your search filters.</p></div>}
  </section>;
}

export function DiscoverPage({ onUseTemplate }: { onUseTemplate: (name:string, description:string, prompt:string)=>void }) {
  const [query,setQuery]=useState("");
  const [category,setCategory]=useState("All");
  const categories=["All","Web","Community","Productivity","Commerce","Developer tools"];
  const filtered=templates.filter(item=>(category==="All"||item.category===category)&&(item.name+" "+item.description+" "+item.category).toLowerCase().includes(query.toLowerCase()));
  return <section className="workspace-page"><div className="workspace-page-heading"><div><div className="eyebrow"><Compass size={13}/> FIND YOUR NEXT STARTING POINT</div><h1>Discover</h1><p>Explore practical starting points and turn them into your own projects.</p></div></div><label className="workspace-search discover-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search templates and ideas"/></label><div className="discover-categories">{categories.map(item=><button key={item} className={category===item?"selected":""} onClick={()=>setCategory(item)}>{item}</button>)}</div><div className="discover-grid">{filtered.map(item=><article className="discover-card" key={item.id}><div className={"discover-art cover-"+item.color}><div className="cover-shape shape-one"/><div className="cover-shape shape-two"/><span><Code2 size={26}/></span></div><div className="discover-card-body"><span className="discover-category">{item.category}</span><h2>{item.name}</h2><p>{item.description}</p><button className="secondary-button" onClick={()=>onUseTemplate(item.name,item.description,item.prompt)}>Use this template <ArrowUpRight size={14}/></button></div></article>)}</div>{!filtered.length&&<div className="empty-state"><h3>No matching ideas</h3><p>Try another search or category.</p></div>}</section>;
}
