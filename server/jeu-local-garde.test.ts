/**
 * Lot X1, parcours 2, complément : le jeu local privé ne se charge que si le site est en lecture seule ET
 * derrière la porte d'accès. Sinon il est ignoré, et le fichier n'est pas ouvert. Formes inventées.
 */
import { readFileSync } from "node:fs";
import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import { formesPriveesDe, formesPriveesQuiPortent, lireJeuLocal, oublierLeJeuLocal } from "./_core/jeuLocal";
import { pageAvecBandeau } from "./_core/lectureSeule";
import { HAN_PRIVE, P2, ecrireLeJeuLocal, formesPrivees } from "./test-support/x1-noms";

vi.mock("node:fs", async original => {
  const fs = await original<typeof import("node:fs")>();
  return { ...fs, readFileSync: vi.fn(fs.readFileSync) };
});

const f = ecrireLeJeuLocal();
const ouvertures = () => vi.mocked(readFileSync).mock.calls.filter(([chemin]) => chemin === f.chemin).length;
const SEULE = { SITE_LECTURE_SEULE: "1" };
const PORTE = { SITE_ACCESS_PASSWORD: "mot de passe inventé" };
const poser = (enPlus: Record<string, string>) => {
  for (const nom of ["JEU_LOCAL_PRIVE", "SITE_LECTURE_SEULE", "SITE_ACCESS_PASSWORD"]) delete process.env[nom];
  Object.assign(process.env, enPlus);
  oublierLeJeuLocal();
  vi.mocked(readFileSync).mockClear();
};
afterEach(() => poser({}));
afterAll(f.retirer);

describe("le jeu local ne se charge que sur un site d'essai", () => {
  it.each([
    ["sans lecture seule", PORTE, ["SITE_LECTURE_SEULE=1"]],
    ["une autre valeur que 1", { SITE_LECTURE_SEULE: "0", ...PORTE }, ["SITE_LECTURE_SEULE=1"]],
    ["sans porte d'accès", SEULE, ["SITE_ACCESS_PASSWORD"]],
    ["une porte d'accès vide", { ...SEULE, SITE_ACCESS_PASSWORD: "" }, ["SITE_ACCESS_PASSWORD"]],
    ["sans l'une ni l'autre", {}, ["SITE_LECTURE_SEULE=1", "SITE_ACCESS_PASSWORD"]],
  ])("%s : ignoré, le fichier n'est pas ouvert, le journal dit ce qui manque et rien du fichier", (_nom, marques, manquent) => {
    poser({ JEU_LOCAL_PRIVE: f.chemin, ...marques });
    const jeu = lireJeuLocal(f.chemin);
    expect(jeu).toMatchObject({ etat: "ignoré", formes: [] });
    expect(["SITE_LECTURE_SEULE=1", "SITE_ACCESS_PASSWORD"].filter(m => jeu.message!.includes(m))).toEqual(manquent);
    expect(jeu.message).not.toContain("\n");
    for (const forme of formesPrivees) for (const valeur of [forme.graphie, forme.sens, forme.translitteration]) if (valeur) expect(jeu.message).not.toContain(valeur);
    expect(jeu.message).not.toContain(PORTE.SITE_ACCESS_PASSWORD);
    expect([formesPriveesDe("plante", P2.A), formesPriveesQuiPortent(HAN_PRIVE)]).toEqual([undefined, undefined]);
    expect(pageAvecBandeau("<head></head>")).not.toContain("jeu local");
    expect(ouvertures()).toBe(0);
  });

  it("avec les deux : lu comme avant", () => {
    poser({ JEU_LOCAL_PRIVE: f.chemin, ...SEULE, ...PORTE });
    expect(lireJeuLocal(f.chemin)).toMatchObject({ etat: "lu", message: `jeu local privé (non publié) : ${formesPrivees.length} forme(s) lue(s)` });
    expect(ouvertures()).toBe(1);
    expect(formesPriveesQuiPortent(HAN_PRIVE)).toHaveLength(2);
    expect(pageAvecBandeau("<head></head>")).toContain("+ jeu local privé");
  });

  it("sans la variable : rien à dire, quelles que soient les marques", () => {
    for (const marques of [{}, { ...SEULE, ...PORTE }]) {
      poser(marques);
      expect(lireJeuLocal(process.env.JEU_LOCAL_PRIVE)).toEqual({ etat: "sans variable", formes: [], message: null });
    }
  });
});
