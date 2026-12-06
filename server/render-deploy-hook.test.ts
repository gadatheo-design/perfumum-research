/**
 * Déploiement automatique sur Render (lot E0).
 *
 * `.github/scripts/deployer-sur-render.sh` est appelé par le workflow « Image
 * Docker » une fois l'image de main publiée. Ce test le lance contre un faux
 * serveur local : aucune requête ne part vers Render.
 *
 * Demande bash et curl, présents sur les machines d'intégration continue.
 */
import { execFile } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const script = path.resolve(import.meta.dirname, "..", ".github", "scripts", "deployer-sur-render.sh");
const IMAGE = "ghcr.io/gadatheo-design/perfumum-research:sha-0123456789abcdef0123456789abcdef01234567";

type Received = { method: string; url: string };
const received: Received[] = [];
let answerWith = 200;
let server: http.Server;
let origin = "";

function run(args: string[], hookUrl?: string): Promise<{ code: number; output: string }> {
  // Environnement réduit : le test ne dépend pas d'un secret défini ailleurs.
  const env: NodeJS.ProcessEnv = { PATH: process.env.PATH };
  if (hookUrl !== undefined) env.RENDER_DEPLOY_HOOK_URL = hookUrl;
  return new Promise(resolve => {
    execFile("bash", [script, ...args], { env }, (error, stdout, stderr) => {
      const code = error ? (typeof error.code === "number" ? error.code : 1) : 0;
      resolve({ code, output: `${stdout}${stderr}` });
    });
  });
}

beforeAll(async () => {
  server = http.createServer((request, response) => {
    received.push({ method: request.method ?? "", url: request.url ?? "" });
    response.statusCode = answerWith;
    response.end('{"deploy":{"id":"dep-fictif"}}');
  });
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

beforeEach(() => {
  received.length = 0;
  answerWith = 200;
});

describe("deployer-sur-render.sh", () => {
  it("sans le secret : ne fait rien, et réussit", async () => {
    const result = await run([IMAGE]);
    expect(result.code).toBe(0);
    expect(result.output).toContain("aucun déploiement demandé");
    expect(received).toEqual([]);

    // Un secret vide (GitHub en donne un quand il n'existe pas) : pareil.
    expect((await run([IMAGE], "")).code).toBe(0);
    expect(received).toEqual([]);
  });

  it("avec le secret : appelle le hook, l'adresse de l'image encodée dans imgURL", async () => {
    const result = await run([IMAGE], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    expect(result.code).toBe(0);
    expect(received).toEqual([
      {
        method: "POST",
        url:
          "/deploy/srv-exemplefictif0000?key=CleFictive123&imgURL=" +
          "ghcr.io%2Fgadatheo-design%2Fperfumum-research%3Asha-0123456789abcdef0123456789abcdef01234567",
      },
    ]);
    // Ce que Render décodera est bien l'adresse de départ.
    expect(new URL(received[0].url, origin).searchParams.get("imgURL")).toBe(IMAGE);
  });

  it("une image désignée par son empreinte : « @ » et « : » sont encodés", async () => {
    const byDigest = "ghcr.io/gadatheo-design/perfumum-research@sha256:0123abcd";
    await run([byDigest], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    expect(received[0].url).toContain("imgURL=ghcr.io%2Fgadatheo-design%2Fperfumum-research%40sha256%3A0123abcd");
    expect(new URL(received[0].url, origin).searchParams.get("imgURL")).toBe(byDigest);
  });

  it("n'affiche ni l'adresse du hook ni sa clé", async () => {
    const accepted = await run([IMAGE], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    answerWith = 500;
    const refused = await run([IMAGE], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    for (const { output } of [accepted, refused]) {
      expect(output).not.toContain("CleFictive123");
      expect(output).not.toContain("srv-exemplefictif0000");
    }
  });

  it("Render refuse : le script échoue", async () => {
    answerWith = 404;
    const result = await run([IMAGE], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    expect(result.code).toBe(1);
    expect(result.output).toContain("HTTP 404");
  });

  it("sans adresse d'image : le script échoue sans rien appeler", async () => {
    const result = await run([], `${origin}/deploy/srv-exemplefictif0000?key=CleFictive123`);
    expect(result.code).not.toBe(0);
    expect(received).toEqual([]);
  });
});

describe("workflow « Image Docker »", () => {
  const workflow = fs.readFileSync(path.resolve(import.meta.dirname, "..", ".github", "workflows", "docker.yml"), "utf8");
  const deployJob = workflow.slice(workflow.indexOf("\n  deployer:"));

  it("le déploiement suit la publication, sur main seulement", () => {
    expect(workflow).toContain("\n  deployer:");
    expect(deployJob).toMatch(/\n {4}needs: build\n/);
    expect(deployJob).toMatch(/\n {4}if: github\.ref == 'refs\/heads\/main' && github\.event_name != 'pull_request'\n/);
    // Le garde-fou est attendu avant l'appel du hook.
    expect(deployJob.indexOf("attendre-garde-fou.sh")).toBeGreaterThan(0);
    expect(deployJob.indexOf("attendre-garde-fou.sh")).toBeLessThan(deployJob.indexOf("deployer-sur-render.sh"));
  });

  it("le secret n'est lu que par une variable d'environnement, jamais dans une commande", () => {
    const lines = workflow.split("\n").filter(line => line.includes("secrets.RENDER_DEPLOY_HOOK_URL"));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line.trim()).toBe("RENDER_DEPLOY_HOOK_URL: ${{ secrets.RENDER_DEPLOY_HOOK_URL }}");
    }
  });
});
