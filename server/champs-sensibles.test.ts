/**
 * Aucune procédure publique ne laisse sortir une donnée réservée (lot D0).
 *
 * Chaque procédure publique de lecture est appelée sans session sur la base
 * de test, où chaque table a des lignes (deploy/test-db/load.mjs) :
 *
 *   - sa réponse ne contient aucun champ de la liste des champs sensibles,
 *     ni par son nom, ni par une valeur semée dans une colonne sensible ;
 *   - elle ne lit aucune table réservée (fournisseurs, stock, contributions
 *     reçues, comptes, statistiques de visite, notifications, journaux).
 *
 * Les deux listes, et leurs exceptions motivées, sont dans
 * server/test-support/champs-sensibles.ts.
 *
 * Le relevé des tables lit le journal général de MySQL, global au serveur :
 * ce test doit être seul à interroger la base pendant qu'il tourne
 * (`pnpm test:smoke` lance les fichiers l'un après l'autre).
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { NETWORK_CUT, publicQueries } from "./test-support/appel-procedures";
import { CHAMPS_PERMIS, LECTURES_PERMISES, TABLES_RESERVEES, CHAMPS_SENSIBLES } from "./test-support/champs-sensibles";
import { openExposureProbe, type Exposure } from "./test-support/exposition";

describe("procédures publiques de lecture : aucune donnée réservée", () => {
  const exposures = new Map<string, Exposure>();

  beforeAll(async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error(NETWORK_CUT);
    });
    const probe = await openExposureProbe();
    try {
      for (const name of publicQueries()) exposures.set(name, await probe.measure(name));
    } finally {
      await probe.close();
    }
  }, 30 * 60_000);

  afterAll(() => {
    vi.unstubAllGlobals();
  });

  it("la mesure a lu la réponse de presque toutes les procédures", () => {
    const read = [...exposures.values()].filter(exposure => exposure.outcome === "ok").length;
    expect(exposures.size).toBeGreaterThan(300);
    // Le reste : argument introuvable, ligne absente, source externe coupée.
    expect(read / exposures.size).toBeGreaterThan(0.9);
  });

  it("aucune procédure publique ne renvoie un champ sensible", () => {
    const leaks: string[] = [];
    for (const [name, exposure] of exposures) {
      const fields = exposure.champs.filter(field => !(`${name} ${field}` in CHAMPS_PERMIS));
      if (fields.length) {
        leaks.push(`${name} : ${fields.map(field => `${field} (${CHAMPS_SENSIBLES[field]})`).join(", ")}`);
      }
    }
    expect(leaks, `\n${leaks.join("\n")}\n`).toEqual([]);
  });

  it("aucune procédure publique ne lit une table réservée", () => {
    const leaks: string[] = [];
    for (const [name, exposure] of exposures) {
      const tables = exposure.tables.filter(table => !(`${name} ${table}` in LECTURES_PERMISES));
      if (tables.length) {
        leaks.push(`${name} : ${tables.map(table => `${table} (${TABLES_RESERVEES[table]})`).join(", ")}`);
      }
    }
    expect(leaks, `\n${leaks.join("\n")}\n`).toEqual([]);
  });

  it("les exceptions ne gardent aucune entrée périmée", () => {
    const staleFields = Object.keys(CHAMPS_PERMIS).filter(key => {
      const [name, field] = key.split(" ");
      return !exposures.get(name)?.champs.includes(field);
    });
    const staleTables = Object.keys(LECTURES_PERMISES).filter(key => {
      const [name, table] = key.split(" ");
      return !exposures.get(name)?.tables.includes(table);
    });
    expect([...staleFields, ...staleTables]).toEqual([]);
  });
});
