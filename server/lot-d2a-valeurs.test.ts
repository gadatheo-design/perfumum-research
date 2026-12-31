/**
 * Lot D2a, point 2 : deploy/nettoyage/d2-valeurs-calculees.mjs sur la base de test. Lignes inventées,
 * bornées par --entre, retirées à la fin. Une fiche par cas du brief.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as d2 from "../deploy/nettoyage/d2-valeurs-calculees.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { restituer } from "../deploy/nettoyage/commun.mjs";

const ID = 9_770_000;
const ENTRE = [ID, ID + 99];
const ACTUEL = ID + 1;
const NOM_ARCHIVE = ID + 2;
const PE_ARCHIVE = ID + 3;
const SAISIE = ID + 4;
const VIDE = ID + 5;
const JUSTE = ID + 11;
const CONFIRMEE = ID + 12;
const PUBCHEM = ID + 13;
const CONTREDITE = ID + 14;
const SANS_PUBCHEM = ID + 15;
const SANS_TEMOIN = ID + 16;
const DICTIONNAIRE = ID + 17;
const AUTRE = ID + 18;

type Etat = { nom: string; profil: string | null; famille: string | null; pe: number | null };
const nom = (id: number) => `Essai D2A ${id}`;
const etat = (e: Partial<Etat> & { nom: string }): Etat => ({ profil: "boisé sec", famille: "Alcool", pe: null, ...e });
const vide = { chemicalFormula: null, formula: null, exact_mass: null, molecularWeight: null, volatility: null, intensity: null, boilingPoint: null };
/** Un nom dont la masse calculée (profil « boisé ») vaut `masse`. */
function nomDeMasse(masse: number, base: string): string {
  for (let i = 0; i < 400; i++) {
    const n = `${base} ${"a".repeat(i % 7)}${String.fromCharCode(97 + (i % 26))}${i}`;
    if (d2.masseCalculee({ nom: n, profil: "agrume" }) === masse) return n;
  }
  throw new Error(`pas de nom pour ${masse}`);
}

const fiche = (conn: PoolConnection, id: number) =>
  lignes(conn, "SELECT volatility, intensity, molecularWeight FROM molecules WHERE id = ?", [id]).then(r => r[0]);
const archives = (conn: PoolConnection, id?: number) =>
  lignes(conn, `SELECT id, ligne_id, raison, valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'molecules' AND ligne_id ${id ? "= ?" : "BETWEEN ? AND ?"}`, [d2.ORIGINE_D2A, ...(id ? [id] : ENTRE)]);
const executer = (o: Record<string, unknown> = {}) => withMysqlConnection(conn => d2.executer({ entre: ENTRE, conn, ...o }));

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'molecules' AND ligne_id BETWEEN ? AND ?", ENTRE);
}
const archiver = (conn: PoolConnection, id: number, valeurs: Record<string, unknown>) =>
  conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine) VALUES ('molecules', ?, NULL, ?, 'essai D2A', 'essai-D2A')", [id, JSON.stringify(valeurs)]);

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const poser = (id: number, v: Record<string, unknown>) => cloner(conn, "molecules", { id, name: nom(id), family: "Alcool", olfactiveProfile: "boisé sec", ...vide, ...v });
    const calculees = (e: Etat) => ({ volatility: d2.volatiliteCalculee(e), intensity: d2.intensiteCalculee(e) });

    await poser(ACTUEL, calculees(etat({ nom: nom(ACTUEL) })));
    // Le nom a changé depuis : seul l'état archivé explique les valeurs.
    const ancien = "Essai D2A ancien nom, tout autre zzzzz";
    await poser(NOM_ARCHIVE, calculees(etat({ nom: ancien, profil: "floral" })));
    await archiver(conn, NOM_ARCHIVE, { id: NOM_ARCHIVE, name: ancien, olfactiveProfile: "floral", family: "Alcool", boilingPoint: null, notes: "autre champ" });
    // Le lot N3d a vidé le point d'ébullition dont vient la volatilité.
    await poser(PE_ARCHIVE, { volatility: d2.volatiliteCalculee(etat({ nom: nom(PE_ARCHIVE), pe: 131 })) });
    await archiver(conn, PE_ARCHIVE, { id: PE_ARCHIVE, name: nom(PE_ARCHIVE), olfactiveProfile: "boisé sec", family: "Alcool", boilingPoint: 131 });
    await poser(SAISIE, { volatility: 7, intensity: 3 });
    await poser(VIDE, {});

    const masse = (id: number, m: number, v: Record<string, unknown>) => poser(id, { name: nomDeMasse(m, nom(id)), olfactiveProfile: "agrume", molecularWeight: m, ...v });
    await masse(JUSTE, 137, { chemicalFormula: "C10H16", exact_mass: "136.125201" });
    await masse(CONFIRMEE, 142, { chemicalFormula: "C₇H₁₄O", exact_mass: "114.104465" });
    await masse(PUBCHEM, 140, { chemicalFormula: null, exact_mass: "126.031694" });
    await masse(CONTREDITE, 141, { chemicalFormula: "C7H14O", exact_mass: "200.177630" });
    await masse(SANS_PUBCHEM, 139, { chemicalFormula: "C7H14O" });
    await masse(SANS_TEMOIN, 138, { chemicalFormula: "Mixture" });
    // La masse du dictionnaire, prise d'une partie du nom.
    await poser(DICTIONNAIRE, { name: "Essai D2A indole-3-carbinol", molecularWeight: 117, chemicalFormula: "C9H9NO", exact_mass: "147.068414" });
    // Fausse, formule confirmée, mais le calcul ne l'explique pas.
    await poser(AUTRE, { molecularWeight: 36, chemicalFormula: "C7H6O5", exact_mass: "170.021523" });
  });
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

