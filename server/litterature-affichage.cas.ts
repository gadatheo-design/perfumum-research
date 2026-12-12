/**
 * Lot L3, étape 4 : la section « Littérature » d'une fiche plante, molécule ou axe, sur la base
 * de test. Lecture publique (`litterature.parEntite`) :
 * - trois parties : « Rapporté dans » (A), « Articles repérés automatiquement » (B, C),
 *   « Suggestions » (E, sur un axe) ;
 * - seuls les liens automatiques ou validés ; ni « proposé », ni « rejeté », ni « retiré » ;
 * - une fiche masquée (lot L2) reste hors de la réponse, et hors des comptes ;
 * - une phrase au plus par extrait ; le résumé seulement sous licence libre ;
 * - 20 liens par page ; une page reste loin de 2 Mo.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { contexte, inserer, sql } from "./test-support/litterature/base";

const PLANTE = 150_900;
const MOLECULES = [30_900, 30_901];
const AXE = 900;
const JETON = "essai L3 affichage";
const RESUME_LIBRE = "Résumé libre de l'article. Deuxième phrase du résumé.";

let lot = 0;
const fiches: number[] = [];
let ficheMasquee = 0;

async function fiche(titre: string, opts: { doi?: string; abstract?: string; annee?: number } = {}): Promise<number> {
  const id = await inserer(
    "INSERT INTO bibliography_entries (entry_key, title, authors, year, journal, doi, abstract, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [`l3-aff-${fiches.length}-${Date.now()}`, titre, "Alice Durand, Bruno Martin, Claire Petit, Denis Roux", opts.annee ?? 2020, "Revue d'essai", opts.doi ?? null, opts.abstract ?? null, JETON]
  );
  fiches.push(id);
  return id;
}

async function lien(v: Record<string, unknown>): Promise<number> {
  const colonnes = Object.keys(v);
  return inserer(
    `INSERT INTO litterature_liens (${colonnes.join(", ")}, lot_id) VALUES (${colonnes.map(() => "?").join(", ")}, ?)`,
    [...Object.values(v), lot]
  );
}

const lire = (type: "plante" | "molecule" | "axe", id: number, section: "reperes" | "rapporte" | "suggestions", page = 1) =>
  appRouter.createCaller(contexte(null)).litterature.parEntite({ type, id, section, page });

async function nettoyer(): Promise<void> {
  await sql("DELETE FROM litterature_liens WHERE lot_id IN (SELECT id FROM litterature_lots WHERE note = ?)", [JETON]);
  await sql("DELETE FROM litterature_lots WHERE note = ?", [JETON]);
  await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (SELECT id FROM bibliography_entries WHERE notes = ?)", [JETON]);
  await sql("DELETE FROM bibliography_entries WHERE notes = ?", [JETON]);
  await sql("DELETE FROM plants WHERE id = ?", [PLANTE]);
  await sql("DELETE FROM molecules WHERE id IN (?)", [MOLECULES]);
}

/** La section publique. Joué par server/litterature-base.test.ts. */
export function casAffichage(): void {
  beforeAll(async () => {
    await nettoyer();
    await sql("INSERT INTO plants (id, name, latin_name, category) VALUES (?, 'Plante (essai L3 affichage)', 'Planta experimenti', 'autre')", [PLANTE]);
    await sql("INSERT INTO molecules (id, name) VALUES (?, 'Moléculol (essai L3 affichage)'), (?, 'Autrol (essai L3 affichage)')", MOLECULES);
    lot = await inserer("INSERT INTO litterature_lots (nature, etat, note) VALUES ('candidats', 'fini', ?)", [JETON]);

    // A : deux couples rapportés, un proposé (absent de la réponse).
    const fA = await fiche("Composition de l'huile de Planta experimenti", { doi: "10.9999/essai-l3-a" });
    await lien({ entite_type: "couple", entite_id: PLANTE, entite_id2: MOLECULES[0], bibliography_entry_id: fA, methode: "A", source: "LOTUS", relation: "rapporte la présence", plant_id: PLANTE, molecule_id: MOLECULES[0], reference_wikidata: "Q999001", statut: "automatique" });
    await lien({ entite_type: "couple", entite_id: PLANTE, entite_id2: MOLECULES[1], bibliography_entry_id: fA, methode: "A", source: "LOTUS", relation: "rapporte la présence", plant_id: PLANTE, molecule_id: MOLECULES[1], reference_wikidata: "Q999001", statut: "proposé" });

    // B : 23 liens automatiques sur la plante (pagination), un sous licence libre, un sous licence non libre.
    const libre = await fiche("Article libre sur Planta experimenti", { abstract: RESUME_LIBRE, annee: 2024 });
    await lien({ entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: libre, methode: "B", source: "OpenAlex", relation: "mentionne", statut: "automatique", position: "résumé", extrait: "Planta experimenti contient du moléculol. Une seconde phrase à ne pas montrer.", licence: "cc-by", acces_ouvert: 1 });
    const fermee = await fiche("Article non libre sur Planta experimenti", { abstract: "Résumé à ne pas montrer.", annee: 2023 });
    await lien({ entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: fermee, methode: "C", source: "Europe PMC", relation: "mentionne", statut: "validé", position: "méthodes", extrait: "x".repeat(900), licence: "cc-by-nc", acces_ouvert: 1 });
    for (let i = 0; i < 21; i++) {
      const f = await fiche(`Article ${i} sur Planta experimenti`, { annee: 2000 + i });
      await lien({ entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: f, methode: "B", source: "OpenAlex", relation: "mentionne", statut: "automatique", position: "titre", extrait: `Planta experimenti, article ${i}.` });
    }
    // Hors de la réponse : proposé, rejeté, retiré, et une fiche masquée.
    for (const statut of ["proposé", "rejeté", "retiré"]) {
      const f = await fiche(`Article ${statut} sur Planta experimenti`);
      await lien({ entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: f, methode: "B", source: "OpenAlex", relation: "mentionne", statut, extrait: "Ne pas montrer." });
    }
    ficheMasquee = await fiche("Fiche masquée essai L3 affichage zq7", { doi: "10.9999/essai-l3-masquee-zq7" });
    await sql("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [ficheMasquee]);
    await lien({ entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: ficheMasquee, methode: "B", source: "OpenAlex", relation: "mentionne", statut: "automatique", extrait: "Masquée." });

    // E : une suggestion sur l'axe.
    const fE = await fiche("Article suggéré pour l'axe d'essai");
    await lien({ entite_type: "axe", entite_id: AXE, bibliography_entry_id: fE, methode: "E", source: "OpenAlex", relation: "suggestion", statut: "automatique" });
  }, 60_000);

  afterAll(nettoyer, 60_000);

  describe("la section « Littérature », lecture publique", () => {
    it("« Rapporté dans » : le couple de la plante, l'autre membre nommé, la référence ; rien de proposé", async () => {
      const r = await lire("plante", PLANTE, "rapporte");
      expect(r.total).toBe(1);
      expect(r.liens).toHaveLength(1);
      expect(r.liens[0]).toMatchObject({
        methode: "A",
        source: "LOTUS",
        relation: "rapporte la présence",
        autre: { type: "molecule", id: MOLECULES[0], nom: "Moléculol (essai L3 affichage)" },
        referenceWikidata: "Q999001",
        reference: { doi: "10.9999/essai-l3-a", url: "https://doi.org/10.9999/essai-l3-a", auteurs: "Alice Durand, Bruno Martin, Claire Petit et al." },
      });
      const m = await lire("molecule", MOLECULES[0], "rapporte");
      expect(m.liens[0].autre).toEqual({ type: "plante", id: PLANTE, nom: "Planta experimenti" });
      expect((await lire("molecule", MOLECULES[1], "rapporte")).total).toBe(0);
    });

    it("« Articles repérés » : automatiques et validés seulement, sans fiche masquée ; 20 par page", async () => {
      const p1 = await lire("plante", PLANTE, "reperes");
      expect(p1.comptes).toEqual({ reperes: 23, rapporte: 1, suggestions: 0 });
      expect(p1.total).toBe(23);
      expect(p1.liens).toHaveLength(20);
      const p2 = await lire("plante", PLANTE, "reperes", 2);
      expect(p2.liens).toHaveLength(3);
      const tous = [...p1.liens, ...p2.liens];
      expect(new Set(tous.map(l => l.id)).size).toBe(23);
      expect(tous.every(l => ["automatique", "validé"].includes(l.statut))).toBe(true);
      expect(tous.some(l => l.reference.ficheId === ficheMasquee)).toBe(false);
      expect(JSON.stringify(tous)).not.toContain("zq7");
      expect(JSON.stringify(tous)).not.toContain("Ne pas montrer");
    });

    it("une phrase au plus par extrait ; le résumé seulement sous licence libre", async () => {
      const r = await lire("plante", PLANTE, "reperes");
      const libre = r.liens.find(l => l.licence === "cc-by");
      expect(libre?.extrait).toBe("Planta experimenti contient du moléculol.");
      expect(libre?.resume).toBe(RESUME_LIBRE);
      const fermee = r.liens.find(l => l.licence === "cc-by-nc");
      expect(fermee?.resume).toBeNull();
      expect(fermee!.extrait!.length).toBeLessThanOrEqual(320);
    });

    it("« Suggestions » sur un axe ; rien pour une plante", async () => {
      const r = await lire("axe", AXE, "suggestions");
      expect(r.liens).toHaveLength(1);
      expect(r.liens[0]).toMatchObject({ methode: "E", relation: "suggestion" });
      expect((await lire("plante", PLANTE, "suggestions")).liens).toEqual([]);
    });

    it("une page reste loin de 2 Mo", async () => {
      const r = await lire("plante", PLANTE, "reperes");
      expect(Buffer.byteLength(JSON.stringify(r))).toBeLessThan(2 * 1024 * 1024);
    });

    it("une entité sans lien : tout est vide", async () => {
      const r = await lire("plante", 1, "reperes");
      expect(r).toMatchObject({ total: 0, liens: [], comptes: { reperes: 0, rapporte: 0, suggestions: 0 } });
    });

    it("sans les tables du lot L3 (migration pas encore appliquée), la lecture publique répond vide, sans erreur", async () => {
      await sql("RENAME TABLE litterature_liens TO litterature_liens_affichage_tmp");
      try {
        expect(await lire("plante", PLANTE, "reperes")).toMatchObject({ total: 0, liens: [] });
      } finally {
        await sql("RENAME TABLE litterature_liens_affichage_tmp TO litterature_liens");
      }
    });
  });
}
