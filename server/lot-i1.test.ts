/**
 * Lot I1 : ce qui se vérifie sans base — les quatre clés du paquet, le plan de l'import (les trois
 * champs, les masques), la règle de publication par import, les colonnes publiques de la carte.
 * Énoncés inventés, aucune note de Ted.
 */
import { describe, expect, it } from "vitest";
import { CHAMPS_DE_LA_CARTE, CHAMPS_JAMAIS_PUBLICS, NATURES_DU_LIEN } from "../shared/enonces";
import { COLONNES_DE_LA_CARTE_PUBLIQUE } from "./db/enoncesPublics";
import { erreursDeLaBase, etatVide, planifierImport } from "./sources/import";
import { appliquerLaRegle } from "./sources/publicationEnonces";
import { lirePaquet } from "./sources/paquet";
import { COLONNES_PUBLIQUES_D_UN_ENONCE } from "./test-support/champs-sensibles";
// @ts-expect-error module JavaScript sans types
import { executer, lireLesOptions } from "../deploy/sources/s1-publier-enonces.mjs";

const CLE = "corpus-invente#I1";
const paquet = (enonce: object, format = "perfumum-lot-notion/1") =>
  JSON.stringify({ format, enonces: [{ cle: CLE, assertion: "La résine inventée fume.", statut: "Canonique", ...enonce }] });
const lire = (enonce: object, format?: string) => lirePaquet(paquet(enonce, format)).paquet!;

/** L'énoncé tel qu'il est sur le site. */
const surLeSite = (reste: object = {}) => ({
  id: 41, cle: CLE, assertion: "La résine inventée fume.", statut: "Canonique", etiquettes: null, methode: "notion", statut_modifie_le: null,
  nature_du_lien: null, portee: null, reference_verifiee: null, publique: 0, publie_par: null, ...reste,
});
const planDe = (enonce: object, base?: object) => {
  const etat = etatVide();
  if (base) etat.enonces = [surLeSite(base)];
  const plan = planifierImport(lire(enonce), etat, { userId: 5 });
  return { plan, e: plan.enonces[0] };
};
const messages = (p: ReturnType<typeof planDe>["plan"]) => p.conflits.map(c => c.message).join("\n");

describe("le paquet : quatre clés facultatives", () => {
  const complet = { nature_du_lien: "attesté", portee: "Une cuisson, un lot.", reference_verifiee: "Durand 2020, p. 4", publication: "masqué" };

  it.each(["perfumum-lot-notion/1", "perfumum-lot-notion/2"])("lues au format %s, sans avertissement ; une clé inconnue reste signalée", format => {
    expect(lire(complet, format).enonces[0]).toMatchObject(complet);
    expect(lirePaquet(paquet(complet, format)).avertissements).toEqual([]);
    expect(lirePaquet(paquet({ ...complet, publie: "oui" }, format)).avertissements).toEqual(["enonces : clés ignorées : publie"]);
  });

  it("absente et vide ne valent pas la même chose", () => {
    const absent = lire({}).enonces[0];
    const vide = lire({ nature_du_lien: "", portee: null, reference_verifiee: "  ", publication: "" }).enonces[0];
    for (const c of ["nature_du_lien", "portee", "reference_verifiee", "publication"] as const) {
      expect(absent[c], c).toBeUndefined();
      expect(vide[c], c).toBeNull();
    }
  });
});

