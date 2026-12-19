/**
 * Finitions L3 (15.12) : les deux grands réseaux plantes–molécules chargent une vue bornée.
 *
 * /graphe-plante-molecule et /reseau-plantes-molecules chargeaient tous les couples
 * (useAllPlantMoleculeLinks) : après LOTUS, environ 79 000 couples attendus au 15.12 (41 751 relevés le 18.12), soit environ 20 Mo en
 * morceaux. Ils demandent maintenant `plantMoleculeLinks.reseau` :
 *   - la vue : les plantes les plus reliées d'abord, `limit` plantes (25 par défaut, 100 au
 *     plus ; « Charger plus » en ajoute), et pour chacune ses COUPLES_PAR_PLANTE couples les
 *     plus parlants (signature, rôle majeur, pourcentage), avec son nombre total de couples ;
 *   - des filtres : famille botanique, famille de molécules ;
 *   - le résumé, calculé par le serveur sur tous les couples qui passent les filtres : comptes,
 *     dix premières plantes et molécules, familles.
 *
 * Sur la base de test, quelques plantes et molécules d'essai, retirées à la fin.
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COUPLES_PAR_PLANTE, RESEAU_PLANTES_DEFAUT, RESEAU_PLANTES_MAX } from "./db/reseauPlantesMolecules";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { inserer, sql } from "./test-support/litterature/base";

const JETON = "reseau-pm-8c1f";
const FAMILLE = `Famtest ${JETON}`;
const FAMILLE_MOL = `terpène ${JETON}`;
const ids = { a: 0, b: 0, c: 0, molecules: [] as number[] };

const p = () => appRouter.createCaller(createPublicContext()) as any;

async function nettoyer() {
  const plantes = (await sql("SELECT id FROM plants WHERE name LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  if (plantes.length) await sql("DELETE FROM plant_molecules WHERE plant_id IN (?)", [plantes]);
  if (plantes.length) await sql("DELETE FROM plants WHERE id IN (?)", [plantes]);
  await sql("DELETE FROM molecules WHERE name LIKE ?", [`%${JETON}%`]);
}

beforeAll(async () => {
  await nettoyer();
  ids.a = await inserer("INSERT INTO plants (name, latin_name, category, family) VALUES (?, 'Planta a', 'fleur', ?)", [`A ${JETON}`, FAMILLE]);
  ids.b = await inserer("INSERT INTO plants (name, latin_name, category, family) VALUES (?, 'Planta b', 'fleur', ?)", [`B ${JETON}`, FAMILLE]);
  ids.c = await inserer("INSERT INTO plants (name, latin_name, category, family) VALUES (?, 'Planta c', 'fleur', ?)", [`C ${JETON}`, FAMILLE]);
  for (let i = 0; i < COUPLES_PAR_PLANTE + 5; i++) {
    ids.molecules.push(await inserer("INSERT INTO molecules (name, family) VALUES (?, ?)", [`M${String(i).padStart(2, "0")} ${JETON}`, i < 10 ? FAMILLE_MOL : `autre ${JETON}`]));
  }
  // A : COUPLES_PAR_PLANTE + 5 couples ; la dernière molécule est sa signature.
  const derniere = ids.molecules.length - 1;
  for (const [i, m] of ids.molecules.entries()) {
    await sql("INSERT INTO plant_molecules (plant_id, molecule_id, role, is_signature) VALUES (?, ?, ?, ?)", [ids.a, m, i === derniere ? "majeur" : "trace", i === derniere ? 1 : 0]);
  }
  // B : 3 couples, C : 1, sur les mêmes molécules.
  for (const m of ids.molecules.slice(0, 3)) await sql("INSERT INTO plant_molecules (plant_id, molecule_id, role) VALUES (?, ?, 'majeur')", [ids.b, m]);
  await sql("INSERT INTO plant_molecules (plant_id, molecule_id, role) VALUES (?, ?, 'secondaire')", [ids.c, ids.molecules[0]]);
}, 60_000);

afterAll(async () => {
  await nettoyer();
}, 60_000);

describe("plantMoleculeLinks.reseau : une vue bornée, les plantes les plus reliées d'abord", () => {
  it("sans argument, rend au plus RESEAU_PLANTES_DEFAUT plantes et COUPLES_PAR_PLANTE couples par plante", async () => {
    const r = await p().plantMoleculeLinks.reseau();
    expect(r.vue.plantes.length).toBeLessThanOrEqual(RESEAU_PLANTES_DEFAUT);
    const parPlante = new Map<number, number>();
    for (const l of r.vue.links) parPlante.set(l.plantId, (parPlante.get(l.plantId) ?? 0) + 1);
    for (const n of parPlante.values()) expect(n).toBeLessThanOrEqual(COUPLES_PAR_PLANTE);
    expect(r.resume.totalCouples).toBeGreaterThanOrEqual(r.vue.links.length);
  });

  it("filtrée par famille botanique : les plantes par nombre de couples, la vue bornée, le total exact", async () => {
    const r = await p().plantMoleculeLinks.reseau({ familleBotanique: FAMILLE });
    expect(r.vue.plantes.map((x: { plantId: number }) => x.plantId)).toEqual([ids.a, ids.b, ids.c]);
    expect(r.vue.plantes[0]).toMatchObject({ couples: COUPLES_PAR_PLANTE + 5, montres: COUPLES_PAR_PLANTE });
    expect(r.vue.links.filter((l: { plantId: number }) => l.plantId === ids.a)).toHaveLength(COUPLES_PAR_PLANTE);
    // La signature d'abord.
    expect(r.vue.links.find((l: { plantId: number }) => l.plantId === ids.a)).toMatchObject({ moleculeId: ids.molecules.at(-1), isSignature: 1 });
    expect(r.vue.couplesMontres).toBe(COUPLES_PAR_PLANTE + 3 + 1);
    expect(r.resume).toMatchObject({
      totalCouples: COUPLES_PAR_PLANTE + 5 + 3 + 1,
      plantes: 3,
      molecules: COUPLES_PAR_PLANTE + 5,
      signatures: 1,
      majeurs: 4,
      secondaires: 1,
      traces: COUPLES_PAR_PLANTE + 4,
    });
    expect(r.vue.plantesRestantes).toBe(0);
    expect(r.resume.topPlantes[0]).toMatchObject({ plantId: ids.a, couples: COUPLES_PAR_PLANTE + 5, signatures: 1 });
    expect(r.resume.topMolecules[0]).toMatchObject({ moleculeId: ids.molecules[0], plantes: 3 });
    expect(r.resume.famillesBotaniques).toEqual([{ famille: FAMILLE, plantes: 3, couples: COUPLES_PAR_PLANTE + 9 }]);
    const terpene = r.resume.famillesMoleculaires.find((f: { famille: string }) => f.famille === FAMILLE_MOL);
    expect(terpene).toMatchObject({ molecules: 10 });
  });

  it("« Charger plus » : `limit` plantes, le reste compté", async () => {
    const r = await p().plantMoleculeLinks.reseau({ familleBotanique: FAMILLE, limit: 2 });
    expect(r.vue.plantes.map((x: { plantId: number }) => x.plantId)).toEqual([ids.a, ids.b]);
    expect(r.vue.plantesRestantes).toBe(1);
    expect(r.resume.plantes).toBe(3);
  });

  it("filtrée par famille de molécules", async () => {
    const r = await p().plantMoleculeLinks.reseau({ familleBotanique: FAMILLE, familleMoleculaire: FAMILLE_MOL });
    expect(r.resume.molecules).toBe(10);
    expect(r.vue.links.every((l: { moleculeFamily: string }) => l.moleculeFamily === FAMILLE_MOL)).toBe(true);
  });

  it("les familles proposées aux filtres ne dépendent pas des filtres", async () => {
    const r = await p().plantMoleculeLinks.reseau({ familleBotanique: FAMILLE });
    expect(r.filtres.famillesBotaniques).toContain(FAMILLE);
    expect(r.filtres.famillesMoleculaires).toContain(FAMILLE_MOL);
    expect(r.filtres.famillesBotaniques.length).toBeGreaterThan(1);
  });

  it(`refuse plus de ${RESEAU_PLANTES_MAX} plantes`, async () => {
    await expect(p().plantMoleculeLinks.reseau({ limit: RESEAU_PLANTES_MAX + 1 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("les deux grands réseaux ne chargent plus tous les couples", () => {
  it.each(["client/src/pages/GraphePlanteMolecule.tsx", "client/src/pages/PlantMoleculeNetwork.tsx"])("%s demande la vue bornée", fichier => {
    const source = readFileSync(path.resolve(import.meta.dirname, "..", fichier), "utf8");
    expect(source).not.toMatch(/useAllPlantMoleculeLinks/);
    expect(source).toMatch(/useReseauPlantesMolecules\(\)/);
  });

  it("le crochet partagé demande plantMoleculeLinks.reseau", () => {
    const source = readFileSync(path.resolve(import.meta.dirname, "..", "client/src/components/ReseauPlantesMoleculesControles.tsx"), "utf8");
    expect(source).toMatch(/plantMoleculeLinks\.reseau\.useQuery/);
  });
});