describe("lot D2a : d2-valeurs-calculees.mjs", () => {
  it("--liste compte, classe, et n'écrit rien", async () => {
    const r = await executer();
    expect(r.molecules).toBe(13);
    expect(r.volatilite).toEqual({ calculees: 3, parArchive: 2, autres: 1, vides: 9 });
    expect(r.intensite).toEqual({ calculees: 2, parArchive: 1, autres: 1, vides: 10 });
    expect(r.masses).toEqual({ juste: 1, confirmee: 2, pubchem: 1, contredite: 1, "sans-pubchem": 1, "sans-temoin": 1 });
    expect(r.listes.volatilites).toEqual([{ id: SAISIE, nom: nom(SAISIE), valeur: 7 }]);
    expect(r.listes.intensites).toEqual([{ id: SAISIE, nom: nom(SAISIE), valeur: 3 }]);
    expect(r.listes.autresMasses.map((f: { id: number; apres: number }) => [f.id, f.apres])).toEqual([[AUTRE, 170]]);
    expect(r).toMatchObject({ aEcrire: 9, ecrites: 0 });
    await withMysqlConnection(async conn => expect(await archives(conn)).toHaveLength(0));
    const texte = d2.decrire(r);
    for (const attendu of ["Volatilité : 3 calculées", "Rien n'est écrit", `${SAISIE}\t7`, `${AUTRE}\t36 → 170`]) expect(texte).toContain(attendu);
  });

  it("--appliquer vide ce qui est calculé, corrige ou vide les masses, garde la saisie ; une archive par fiche", async () => {
    expect(await executer({ appliquer: true })).toMatchObject({ aEcrire: 9, ecrites: 9 });
    await withMysqlConnection(async conn => {
      for (const id of [ACTUEL, NOM_ARCHIVE, PE_ARCHIVE]) expect(await fiche(conn, id), String(id)).toEqual({ volatility: null, intensity: null, molecularWeight: null });
      expect(await fiche(conn, SAISIE)).toEqual({ volatility: 7, intensity: 3, molecularWeight: null });
      const masses = await lignes(conn, "SELECT id, molecularWeight AS m FROM molecules WHERE id BETWEEN ? AND ? ORDER BY id", [JUSTE, AUTRE]);
      expect(masses.map(l => l.m)).toEqual([137, 114, 126, null, null, null, 147, 36]);
      const a = await archives(conn);
      expect(a).toHaveLength(9);
      const v = a.find(l => l.ligne_id === CONFIRMEE)!.valeurs as string | Record<string, unknown>;
      expect(typeof v === "string" ? JSON.parse(v) : v).toMatchObject({ id: CONFIRMEE, molecularWeight: 142, exact_mass: 114.104465 });
    });
  });

  it("relancé, il ne trouve plus rien (l'archive du premier passage comprise)", async () => {
    expect(await executer({ appliquer: true })).toMatchObject({ aEcrire: 0, ecrites: 0 });
    await withMysqlConnection(async conn => expect(await archives(conn)).toHaveLength(9));
  });

  it("restituer remet la valeur", async () => {
    await withMysqlConnection(async conn => {
      const [a] = await archives(conn, CONFIRMEE);
      await restituer(conn, a.id, { remplacer: true });
      expect((await fiche(conn, CONFIRMEE)).molecularWeight).toBe(142);
    });
    await executer({ appliquer: true });
  });

  it("--toutes vide aussi les autres valeurs, --autres-masses corrige les autres masses", async () => {
    expect(await executer({ appliquer: true, toutes: true, autresMasses: true })).toMatchObject({ aEcrire: 2, ecrites: 2 });
    await withMysqlConnection(async conn => {
      expect(await fiche(conn, SAISIE)).toMatchObject({ volatility: null, intensity: null });
      expect((await fiche(conn, AUTRE)).molecularWeight).toBe(170);
    });
    expect(await executer({ appliquer: true, toutes: true, autresMasses: true })).toMatchObject({ aEcrire: 0 });
  });
});
