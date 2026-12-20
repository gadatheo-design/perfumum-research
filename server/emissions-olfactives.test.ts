/**
 * Lot N4a (1.2 a) : olfactive_emissions est une copie, vidée par n4-doublons.mjs. Les onglets
 * « GC-MS » des fiches plante et molécule, et la page NOSE, lisent les tables gardées
 * (plant_molecules, tabac_molecule_links) ; plus aucune écriture dans la copie.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const ID = 9_743_000;
const PLANTE = ID + 1;
const PLANTE_MASQUEE = ID + 2;
const MOLECULE = ID + 3;
const AUTRE_MOLECULE = ID + 4;
const TABAC = ID + 5;
const JETON = "n4emissions7q";

const publique = () => appRouter.createCaller(createPublicContext()) as any;
const admin = () =>
  appRouter.createCaller({
    ...createPublicContext(),
    user: { id: 1, openId: "n4-emissions-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
  }) as any;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

async function nettoyer() {
  await sql("DELETE FROM plantes_masquees WHERE plant_id IN (?, ?)", [PLANTE, PLANTE_MASQUEE]);
  await sql("DELETE FROM plant_molecules WHERE plant_id IN (?, ?)", [PLANTE, PLANTE_MASQUEE]);
  await sql("DELETE FROM tabac_molecule_links WHERE tabac_id = ?", [TABAC]);
  await sql("DELETE FROM olfactive_emissions WHERE plant_id IN (?, ?) OR molecule_id IN (?, ?)", [PLANTE, PLANTE_MASQUEE, MOLECULE, AUTRE_MOLECULE]);
  await sql("DELETE FROM tabacs WHERE id = ?", [TABAC]);
  await sql("DELETE FROM plants WHERE id IN (?, ?)", [PLANTE, PLANTE_MASQUEE]);
  await sql("DELETE FROM molecules WHERE id IN (?, ?)", [MOLECULE, AUTRE_MOLECULE]);
}

describe("lot N4a : les émissions olfactives se lisent dans les tables gardées", () => {
  beforeAll(async () => {
    await nettoyer();
    await sql("INSERT INTO plants (id, name, latin_name, category) VALUES (?, ?, ?, 'fleur'), (?, ?, ?, 'fleur')", [
      PLANTE, `Plante ${JETON}`, `Planta ${JETON}`,
      PLANTE_MASQUEE, `Plante masquée ${JETON}`, `Planta occulta ${JETON}`,
    ]);
    await sql("INSERT INTO molecules (id, name) VALUES (?, ?), (?, ?)", [
      MOLECULE, `Molécule ${JETON}`, AUTRE_MOLECULE, `Autre molécule ${JETON}`,
    ]);
    await sql("INSERT INTO tabacs (id, name, type) VALUES (?, ?, 'oriental')", [TABAC, `Tabac ${JETON}`]);
    await sql(
      `INSERT INTO plant_molecules (plant_id, molecule_id, percentage_typical, is_signature, source)
       VALUES (?, ?, 12.5, 1, 'essai'), (?, ?, NULL, 0, 'essai'), (?, ?, 3, 0, 'essai')`,
      [PLANTE, MOLECULE, PLANTE, AUTRE_MOLECULE, PLANTE_MASQUEE, MOLECULE]
    );
    await sql("INSERT INTO tabac_molecule_links (tabac_id, molecule_id, notes) VALUES (?, ?, ?)", [TABAC, MOLECULE, `note ${JETON}`]);
    await sql("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, ?, ?)", [PLANTE_MASQUEE, `essai ${JETON}`, "essai"]);
  });

  afterAll(nettoyer);

  it("la fiche plante lit ses couples de plant_molecules, la signature d'abord", async () => {
    const r = await publique().olfactiveEmissions.getByPlant({ plantId: PLANTE, limit: 10 });
    expect(r.total).toBe(2);
    expect(r.emissions.map((e: any) => Number(e.molecule_id))).toEqual([MOLECULE, AUTRE_MOLECULE]);
    expect(Number(r.emissions[0].percentage)).toBe(12.5);
    expect(r.emissions[0].source_table).toBe("plant_molecules");
    expect(r.emissions[1].percentage).toBeNull();

    const signatures = await publique().olfactiveEmissions.getByPlant({ plantId: PLANTE, role: "signature" });
    expect(signatures.total).toBe(1);
  });

  it("aucune méthode d'analyse n'est enregistrée : le filtre rend une liste vide", async () => {
    const r = await publique().olfactiveEmissions.getByPlant({ plantId: PLANTE, analysisMethod: "gc_ms" });
    expect(r).toEqual({ emissions: [], total: 0 });
  });

  it("une plante masquée ne se montre pas à un visiteur, mais à l'administration", async () => {
    const visiteur = await publique().olfactiveEmissions.getByPlant({ plantId: PLANTE_MASQUEE });
    expect(visiteur.total).toBe(0);
    const parMolecule = await publique().olfactiveEmissions.getByMolecule({ moleculeId: MOLECULE, limit: 10 });
    expect(JSON.stringify(parMolecule)).not.toContain("masquée");
    expect(parMolecule.total).toBe(2);

    const pourAdmin = await admin().olfactiveEmissions.getByMolecule({ moleculeId: MOLECULE, limit: 10 });
    expect(pourAdmin.total).toBe(3);
  });

  it("la fiche molécule réunit les plantes et les tabacs", async () => {
    const r = await publique().olfactiveEmissions.getByMolecule({ moleculeId: MOLECULE, limit: 10 });
    const plante = r.emissions.find((e: any) => e.source_table === "plant_molecules");
    const tabac = r.emissions.find((e: any) => e.source_table === "tabac_molecule_links");
    expect(Number(plante.plant_id)).toBe(PLANTE);
    expect(plante.plant_name).toBe(`Plante ${JETON}`);
    expect(Number(tabac.tabac_id)).toBe(TABAC);
    expect(Number(tabac.id)).toBe(-TABAC);
    expect(tabac.tabac_name).toBe(`Tabac ${JETON}`);
    expect(tabac.notes).toBe(`note ${JETON}`);
  });

  it("les écritures sont refusées et la copie reste vide", async () => {
    await expect(admin().olfactiveEmissions.create({ plantId: PLANTE, moleculeId: MOLECULE })).rejects.toMatchObject({
      code: "PRECONDITION_FAILED",
    });
    await expect(admin().olfactiveEmissions.delete({ id: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(
      admin().olfactiveEmissions.importFromCsv({ rows: [{ plant_id: String(PLANTE), molecule_id: String(MOLECULE) }] })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM olfactive_emissions WHERE plant_id = ? OR molecule_id = ?", [PLANTE, MOLECULE]);
    expect(Number(n)).toBe(0);
  });

  it("les statistiques de l'administration comptent les tables gardées", async () => {
    const s = await admin().olfactiveEmissions.getStats();
    const [{ couples }] = await sql("SELECT COUNT(*) AS couples FROM plant_molecules");
    const [{ tabacs }] = await sql("SELECT COUNT(*) AS tabacs FROM tabac_molecule_links");
    expect(s.total).toBe(Number(couples) + Number(tabacs));
    expect(s.byMethod).toEqual([]);
  });
});