describe("le plan : les trois champs", () => {
  const base = { nature_du_lien: "attesté", portee: "Ancienne portée", reference_verifiee: "Ancienne référence" };

  it("absents du paquet : ceux du site sont gardés, rien n'est écrit", () => {
    const { e } = planDe({}, base);
    expect(e.action).toBe("inchange");
    expect(e.valeurs).not.toHaveProperty("portee");
  });

  it("présents : comparés, remplacés, dans la liste des champs changés ; vides : la colonne est vidée", () => {
    const { e } = planDe({ nature_du_lien: "déduit", portee: "", reference_verifiee: "Ancienne référence" }, base);
    expect(e).toMatchObject({ action: "remplace", champs: ["nature_du_lien", "portee"] });
    expect(e.valeurs).toMatchObject({ nature_du_lien: "déduit", portee: null });
  });

  it("une nature hors des cinq valeurs est gardée telle quelle, et signalée", () => {
    expect([...NATURES_DU_LIEN]).toEqual(["attesté", "déduit", "co-mention", "calculé", "proposé"]);
    for (const n of NATURES_DU_LIEN) expect(planDe({ nature_du_lien: n }).plan.conflits, n).toEqual([]);
    const { plan, e } = planDe({ nature_du_lien: "supposé" });
    expect(e.valeurs.nature_du_lien).toBe("supposé");
    expect(messages(plan)).toMatch(/nature du lien « supposé » hors des cinq valeurs/);
  });

  it("un statut réglé sur le site est gardé ; les trois champs suivent le paquet", () => {
    const { e } = planDe({ statut: "Candidate", portee: "Nouvelle portée" }, { ...base, statut: "À vérifier", statut_modifie_le: new Date(0) });
    expect(e.valeurs.statut).toBe("À vérifier");
    expect(e.champs).toEqual(["portee"]);
  });

  it("l'aperçu compte les énoncés qui portent chacun des trois champs", () => {
    expect(planDe({ nature_du_lien: "calculé", portee: "", reference_verifiee: "Durand" }).plan.comptes.champsDesEnonces).toEqual({ natureDuLien: 1, portee: 0, referenceVerifiee: 1 });
  });
});

describe("le plan : « masqué », selon l'état de l'énoncé sur le site", () => {
  const masque = { publication: "masqué" };
  const comptes = (p: ReturnType<typeof planDe>["plan"]) => p.comptes.masques;
  const AUCUN = { total: 0, nouveaux: 0, jamaisDecides: 0, publicsParLaRegle: 0, reglesALaMain: 0 };

  it("nouveau : créé, et marqué", () => {
    const { plan, e } = planDe(masque);
    expect(e).toMatchObject({ action: "cree", masque: "nouveau" });
    expect(comptes(plan)).toEqual({ ...AUCUN, total: 1, nouveaux: 1 });
  });

  it("jamais décidé : le même marquage, après archive", () => {
    const { plan, e } = planDe(masque, {});
    expect(e).toMatchObject({ action: "remplace", masque: "jamais_decide", champs: ["publication"] });
    expect(comptes(plan)).toEqual({ ...AUCUN, total: 1, jamaisDecides: 1 });
  });

  it("public par la règle : masqué, compté à part", () => {
    const { plan, e } = planDe(masque, { publique: 1, publie_par: 0 });
    expect(e).toMatchObject({ action: "remplace", masque: "public_par_la_regle", champs: ["publication"] });
    expect(comptes(plan)).toEqual({ ...AUCUN, total: 1, publicsParLaRegle: 1 });
  });

  it("réglé à la main, public ou masqué : jamais touché ; signalé s'il est public", () => {
    const visible = planDe(masque, { publique: 1, publie_par: 7 });
    expect(visible.e).toMatchObject({ action: "inchange", masque: "regle_a_la_main", champs: [] });
    expect(messages(visible.plan)).toMatch(/publié à la main sur le site/);
    const cache = planDe(masque, { publique: 0, publie_par: 7 });
    expect(cache.e).toMatchObject({ action: "inchange", masque: "regle_a_la_main" });
    expect(cache.plan.conflits).toEqual([]);
    expect(comptes(cache.plan)).toEqual({ ...AUCUN, total: 1, reglesALaMain: 1 });
  });

  it("une autre valeur est signalée et ignorée : un paquet ne publie jamais, et ne démasque pas", () => {
    for (const v of ["public", "publié", "Masqué", "oui"]) {
      const { plan, e } = planDe({ publication: v });
      expect(e.masque, v).toBeNull();
      expect(messages(plan), v).toContain(`publication « ${v} »`);
      expect(comptes(plan), v).toEqual(AUCUN);
    }
    expect(planDe({}, { publique: 0, publie_par: 7 })).toMatchObject({ e: { action: "inchange", masque: null }, plan: { conflits: [] } });
    expect(planDe({ publication: "" }, { publique: 0, publie_par: 7 }).e).toMatchObject({ action: "inchange", masque: null });
  });

  it("sans assertion, l'énoncé n'est pas importé : aucun masque", () => {
    const { plan, e } = planDe({ ...masque, assertion: "" });
    expect(e).toMatchObject({ action: "ignore", masque: null });
    expect(comptes(plan).total).toBe(0);
  });

  it("compte inconnu, ou migration pas jouée : le paquet est refusé", () => {
    for (const compte of [null, undefined, 0]) expect(erreursDeLaBase(lire(masque), etatVide(), compte).join(), String(compte)).toMatch(/compte/);
    expect(erreursDeLaBase(lire(masque), etatVide(), 5)).toEqual([]);
    expect(erreursDeLaBase(lire({}), etatVide(), null)).toEqual([]);
    const ancienne = { ...etatVide(), colonnesI1: false };
    expect(erreursDeLaBase(lire({ portee: "x" }), ancienne, 5).join()).toContain("2026-12-28-lot-i1-import.sql");
    expect(erreursDeLaBase(lire({}), ancienne, 5)).toEqual([]);
  });
});

