/**
 * Lot L2, étape 1 : le script des axes (deploy/axes-ted.mjs) sur la base de
 * test. `--liste` n'écrit rien ; `--appliquer` écrit, archive d'abord la
 * valeur remplacée ; le rejouer ne fait plus rien.
 *
 * Données inventées, écrites puis retirées par le test (base de test).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
// @ts-expect-error — script .mjs sans déclarations de types
import { executer } from "../deploy/axes-ted.mjs";

const CORRESPONDANCE = [
  "# fichier de test",
  "theme_code\ttheme_nom\taxe_code\tremarque",
  "L2T-A\tThème A\tAX12\t",
  "L2T-B\tThème B\tAX11\t",
  "L2T-C\tThème C\t\tà remplir",
].join("\n");

async function compter(conn: PoolConnection) {
  const [rows] = await conn.query(
    `SELECT (SELECT COUNT(*) FROM research_axes) AS axes,
            (SELECT COUNT(*) FROM theme_axe) AS rangements,
            (SELECT COUNT(*) FROM archive_valeurs) AS archives`
  );
  return (rows as Record<string, number>[])[0];
}

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM theme_axe WHERE thematic_axis_id IN (SELECT id FROM thematic_axes WHERE axis_code LIKE 'L2T-%')");
  await conn.query("DELETE FROM thematic_axes WHERE axis_code LIKE 'L2T-%'");
  await conn.query("DELETE FROM research_axes WHERE code IN ('AX1', 'AX1-VF', 'AX11', 'AX12')");
  await conn.query("DELETE FROM archive_valeurs WHERE origine = 'deploy/axes-ted.mjs'");
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await conn.query(
      `INSERT INTO research_axes (code, axis_code, name, short_name, emoji, description, color) VALUES
        ('AX1', 'AX1', 'Génomique (test)', 'Génomique', 'G', 'test', '#000000'),
        ('AX1-VF', 'AX1', 'Variétés fantômes', 'Fantômes', 'F', 'test', '#000000')`
    );
    await conn.query(
      `INSERT INTO thematic_axes (axis_code, name, meta_axis) VALUES
        ('L2T-A', 'Thème A', 'meta_a'), ('L2T-B', 'Thème B', 'meta_b'), ('L2T-C', 'Thème C', 'other')`
    );
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("deploy/axes-ted.mjs sur la base de test", () => {
  it("--liste n'écrit rien et annonce les quatre changements", async () => {
    await withMysqlConnection(async conn => {
      const avant = await compter(conn);
      const bilan = await executer(conn, CORRESPONDANCE, { appliquer: false });
      expect(bilan.ecrit).toBe(false);
      expect(bilan.plan.erreurs).toEqual([]);
      expect(bilan.plan.actions.map((a: { type: string }) => a.type)).toEqual(["creer_axe", "renommer_axe", "ranger_theme", "ranger_theme"]);
      expect(bilan.plan.nonRanges).toContain("L2T-C");
      expect(await compter(conn)).toEqual(avant);
    });
  });

  it("--appliquer écrit, archive la ligne renommée d'abord ; le rejouer ne fait plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await compter(conn);
      const bilan = await executer(conn, CORRESPONDANCE, { appliquer: true });
      expect(bilan.ecrit).toBe(true);
      const apres = await compter(conn);
      expect(apres.axes).toBe(Number(avant.axes) + 1);
      expect(apres.rangements).toBe(Number(avant.rangements) + 2);
      expect(apres.archives).toBe(Number(avant.archives) + 1);

      const [axes] = await conn.query("SELECT code, axis_code, name FROM research_axes WHERE code IN ('AX1', 'AX11', 'AX12') ORDER BY code");
      expect(axes).toEqual([
        { code: "AX1", axis_code: "AX1", name: "Génomique (test)" },
        { code: "AX11", axis_code: "AX11", name: "Art olfactif et installations" },
        { code: "AX12", axis_code: "AX12", name: "Variétés fantômes" },
      ]);
      const [archive] = await conn.query(
        "SELECT table_nom, valeurs FROM archive_valeurs WHERE origine = 'deploy/axes-ted.mjs'"
      );
      expect(archive).toHaveLength(1);
      const ligne = (archive as { table_nom: string; valeurs: Record<string, unknown> }[])[0];
      expect(ligne.table_nom).toBe("research_axes");
      expect(ligne.valeurs).toMatchObject({ code: "AX1-VF", axis_code: "AX1", name: "Variétés fantômes" });

      const [rangements] = await conn.query(
        `SELECT t.axis_code AS theme, r.code AS axe FROM theme_axe ta
           JOIN thematic_axes t ON t.id = ta.thematic_axis_id JOIN research_axes r ON r.id = ta.research_axis_id
          WHERE t.axis_code LIKE 'L2T-%' ORDER BY t.axis_code`
      );
      expect(rangements).toEqual([{ theme: "L2T-A", axe: "AX12" }, { theme: "L2T-B", axe: "AX11" }]);

      const encore = await executer(conn, CORRESPONDANCE, { appliquer: true });
      expect(encore.plan.actions).toEqual([]);
      expect(await compter(conn)).toEqual(apres);
    });
  });

  it("changer un rangement archive l'ancien d'abord", async () => {
    await withMysqlConnection(async conn => {
      const change = CORRESPONDANCE.replace("L2T-A\tThème A\tAX12", "L2T-A\tThème A\tAX1");
      const avant = await compter(conn);
      await executer(conn, change, { appliquer: true });
      const apres = await compter(conn);
      expect(apres.rangements).toBe(avant.rangements);
      expect(apres.archives).toBe(Number(avant.archives) + 1);
      const [archive] = await conn.query(
        "SELECT valeurs FROM archive_valeurs WHERE origine = 'deploy/axes-ted.mjs' AND table_nom = 'theme_axe'"
      );
      expect((archive as { valeurs: Record<string, unknown> }[])[0].valeurs).toMatchObject({ source: expect.any(String) });
    });
  });

  it("refuse d'appliquer un plan qui porte une erreur, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await compter(conn);
      await expect(executer(conn, CORRESPONDANCE + "\nZZZ\tInconnu\tAX1\t", { appliquer: true })).rejects.toThrow(/thème « ZZZ » inconnu/);
      expect(await compter(conn)).toEqual(avant);
    });
  });
});
