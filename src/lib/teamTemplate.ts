import type { AgentRole } from "./types";

export interface TeamTemplate {
  version: 1;
  name: string;
  roles: { name: string; instruction: string }[];
}

export function makeTeamTemplate(name: string, roles: AgentRole[]): TeamTemplate {
  return { version: 1, name: name.trim(), roles: roles.map((role) => ({
    name: role.name, instruction: role.instruction,
  })) };
}

export function parseTeamTemplate(text: string): TeamTemplate {
  if (text.length > 200000) throw new Error("Szablon jest zbyt duży.");
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object") throw new Error("Nieprawidłowy szablon.");
  const item = value as Partial<TeamTemplate>;
  if (item.version !== 1 || typeof item.name !== "string" || !item.name.trim() || item.name.length > 100 ||
    !Array.isArray(item.roles) || !item.roles.length || item.roles.length > 50 ||
    item.roles.some((role) => !role || typeof role.name !== "string" || !role.name.trim() ||
      role.name.length > 100 || typeof role.instruction !== "string" || !role.instruction.trim() ||
      role.instruction.length > 10000)) throw new Error("Nieprawidłowy szablon zespołu.");
  return { version: 1, name: item.name.trim(), roles: item.roles.map((role) => ({
    name: role.name.trim(), instruction: role.instruction.trim(),
  })) };
}
