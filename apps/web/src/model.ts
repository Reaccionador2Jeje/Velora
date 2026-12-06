export type ProjectStatus = "In progress" | "Planning" | "Completed";

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  status: ProjectStatus;
  updatedAt: string;
}

export const starterProjects: Project[] = [
  {
    id: "welcome-project",
    name: "Welcome to Velora",
    description: "Your first space to plan, build and share something meaningful.",
    color: "violet",
    status: "In progress",
    updatedAt: "Just now",
  },
  {
    id: "developer-playground",
    name: "Developer playground",
    description: "Collect ideas, technical notes and experiments in one place.",
    color: "blue",
    status: "Planning",
    updatedAt: "Today",
  },
];

export function createProject(name: string, description: string): Project {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `project-${Date.now()}`,
    name: name.trim(),
    description: description.trim() || "A new project space.",
    color: ["violet", "blue", "orange", "green"][Math.floor(Math.random() * 4)],
    status: "Planning",
    updatedAt: "Just now",
  };
}

export function filterProjects(projects: Project[], query: string): Project[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return projects;
  return projects.filter((project) =>
    `${project.name} ${project.description} ${project.status}`
      .toLowerCase()
      .includes(normalized),
  );
}
