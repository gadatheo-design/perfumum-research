/**
 * Contenu de deploy/ dans l'image de production.
 *
 * L'étape d'exécution du Dockerfile copie deploy/ depuis le contexte de
 * construction, pour que les scripts d'exploitation se lancent depuis la
 * page « Shell » de l'hébergeur. Le chargeur de la base de test
 * (deploy/test-db/load.mjs) vide la base qu'on lui désigne : il n'a rien à
 * faire dans une image de production, même protégé par le suffixe _test.
 *
 * Ce test lit .dockerignore et le Dockerfile ; il ne construit pas l'image.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const rules = readFileSync(path.join(root, ".dockerignore"), "utf8")
  .split("\n")
  .map(line => line.trim())
  .filter(line => line && !line.startsWith("#"));

describe("deploy/ dans l'image de production", () => {
  it("exclut le chargeur de la base de test", () => {
    expect(rules).toContain("deploy/test-db/");
  });

  it("garde les scripts d'exploitation", () => {
    const kept = ["deploy/verifier-tidb.mjs", "deploy/migrate-media-urls.mjs"];
    // Aucune règle ne vise deploy/ en entier, ni ces fichiers, ni *.mjs.
    const excluding = rules.filter(
      rule =>
        !rule.startsWith("!") &&
        (/^\/?deploy\/?\*{0,2}$/.test(rule) ||
          kept.some(file => rule.replace(/^\//, "") === file) ||
          /^(\*\*\/)?\*\.mjs$/.test(rule))
    );
    expect(excluding).toEqual([]);
  });

  it("copie deploy/ dans l'étape d'exécution", () => {
    const dockerfile = readFileSync(path.join(root, "Dockerfile"), "utf8");
    const runtime = dockerfile.slice(dockerfile.indexOf("AS runtime"));
    expect(runtime).toMatch(/^COPY deploy \.\/deploy$/m);
  });
});
