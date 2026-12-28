/** Lot X1 : l'écriture d'une graphie, le nom latin sans auteur, le jeu local privé, la comparaison par voie. Noms inventés. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageAvecBandeau } from "./_core/lectureSeule";
import { annoncerLeJeuPrive, chercherDansLeJeuPrive, formesPriveesDe } from "./_core/jeuLocalPrive";
import { nomSansAuteur } from "../deploy/nettoyage/n3b-commun.mjs";
import { FORMAT_DU_JEU_PRIVE, LANGUE_NON_RENSEIGNEE, detecterEcriture, forme, lireJeuPrive, listeDeTextes, nomLatinSansAuteur, porteLaGraphie } from "../shared/formes";
import { comparer, type CoteLu } from "../shared/comparer";
import type { SourceDeLigne } from "../shared/dessin/spec";
import { exporterExploration, exporterLEssaiPrive, selectionParDefaut } from "../shared/exploration";
import type { SpecRelations } from "../shared/dessin/spec";

describe("l'écriture", () => {
  it("est détectée d'après les lettres, sans jamais poser une langue", () => {
    for (const [t, e] of [["Zorbalia", "latine"], ["dhūmé", "latine"], ["沉香", "han"], ["عود", "arabe"], ["धूप", "devanagari"], ["λίβανος", "grecque"], ["ладан", "autre"], ["123", "autre"], ["", "autre"], ["香 (xiang)", "latine"], ["沉香 a", "han"]] as const) expect(detecterEcriture(t), t).toBe(e);
    expect(forme("عود", LANGUE_NON_RENSEIGNEE, "essai")).toMatchObject({ graphie: "عود", ecriture: "arabe", langue: "non renseignée", statut: "relevée" });
  });

  it("la casse et les accents ne s'effacent que pour l'écriture latine", () => {
    expect(porteLaGraphie("Résine d'ÉTÉ", "resine")).toBe(true);
    expect(porteLaGraphie("عُود", "عود")).toBe(false);
    expect(porteLaGraphie("沉香木", "沉香")).toBe(true);
    expect(porteLaGraphie(null, "a")).toBe(false);
  });
});

it("le nom latin sans auteur se lit comme au nettoyage, et ne corrige aucune orthographe", () => {
  for (const n of ["Zorbalia fictiva (L.) Aut.", "Zorbalia fictiva", "Zorbalia fictiva subsp. minor (Aut. ex B.) C.", "Zorbalia fictiva Aut. & Bot."]) expect(nomLatinSansAuteur(n), n).toBe(nomSansAuteur(n));
  expect(nomLatinSansAuteur("Zorbalia x fictiva")).toBe("Zorbalia × fictiva");
  for (const n of ["Zorbalia", "Zorbalia sp.", "Zorbalia Aut.", "", null, "résine de zorbalia"]) expect(nomLatinSansAuteur(n), String(n)).toBeNull();
  expect(nomLatinSansAuteur("Zorbalia carterii")).not.toBe(nomLatinSansAuteur("Zorbalia carteri"));
  expect(listeDeTextes('["a","a"," b "]')).toEqual(["a", "b"]);
  expect(listeDeTextes("texte libre")).toEqual(["texte libre"]);
  expect(listeDeTextes(null)).toEqual([]);
});

describe("le jeu local privé", () => {
  const une = { graphie: "zorbe", langue: "langue inventée", translitteration: "zɔrb", statut: "de travail", source: { type: "essai", reference: "carnet inventé" }, cible: { type: "plante", id: 12 } };
  const ecrire = (contenu: unknown) => {
    const dossier = mkdtempSync(path.join(tmpdir(), "x1-"));
    const chemin = path.join(dossier, "essai.json");
    writeFileSync(chemin, typeof contenu === "string" ? contenu : JSON.stringify(contenu));
    dossiers.push(dossier);
    return chemin;
  };
  const dossiers: string[] = [];
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
    for (const d of dossiers.splice(0)) rmSync(d, { recursive: true });
  });

  it("se lit en liste, ou sous son format ; un champ absent est nul, rien n'est deviné", () => {
    expect(lireJeuPrive(JSON.stringify([une]))[0]).toMatchObject({ graphie: "zorbe", ecriture: null, sens: null, traduction: null, statut: "de travail", source: { reference: "carnet inventé", lieu: null } });
    expect(lireJeuPrive(JSON.stringify({ format: FORMAT_DU_JEU_PRIVE, formes: [une, { ...une, cible: null }] }))).toHaveLength(2);
  });

  it("refuse un fichier mal formé, en nommant le rang et le champ, jamais la valeur", () => {
    for (const [v, champ] of [[{ ...une, statut: "sûre" }, "statut"], [{ ...une, graphie: " " }, "graphie"], [{ ...une, cible: { type: "plante", id: "12" } }, "cible"], [{ ...une, cible: { type: "inconnu", id: 1 } }, "cible"], [{ ...une, sens: 4 }, "sens"], [{ ...une, source: "carnet" }, "source"]] as const)
      expect(() => lireJeuPrive(JSON.stringify([une, v])), champ).toThrow(`forme 2, champ « ${champ} »`);
    for (const t of ["{", "{}", '{"format":"autre/1","formes":[]}', '"texte"']) expect(() => lireJeuPrive(t), t).toThrow("Jeu local privé");
    expect(() => lireJeuPrive(JSON.stringify([{ ...une, statut: "secret" }]))).not.toThrow("secret");
  });

  it("n'est servi que sur le site d'essai ; le bandeau le dit", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("JEU_LOCAL_PRIVE", ecrire([une]));
    vi.stubEnv("SITE_LECTURE_SEULE", "");
    annoncerLeJeuPrive();
    expect(avertir).toHaveBeenCalledOnce();
    expect(formesPriveesDe("plante", 12)).toEqual([]);
    expect(pageAvecBandeau("<head></head>")).toBe("<head></head>");
    vi.stubEnv("SITE_LECTURE_SEULE", "1");
    expect(formesPriveesDe("plante", 12)).toHaveLength(1);
    expect(formesPriveesDe("molécule", 12)).toEqual([]);
    expect(chercherDansLeJeuPrive("ZORB")).toHaveLength(1);
    expect(pageAvecBandeau("<head></head>")).toContain("branche X1 + jeu local privé");
    vi.stubEnv("JEU_LOCAL_PRIVE", "");
    expect(chercherDansLeJeuPrive("zorb")).toEqual([]);
    expect(pageAvecBandeau("<head></head>")).not.toContain("jeu local");
  });

  it("un fichier refusé laisse le site sans jeu privé, et le journal sans contenu", () => {
    const erreurs = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("SITE_LECTURE_SEULE", "1");
    vi.stubEnv("JEU_LOCAL_PRIVE", ecrire([{ ...une, statut: "zorbissime" }]));
    expect(chercherDansLeJeuPrive("zorb")).toEqual([]);
    expect(erreurs.mock.calls.flat().join()).toContain("statut");
    expect(erreurs.mock.calls.flat().join()).not.toContain("zorb");
  });

  it("aucun fichier de formes n'est suivi par git", () => {
    const suivis = execFileSync("git", ["ls-files"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).split("\n");
    expect(suivis.filter(f => /formes[^/]*\.json$/i.test(f))).toEqual([]);
  });

  it("ne sort que d'un export marqué « essai privé »", () => {
    const spec = { figure: "relations", essaiPrive: lireJeuPrive(JSON.stringify([une])) } as unknown as SpecRelations;
    const s = selectionParDefaut({ type: "plante", id: 12 });
    expect(exporterExploration(spec, s)).not.toContain("zorbe");
    expect(exporterLEssaiPrive(spec, s)).toContain("essai privé");
    expect(exporterLEssaiPrive(spec, s)).toContain("zorbe");
  });
});

describe("comparer", () => {
  const source = (table: string): SourceDeLigne => ({ table, sigle: "B", source: table, texte: table });
  const cote = (id: number, objets: Array<[number, string[]]>, plus: Partial<CoteLu> = {}): CoteLu => ({ fiche: { type: "plante", id, nom: `Fiche ${id}`, nature: "", adresse: "/" }, objets: objets.map(([n, t]) => ({ id: n, nom: `Notice ${n}`, adresse: null, sigle: "B", sources: t.map(source) })), ...plus });
  const L = "litterature_liens";
  const T = "bibliography_entity_links";
  const base = { instantane: "2026-12-28T00:00:00.000Z", relation: "article" as const, sigles: ["V", "L", "B", "H"] as const, suivi: null };

  it("les articles se comptent aussi voie par voie : un couple lu n'est pas un « traite de »", () => {
    const r = comparer({ ...base, a: cote(1, [[1, [L]], [2, [T]], [3, [L, T]]]), b: cote(2, [[1, [L]], [2, [L]], [3, [T]]]) });
    expect(r.communs).toHaveLength(3);
    expect(r.parVoie).toEqual([{ voie: "un couple lu dans l'article", a: 2, b: 2, communs: 1, union: 3 }, { voie: "« traite de »", a: 2, b: 1, communs: 1, union: 2 }]);
    expect(r.incomplet).toBe(false);
  });

  it("un plafond atteint d'un côté rend le calcul incomplet", () => {
    expect(comparer({ ...base, a: cote(1, [], { incomplet: true }), b: cote(2, []) }).incomplet).toBe(true);
  });
});
