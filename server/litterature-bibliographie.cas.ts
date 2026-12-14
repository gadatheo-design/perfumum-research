/**
 * Lot L3, suite du 14.12 : la bibliographie publique paginée par le serveur (lot P, suite 2)
 * et les fiches du lot L3.
 *
 * Le lot L3 crée une fiche de `bibliography_entries` pour un article trouvé dont le DOI
 * manquait (`ficheDepuisOpenAlex`, entry_key « l3-… »). Ces fiches sont publiques : leurs
 * métadonnées viennent d'OpenAlex. Une fiche créée par l'import des sources de Ted (lot L2)
 * reste masquée tant qu'elle n'est pas publiée. Vérifié ici, par les procédures publiques :
 * - `bibliography.list` rend la fiche L3, la compte dans son total, et la page suivante
 *   se suit sans trou ni doublon ;
 * - la fiche masquée n'est ni rendue ni comptée, par `list` comme par `apercu` ;
 * - publiée, elle apparaît et le total suit.
 */
import { afterAll, beforeAll, expect, it } from "vitest";
import { withMysqlConnection } from "./db/mysqlPool";
import { Journal } from "./litterature/commun";
import { ficheDepuisOpenAlex, indexDesFiches } from "./litterature/fiches";
import { appRouter } from "./routers";
import { contexte, inserer, sql } from "./test-support/litterature/base";

const JETON = "essai L3 bibliographie xk4";
const TITRE_L3 = `Article trouvé par le lot L3 (${JETON})`;
const TITRE_MASQUEE = `Fiche importée masquée (${JETON})`;
const TITRE_PUBLIQUE = `Fiche ordinaire (${JETON})`;

let lot = 0;
let ficheL3 = 0;
let ficheMasquee = 0;
let fichePublique = 0;

const publique = () => appRouter.createCaller(contexte(null)).bibliography as any;
const liste = (limit = 48, offset = 0) => publique().list({ search: JETON, limit, offset });

async function nettoyer(): Promise<void> {
  const ids = (await sql("SELECT id FROM bibliography_entries WHERE title LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  if (ids.length) {
    await sql("DELETE FROM litterature_fiches WHERE bibliography_entry_id IN (?)", [ids]);
    await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [ids]);
    await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [ids]);
  }
  await sql("DELETE FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE note = ?)", [JETON]);
  await sql("DELETE FROM litterature_lots WHERE note = ?", [JETON]);
}

/** Joué par server/litterature-base.test.ts. */
export function casBibliographiePaginee(): void {
  beforeAll(async () => {
    await nettoyer();
    lot = await inserer("INSERT INTO litterature_lots (nature, etat, note) VALUES ('entite', 'fini', ?)", [JETON]);
    // Une fiche créée comme le lot L3 la crée, pour un article lu dans OpenAlex.
    const creee = await withMysqlConnection(async conn => {
      const index = await indexDesFiches(conn);
      const journal = new Journal(conn, lot);
      const resultat = await ficheDepuisOpenAlex(
        conn,
        {
          id: "https://openalex.org/W9990000014",
          doi: "https://doi.org/10.9999/essai-l3-bibliographie-xk4",
          title: TITRE_L3,
          publication_year: 2031,
          authorships: [{ author: { display_name: "Alice Durand" } }],
          primary_location: { source: { display_name: "Revue d'essai" } },
        } as any,
        { methode: "B", lotId: lot, userId: null, index, journal, date: "2026-12-14" }
      );
      await journal.vider();
      return resultat;
    });
    ficheL3 = creee!.id;
    fichePublique = await inserer("INSERT INTO bibliography_entries (entry_key, title, year) VALUES (?, ?, 2030)", [`essai-xk4-${Date.now()}`, TITRE_PUBLIQUE]);
    ficheMasquee = await inserer("INSERT INTO bibliography_entries (entry_key, title, year) VALUES (?, ?, 2032)", [`essai-xk4-m-${Date.now()}`, TITRE_MASQUEE]);
    await sql("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [ficheMasquee]);
  });

  afterAll(nettoyer);

  it("la fiche L3 a la clé « l3-… » et sa provenance", async () => {
    const [ligne] = await sql("SELECT entry_key FROM bibliography_entries WHERE id = ?", [ficheL3]);
    expect(String(ligne.entry_key)).toMatch(/^l3-/);
    const [provenance] = await sql("SELECT methode, lot_id FROM litterature_fiches WHERE bibliography_entry_id = ?", [ficheL3]);
    expect(provenance).toMatchObject({ methode: "B", lot_id: lot });
  });

  it("bibliography.list rend la fiche L3 et la compte ; la fiche masquée n'est ni rendue ni comptée", async () => {
    const page = await liste();
    const ids = page.entries.map((e: { id: number }) => e.id);
    expect(ids).toContain(ficheL3);
    expect(ids).toContain(fichePublique);
    expect(ids).not.toContain(ficheMasquee);
    expect(page.total).toBe(2);
    expect(page.nextOffset).toBeNull();
  });

  it("les pages se suivent sans trou ni doublon", async () => {
    const premiere = await liste(1, 0);
    expect(premiere.total).toBe(2);
    expect(premiere.nextOffset).toBe(1);
    const seconde = await liste(1, premiere.nextOffset);
    expect(seconde.nextOffset).toBeNull();
    const ids = [...premiere.entries, ...seconde.entries].map((e: { id: number }) => e.id);
    expect(new Set(ids)).toEqual(new Set([ficheL3, fichePublique]));
  });

  it("bibliography.apercu compte la fiche L3, pas la fiche masquée", async () => {
    const apercu = await publique().apercu({ search: JETON });
    expect(apercu.total).toBe(2);
    expect(apercu.recentes.map((e: { id: number }) => e.id)).not.toContain(ficheMasquee);
    expect(apercu.parAnnee.map((g: { annee: number }) => g.annee).sort()).toEqual([2030, 2031]);
  });

  it("publiée, la fiche importée apparaît et le total suit", async () => {
    await sql("UPDATE entrees_notion SET publique = 1 WHERE bibliography_entry_id = ?", [ficheMasquee]);
    const page = await liste();
    expect(page.total).toBe(3);
    expect(page.entries.map((e: { id: number }) => e.id)).toContain(ficheMasquee);
  });
}
