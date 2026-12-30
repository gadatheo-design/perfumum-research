/** Lot V1 : l'index des identifiants Wikidata d'Odeuropa, et les fichiers de Ted, jamais dans le dépôt. Sans base. */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { conceptsOdeuropaDuQid } from "./concepts/odeuropa";
import { adresseDansOdeuropa } from "../shared/concepts";

const DOSSIER = path.resolve(import.meta.dirname, "..", "deploy/glossaire");
const lignes = readFileSync(path.join(DOSSIER, "odeuropa-wikidata.tsv"), "utf8").trim().split("\n").filter(l => !l.startsWith("#")).slice(1);

describe("l'index d'Odeuropa", () => {
  it("un QID et une adresse par ligne, aucun texte d'Odeuropa, triés, sans double", () => {
    for (const l of lignes) expect(l).toMatch(/^Q\d+\thttp:\/\/data\.odeuropa\.eu\/vocabulary\/(olfactory-objects|fragrant-spaces|noses)\/\d+$/);
    expect(new Set(lignes).size).toBe(lignes.length);
    expect(lignes.length).toBeGreaterThan(500);
  });
  it("l'objet 396 (oud, relié à un instrument de musique) n'y est pas", () => {
    expect(lignes.join("\n")).not.toMatch(/olfactory-objects\/396$/m);
    expect(conceptsOdeuropaDuQid("Q191000")).toEqual([]);
  });
  it("un QID connu rend l'adresse entière et son vocabulaire ; un QID absent ou vide, rien", () => {
    const [qid, uri] = lignes[0].split("\t");
    expect(conceptsOdeuropaDuQid(qid)[0]).toMatchObject({ uri });
    expect(conceptsOdeuropaDuQid("Q0")).toEqual([]);
    expect(conceptsOdeuropaDuQid(null)).toEqual([]);
  });
  it("la page d'un concept, dans leur Skosmos ; une adresse d'ailleurs n'en a pas", () => {
    expect(adresseDansOdeuropa("http://data.odeuropa.eu/vocabulary/olfactory-objects/267")).toBe("https://vocab.odeuropa.eu/olfactory_objects/en/page/267");
    expect(adresseDansOdeuropa("https://exemple.test/267")).toBeNull();
  });
});

describe("les fichiers déposés", () => {
  it.each(["v1-decisions.tsv", "v1-odeuropa.tsv"])("%s n'est pas dans le dépôt, et git l'ignore où qu'il soit", nom => {
    const git = (...arguments_: string[]) => execFileSync("git", arguments_, { cwd: path.resolve(import.meta.dirname, ".."), encoding: "utf8" }).trim();
    expect(git("ls-files", "--", `:(icase,glob)**/${nom}`)).toBe("");
    expect(git("check-ignore", nom, `deploy/glossaire/${nom}`).split("\n")).toEqual([nom, `deploy/glossaire/${nom}`]);
  });
});
