/**
 * Vérifier que la version demandée tourne vraiment (mise en ligne, 14.12).
 *
 * Un hook Render qui ne déclenchait rien est passé inaperçu : Render répondait
 * 2xx et le travail était vert. `.github/scripts/verifier-en-ligne.sh` lit
 * donc `/healthz` sur le site lui-même jusqu'à y trouver le commit demandé.
 * Ce test le lance contre un faux serveur local : aucune requête ne part vers
 * Render ni vers le site.
 *
 * Demande bash, curl et jq, présents sur les machines d'intégration continue.
 */
import { execFile } from "node:child_process";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const script = path.resolve(import.meta.dirname, "..", ".github", "scripts", "verifier-en-ligne.sh");
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const ANCIEN = "62ea70a000000000000000000000000000000000";

type Reponse = { status: number; body: string };
const sante = (commit: string): Reponse => ({
  status: 200,
  body: JSON.stringify({ status: "ok", version: "9.8.7-temoin", commit }),
});

/** Réponses rendues dans l'ordre ; la dernière se répète. */
let reponses: Reponse[] = [];
const recues: string[] = [];
let server: http.Server;
let origin = "";

function run(args: string[], env: NodeJS.ProcessEnv = {}): Promise<{ code: number; output: string }> {
  const base: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    VERIFICATION_MAX_SECONDES: "2",
    PAUSE_SECONDES: "0.2",
  };
  return new Promise(resolve => {
    execFile("bash", [script, ...args], { env: { ...base, ...env } }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
      resolve({ code, output: `${stdout}${stderr}` });
    });
  });
}

beforeAll(async () => {
  server = http.createServer((request, response) => {
    recues.push(`${request.method} ${request.url}`);
    const reponse = reponses.length > 1 ? reponses.shift()! : reponses[0];
    response.statusCode = reponse.status;
    response.setHeader("Content-Type", "application/json");
    response.end(reponse.body);
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

beforeEach(() => {
  recues.length = 0;
  reponses = [sante(COMMIT)];
});

describe("verifier-en-ligne.sh", () => {
  it("le site tourne sur le commit demandé : réussit à la première lecture de /healthz", async () => {
    const result = await run([origin, COMMIT]);
    expect(result.code).toBe(0);
    expect(recues).toEqual(["GET /healthz"]);
    expect(result.output).toContain(COMMIT);
  });

  it("une barre finale dans l'adresse du site ne double pas la barre", async () => {
    expect((await run([`${origin}/`, COMMIT])).code).toBe(0);
    expect(recues).toEqual(["GET /healthz"]);
  });

  it("l'ancienne version, puis la nouvelle : attend, puis réussit", async () => {
    reponses = [sante(ANCIEN), { status: 502, body: "Bad Gateway" }, sante(COMMIT)];
    const result = await run([origin, COMMIT]);
    expect(result.code).toBe(0);
    expect(recues.length).toBe(3);
    expect(result.output).toContain(ANCIEN);
  });

  it("le commit n'arrive jamais : échoue en donnant le dernier commit lu", async () => {
    reponses = [sante(ANCIEN)];
    const result = await run([origin, COMMIT]);
    expect(result.code).toBe(1);
    expect(recues.length).toBeGreaterThan(1);
    expect(result.output).toMatch(/ne tourne pas sur/);
    expect(result.output).toContain(`dernier commit lu : ${ANCIEN}`);
  });

  it("le site répond une erreur : échoue en donnant le code HTTP", async () => {
    reponses = [{ status: 503, body: "Service Unavailable" }];
    const result = await run([origin, COMMIT]);
    expect(result.code).toBe(1);
    expect(result.output).toContain("HTTP 503");
  });

  it("une réponse qui n'est pas du JSON de /healthz : échoue sans la recopier", async () => {
    reponses = [{ status: 200, body: "<html>porte d'accès</html>" }];
    const result = await run([origin, COMMIT]);
    expect(result.code).toBe(1);
    expect(result.output).toMatch(/illisible/);
    expect(result.output).not.toContain("porte d'accès");
  });

  it("le site est injoignable : échoue en le disant", async () => {
    const ferme = http.createServer();
    await new Promise<void>(resolve => ferme.listen(0, "127.0.0.1", resolve));
    const port = (ferme.address() as AddressInfo).port;
    await new Promise(resolve => ferme.close(resolve));
    const result = await run([`http://127.0.0.1:${port}`, COMMIT]);
    expect(result.code).toBe(1);
    expect(result.output).toMatch(/injoignable/);
  });

  it("n'affiche que le commit lu et l'état : ni le reste de la réponse ni l'adresse", async () => {
    reponses = [sante(ANCIEN), sante(COMMIT)];
    const result = await run([origin, COMMIT]);
    expect(result.output).not.toContain("9.8.7-temoin");
    expect(result.output).not.toContain("version");
    expect(result.output).not.toContain("127.0.0.1");
  });

  it("sans adresse ou sans commit : échoue sans rien appeler", async () => {
    expect((await run([origin])).code).toBe(2);
    expect((await run(["", COMMIT])).code).toBe(2);
    expect(recues).toEqual([]);
  });
});
