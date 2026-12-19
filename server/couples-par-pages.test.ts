/**
 * Lot L3, 14.12 : les couples plante–molécule rendus par pages.
 *
 * « Appliquer » de la méthode A peut multiplier plant_molecules. Sur la base à l'échelle
 * portée à trois fois le relevé (TEST_DB_COUPLES_FACTEUR=3), huit lectures publiques qui
 * rendaient toutes les molécules d'une plante, ou toutes les plantes d'une molécule,
 * dépassaient 2 Mo (jusqu'à 7,56 Mo pour une plante de 3 000 couples). Elles rendent
 * maintenant une page, avec le total :
 *   - 48 couples par défaut, 200 au plus (COUPLES_PAGE_MAX) ;
 *   - `offset`, ou `cursor` pour useInfiniteQuery ;
 *   - `nextOffset` : la page suivante, ou null.
 * Vérifié ici sur la base de test, avec trois couples d'essai de plus pour une plante et
 * pour une molécule, retirés à la fin.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import { COUPLES_PAGE_DEFAUT, COUPLES_PAGE_MAX, LIENS_DU_GRAPHE_MAX, liensPlanteMolecule } from "./db/couplesParPages";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { sql } from "./test-support/litterature/base";

const SOURCE_ESSAI = "essai couples par pages k7q";

let plante = 0;
let variete = 0;
let molecule = 0;

type Page = { items: unknown[]; total: number; limit: number; offset: number; nextOffset: number | null };

const appelant = () => appRouter.createCaller(createPublicContext()) as any;

/** Les huit lectures, chacune rendue à sa page : `extraire` lit la page dans la réponse. */
const LECTURES: Array<{
  nom: string;
  entite: "plante" | "molécule";
  appeler: (page: { limit?: number; offset?: number; cursor?: number }) => Promise<unknown>;
  extraire?: (reponse: any) => Page;
  idDe: (item: any) => number;
}> = [
  {
    nom: "network.getPlantMoleculesWithPercentages",
    entite: "plante",
    appeler: p => appelant().network.getPlantMoleculesWithPercentages({ plantId: plante, ...p }),
    idDe: i => i.molecule.id,
  },
  {
    nom: "network.getMoleculePlantsWithPercentages",
    entite: "molécule",
    appeler: p => appelant().network.getMoleculePlantsWithPercentages({ moleculeId: molecule, ...p }),
    idDe: i => i.plant.id,
  },
  {
    nom: "molecules.getPlantsByMolecule",
    entite: "molécule",
    appeler: p => appelant().molecules.getPlantsByMolecule({ moleculeId: molecule, ...p }),
    idDe: i => i.plant.id,
  },
  {
    nom: "plantMoleculeLinks.getByMolecule",
    entite: "molécule",
    appeler: p => appelant().plantMoleculeLinks.getByMolecule({ moleculeId: molecule, ...p }),
    idDe: i => i.plant.id,
  },
  {
    nom: "plantMoleculeLinks.getByPlant",
    entite: "plante",
    appeler: p => appelant().plantMoleculeLinks.getByPlant({ plantId: plante, ...p }),
    idDe: i => i.molecule.id,
  },
  {
    nom: "plantStatistics.getPlantMoleculesWithIfra",
    entite: "plante",
    appeler: p => appelant().plantStatistics.getPlantMoleculesWithIfra({ plantId: plante, ...p }),
    idDe: i => i.molecule.id,
  },
  {
    nom: "plantVarieties.getWithMolecules",
    entite: "plante",
    appeler: p => appelant().plantVarieties.getWithMolecules({ varietyId: variete, ...p }),
    extraire: r => r.molecules,
    idDe: i => i.molecule.id,
  },
  {
    nom: "plants.getMolecules",
    entite: "plante",
    appeler: p => appelant().plants.getMolecules({ plantId: plante, ...p }),
    idDe: i => i.molecule.id,
  },
];

async function attendus(entite: "plante" | "molécule"): Promise<number[]> {
  const rows =
    entite === "plante"
      ? await sql("SELECT pm.molecule_id AS id FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id WHERE pm.plant_id = ?", [plante])
      : await sql("SELECT pm.plant_id AS id FROM plant_molecules pm JOIN plants p ON p.id = pm.plant_id WHERE pm.molecule_id = ?", [molecule]);
  return rows.map(r => Number(r.id)).sort((a, b) => a - b);
}

beforeAll(async () => {
  await sql("DELETE FROM plant_molecules WHERE source = ?", [SOURCE_ESSAI]);
  const [v] = await sql("SELECT id, plant_id FROM plant_varieties WHERE plant_id IN (SELECT id FROM plants) ORDER BY id LIMIT 1");
  variete = Number(v.id);
  plante = Number(v.plant_id);
  const [m] = await sql("SELECT id FROM molecules ORDER BY id LIMIT 1");
  molecule = Number(m.id);
  // Trois molécules de plus pour la plante, trois plantes de plus pour la molécule.
  for (const { id } of await sql("SELECT id FROM molecules ORDER BY id LIMIT 4")) {
    await sql("INSERT IGNORE INTO plant_molecules (plant_id, molecule_id, source) VALUES (?, ?, ?)", [plante, id, SOURCE_ESSAI]);
  }
  for (const { id } of await sql("SELECT id FROM plants ORDER BY id LIMIT 4")) {
    await sql("INSERT IGNORE INTO plant_molecules (plant_id, molecule_id, source) VALUES (?, ?, ?)", [id, molecule, SOURCE_ESSAI]);
  }
});

afterAll(async () => {
  await sql("DELETE FROM plant_molecules WHERE source = ?", [SOURCE_ESSAI]);
});

