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
 * Les lectures à connexion seule sont mesurées de même, appelées par un
 * compte ordinaire : une session sans rôle administrateur n'ouvre rien de
 * réservé non plus.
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
import { NETWORK_CUT, allProcedures, createPublicContext, publicQueries } from "./test-support/appel-procedures";
import { CHAMPS_PERMIS, COLONNES_PUBLIQUES_D_UN_ENONCE, LECTURES_PERMISES, TABLES_RESERVEES, CHAMPS_SENSIBLES } from "./test-support/champs-sensibles";
import { openExposureProbe, type Exposure } from "./test-support/exposition";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { enCamel } from "../shared/enonces";

/** Une session valide, sans rôle administrateur. */
const ORDINARY_ACCOUNT = {
  id: 999_001,
  openId: "champs-sensibles-compte-ordinaire",
  name: "Compte ordinaire",
  email: "compte-ordinaire@exemple.test",
  loginMethod: "test",
  role: "user" as const,
  createdAt: new Date("2026-01-01T12:00:00Z"),
  updatedAt: new Date("2026-01-01T12:00:00Z"),
  lastSignedIn: new Date("2026-01-01T12:00:00Z"),
};

describe("procédures publiques de lecture : aucune donnée réservée", () => {
  const exposures = new Map<string, Exposure>();
  /** Lectures à connexion seule, appelées par un compte ordinaire. */
  const loggedIn = new Map<string, Exposure>();

  beforeAll(async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error(NETWORK_CUT);
    });
    const probe = await openExposureProbe();
    try {
      for (const name of publicQueries()) exposures.set(name, await probe.measure(name));
      const ordinary = { ...createPublicContext(), user: ORDINARY_ACCOUNT };
      for (const procedure of allProcedures()) {
        if (procedure.type !== "query" || procedure.access !== "protected") continue;
        loggedIn.set(procedure.name, await probe.measure(procedure.name, ordinary));
      }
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

  it("aucune lecture à connexion seule ne rend une donnée réservée à un compte ordinaire", () => {
    expect(loggedIn.size).toBeGreaterThan(0);
    const leaks: string[] = [];
    for (const [name, exposure] of loggedIn) {
      const fields = exposure.champs.filter(field => !(`${name} ${field}` in CHAMPS_PERMIS));
      const tables = exposure.tables.filter(table => !(`${name} ${table}` in LECTURES_PERMISES));
      if (fields.length || tables.length) leaks.push(`${name} : ${[...fields, ...tables].join(", ")}`);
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

describe("lot I1 : la carte publique d'un énoncé, toutes colonnes remplies", () => {
  const ID = 9_818_900;
  const retirer = () => withMysqlConnection(c => c.query("DELETE FROM enonces WHERE id = ?", [ID]));
  beforeAll(async () => {
    await retirer();
    await withMysqlConnection(async c => {
      // Chaque colonne de texte porte son propre nom : une colonne qui sort se reconnaît à sa valeur.
      const [colonnes] = await c.query("SELECT COLUMN_NAME AS nom, DATA_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'enonces'");
      const valeurs: Record<string, unknown> = { id: ID, publique: 1, publie_par: 0, import_id: 987_654 };
      for (const { nom, type } of colonnes as Array<{ nom: string; type: string }>) if (/char|text/.test(type)) valeurs[nom] = nom.slice(0, 20);
      await c.query("INSERT INTO enonces SET ?", [valeurs]);
    });
  });
  afterAll(retirer);

  it("ne rend que les colonnes de la liste explicite ; ni sources_texte, ni import_id, ni « sur le site »", async () => {
    const carte = await appRouter.createCaller(createPublicContext()).enonces.carte({ id: ID });
    expect(Object.keys(carte.enonce).sort()).toEqual(COLONNES_PUBLIQUES_D_UN_ENONCE.map(enCamel).sort());
    const texte = JSON.stringify(carte);
    for (const interdit of ["sources_texte", "sujet_sur_le_site", "objet_sur_le_site", "987654"]) expect(texte, interdit).not.toContain(interdit);
  });
});
