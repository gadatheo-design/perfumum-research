/**
 * Lot N2, étape 2 : la page publique d'une fiche absorbée par une fusion
 * renvoie, par une redirection permanente (301), vers la fiche gardée.
 * Une famille par adresse de fiche : plantes, molécules, recettes, matières.
 * Les articles n'ont pas de page publique à eux (pas d'adresse à rediriger).
 *
 * La correspondance se lit dans la table fusions ; ici elle est donnée au
 * module (aucune base). La lecture réelle est testée sur la base de test
 * (server/nettoyage-n2-base.test.ts).
 */
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ADRESSES_DE_FICHES, registerFichesAbsorbees } from "./_core/fichesAbsorbees";

const FUSIONS: Record<string, Record<number, number>> = {
  plants: { 540031: 660849 },
  molecules: { 1350096: 2054562 },
  recettes: { 51: 2 },
  raw_materials: { 60009: 30005 },
};

let base = "";
let fermer: () => void = () => {};
let lectures = 0;

beforeAll(async () => {
  const app = express();
  registerFichesAbsorbees(app, {
    suivre: async (table, id) => {
      lectures++;
      return FUSIONS[table]?.[id] ?? null;
    },
  });
  app.use("*", (_req, res) => res.status(200).send("page"));
  const server = app.listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  fermer = () => server.close();
});

afterAll(() => fermer());

const aller = (chemin: string, method = "GET") => fetch(base + chemin, { method, redirect: "manual" });

describe("fiches absorbées : redirection permanente vers la fiche gardée", () => {
  it.each([
    ["/plantes/540031", "/plantes/660849"],
    ["/molecules/1350096", "/molecules/2054562"],
    ["/recette/51", "/recette/2"],
    ["/matieres-premieres/60009", "/matieres-premieres/30005"],
    ["/matieres-premieres/60009/dossier", "/matieres-premieres/30005/dossier"],
    ["/plantes/540031?onglet=litterature", "/plantes/660849?onglet=litterature"],
  ])("%s → %s (301)", async (de, vers) => {
    const r = await aller(de);
    expect(r.status).toBe(301);
    expect(r.headers.get("location")).toBe(vers);
  });

  it("une fiche qui n'a pas été absorbée, une autre adresse ou une écriture passent sans redirection", async () => {
    for (const chemin of ["/plantes/660849", "/plantes/par-molecule", "/molecules", "/recettes-cigarillos/51"]) {
      expect((await aller(chemin)).status, chemin).toBe(200);
    }
    expect((await aller("/plantes/540031", "POST")).status).toBe(200);
  });

  it("une même fiche n'est lue qu'une fois (cache)", async () => {
    const avant = lectures;
    await aller("/molecules/777");
    await aller("/molecules/777");
    expect(lectures - avant).toBe(1);
  });

  it("chaque adresse de fiche est une route de App.tsx", () => {
    const app = readFileSync(new URL("../client/src/App.tsx", import.meta.url), "utf8");
    for (const a of ADRESSES_DE_FICHES) expect(app, a.route).toContain(`path="${a.route}"`);
    expect(new Set(ADRESSES_DE_FICHES.map(a => a.table))).toEqual(new Set(["plants", "molecules", "recettes", "raw_materials"]));
  });
});