describe("la règle de publication ne s'applique qu'à un import", () => {
  const jamais = { query: () => Promise.reject(new Error("aucune requête attendue")), beginTransaction: () => Promise.reject(new Error("aucune transaction attendue")) } as any;

  it("le serveur et le script refusent sans import, avant toute lecture", async () => {
    for (const importId of [undefined, null, 0, -1, 1.5, NaN]) {
      await expect(appliquerLaRegle(jamais, { importId: importId as number, attendu: 1 }, 5), String(importId)).rejects.toThrow(/import/);
      await expect(executer(jamais, { appliquer: true, importId }), String(importId)).rejects.toThrow(/--import/);
    }
  });

  it("les options du script", () => {
    expect(lireLesOptions([])).toMatchObject({ appliquer: false, importId: null, erreur: null });
    expect(lireLesOptions(["--liste", "--import=12"])).toMatchObject({ appliquer: false, importId: 12, erreur: null });
    expect(lireLesOptions(["--appliquer", "--import=12"])).toMatchObject({ appliquer: true, importId: 12, erreur: null });
    expect(lireLesOptions(["--appliquer"]).erreur).toMatch(/--import=<n>/);
    for (const faux of ["--import=", "--import=tous", "--import=0", "--import=1,2", "--import"]) expect(lireLesOptions(["--appliquer", faux]).erreur, faux).toBeTruthy();
    expect(lireLesOptions(["--appliquer", "--import=1", "--import=2"]).erreur).toBeTruthy();
  });
});

describe("la carte publique", () => {
  it("chaque colonne lue est dans la liste explicite ; les réservées n'y sont pas", () => {
    expect([...COLONNES_DE_LA_CARTE_PUBLIQUE, "cle"].sort()).toEqual([...COLONNES_PUBLIQUES_D_UN_ENONCE].sort());
    for (const c of CHAMPS_JAMAIS_PUBLICS) if (c !== "cle") expect(COLONNES_PUBLIQUES_D_UN_ENONCE).not.toContain(c);
  });

  it("les trois champs ont leur libellé", () => {
    const libelles = Object.fromEntries(CHAMPS_DE_LA_CARTE.map(c => [c.champ, c.libelle]));
    expect(libelles).toMatchObject({ natureDuLien: "Nature du lien", portee: "Portée", referenceVerifiee: "Référence vérifiée" });
  });
});
