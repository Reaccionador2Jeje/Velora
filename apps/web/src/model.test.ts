import { describe, expect, it } from "vitest";
import { createProject, filterProjects, starterProjects } from "./model";

describe("project model", () => {
  it("creates a named project with a default description", () => {
    const project = createProject("  My idea  ", "");
    expect(project.name).toBe("My idea");
    expect(project.description).toBe("A new project space.");
    expect(project.status).toBe("Planning");
  });

  it("filters projects by name and description, case-insensitively", () => {
    expect(filterProjects(starterProjects, "DEVELOPER")).toHaveLength(1);
    expect(filterProjects(starterProjects, "meaningful")).toHaveLength(1);
    expect(filterProjects(starterProjects, "not here")).toHaveLength(0);
  });

  it("returns all projects for an empty query", () => {
    expect(filterProjects(starterProjects, "  ")).toHaveLength(2);
  });
});