describe("couples plante–molécule par pages", () => {
  it("lot N3d, C8 : un couple « fumée » vient après les autres, même signature", async () => {
    const [c] = await sql("SELECT molecule_id FROM plant_molecules WHERE plant_id = ? AND source = ? ORDER BY molecule_id LIMIT 1", [plante, SOURCE_ESSAI]);
    await sql("UPDATE plant_molecules SET role = 'fumée', is_signature = 1 WHERE plant_id = ? AND molecule_id = ?", [plante, c.molecule_id]);
    try {
      const r = (await appelant().plants.getMolecules({ plantId: plante, limit: 200 })) as Page;
      const items = r.items as Array<{ role: string | null; molecule: { id: number } }>;
      expect(items[items.length - 1]).toMatchObject({ role: "fumée", molecule: { id: Number(c.molecule_id) } });
      expect(items.slice(0, -1).every(i => i.role !== "fumée")).toBe(true);
    } finally {
      await sql("UPDATE plant_molecules SET role = NULL, is_signature = 0 WHERE plant_id = ? AND molecule_id = ?", [plante, c.molecule_id]);
    }
  });

  it("la base d'essai a au moins trois couples pour la plante et pour la molécule", async () => {
    expect((await attendus("plante")).length).toBeGreaterThanOrEqual(3);
    expect((await attendus("molécule")).length).toBeGreaterThanOrEqual(3);
  });

  for (const lecture of LECTURES) {
    describe(lecture.nom, () => {
      const page = async (p: { limit?: number; offset?: number; cursor?: number }) => {
        const reponse = await lecture.appeler(p);
        return lecture.extraire ? lecture.extraire(reponse) : (reponse as Page);
      };

      it("rend une page avec le total, puis la suite, sans trou ni doublon", async () => {
        const attendu = await attendus(lecture.entite);
        const premiere = await page({ limit: 2 });
        expect(premiere.items).toHaveLength(2);
        expect(premiere.total).toBe(attendu.length);
        expect(premiere.nextOffset).toBe(2);
        const vus = premiere.items.map(lecture.idDe);
        let suivante: number | null = premiere.nextOffset;
        while (suivante !== null) {
          const p = await page({ limit: 2, cursor: suivante });
          vus.push(...p.items.map(lecture.idDe));
          suivante = p.nextOffset;
        }
        expect([...vus].sort((a, b) => a - b)).toEqual(attendu);
        // `offset` vaut `cursor`.
        const parOffset = await page({ limit: 2, offset: 2 });
        expect(parOffset.items.map(lecture.idDe)).toEqual(vus.slice(2, 4));
      });

      it(`sans limite, rend ${COUPLES_PAGE_DEFAUT} couples au plus ; au-delà de ${COUPLES_PAGE_MAX}, refuse`, async () => {
        const defaut = await page({});
        expect(defaut.limit).toBe(COUPLES_PAGE_DEFAUT);
        expect(defaut.items.length).toBeLessThanOrEqual(COUPLES_PAGE_DEFAUT);
        await expect(page({ limit: COUPLES_PAGE_MAX + 1 })).rejects.toSatisfy(
          (e: unknown) => e instanceof TRPCError && e.code === "BAD_REQUEST"
        );
      });
    });
  }

  it("plantStatistics.getPlantMoleculesWithIfra compte les molécules de toute la plante, pas de la seule page", async () => {
    const r = await appelant().plantStatistics.getPlantMoleculesWithIfra({ plantId: plante, limit: 1 });
    const attendu = await attendus("plante");
    expect(r.items).toHaveLength(1);
    expect(r.resume.molecules).toBe(attendu.length);
    for (const cle of ["restreintes", "specifiees", "sansRestriction"]) {
      expect(r.resume[cle]).toBeGreaterThanOrEqual(0);
      expect(r.resume[cle]).toBeLessThanOrEqual(attendu.length);
    }
  });

  // À K = 5, networkGraph.getFilteredNetworkData rendait 3,08 Mo (34 813 liens plante–molécule).
  it("les liens plante–molécule du graphe : une seule requête, bornés, avec le total exact", async () => {
    const tous = await liensPlanteMolecule([molecule], 10_000);
    const attendu = await attendus("molécule");
    expect(tous.total).toBe(attendu.length);
    expect(tous.tronques).toBe(false);
    expect(tous.liens.map(l => l.plantId).sort((a, b) => a - b)).toEqual(attendu);
    const deux = await liensPlanteMolecule([molecule], 2);
    expect(deux.liens).toHaveLength(2);
    expect(deux.total).toBe(attendu.length);
    expect(deux.tronques).toBe(true);
    expect(await liensPlanteMolecule([], 10)).toEqual({ liens: [], total: 0, tronques: false });
  });

  it("networkGraph.getFilteredNetworkData dit le total de ses liens plante–molécule, et n'en rend pas plus que le plafond", async () => {
    const r = await appelant().networkGraph.getFilteredNetworkData({});
    expect(LIENS_DU_GRAPHE_MAX).toBeLessThanOrEqual(10_000);
    const pm = r.links.filter((l: { type: string }) => l.type === "plant-molecule");
    expect(pm.length).toBeLessThanOrEqual(LIENS_DU_GRAPHE_MAX);
    expect(r.liensPlanteMolecule).toEqual({ total: expect.any(Number), rendus: pm.length, tronques: pm.length < r.liensPlanteMolecule.total });
    expect(pm.some((l: { target: string }) => l.target === `molecule-${molecule}`)).toBe(true);
  });

  it("plants.getMolecules accepte encore un identifiant seul (ancienne forme), et rend une page", async () => {
    const r = await appelant().plants.getMolecules(plante);
    expect(r.total).toBe((await attendus("plante")).length);
    expect(r.items.length).toBeLessThanOrEqual(COUPLES_PAGE_DEFAUT);
  });
});
