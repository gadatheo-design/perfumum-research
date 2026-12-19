/**
 * Lot N3d, C10 : l'adresse directe d'une fiche de plante masquée (/plantes/:id) répond 404 à un
 * visiteur ; un administrateur voit la page. Les autres adresses ne sont pas touchées. Sans base :
 * la lecture des fiches masquées et la session sont données au module ; la lecture réelle est
 * testée par server/plantes-masquees.test.ts, la page dans Chromium par le garde-fou.
 */
import type { AddressInfo } from "node:net";
import express from "express";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { registerPlantesMasquees } from "./_core/plantesMasqueesAdresse";

const MASQUEES = new Set([2070269, 9720001]);
let base = "";
let fermer: () => void = () => {};

beforeAll(async () => {
  const app = express();
  registerPlantesMasquees(app, {
    estMasquee: async id => MASQUEES.has(id),
    estAdmin: async req => req.headers["x-essai-role"] === "admin",
  });
  // Le repli de l'application : il garde le statut posé (comme server/_core/static.ts).
  app.use("*", (_req, res) => res.status(res.locals.statutHttp ?? 200).send("page"));
  const server = app.listen(0);
  await new Promise(r => server.once("listening", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  fermer = () => server.close();
});
afterAll(() => fermer());

const aller = (chemin: string, init: RequestInit = {}) => fetch(base + chemin, { redirect: "manual", ...init });

describe("lot N3d, C10 : /plantes/:id d'une fiche masquée", () => {
  it.each(["/plantes/2070269", "/plantes/9720001", "/plantes/9720001?onglet=litterature", "/plantes/9720001/"])("%s → 404 pour un visiteur", async chemin => {
    expect((await aller(chemin)).status).toBe(404);
    expect((await aller(chemin, { method: "HEAD" })).status).toBe(404);
  });

  it("un administrateur voit la page", async () => {
    expect((await aller("/plantes/9720001", { headers: { "x-essai-role": "admin" } })).status).toBe(200);
  });

  it.each(["/plantes/1", "/plantes", "/molecules/2070269", "/plantes/abc"])("%s n'est pas touchée", async chemin => {
    expect((await aller(chemin)).status).toBe(200);
  });

  it("le repli de production garde le statut posé", async () => {
    const { readFileSync } = await import("node:fs");
    expect(readFileSync("server/_core/static.ts", "utf8")).toMatch(/res\.locals\.statutHttp/);
    expect(readFileSync("server/_core/index.ts", "utf8")).toMatch(/registerPlantesMasquees\(app\)/);
  });
});
