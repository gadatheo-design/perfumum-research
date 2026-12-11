/**
 * Un seul client OpenAlex (lot L, étape 1) : aucune adresse d'OpenAlex ne s'écrit hors de
 * server/_core/openalex.ts, ni dans le serveur ni dans les outils. Le client, lui, n'écrit ni
 * mailto (ignoré depuis février 2026) ni /concepts (dépréciés : /topics).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const CLIENT = path.join("server", "_core", "openalex.ts");

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" || entry.name === "test-support" ? [] : sources(full);
    return /\.(ts|tsx|mjs|js)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe("appels à OpenAlex", () => {
  it("aucune adresse d'OpenAlex hors du client unique", () => {
    const offenders: string[] = [];
    for (const dir of ["server", "shared", "tools"]) {
      for (const file of sources(path.join(root, dir))) {
        const relative = path.relative(root, file);
        if (relative === CLIENT) continue;
        fs.readFileSync(file, "utf8").split("\n").forEach((line, index) => {
          if (/api\.openalex\.org/i.test(line)) offenders.push(`${relative}:${index + 1}`);
        });
      }
    }
    expect(offenders, `adresse d'OpenAlex écrite hors de ${CLIENT} :\n${offenders.join("\n")}\n`).toEqual([]);
  });

  it("le client n'écrit ni mailto ni /concepts dans une adresse", () => {
    const code = fs
      .readFileSync(path.join(root, CLIENT), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/^\s*\/\/.*$/gm, "");
    expect(code).not.toMatch(/mailto/i);
    expect(code).not.toMatch(/["'`]\/concepts/);
  });
});
