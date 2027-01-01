/**
 * Garde-fou du mode autonome (lot A, étape 5).
 *
 * Démarre le VRAI serveur compilé (`node dist/index.js`) en mode autonome,
 * sans aucune variable Manus, puis :
 *
 *   1. appelle chaque procédure de lecture sans argument, connecté en
 *      administrateur (les procédures réservées sont donc exécutées aussi) ;
 *   2. appelle les procédures qui passaient par Manus : géocodage,
 *      notification, modèle de langage ;
 *   3. rend chaque page de carte dans un vrai navigateur (Chromium) ;
 *   4. ouvre les pages qui plantaient à l'essai du 16.11.2026 (lot E0) et
 *      celles qui y étaient en erreur de procédure (lot E) : aucune erreur
 *      dans la console du navigateur.
 *
 * Toute requête sortante est interceptée — côté serveur par
 * server/test-support/outbound-recorder.mjs (au niveau des connexions),
 * côté navigateur par Playwright — et le test échoue s'il y en a une vers
 * un domaine contenant « manus », « forge » ou « butterfly-effect ».
 * Aucune requête ne quitte réellement la machine : les tuiles de carte
 * reçoivent une image vide, tout le reste est refusé.
 *
 * Ce test ne juge pas les réponses des procédures (c'est le rôle du test de
 * fumée, server/api-smoke.test.ts) : il regarde où le site essaie d'aller.
 *
 * Préalables :
 *   - une base de test chargée (`pnpm test:db:load`), dont le nom finit par
 *     « _test » : la connexion administrateur y écrit une ligne ;
 *   - le site compilé en mode autonome (`pnpm build:standalone`) ;
 *   - Chromium pour playwright-core (`pnpm exec playwright-core install
 *     chromium`, ou PLAYWRIGHT_BROWSERS_PATH déjà fourni par la machine).
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:standalone
 * GARDE_FOU_ARTEFACTS=<dossier> y dépose une capture par carte et un résumé.
 */
import { spawn, type ChildProcess } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { hashPassword } from "./_core/localAuth";
import { classifyTrpcPath } from "./_core/rateLimiter";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { AI_PROCEDURES } from "./test-support/ai-procedures";
import { firstRouteFor, readRedirectTable, routesDuSite } from "./test-support/client-routes";
import { adresseDExemple, defautDe, pagesGardees, type Compte, type PageGardee } from "./test-support/pages-gardees";
import { estGardee, lirePlan, motif, RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN, type LignePlan } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const dist = path.join(root, "dist");

/** Domaines interdits : le relais et les services de Manus. */
const FORBIDDEN_HOST = /manus|forge|butterfly-effect/i;

/** Variables que le site autonome ne doit pas recevoir. */
const MANUS_VARIABLES =
  /^(BUILT_IN_FORGE_|VITE_FRONTEND_FORGE_|VITE_APP_ID$|VITE_OAUTH_|OAUTH_SERVER_URL$|OWNER_OPEN_ID$|OWNER_NAME$|VITE_ANALYTICS_|MANUS_)/;

const TILE_HOST = "tile.openstreetmap.org";
// Image PNG transparente d'un pixel, servie à la place des tuiles.
const EMPTY_TILE = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64"
);

type MapPage = {
  /** Fichier porté de Google Maps vers Leaflet, ou déjà en Leaflet. */
  file: string;
  url: string;
  /** Onglet ou bouton à actionner pour faire apparaître la carte. */
  reveal?: { role: "tab" | "button"; name: RegExp };
  /** Faux si un clic sur un marqueur ouvre un panneau de la page, pas une fenêtre de la carte. */
  popup?: false;
  /** Nombre minimal de formes dessinées (marqueurs ronds et polygones). */
  minShapes?: number;
  /** Texte attendu dans la fenêtre ouverte au clic. */
  popupText?: string;
};

/**
 * Une entrée par fichier de carte. `TerroirMap.tsx` n'y est pas : aucune
 * page ne le monte (vérifié plus bas) ; le jour où une page l'importe, sa
 * route s'ajoute ici.
 */
const MAP_PAGES: MapPage[] = [
  { file: "pages/CarteTerroirsRecherche.tsx", url: "/carte-terroirs-recherche" },
  {
    file: "pages/CarteVarietes.tsx",
    url: "/carte-varietes",
    popupText: "Position approximative : centre du pays ou de la région indiqués",
  },
  { file: "pages/CarteInteractiveTerroirs.tsx", url: "/carte-interactive-terroirs" },
  { file: "pages/CartePlantesGPS.tsx", url: "/carte-plantes-gps" },
  // Lot E, étapes 3 et 5 : /admin/europeana-map et /europeana-map redirigent vers /carte-europeana, où la carte est servie.
  { file: "pages/admin/EuropeanaMap.tsx", url: "/carte-europeana" },
  { file: "pages/CarteOrigines.tsx", url: "/carte-origines-molecules" }, // /outils/carte-origines jusqu'à l'étape 5 du lot E
  // Lot E, étape 4 : la page de sourcing est servie sous /admin ; /sourcing-hub y redirige.
  { file: "pages/SourcingHub.tsx", url: "/admin/sourcing", reveal: { role: "button", name: /carte/i } },
  { file: "pages/CarteTerroirsPlantes.tsx", url: "/carte-terroirs-plantes" },
  { file: "pages/PatrimoineMenace.tsx", url: "/patrimoine-menace", reveal: { role: "button", name: /afficher la carte/i }, minShapes: 5 },
  { file: "pages/GhostVarietiesExplorer.tsx", url: "/herbier-des-disparus", reveal: { role: "button", name: /vue carte/i }, popup: false },
  // Lot E, étape 1 : cette entrée ouvrait /terroirs, qui affichait l'Atlas des plantes (PlantsHub) et
  // sa carte (CarteContent, ligne suivante) : TerroirsMap n'était pas rendue. Seule la page Terroirs
  // la monte, à /anciennes/terroirs (/terroirs-legacy jusqu'à l'étape 5). Un clic sur un marqueur y ouvre une fiche de la page.
  { file: "components/TerroirsMap.tsx", url: "/anciennes/terroirs", reveal: { role: "tab", name: /carte/i }, popup: false },
  { file: "components/content/CarteContent.tsx", url: "/plantes?tab=carte", reveal: { role: "tab", name: /carte/i } },
  { file: "components/TerroirMapLeaflet.tsx", url: "/carte-terroirs", popup: false },
];

type Outbound = { via: string; host: string; port?: number; url?: string; userAgent?: string | null };
type PageReport = {
  file: string;
  url: string;
  tiles: number;
  markers: number;
  shapes: number;
  popup: boolean | null;
  errors: string[];
};

const databaseUrl = process.env.DATABASE_URL ?? "";
const artefacts = process.env.GARDE_FOU_ARTEFACTS ? path.resolve(process.env.GARDE_FOU_ARTEFACTS) : null;
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-garde-fou-"));
const outboundLog = path.join(workDir, "sorties-serveur.jsonl");
const ADMIN_EMAIL = "garde-fou@exemple.test";
const ADMIN_PASSWORD = crypto.randomBytes(18).toString("base64url");

let server: ChildProcess | null = null;
let serverOutput = "";
let baseUrl = "";
let cookie = "";
let browser: Browser | null = null;
let context: BrowserContext | null = null;
const browserOutbound: Outbound[] = [];
const pageReports: PageReport[] = [];
const crashPageReports: Array<{
  url: string;
  onglets: string[];
  ecranErreur: string | null;
  console: string[];
  sourceInjoignableDite: boolean;
  miseEnPageCommune: boolean;
}> = [];
const procedureCodes: Record<string, number> = {};
const procedureFailures: string[] = [];

/**
 * Trois cartes ne placent un marqueur que si le lieu enregistré figure dans
 * une table de lieux connus (client/src/lib/placeCoordinates.ts). Les valeurs
 * synthétiques de la base de test (« country-1 ») n'y figurent pas : le temps
 * du test, une ligne de chaque table reçoit un lieu relevé dans la vraie base
 * et que les cartes ne savaient pas placer avant le 03.12, puis retrouve sa
 * valeur. De même, deux zones géographiques reçoivent un contour (la base de
 * test n'en sème aucun), une dans chacune des deux formes de la vraie base,
 * pour que PatrimoineMenace dessine deux polygones. Les dernières entrées
 * servent aux pages du lot E0 (voir plus bas).
 */
const KNOWN_PLACES = [
  { table: "plant_varieties", column: "country_of_origin", value: "Colombia", row: 0 }, // CarteVarietes
  { table: "extended_suppliers", column: "country", value: "Chypre", row: 0 }, // SourcingHub
  { table: "ghost_varieties", column: "last_documented_location", value: "Vallée de la Bekaa, Liban", row: 0 }, // GhostVarietiesExplorer
  {
    table: "geographic_zones", // PatrimoineMenace : liste de { lat, lng }
    column: "coordinates",
    value: JSON.stringify([{ lat: 0, lng: 0 }, { lat: 4, lng: 0 }, { lat: 4, lng: 4 }, { lat: 0, lng: 4 }]),
    row: 0,
  },
  {
    table: "geographic_zones", // PatrimoineMenace : objet Polygon, paires [latitude, longitude]
    column: "coordinates",
    value: JSON.stringify({ type: "Polygon", coordinates: [[[6, 6], [9, 6], [9, 9], [6, 9], [6, 6]]] }),
    row: 1,
  },
  // Lot E0 — deux pages ne plantaient qu'avec des données que la base de
  // test ne sème pas. /terpene-profiles présélectionne Basma, Latakia et
  // Perique : sans l'un de ces noms, ni le radar ni le tableau n'ont de ligne.
  { table: "landrace_terpene_profiles", column: "landrace_name", value: "Basma", row: 0 },
  // /landraces affiche la colonne JSON dominant_terpenes telle quelle : la
  // base de test y sème « [] ». Deux formes possibles dans la vraie base.
  {
    table: "cannabis_landraces",
    column: "dominant_terpenes",
    value: JSON.stringify([{ name: "Myrcène", percentage: 0.45 }, { name: "Limonène", percentage: 0.12 }]),
    row: 0,
  },
  { table: "cannabis_landraces", column: "dominant_terpenes", value: JSON.stringify({ "β-Caryophyllène": 0.18, Linalol: 0.15 }), row: 1 },
  // Suite du 06.12 — la forme relevée sur la copie de la vraie base : un objet
  // « nom du terpène → nombre entier », dont l'unité n'est pas connue.
  { table: "cannabis_landraces", column: "dominant_terpenes", value: JSON.stringify({ myrcene: 45, caryophyllene: 20, limonene: 12 }), row: 2 },
] as const;
const restoreStatements: Array<{ sql: string; params: unknown[] }> = [];

async function useKnownPlaces(): Promise<void> {
  await withMysqlConnection(async connection => {
    for (const { table, column, value, row: offset } of KNOWN_PLACES) {
      const [rows] = await connection.query(
        `SELECT id, \`${column}\` AS previous FROM \`${table}\` ORDER BY id LIMIT 1 OFFSET ${Number(offset)}`
      );
      const row = (rows as Array<{ id: number; previous: unknown }>)[0];
      if (!row) continue;
      // Une colonne JSON revient déjà lue : elle repart en texte.
      const previous = row.previous !== null && typeof row.previous === "object" ? JSON.stringify(row.previous) : row.previous;
      restoreStatements.push({ sql: `UPDATE \`${table}\` SET \`${column}\` = ? WHERE id = ?`, params: [previous, row.id] });
      await connection.query(`UPDATE \`${table}\` SET \`${column}\` = ? WHERE id = ?`, [value, row.id]);
    }
  });
}

async function restorePlaces(): Promise<void> {
  if (restoreStatements.length === 0) return;
  await withMysqlConnection(async connection => {
    for (const { sql, params } of restoreStatements.splice(0)) await connection.query(sql, params);
  });
}

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as net.AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

function serverOutbound(): Outbound[] {
  if (!fs.existsSync(outboundLog)) return [];
  return fs
    .readFileSync(outboundLog, "utf8")
    .split("\n")
    .filter(Boolean)
    .map(line => JSON.parse(line) as Outbound);
}

async function waitForHealth(deadlineMs: number): Promise<void> {
  const deadline = Date.now() + deadlineMs;
  for (;;) {
    if (server?.exitCode !== null && server?.exitCode !== undefined) {
      throw new Error(`Le serveur s'est arrêté au démarrage (code ${server.exitCode}).\n${serverOutput.slice(-2000)}`);
    }
    try {
      const response = await fetch(`${baseUrl}/healthz`, { signal: AbortSignal.timeout(2000) });
      if (response.ok) return;
    } catch {
      // pas encore prêt
    }
    if (Date.now() > deadline) throw new Error(`Le serveur ne répond pas sur /healthz.\n${serverOutput.slice(-2000)}`);
    await new Promise(resolve => setTimeout(resolve, 300));
  }
}

type TrpcEnvelope = { result?: { data?: { json?: unknown } }; error?: { json?: { message?: string; data?: { code?: string; httpStatus?: number } } } };

function codeOf(envelope: TrpcEnvelope): string {
  if (envelope.error) return envelope.error.json?.data?.code ?? "ERREUR";
  return "OK";
}

async function trpcBatchQuery(names: string[]): Promise<TrpcEnvelope[]> {
  const response = await fetch(`${baseUrl}/api/trpc/${names.join(",")}?batch=1&input=${encodeURIComponent("{}")}`, {
    headers: { cookie },
    signal: AbortSignal.timeout(180_000),
  });
  const body = (await response.json()) as TrpcEnvelope[] | TrpcEnvelope;
  // Un refus global (quota, par exemple) revient sans tableau.
  return Array.isArray(body) ? body : names.map(() => body);
}

async function trpcCall(procedurePath: string, type: "query" | "mutation", input: unknown): Promise<{ status: number; body: TrpcEnvelope }> {
  const encoded = JSON.stringify({ json: input });
  const response =
    type === "query"
      ? await fetch(`${baseUrl}/api/trpc/${procedurePath}?input=${encodeURIComponent(encoded)}`, {
          headers: { cookie },
          signal: AbortSignal.timeout(120_000),
        })
      : await fetch(`${baseUrl}/api/trpc/${procedurePath}`, {
          method: "POST",
          headers: { cookie, "content-type": "application/json" },
          body: encoded,
          signal: AbortSignal.timeout(120_000),
        });
  return { status: response.status, body: (await response.json()) as TrpcEnvelope };
}

function allQueries(): string[] {
  const procedures = (appRouter as unknown as { _def: { procedures: Record<string, { _def: { type: string } }> } })._def.procedures;
  return Object.entries(procedures)
    .filter(([, procedure]) => procedure._def.type === "query")
    .map(([name]) => name)
    .sort();
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function filesUnder(dir: string, pattern: RegExp, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) filesUnder(full, pattern, out);
    else if (pattern.test(entry.name)) out.push(full);
  }
  return out;
}

beforeAll(async () => {
  if (!databaseUrl) throw new Error("DATABASE_URL manquant : ce test demande la base de test (pnpm test:db:load).");
  const dbName = decodeURIComponent(new URL(databaseUrl).pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : la base « ${dbName} » ne se termine pas par « _test ».`);
  for (const needed of [path.join(dist, "index.js"), path.join(dist, "public", "index.html")]) {
    if (!fs.existsSync(needed)) {
      throw new Error(`${path.relative(root, needed)} est absent : lancer « pnpm build:standalone » avant ce test.`);
    }
  }

  await useKnownPlaces();

  const port = await freePort();
  baseUrl = `http://127.0.0.1:${port}`;

  // Environnement du serveur : construit à la main, pour qu'aucune variable
  // de la machine (et surtout aucune variable Manus) ne s'y glisse. Ni
  // LLM_PROVIDER, ni NOTIFICATION_PROVIDER, ni STORAGE_PROVIDER : le test
  // porte sur les valeurs par défaut du mode autonome, le cas le moins
  // favorable.
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? "",
    HOME: process.env.HOME ?? workDir,
    LANG: process.env.LANG ?? "C.UTF-8",
    NODE_ENV: "production",
    PERFUMUM_PLATFORM: "standalone",
    PORT: String(port),
    DATABASE_URL: databaseUrl,
    JWT_SECRET: crypto.randomBytes(36).toString("base64"),
    ADMIN_EMAIL,
    ADMIN_PASSWORD_HASH: hashPassword(ADMIN_PASSWORD),
    LOG_LEVEL: "warn",
    // Comme sur Render (docs/DEPLOIEMENT.md) : un proxy de confiance. Le
    // balayage des pages gardées (lot E, étape 1 bis) donne à chaque page sa
    // propre adresse dans X-Forwarded-For, pour que 400 pages ouvertes à la
    // suite ne se heurtent pas au limiteur de débit. Les autres tests
    // n'envoient pas cet en-tête : leur adresse reste celle de la machine.
    TRUST_PROXY: "1",
    NODE_OPTIONS: `--import=${path.join(root, "server", "test-support", "outbound-recorder.mjs")}`,
    GARDE_FOU_OUTBOUND_LOG: outboundLog,
  };
  expect(Object.keys(env).filter(name => MANUS_VARIABLES.test(name))).toEqual([]);

  server = spawn(process.execPath, [path.join(dist, "index.js")], { cwd: root, env, stdio: ["ignore", "pipe", "pipe"] });
  const keep = (chunk: Buffer) => {
    serverOutput = (serverOutput + chunk.toString("utf8")).slice(-20_000);
  };
  server.stdout?.on("data", keep);
  server.stderr?.on("data", keep);
  await waitForHealth(60_000);

  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  if (!login.ok) throw new Error(`Connexion administrateur refusée (${login.status}) : ${await login.text()}`);
  cookie = (login.headers.getSetCookie?.() ?? []).map(value => value.split(";")[0]).join("; ");
  if (!cookie) throw new Error("La connexion n'a pas rendu de cookie de session.");

  browser = await chromium.launch();
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  await context.addCookies(
    cookie.split("; ").map(pair => {
      const index = pair.indexOf("=");
      return { name: pair.slice(0, index), value: pair.slice(index + 1), url: baseUrl };
    })
  );
  // Aucune requête du navigateur ne sort : le site reçoit ses propres
  // fichiers, les tuiles reçoivent une image vide, le reste est refusé.
  await context.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
    if (url.hostname === TILE_HOST && !FORBIDDEN_HOST.test(url.hostname)) {
      return route.fulfill({ status: 200, contentType: "image/png", body: EMPTY_TILE });
    }
    return route.abort("blockedbyclient");
  });
}, 120_000);

afterAll(async () => {
  await context?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  if (server && server.exitCode === null) {
    server.kill("SIGTERM");
    await new Promise(resolve => {
      const timer = setTimeout(() => {
        server?.kill("SIGKILL");
        resolve(null);
      }, 12_000);
      server?.once("exit", () => {
        clearTimeout(timer);
        resolve(null);
      });
    });
  }
  await restorePlaces().catch(error => console.error("Base de test : lieux non rétablis, relancer pnpm test:db:load.", error));
  await closeAllPools().catch(() => undefined);
  if (artefacts) {
    fs.mkdirSync(artefacts, { recursive: true });
    const hosts = (list: Outbound[]) => {
      const count: Record<string, number> = {};
      for (const entry of list) count[entry.host] = (count[entry.host] ?? 0) + 1;
      return count;
    };
    fs.writeFileSync(
      path.join(artefacts, "resume.json"),
      JSON.stringify(
        {
          procedures: procedureCodes,
          proceduresEnErreur500: procedureFailures,
          sortiesServeur: hosts(serverOutbound()),
          sortiesNavigateur: hosts(browserOutbound),
          cartes: pageReports,
          pagesLotE0: crashPageReports,
        },
        null,
        2
      )
    );
  }
  fs.rmSync(workDir, { recursive: true, force: true });
}, 30_000);

describe("mode autonome, sans aucune variable Manus", () => {
  it("le client compilé ne contient aucune adresse du relais Manus ni de Google Maps", () => {
    const offenders: string[] = [];
    for (const file of filesUnder(path.join(dist, "public"), /\.(js|html|css)$/)) {
      const source = fs.readFileSync(file, "utf8");
      const found = new Set<string>();
      for (const match of source.matchAll(/https?:\/\/[a-z0-9.-]*(?:forge|butterfly-effect)[a-z0-9.-]*/gi)) found.add(match[0]);
      for (const match of source.matchAll(/VITE_FRONTEND_FORGE[A-Z_]*|maps\/api\/js|maps\.googleapis\.com/g)) found.add(match[0]);
      if (found.size > 0) offenders.push(`${path.relative(dist, file)} : ${[...found].join(", ")}`);
    }
    expect(offenders).toEqual([]);
  });

  it("par défaut : modèle de langage, notifications et stockage désactivés, cartes et géocodage actifs", async () => {
    const { body } = await trpcCall("system.services", "query", undefined);
    const data = body.result?.data?.json as { platform: string; services: Array<{ key: string; state: string; provider: string }> };
    expect(data.platform).toBe("standalone");
    const state = Object.fromEntries(data.services.map(service => [service.key, `${service.provider}:${service.state}`]));
    expect(state.llm).toBe("disabled:disabled");
    expect(state.notifications).toBe("disabled:disabled");
    expect(state.maps).toBe("leaflet:active");
    expect(state.geocoding).toBe("nominatim:active");
    expect(state.imageGeneration).toBe("aucun:disabled");
    // STORAGE_PROVIDER absent : désactivé, comme le modèle de langage.
    expect(state.storage).toBe("disabled:disabled");
  });

  it(
    "chaque procédure de lecture, appelée sans argument",
    async () => {
      const names = allQueries();
      expect(names.length).toBeGreaterThan(900);

      const missing: string[] = [];
      // Par classe de débit, en appels groupés : le limiteur compte les
      // requêtes HTTP, et un appel groupé prend la classe la plus stricte.
      for (const rateClass of ["generale", "lourde"] as const) {
        const group = names.filter(name => classifyTrpcPath(`/${name}`) === rateClass);
        for (const batch of chunks(group, 25)) {
          const results = await trpcBatchQuery(batch);
          batch.forEach((name, index) => {
            const envelope = results[index];
            if (!envelope) return missing.push(name);
            const code = codeOf(envelope);
            procedureCodes[code] = (procedureCodes[code] ?? 0) + 1;
            if (code === "INTERNAL_SERVER_ERROR") procedureFailures.push(`${name} : ${envelope.error?.json?.message ?? ""}`.slice(0, 300));
          });
        }
      }

      // Chaque procédure a répondu, et le serveur est toujours debout.
      expect(missing).toEqual([]);
      expect(procedureCodes.TOO_MANY_REQUESTS ?? 0).toBe(0);
      expect(server?.exitCode).toBeNull();
      expect((await fetch(`${baseUrl}/healthz`)).ok).toBe(true);
    },
    900_000
  );

  it("géocodage : Nominatim, avec le User-Agent de l'application, et rien vers Manus", async () => {
    const before = serverOutbound().length;
    const single = await trpcCall("geographicOrigins.geocode", "mutation", { id: 1, address: "Grasse, France" });
    // Le réseau est coupé : erreur typée, pas une erreur 500.
    expect(single.status).toBe(503);
    expect(codeOf(single.body)).toBe("SERVICE_UNAVAILABLE");

    const batch = await trpcCall("geographicOrigins.geocodeBatch", "mutation", {});
    expect(batch.status).toBe(200);

    const attempts = serverOutbound().slice(before);
    const viaFetch = attempts.filter(entry => entry.via === "fetch");
    expect(viaFetch.length).toBeGreaterThan(0);
    for (const attempt of attempts) expect(attempt.host).toBe("nominatim.openstreetmap.org");
    for (const attempt of viaFetch) {
      expect(attempt.url).toBe("https://nominatim.openstreetmap.org/search");
      expect(attempt.userAgent ?? "").toMatch(/^PERFUMUM-Research\//);
    }
  }, 120_000);

  it("notification : écrite dans le journal, rien n'est envoyé", async () => {
    const before = serverOutbound().length;
    const { status } = await trpcCall("system.notifyOwner", "mutation", { title: "Garde-fou", content: "Essai" });
    expect(status).toBe(200);
    expect(serverOutbound().slice(before)).toEqual([]);
  });

  it.each(AI_PROCEDURES)("IA désactivée : $path répond 412 PRECONDITION_FAILED", async ({ path: procedurePath, type, input }) => {
    const before = serverOutbound().length;
    const { status, body } = await trpcCall(procedurePath, type, input);
    expect(status).toBe(412);
    expect(codeOf(body)).toBe("PRECONDITION_FAILED");
    expect(body.error?.json?.message).toBe("Fonction d'IA désactivée sur cette installation");
    expect(serverOutbound().slice(before)).toEqual([]);
  });
});

async function openMap(page: Page, entry: MapPage): Promise<void> {
  await page.goto(`${baseUrl}${entry.url}`, { waitUntil: "domcontentloaded" });
  const map = page.locator(".leaflet-container").first();
  if (entry.reveal) {
    const control = page.getByRole(entry.reveal.role, { name: entry.reveal.name }).first();
    await control.waitFor({ state: "visible", timeout: 30_000 });
    // La carte peut déjà être affichée (onglet ouvert par l'adresse).
    if (!(await map.isVisible().catch(() => false))) await control.click();
  }
  await map.waitFor({ state: "visible", timeout: 30_000 });
}

describe("chaque page de carte se rend, sans rien demander à Manus ni à Google", () => {
  it.each(MAP_PAGES)(
    "$url ($file)",
    async entry => {
      const page = await context!.newPage();
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      const outboundBefore = browserOutbound.length;
      try {
        await openMap(page, entry);

        const map = page.locator(".leaflet-container").first();
        // Un onglet qui s'ouvre donne sa taille à la carte en plusieurs temps.
        await expect
          .poll(async () => Math.min((await map.boundingBox())?.width ?? 0, (await map.boundingBox())?.height ?? 0), { timeout: 15_000 })
          .toBeGreaterThan(200);

        // Fond de carte : des tuiles demandées à OpenStreetMap et affichées.
        await page.locator(".leaflet-tile-loaded").first().waitFor({ state: "attached", timeout: 30_000 });
        const tileRequests = browserOutbound.slice(outboundBefore).filter(entry => entry.host === TILE_HOST);
        expect(tileRequests.length).toBeGreaterThan(0);
        for (const request of tileRequests) expect(request.url).toMatch(/^https:\/\/tile\.openstreetmap\.org\/\d+\/\d+\/\d+\.png$/);

        // Attribution exigée par la politique d'usage des tuiles.
        const attribution = page.locator(".leaflet-control-attribution").first();
        await expect.poll(() => attribution.innerText()).toContain("OpenStreetMap");
        expect(await attribution.locator('a[href="https://www.openstreetmap.org/copyright"]').count()).toBe(1);

        // Laisse arriver les données, puis compte ce qui est posé.
        await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
        await page.waitForTimeout(500);
        const markers = await page.locator(".leaflet-marker-pane .leaflet-marker-icon").count();
        const shapes = await page.locator(".leaflet-overlay-pane path.leaflet-interactive").count();

        // Un clic sur le premier marqueur ne doit rien casser ; on note si
        // une fenêtre s'ouvre.
        let popup: boolean | null = null;
        const firstMarker = page
          .locator(".leaflet-marker-pane .leaflet-marker-icon:not(.marker-cluster), .leaflet-overlay-pane path.leaflet-interactive")
          .first();
        if ((await firstMarker.count()) > 0) {
          // Un marqueur HTML (`htmlMarker`) est une boîte de taille nulle : ce que le visiteur voit et
          // clique est son contenu. Jusqu'à l'étape 7 du lot E, mobile-touch.css donnait à cette boîte
          // 44 px de côté, à la souris aussi : le clic du test tombait dans ce carré invisible, à côté
          // de la pastille. Il vise maintenant ce qui est affiché.
          const boite = await firstMarker.boundingBox();
          const contenu = firstMarker.locator("> *").first();
          const cible = boite && boite.width > 0 && boite.height > 0 ? firstMarker : (await contenu.count()) > 0 ? contenu : firstMarker;
          await cible.click({ force: true, timeout: 5000 }).catch(() => undefined);
          await page.waitForTimeout(400);
          popup = (await page.locator(".leaflet-popup").count()) > 0;
        }

        if (artefacts) {
          fs.mkdirSync(artefacts, { recursive: true });
          const name = entry.url.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
          await page.screenshot({ path: path.join(artefacts, `${name}.png`) });
        }
        pageReports.push({ file: entry.file, url: entry.url, tiles: tileRequests.length, markers, shapes, popup, errors });

        // Les données de la base de test se voient sur la carte, et un clic
        // sur un marqueur ouvre sa fenêtre.
        expect(markers + shapes).toBeGreaterThan(0);
        if (entry.minShapes) expect(shapes).toBeGreaterThanOrEqual(entry.minShapes);
        if (entry.popup !== false) expect(popup).toBe(true);
        if (entry.popupText) expect(await page.locator(".leaflet-popup").first().innerText()).toContain(entry.popupText);

        expect(await page.getByText("An unexpected error occurred.").count()).toBe(0);
        expect(errors).toEqual([]);
        // Rien, sur cette page, n'est allé chercher Manus ou Google Maps.
        const forbidden = browserOutbound
          .slice(outboundBefore)
          .filter(request => FORBIDDEN_HOST.test(request.host) || /maps\.googleapis\.com|maps\.gstatic\.com/.test(request.host));
        expect(forbidden).toEqual([]);
      } finally {
        await page.close();
      }
    },
    120_000
  );

  it("TerroirMap.tsx n'est monté par aucune page (sinon, ajouter sa route à MAP_PAGES)", () => {
    const importers = filesUnder(path.join(root, "client", "src"), /\.(ts|tsx)$/).filter(file => {
      if (file.endsWith(path.join("components", "TerroirMap.tsx"))) return false;
      return /from\s+["'](@\/components\/TerroirMap|\.\/TerroirMap|\.\.\/components\/TerroirMap)["']/.test(fs.readFileSync(file, "utf8"));
    });
    expect(importers.map(file => path.relative(root, file))).toEqual([]);
  });
});

/**
 * Lot E0 — les huit pages qui plantaient à l'essai du 16.11.2026. Chacune
 * doit s'ouvrir, onglets compris, sans erreur dans la console du navigateur :
 * ni exception, ni `console.error`, ni écran « An unexpected error
 * occurred. ». /recipe-network ne plante qu'au-delà de 100 nœuds, que la
 * base de test n'atteint pas : server/recipe-network.test.ts s'en charge.
 * Les ressources que ce test refuse lui-même (tout ce qui sort de la
 * machine) ne comptent pas : Chromium les signale par « Failed to load
 * resource », sans que la page y soit pour rien.
 */
const CRASH_PAGES = [
  "/reseau-recettes", // /recipe-network jusqu'à l'étape 5 du lot E
  "/protocoles",
  "/landraces-cannabis", // /landraces jusqu'à l'étape 5
  "/heatmap-correlations",
  "/reseau-axes",
  "/profils-terpeniques", // /terpene-profiles le 16.11 ; elle y redirige depuis l'étape 3 du lot E
  "/reseau-plantes-terroirs",
  "/graphe-relations",
  // Suite du 06.12 — pannes relevées sur la base de test par la session du lot E,
  // et la fiche d'une landrace, relevée par le lot E0. Les fiches prennent une
  // ligne de la base de test (identifiant 1, « slug-1 »).
  "/inventory-dashboard",
  "/tableau-inventaire",
  "/stock-dashboard",
  "/ms-spectra",
  "/spectres-masse",
  "/mass-spectrometry",
  "/recette/1",
  "/galerie",
  "/gallery",
  "/admin/liaison-cigarillos-molecules",
  "/molecule/1",
  "/landraces-cannabis/slug-1",
  // Lot E, étape 7 c — deux pages qui lisaient une colonne de texte comme un
  // tableau JSON. La base de test y porte un texte quelconque
  // (« cross_storyline_ids-1 », « climatic_axis-1 ») : la page doit s'ouvrir
  // quand même. Sur la vraie base du 14.11, aucune valeur n'est fautive.
  "/fils-narratifs/slug-1",
  "/admin/san-andres/echantillons/1/modifier",
] as const;

/**
 * Suite du 06.12 — erreurs attendues, page par page. Le garde-fou coupe le
 * réseau du serveur : une source externe est donc injoignable, et la
 * procédure doit le dire par une erreur typée (503 SERVICE_UNAVAILABLE),
 * jamais par une erreur 500. Le navigateur note la réponse 503 et le client
 * l'écrit dans la console : ces deux lignes-là, et elles seules, sont
 * admises. En échange, la page doit dire que la source est injoignable.
 */
const EXPECTED_ERRORS: Record<string, { console: RegExp[]; text: string }> = {
  "/molecule/1": {
    console: [
      /^console\.error : Failed to load resource: the server responded with a status of 503 \(Service Unavailable\) — \/api\/trpc\/bibliographySources\.getPubChemLiterature$/,
      /^console\.error : \[API Query Error\] TRPCClientError: PubChem est injoignable/,
    ],
    text: "PubChem est injoignable",
  },
};

/** Chemin d'une ressource du site, sans ses arguments (`/api/trpc/a.b,c.d`). */
function resourcePath(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname).slice(0, 300);
  } catch {
    return url.slice(0, 300);
  }
}

/** Exceptions et `console.error` d'une page, au fil de l'eau. */
function consoleErrorsOf(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(`exception : ${error.message}`));
  page.on("console", message => {
    if (message.type() !== "error") return;
    // Refus du test lui-même, pas de la page (voir context.route).
    if (/^Failed to load resource: net::ERR_(BLOCKED_BY_CLIENT|FAILED)/.test(message.text())) {
      const source = message.location().url;
      if (source && !source.startsWith(baseUrl)) return;
    }
    // Une réponse en erreur : dire laquelle, Chromium ne donne que le code.
    const failed = /^Failed to load resource/.test(message.text()) ? ` — ${resourcePath(message.location().url)}` : "";
    errors.push(`console.error : ${message.text()}${failed}`.slice(0, 600));
  });
  return errors;
}

/**
 * Ouvre une page et chacun de ses onglets ; rend l'écran d'erreur éventuel
 * et les messages de la console. Le détail part dans `resume.json`.
 *
 * Les erreurs attendues d'une page (`EXPECTED_ERRORS`) ne comptent pas ; en
 * échange, la page doit dire que sa source est injoignable
 * (`sourceInjoignableDite`, toujours vrai pour une page sans erreur attendue).
 */
async function openWithEveryTab(
  page: Page,
  url: string,
  prefix: string
): Promise<{ ecranErreur: string | null; console: string[]; sourceInjoignableDite: boolean }> {
  const errors = consoleErrorsOf(page);
  const opened: string[] = [];
  const response = await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  // Laisse arriver le code de la page et ses données.
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);

  // Puis chaque onglet de la page : une partie du contenu ne se rend
  // qu'une fois son onglet ouvert.
  const expected = EXPECTED_ERRORS[url];
  let said = expected ? (await page.getByText(expected.text).count()) > 0 : true;
  const tabs = await page.getByRole("tab").count();
  for (let index = 0; index < tabs; index++) {
    if ((await page.getByText("An unexpected error occurred.").count()) > 0) break;
    const tab = page.getByRole("tab").nth(index);
    opened.push((await tab.innerText().catch(() => "")).trim());
    await tab.click({ timeout: 5000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    // Le message peut n'être rendu que dans son onglet.
    if (expected && !said) said = (await page.getByText(expected.text).count()) > 0;
  }

  if (artefacts) {
    fs.mkdirSync(artefacts, { recursive: true });
    const name = url.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    await page.screenshot({ path: path.join(artefacts, `${prefix}-${name}.png`) });
  }

  // Une seule comparaison, pour que l'échec donne la cause : la
  // première ligne de l'écran d'erreur et les messages de la console.
  const crashed = (await page.getByText("An unexpected error occurred.").count()) > 0;
  const cause = crashed ? ((await page.locator("pre").first().innerText()).split("\n")[0] ?? "") : "";
  const unexpected = errors.filter(line => !expected?.console.some(pattern => pattern.test(line)));
  const report = { ecranErreur: crashed ? cause : null, console: unexpected, sourceInjoignableDite: said };
  // Certaines routes sont déclarées hors de la mise en page commune (ni
  // en-tête, ni <main>) : noté dans le résumé, pour le rapport.
  crashPageReports.push({ url, onglets: opened, ...report, miseEnPageCommune: (await page.locator("main").count()) > 0 });
  return report;
}

describe("lot E0 : les pages qui plantaient (16.11, puis 06.12) s'ouvrent sans erreur dans la console", () => {
  it.each(CRASH_PAGES.map(url => ({ url })))(
    "$url",
    async ({ url }) => {
      const page = await context!.newPage();
      try {
        expect(await openWithEveryTab(page, url, "e0")).toEqual({ ecranErreur: null, console: [], sourceInjoignableDite: true });
        // La page est bien rendue : elle a du texte, dans <main> quand il existe.
        // Le calme du réseau peut venir avant que la page ait rendu sa réponse
        // (vu en intégration continue le 11.12 : cinq pages encore sur leur
        // indicateur de chargement) : on relit, 15 s au plus.
        const texte = async () => {
          const main = page.locator("main");
          const rendered = (await main.count()) > 0 ? main.first() : page.locator("#root");
          return (await rendered.innerText()).trim().length;
        };
        await expect.poll(texte, { timeout: 15_000, interval: 250 }).toBeGreaterThan(0);
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

/**
 * Lot E, étape 0 — les cinq pages notées « erreur de procédure » à l'essai
 * du 16.11.2026, que personne n'avait rouvertes depuis le lot B. Une
 * procédure qui échoue se voit dans la console (« Failed to load resource »
 * sur une adresse du site) : la page doit s'ouvrir, onglets compris, sans
 * aucun message. Sur la base de test, connecté en administrateur.
 */
// /structures : la page était ouverte à /smiles le 16.11 ; /smiles y redirige depuis l'étape 3.
const PROCEDURE_PAGES = ["/admin/data-quality", "/conservation", "/graphe-familles-chimiques", "/reseau", "/structures"] as const;

describe("lot E : les pages en erreur de procédure le 16.11 s'ouvrent sans erreur dans la console", () => {
  it.each(PROCEDURE_PAGES.map(url => ({ url })))(
    "$url",
    async ({ url }) => {
      const page = await context!.newPage();
      try {
        expect(await openWithEveryTab(page, url, "e-procedure")).toEqual({ ecranErreur: null, console: [], sourceInjoignableDite: true });
        // La page a rendu son titre.
        expect((await page.locator("h1").first().innerText()).trim().length).toBeGreaterThan(0);
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

/**
 * Lot E0, ajout du 06.12.2026 — adresses qui n'affichaient pas leur page.
 *
 *   - /accords et /formules-reference redirigeaient vers /recettes-hub, qui
 *     n'a pas de route : elles doivent arriver sur /recettes, onglet ouvert ;
 *   - quatre outils redirigeaient vers le hub des outils, dont les cartes
 *     renvoient à ces mêmes adresses : chacun doit afficher sa page, à
 *     l'adresse demandée.
 *
 * Dans les deux cas, sans erreur dans la console.
 */
const REDIRECTED_TO_TAB = [
  { url: "/accords", path: "/recettes", tab: "accords", label: "Accords" },
  { url: "/formules-reference", path: "/recettes", tab: "formules", label: "Formules" },
  // Lot E, étape 1 : ces deux adresses affichaient l'Atlas des plantes sur son premier onglet.
  { url: "/terroirs", path: "/plantes", tab: "terroirs", label: "Terroirs" },
  { url: "/varietes", path: "/plantes", tab: "varietes", label: "Variétés" },
  // Lot E, étape 3 : la page des gammes est servie à /gammes, celle des outils à /outils. Les cinq
  // adresses de gamme ouvrent leur onglet ; l'ancienne adresse d'un hub garde l'onglet demandé.
  { url: "/gammes/petrichor", path: "/gammes", tab: "petrichor", label: "Pétrichor" },
  { url: "/gammes/volcanique", path: "/gammes", tab: "volcanique", label: "Volcanique" },
  { url: "/gammes/glaciaire", path: "/gammes", tab: "glaciaire", label: "Glaciaire" },
  { url: "/gammes/biolab", path: "/gammes", tab: "bio-lab", label: "Bio-Lab" },
  { url: "/gammes/mossi", path: "/gammes", tab: "mossi", label: "Mossi" },
  { url: "/gammes-hub?tab=volcanique", path: "/gammes", tab: "volcanique", label: "Volcanique" },
  { url: "/outils-hub?tab=calculateurs", path: "/outils", tab: "calculateurs", label: "Calculateurs" },
] as const;

const TOOL_PAGES = [
  { url: "/calculateur", title: "Calculateur de Proportions" },
  { url: "/outils/dilution", title: "Calculateur de Dilution" },
  { url: "/outils/calculateur-cout", title: "Calculateur de Coût" },
  { url: "/outils/generateur-formules", title: "Générateur de Formules" },
] as const;

async function openAndSettle(page: Page, url: string): Promise<void> {
  const response = await page.goto(`${baseUrl}${url}`, { waitUntil: "domcontentloaded" });
  expect(response?.status()).toBe(200);
  await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
  await page.waitForTimeout(1500);
  if (artefacts) {
    fs.mkdirSync(artefacts, { recursive: true });
    const name = url.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "");
    await page.screenshot({ path: path.join(artefacts, `e0-ajout-${name}.png`) });
  }
}

describe("lots E0 et E : une redirection arrive sur une page, onglet ouvert", () => {
  it.each(REDIRECTED_TO_TAB)(
    "$url",
    async ({ url, path: expectedPath, tab, label }) => {
      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, url);
        const arrived = new URL(page.url());
        const selected = await page
          .locator('[role="tab"][aria-selected="true"]')
          .first()
          .innerText({ timeout: 5000 })
          .catch(() => "(aucun onglet)");
        expect({
          adresse: arrived.pathname,
          onglet: arrived.searchParams.get("tab"),
          ongletOuvert: selected.includes(label),
          ecranErreur: (await page.getByText("An unexpected error occurred.").count()) > 0,
          console: errors,
        }).toEqual({ adresse: expectedPath, onglet: tab, ongletOuvert: true, ecranErreur: false, console: [] });
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

describe("lot E0, ajout : chaque outil affiche sa page, à son adresse", () => {
  it.each(TOOL_PAGES)(
    "$url",
    async ({ url, title }) => {
      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, url);
        const titles = (await page.locator("h1").allInnerTexts()).map(text => text.trim());
        expect({
          adresse: new URL(page.url()).pathname,
          titre: titles.some(text => text.includes(title)),
          ecranErreur: (await page.getByText("An unexpected error occurred.").count()) > 0,
          console: errors,
        }).toEqual({ adresse: url, titre: true, ecranErreur: false, console: [] });
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

/**
 * Lot E, étape 1 — l'en-tête et le pied de page du site, une fois chacun.
 *
 * Une page qui porte déjà son en-tête et que le routeur habille encore
 * (`LazyRoute`, `WithLayout`) les affiche deux fois ; une page qui n'en porte
 * pas et que le routeur n'habille pas n'en affiche aucun. Les adresses
 * ci-dessous sont celles que le brief du lot E et le rapport du lot E0
 * nomment ; le défaut touche d'autres pages (docs/RAPPORT-LOT-E.md).
 *
 * `filsAriane` : sur la page Molécules, un seul fil d'Ariane, celui de
 * l'en-tête.
 */
const ONE_HEADER_PAGES: Array<{ url: string; filsAriane?: number }> = [
  // Deux en-têtes le 06.12.
  { url: "/molecules", filsAriane: 1 },
  { url: "/hub-molecules" }, // /molecules-hub jusqu'à l'étape 5
  { url: "/recettes" },
  { url: "/outils" }, // /outils-hub jusqu'à l'étape 3
  { url: "/reseau-axes" },
  { url: "/graphe-relations" },
  // Aucun en-tête le 06.12.
  { url: "/resines-encens" },
  { url: "/plantes/par-molecule" },
  { url: "/carte-europeana" },
  { url: "/herbier-des-disparus/1" }, // /ghost-variety/1 jusqu'à l'étape 5
];

describe("lot E, étape 1 : un en-tête et un pied de page, ni plus ni moins", () => {
  it.each(ONE_HEADER_PAGES)(
    "$url",
    async ({ url, filsAriane }) => {
      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, url);
        const seen = await page.evaluate(() => ({
          // L'en-tête et le pied de page du site portent un repère ; une page peut avoir d'autres <header> et <footer>.
          entetes: document.querySelectorAll("[data-site-header]").length,
          pieds: document.querySelectorAll("[data-site-footer]").length,
          // Le fil d'Ariane de l'en-tête et celui que la page ajoute commencent tous deux par un lien vers l'accueil.
          // (La barre de navigation mobile, fixée en bas de l'écran, aussi : elle ne compte pas.)
          filsAriane: [...document.querySelectorAll("nav")].filter(
            nav => !nav.closest("header") && !nav.closest("footer") && !nav.classList.contains("fixed") && nav.querySelector('a[href="/"]')
          ).length,
        }));
        expect({
          adresse: new URL(page.url()).pathname,
          entetes: seen.entetes,
          pieds: seen.pieds,
          ...(filsAriane === undefined ? {} : { filsAriane: seen.filsAriane }),
          ecranErreur: (await page.getByText("An unexpected error occurred.").count()) > 0,
          console: errors,
        }).toEqual({
          adresse: url,
          entetes: 1,
          pieds: 1,
          ...(filsAriane === undefined ? {} : { filsAriane }),
          ecranErreur: false,
          console: [],
        });
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

/**
 * Lot E, étape 1 bis — chaque page gardée du plan du site affiche l'en-tête
 * du site une fois, son pied de page une fois, et un seul fil d'Ariane.
 *
 * Le défaut : la page porte son en-tête, et la route l'habille encore
 * (`LazyRoute`, `WithLayout`) ; ou la page ajoute son fil d'Ariane à celui de
 * l'en-tête. Le test ouvre chaque ligne gardée de docs/plan-du-site.tsv, à
 * l'adresse où elle est servie aujourd'hui. Une page d'administration peut
 * n'avoir ni en-tête ni pied de page du site (sa coquille relève du lot D) :
 * on y vérifie seulement qu'aucun n'est en double. Les exceptions, avec leur
 * raison, sont dans server/test-support/pages-gardees.ts.
 */
function compter(): Compte {
  const hors = (element: Element) => element.closest("[data-site-header], [data-site-footer]") !== null;
  const fils = new Set<Element>();
  for (const lien of document.querySelectorAll('a[href="/"]')) {
    if (hors(lien)) continue;
    const nav = lien.closest("nav");
    if (nav) {
      // La barre de navigation mobile, fixée en bas de l'écran, mène aussi à l'accueil.
      if (!nav.classList.contains("fixed") && !hors(nav)) fils.add(nav);
      continue;
    }
    // Un fil écrit à la main dans la page : un lien vers l'accueil, puis des chevrons.
    const boite = lien.parentElement?.closest("div, ol, ul");
    if (boite && (boite.textContent ?? "").length < 200 && boite.querySelector('svg[class*="chevron-right"]')) fils.add(boite);
  }
  return {
    entetes: document.querySelectorAll("[data-site-header]").length,
    pieds: document.querySelectorAll("[data-site-footer]").length,
    filsAriane: fils.size,
  };
}

async function compterSur(pageGardee: PageGardee, numero: number): Promise<string | null> {
  if (pageGardee.exception && !pageGardee.exception.attendu) return null;
  const page = await context!.newPage();
  try {
    // Une adresse par page, pour le limiteur de débit (TRUST_PROXY, plus haut).
    await page.setExtraHTTPHeaders({ "X-Forwarded-For": `10.77.${(numero >> 8) & 255}.${numero & 255}` });
    const response = await page.goto(`${baseUrl}${pageGardee.adresse}`, { waitUntil: "domcontentloaded" });
    if (response?.status() !== 200) return `${pageGardee.adresse} : réponse ${response?.status()}`;
    await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
    await page.waitForTimeout(500);
    // La page est ouverte là où elle est servie : l'adresse ne doit pas changer (aucune redirection).
    const arrivee = new URL(page.url()).pathname;
    if (arrivee !== pageGardee.adresse) return `${pageGardee.adresse} : l'adresse devient ${arrivee}`;
    // Le calme du réseau peut venir avant que la page ait rendu sa réponse (vu
    // en intégration continue le 11.12 : un pied de page pas encore là). Tant
    // que le compte est en défaut, on relit, 10 s au plus ; une fois conforme,
    // une dernière lecture 500 ms plus tard, pour qu'un doublon rendu en retard
    // se voie encore.
    let defaut = defautDe(pageGardee, await page.evaluate(compter));
    const limite = Date.now() + 10_000;
    while (defaut !== null && Date.now() < limite) {
      await page.waitForTimeout(250);
      defaut = defautDe(pageGardee, await page.evaluate(compter));
    }
    if (defaut === null) {
      await page.waitForTimeout(500);
      defaut = defautDe(pageGardee, await page.evaluate(compter));
    }
    return defaut === null ? null : `${pageGardee.adresse} : ${defaut}`;
  } finally {
    await page.close();
  }
}

describe("lot E, étape 1 bis : chaque page gardée, un en-tête, un pied de page, un fil d'Ariane", () => {
  const plan = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
  // Chaque page s'ouvre à l'adresse où elle est servie : son adresse canonique si App.tsx l'y sert déjà
  // (les outils passés sous /admin à l'étape 4), sa route actuelle sinon.
  const routesDuRouteur = routesDuSite(root);
  const adresseServie = (ligne: LignePlan) => {
    const route = firstRouteFor(ligne.adresseCanonique, routesDuRouteur);
    return route && route.redirectTo === undefined && motif(route.path) === motif(ligne.adresseCanonique) ? ligne.adresseCanonique : ligne.route;
  };
  const toutes = pagesGardees(plan.lignes, adresseServie);

  it.each([...RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN])(
    "%s",
    async rubrique => {
      const pages = toutes.filter(page => page.rubrique === rubrique);
      expect(pages.length).toBeGreaterThan(0);
      const defauts: string[] = [];
      // Cinq pages de front : un balayage de 400 pages tient en quelques minutes.
      let suivante = 0;
      const ouvrir = async () => {
        for (;;) {
          const index = suivante++;
          const pageGardee = pages[index];
          if (!pageGardee) return;
          const defaut = await compterSur(pageGardee, toutes.indexOf(pageGardee));
          if (defaut) defauts.push(defaut);
        }
      };
      await Promise.all(Array.from({ length: 5 }, ouvrir));
      expect(defauts.sort()).toEqual([]);
    },
    900_000
  );
});

/**
 * Lot E, étape 2 — huit pages publiques rendaient `DashboardLayout`, qui
 * affiche « Sign in to continue » à qui n'est pas connecté, alors que leurs
 * procédures de lecture sont publiques. Elles s'ouvrent maintenant sans
 * session, avec l'en-tête et le pied de page du site.
 *
 * Trois écritures restent sur deux de ces pages ; le serveur les protège
 * (`research.createMolecularTransformation` et
 * `research.deleteTpsGeneMoleculeLink` : administrateur ;
 * `research.autoLinkTpsGenesToMolecules` : session). Leurs boutons ne
 * s'affichent qu'à une session qui peut s'en servir : absents sans session,
 * présents pour l'administrateur.
 */
const OPENED_PAGES: { url: string; titre: string; horsBalise?: boolean; onglet?: RegExp; ecritures?: string[] }[] = [
  { url: "/cigarettes-historiques", titre: "Cigarettes Historiques" },
  { url: "/transformations-moleculaires", titre: "Transformations Moléculaires", ecritures: ["Ajouter une transformation"] },
  { url: "/composes-perique", titre: "Composés du Perique" },
  { url: "/tabacs-naturels", titre: "Tabacs Naturels" },
  { url: "/genes-tps", titre: "Gènes TPS du Tabac", onglet: /liaisons molécules/i, ecritures: ["Auto-liaison"] },
  { url: "/parcours-olfactif", titre: "Parcours Olfactif" },
  // Le parcours « code-1 » de la base de test est publié ; son nom, « name-1 », est le titre d'une carte,
  // pas une balise de titre.
  { url: "/parcours-olfactif/code-1", titre: "name-1", horsBalise: true },
  { url: "/tabacs-originaux", titre: "Tabacs Originaux" },
];

describe("lot E, étape 2 : les huit pages à gabarit de connexion s'ouvrent sans session", () => {
  let anonyme: BrowserContext | undefined;

  beforeAll(async () => {
    // Un visiteur : aucun cookie de session. Comme pour le contexte connecté, rien ne sort.
    anonyme = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    await anonyme.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
      return route.abort("blockedbyclient");
    });
  });

  afterAll(async () => {
    await anonyme?.close();
  });

  async function voir(qui: BrowserContext, entry: (typeof OPENED_PAGES)[number]) {
    const page = await qui.newPage();
    const errors = consoleErrorsOf(page);
    try {
      const response = await page.goto(`${baseUrl}${entry.url}`, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(200);
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
      await page.waitForTimeout(1000);
      if (entry.onglet) {
        await page.getByRole("tab", { name: entry.onglet }).click();
        await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
        await page.waitForTimeout(500);
      }
      const texte = await page.locator("body").innerText();
      const boutons: Record<string, number> = {};
      for (const name of entry.ecritures ?? []) boutons[name] = await page.getByRole("button", { name }).count();
      return {
        adresse: new URL(page.url()).pathname,
        connexionDemandee: texte.includes("Sign in to continue"),
        titre:
          (await (entry.horsBalise ? page.getByText(entry.titre, { exact: true }) : page.getByRole("heading", { name: entry.titre })).count()) > 0,
        ...(await page.evaluate(() => ({
          entetes: document.querySelectorAll("[data-site-header]").length,
          pieds: document.querySelectorAll("[data-site-footer]").length,
          // La suppression d'une liaison est une icône sans libellé (corbeille).
          corbeilles: document.querySelectorAll("button svg.lucide-trash-2, button svg.lucide-trash2").length,
        }))),
        boutons,
        ecranErreur: texte.includes("An unexpected error occurred."),
        console: errors,
      };
    } finally {
      await page.close();
    }
  }

  it.each(OPENED_PAGES)(
    "$url, sans session : son titre, l'en-tête du site, aucun bouton d'écriture",
    async entry => {
      const vu = await voir(anonyme!, entry);
      expect(vu).toEqual({
        adresse: entry.url,
        connexionDemandee: false,
        titre: true,
        entetes: 1,
        pieds: 1,
        corbeilles: 0,
        boutons: Object.fromEntries((entry.ecritures ?? []).map(name => [name, 0])),
        ecranErreur: false,
        console: [],
      });
    },
    90_000
  );

  it.each(OPENED_PAGES.filter(entry => entry.ecritures))(
    "$url, administrateur connecté : les boutons d'écriture sont toujours là",
    async entry => {
      const vu = await voir(context!, entry);
      expect({ adresse: vu.adresse, titre: vu.titre, entetes: vu.entetes, boutons: vu.boutons }).toEqual({
        adresse: entry.url,
        titre: true,
        entetes: 1,
        boutons: Object.fromEntries((entry.ecritures ?? []).map(name => [name, 1])),
      });
    },
    90_000
  );
});

/**
 * Lot E, étape 1 — une page à onglets écrit sa propre adresse quand on change
 * d'onglet. MoleculesHub, servie à /molecules-hub, écrivait /molecules?tab=… :
 * un clic sur un onglet faisait quitter la page. Étape 5 : la page est servie
 * à /hub-molecules.
 */
// Étape 3 : les pages des gammes et des outils sont servies à /gammes et à /outils (et non plus à
// /gammes-hub et /outils-hub), et écrivent cette adresse.
const TABBED_PAGES = ["/hub-molecules", "/plantes", "/recettes", "/gammes", "/outils"] as const;

describe("lot E, étape 1 : changer d'onglet ne fait pas quitter la page", () => {
  it.each(TABBED_PAGES.map(url => ({ url })))(
    "$url",
    async ({ url }) => {
      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, url);
        const second = page.getByRole("tab").nth(1);
        const label = (await second.innerText()).trim();
        await second.click();
        await page.waitForTimeout(1500);
        const arrived = new URL(page.url());
        const selected = await page
          .locator('[role="tab"][aria-selected="true"]')
          .first()
          .innerText({ timeout: 5000 })
          .catch(() => "(aucun onglet)");
        expect({
          adresse: arrived.pathname,
          ongletDansAdresse: arrived.searchParams.get("tab") !== null,
          ongletOuvert: selected.trim(),
          console: errors,
        }).toEqual({ adresse: url, ongletDansAdresse: true, ongletOuvert: label, console: [] });
      } finally {
        await page.close();
      }
    },
    90_000
  );
});

/**
 * Lot E, étape 3 — les redirections.
 *
 * Une seule table (`client/src/config/redirections.json`, produite par
 * `pnpm redirections`) et un seul composant. Une redirection garde les
 * paramètres de l'adresse, la chaîne de requête et l'ancre, et remplace
 * l'entrée d'historique : « Précédent » ramène à la page d'avant.
 *
 * Le 06.12.2026, 75 des 85 adresses à rediriger affichaient encore une page à
 * leur propre adresse.
 */
const PARAM_REDIRECTS = [
  { depuis: "/plants/1?essai=oui&q=a%20b#ancre", arrivee: "/plantes/1?essai=oui&q=a%20b#ancre" },
  { depuis: "/molecule/1?onglet=plantes#sources", arrivee: "/molecules/1?onglet=plantes#sources" },
  { depuis: "/final-recipes/1#haut", arrivee: "/recettes-finales/1#haut" },
] as const;

const adresseDe = (page: Page) => {
  const url = new URL(page.url());
  return url.pathname + url.search + url.hash;
};

describe("lot E, étape 3 : les redirections", () => {
  const table = readRedirectTable(root);
  const lignes = [...table.fixes, ...table.aParametre];

  it.each(PARAM_REDIRECTS)(
    "$depuis, ouverte directement : paramètre, requête et ancre gardés, entrée d'historique remplacée",
    async ({ depuis, arrivee }) => {
      const page = await context!.newPage();
      try {
        await openAndSettle(page, "/glossaire");
        await page.goto(`${baseUrl}${depuis}`, { waitUntil: "domcontentloaded" });
        await page.waitForURL(url => url.pathname === new URL(arrivee, baseUrl).pathname, { timeout: 15_000 }).catch(() => undefined);
        const arrive = adresseDe(page);
        await page.goBack({ waitUntil: "domcontentloaded" });
        expect({ arrivee: arrive, precedent: adresseDe(page) }).toEqual({ arrivee, precedent: "/glossaire" });
      } finally {
        await page.close();
      }
    },
    90_000
  );

  it.each(PARAM_REDIRECTS)(
    "$depuis, par un lien du site : même adresse d'arrivée, « Précédent » ramène à la page d'avant",
    async ({ depuis, arrivee }) => {
      const page = await context!.newPage();
      try {
        await openAndSettle(page, "/glossaire");
        // Ce que fait un lien du site : une nouvelle entrée d'historique, sans recharger la page.
        await page.evaluate(adresse => history.pushState(null, "", adresse), depuis);
        await page.waitForURL(url => url.pathname === new URL(arrivee, baseUrl).pathname, { timeout: 15_000 }).catch(() => undefined);
        const arrive = adresseDe(page);
        await page.goBack();
        await page.waitForTimeout(500);
        expect({ arrivee: arrive, precedent: adresseDe(page) }).toEqual({ arrivee, precedent: "/glossaire" });
      } finally {
        await page.close();
      }
    },
    90_000
  );

  it("/dashboard mène à /admin", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/dashboard");
      expect({
        adresse: adresseDe(page),
        ecranErreur: (await page.getByText("An unexpected error occurred.").count()) > 0,
        console: errors,
      }).toEqual({ adresse: "/admin", ecranErreur: false, console: [] });
    } finally {
      await page.close();
    }
  }, 90_000);

  it("chaque ligne de la table mène, dans Chromium, à l'adresse que la table donne", async () => {
    // Les 84 lignes « rediriger » du plan et la ligne « retirer ».
    expect(lignes.length).toBeGreaterThanOrEqual(85);
    const ecarts: string[] = [];
    let suivante = 0;
    const ouvrir = async () => {
      for (;;) {
        const numero = suivante++;
        const ligne = lignes[numero];
        if (!ligne) return;
        const depuis = adresseDExemple(ligne.de);
        const attendue = adresseDExemple(ligne.vers);
        const page = await context!.newPage();
        try {
          // Une adresse par page, pour le limiteur de débit (TRUST_PROXY, plus haut).
          await page.setExtraHTTPHeaders({ "X-Forwarded-For": `10.78.${(numero >> 8) & 255}.${numero & 255}` });
          await page.goto(`${baseUrl}${depuis}`, { waitUntil: "domcontentloaded" });
          await page.waitForURL(url => url.pathname + url.search === attendue, { timeout: 15_000 }).catch(() => undefined);
          if (adresseDe(page) !== attendue) ecarts.push(`${depuis} : arrive à ${adresseDe(page)}, pas à ${attendue}`);
        } finally {
          await page.close();
        }
      }
    };
    await Promise.all(Array.from({ length: 5 }, ouvrir));
    expect(ecarts.sort()).toEqual([]);
  }, 600_000);
});

/**
 * Lot E, étape 4 — les outils de travail sont servis sous /admin.
 *
 * Le balayage de l'étape 1 bis ouvre chacun à sa nouvelle adresse, et celui
 * de l'étape 3 suit chaque ancienne adresse jusqu'à la nouvelle. Restent
 * deux choses que seul le navigateur montre : le menu d'administration en
 * tête de la page /admin, et le formulaire d'échantillon de San Andrés, qui
 * lit sa propre adresse pour savoir s'il crée ou s'il modifie.
 */
describe("lot E, étape 4 : les outils de travail sous /admin", () => {
  it("/admin affiche en tête les neuf entrées du menu d'administration", async () => {
    const plan = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
    const attendu = plan.lignes
      .filter(ligne => estGardee(ligne) && ligne.rubrique === RUBRIQUE_ADMIN && ligne.sort === "menu")
      .map(ligne => ({ adresse: ligne.adresseCanonique, titre: ligne.titre }));
    expect(attendu).toHaveLength(9);

    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/admin");
      const vu = await page.evaluate(() => {
        const menu = document.querySelector('nav[aria-label="Menu d\'administration"]');
        const liens = [...(menu?.querySelectorAll("a[href]") ?? [])];
        const premierLien = document.querySelector("main a[href]");
        return {
          entrees: liens.map(lien => ({ adresse: lien.getAttribute("href"), titre: (lien.textContent ?? "").trim() })),
          // Le premier lien du contenu de la page est une entrée du menu : rien ne passe avant lui.
          enTete: premierLien !== null && menu !== null && menu.contains(premierLien),
          pageCourante: liens.filter(lien => lien.getAttribute("aria-current") === "page").map(lien => lien.getAttribute("href")),
        };
      });
      expect({ ...vu, console: errors }).toEqual({ entrees: attendu, enTete: true, pageCourante: ["/admin"], console: [] });
    } finally {
      await page.close();
    }
  }, 90_000);

  it("le formulaire d'échantillon de San Andrés s'ouvre en création à sa nouvelle adresse, et l'ancienne y mène", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      const vu: Record<string, { adresse: string; creation: boolean }> = {};
      for (const depart of ["/admin/san-andres/echantillons/nouveau", "/san-andres/echantillon/new"]) {
        await openAndSettle(page, depart);
        vu[depart] = {
          adresse: adresseDe(page),
          creation: (await page.getByRole("heading", { name: "Nouvel échantillon" }).count()) > 0,
        };
      }
      const arrivee = { adresse: "/admin/san-andres/echantillons/nouveau", creation: true };
      expect({ vu, console: errors }).toEqual({
        vu: { "/admin/san-andres/echantillons/nouveau": arrivee, "/san-andres/echantillon/new": arrivee },
        console: [],
      });
    } finally {
      await page.close();
    }
  }, 90_000);

  // Sur la base de test, le formulaire plante ensuite en modification : `climaticAxis` et `usage` y sont
  // du texte qui n'est pas du JSON (panne antérieure à l'étape, relevée dans le rapport du lot E, hors
  // périmètre). Le test ne regarde donc pas ce que la page affiche : il vérifie que le formulaire a lu son
  // adresse — il ne demande l'échantillon au serveur que s'il s'est reconnu en modification.
  it("le formulaire d'échantillon se reconnaît en modification à /admin/san-andres/echantillons/:id/modifier", async () => {
    const page = await context!.newPage();
    const demandes: string[] = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (url.pathname.startsWith("/api/trpc/")) demandes.push(...url.pathname.slice("/api/trpc/".length).split(","));
    });
    try {
      await openAndSettle(page, "/san-andres/echantillon/1/edit");
      expect({
        adresse: adresseDe(page),
        echantillonDemande: demandes.includes("leafEconomies.getById"),
        creation: (await page.getByRole("heading", { name: "Nouvel échantillon" }).count()) > 0,
      }).toEqual({ adresse: "/admin/san-andres/echantillons/1/modifier", echantillonDemande: true, creation: false });
    } finally {
      await page.close();
    }
  }, 90_000);
});

/**
 * Lot E, étape 6 : le menu et les pages de rubrique.
 *
 * Le menu de l'en-tête a sept groupes, un par rubrique publique du plan ; le
 * titre de chaque groupe mène à sa page de rubrique. La page de rubrique
 * (`/rubriques/<nom>`) liste, groupées par niveau de lecture, les lignes
 * « menu » et « rubrique » du plan pour cette rubrique : on compare ici ce
 * que Chromium affiche à ce que dit le tableur, pas à un fichier produit.
 * L'accueil porte un bloc de sept liens vers ces pages.
 */
describe("lot E, étape 6 : le menu et les pages de rubrique", () => {
  const plan = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
  const slug = (nom: string) =>
    nom
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
  const NIVEAUX_DE_LECTURE = ["découverte", "approfondissement", "données", "sources"];
  const listees = (rubrique: string) => plan.lignes.filter(ligne => ligne.rubrique === rubrique && (ligne.sort === "menu" || ligne.sort === "rubrique"));
  const trier = <T extends { adresse: string | null }>(pages: T[]) => [...pages].sort((a, b) => String(a.adresse).localeCompare(String(b.adresse)));

  it.each(RUBRIQUES_PUBLIQUES.map(nom => ({ nom, url: `/rubriques/${slug(nom)}` })))(
    "$url liste les pages de « $nom », par niveau, sous un en-tête et un pied de page",
    async ({ nom, url }) => {
      const attendu = NIVEAUX_DE_LECTURE.map(niveau => ({
        niveau,
        pages: trier(listees(nom).filter(ligne => ligne.niveau === niveau).map(ligne => ({ adresse: ligne.adresseCanonique, titre: ligne.titre }))),
      })).filter(groupe => groupe.pages.length > 0);
      expect(attendu.flatMap(groupe => groupe.pages).length).toBe(listees(nom).length);

      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, url);
        const vu = await page.evaluate(() => ({
          titre: (document.querySelector("main h1, h1")?.textContent ?? "").trim(),
          introduction: (document.querySelector("[data-introduction-de-rubrique]")?.textContent ?? "").trim().length > 20,
          groupes: [...document.querySelectorAll("section[data-niveau]")].map(section => ({
            niveau: section.getAttribute("data-niveau"),
            pages: [...section.querySelectorAll("a[data-page-de-rubrique]")].map(lien => ({
              adresse: lien.getAttribute("href"),
              titre: (lien.querySelector("[data-titre]")?.textContent ?? "").trim(),
            })),
          })),
        }));
        const compte = await page.evaluate(compter);
        expect({ ...vu, groupes: vu.groupes.map(groupe => ({ ...groupe, pages: trier(groupe.pages) })), compte, console: errors }).toEqual({
          titre: nom,
          introduction: true,
          groupes: attendu,
          compte: { entetes: 1, pieds: 1, filsAriane: 1 },
          console: [],
        });
      } finally {
        await page.close();
      }
    },
    90_000
  );

  it("une rubrique inconnue le dit, et propose les sept rubriques", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/rubriques/inconnue");
      const vu = await page.evaluate(() => ({
        message: document.querySelector("[data-rubrique-introuvable]") !== null,
        liens: [...document.querySelectorAll("[data-rubrique-introuvable] a[href^='/rubriques/']")].map(lien => lien.getAttribute("href")),
      }));
      expect({ ...vu, console: errors }).toEqual({ message: true, liens: RUBRIQUES_PUBLIQUES.map(nom => `/rubriques/${slug(nom)}`), console: [] });
    } finally {
      await page.close();
    }
  }, 90_000);

  it("l'accueil porte sept liens vers les pages de rubrique, dans l'ordre du menu", async () => {
    const page = await context!.newPage();
    try {
      await openAndSettle(page, "/");
      const liens = await page.evaluate(() =>
        [...document.querySelectorAll('nav[aria-label="Les sept rubriques"] a[href]')].map(lien => ({
          adresse: lien.getAttribute("href"),
          titre: (lien.querySelector("[data-titre]")?.textContent ?? "").trim(),
        }))
      );
      expect(liens).toEqual(RUBRIQUES_PUBLIQUES.map(nom => ({ adresse: `/rubriques/${slug(nom)}`, titre: nom })));
    } finally {
      await page.close();
    }
  }, 90_000);

  /** Les titres courts de la barre de l'en-tête (lot E, étape 7) ; le titre complet reste en tête de chaque panneau. */
  const TITRES_COURTS = ["Découvrir", "Plantes", "Molécules", "Matières", "Traditions", "Relations", "Projet"];

  it.each([1024, 1280])("l'en-tête à %i px : sept groupes sur une ligne, sans défilement ; chaque panneau dans la fenêtre, sous son titre complet, avec les entrées du plan", async largeur => {
    const page = await context!.newPage();
    await page.setViewportSize({ width: largeur, height: 900 });
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/glossaire");
      const menu = page.locator('[data-site-header] nav[aria-label="Menu principal"]');
      const barre = await menu.evaluate(nav => {
        const boutons = [...nav.querySelectorAll(":scope > div > button")];
        const cadres = boutons.map(bouton => bouton.getBoundingClientRect());
        return {
          // La barre affiche le titre court ; le nom du bouton, pour un lecteur d'écran, reste le titre complet.
          groupes: boutons.map(bouton => (bouton.textContent ?? "").trim()),
          noms: boutons.map(bouton => bouton.getAttribute("aria-label")),
          // Les sept titres tiennent sur une ligne, dans la fenêtre, sans se chevaucher.
          uneLigne: new Set(cadres.map(cadre => Math.round(cadre.top))).size === 1,
          dansLaFenetre: cadres.every(cadre => cadre.left >= 0 && cadre.right <= window.innerWidth),
          sansChevauchement: cadres.every((cadre, rang) => rang === 0 || cadre.left >= (cadres[rang - 1]?.right ?? 0) - 1),
          sansDefilement: document.documentElement.scrollWidth <= window.innerWidth,
        };
      });
      expect(barre).toEqual({ groupes: TITRES_COURTS, noms: [...RUBRIQUES_PUBLIQUES], uneLigne: true, dansLaFenetre: true, sansChevauchement: true, sansDefilement: true });
      // À cette largeur, le menu de l'en-tête remplace le menu mobile : ni bouton « Ouvrir le menu », ni barre du bas.
      expect(await page.getByRole("button", { name: "Ouvrir le menu" }).isVisible()).toBe(false);
      expect(await page.locator('nav[aria-label="Navigation mobile"]').isVisible()).toBe(false);

      for (const nom of RUBRIQUES_PUBLIQUES) {
        await menu.getByRole("button", { name: nom, exact: true }).hover();
        // Un panneau par groupe : celui du groupe quitté reste à l'écran le temps de se refermer.
        const panneau = menu.locator(`[data-panneau-de-groupe="${nom}"]`);
        await panneau.waitFor({ state: "visible", timeout: 5_000 });
        const vu = await panneau.evaluate(element => {
          const cadre = element.getBoundingClientRect();
          return {
            titre: element.querySelector("a[data-titre-de-groupe]")?.getAttribute("href") ?? null,
            titreComplet: (element.querySelector("a[data-titre-de-groupe]")?.textContent ?? "").trim(),
            entrees: [...element.querySelectorAll("a[data-entree-de-menu]")].map(lien => ({ adresse: lien.getAttribute("href"), titre: (lien.textContent ?? "").trim() })),
            dansLaFenetre: cadre.left >= 0 && cadre.right <= window.innerWidth,
          };
        });
        const attendu = plan.lignes.filter(ligne => ligne.rubrique === nom && ligne.sort === "menu").map(ligne => ({ adresse: ligne.adresseCanonique, titre: ligne.titre }));
        expect({ ...vu, entrees: trier(vu.entrees) }, nom).toEqual({ titre: `/rubriques/${slug(nom)}`, titreComplet: nom, entrees: trier(attendu), dansLaFenetre: true });
        // Un panneau ouvert ne fait pas défiler la page de côté.
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), nom).toBe(true);
      }

      // Le titre du dernier groupe ouvert mène à sa page.
      await menu.locator('[data-panneau-de-groupe="Projet et sources"] a[data-titre-de-groupe]').click();
      await page.waitForURL(`${baseUrl}/rubriques/projet-et-sources`, { timeout: 10_000 });
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 120_000);
});

describe("lot E, étape 7 : les liens morts relevés à l'étape 5", () => {
  it("la comparaison simple affiche les molécules de sa sélection (?ids=…)", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/comparaison-molecules-simple?ids=1,2");
      await page.waitForFunction(() => !(document.body.textContent ?? "").includes("Chargement"), undefined, { timeout: 20_000 }).catch(() => undefined);
      const vu = await page.evaluate(() => ({
        adresse: `${location.pathname}${location.search}`,
        sansSelection: (document.body.textContent ?? "").includes("Aucune molécule sélectionnée"),
        titre: (document.querySelector("main h1, h1")?.textContent ?? "").trim(),
      }));
      expect({ ...vu, console: errors }).toEqual({
        adresse: "/comparaison-molecules-simple?ids=1,2",
        sansSelection: false,
        titre: expect.stringMatching(/\S/),
        console: [],
      });
    } finally {
      await page.close();
    }
  }, 90_000);

  it("gamme Colombie : le bouton d'une recette mène à sa fiche, qui s'affiche", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/gammes/colombie");
      // Les recettes sont dans le second onglet de la page.
      await page.getByRole("tab", { name: /Recettes/ }).click();
      await page.locator("[data-recette-colombie]").first().click();
      await page.waitForURL(`${baseUrl}/gammes/colombie/recette/colombie-i`, { timeout: 10_000 });
      // L'adresse change avant la page : tant que le morceau de la fiche se charge, React garde
      // l'ancienne page dans le document, cachée, et son titre « COLOMBIE » se lirait à la place de
      // celui de la fiche (une fois sur trois, mesuré). On attend donc que l'ancienne page soit retirée.
      await page.locator("[data-recette-colombie]").first().waitFor({ state: "detached", timeout: 15_000 });
      await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
      const vu = await page.evaluate(() => ({
        introuvable: (document.body.textContent ?? "").includes("Recette non trouvée"),
        titre: (document.querySelector("h1")?.textContent ?? "").trim(),
      }));
      expect({ ...vu, console: errors }).toEqual({ introuvable: false, titre: expect.stringContaining("Colombie I"), console: [] });
    } finally {
      await page.close();
    }
  }, 90_000);
});

describe("lot E, étape 7 : le fil d'Ariane de l'en-tête suit le plan", () => {
  const plan = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
  const slug = (nom: string) =>
    nom
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-");
  const ligneDe = (adresse: string) => {
    const ligne = plan.lignes.find(candidate => candidate.adresseCanonique === adresse && ["menu", "rubrique", "hors-menu"].includes(candidate.sort));
    if (!ligne) throw new Error(`${adresse} n'est pas une page gardée du plan`);
    return ligne;
  };
  /** Les segments du fil de l'en-tête, après « Accueil » : libellé et lien (le dernier n'en a pas). */
  const filDeLEntete = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll("[data-fil-ariane-entete] [data-segment]")].map(segment => ({
        libelle: (segment.textContent ?? "").trim(),
        lien: segment.getAttribute("href"),
      }))
    );

  it.each(["/molecules", "/statistiques", "/plantes/par-molecule", "/comparaison-avancee", "/san-andres"])(
    "%s : Accueil › sa rubrique › son titre",
    async adresse => {
      const ligne = ligneDe(adresse);
      const page = await context!.newPage();
      const errors = consoleErrorsOf(page);
      try {
        await openAndSettle(page, adresse);
        expect({ fil: await filDeLEntete(page), console: errors }).toEqual({
          fil: [
            { libelle: ligne.rubrique, lien: `/rubriques/${slug(ligne.rubrique)}` },
            { libelle: ligne.titre, lien: null },
          ],
          console: [],
        });
        // Le lien de la rubrique mène à sa page.
        await page.locator("[data-fil-ariane-entete] a[data-segment]").click();
        await page.waitForURL(`${baseUrl}/rubriques/${slug(ligne.rubrique)}`, { timeout: 10_000 });
      } finally {
        await page.close();
      }
    },
    90_000
  );

  it("une page de rubrique : son nom, seul", async () => {
    const page = await context!.newPage();
    try {
      await openAndSettle(page, "/rubriques/relations");
      expect(await filDeLEntete(page)).toEqual([{ libelle: "Relations", lien: null }]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("une fiche dont le fil porte le nom de l'objet garde ce nom : l'en-tête masque le sien", async () => {
    const page = await context!.newPage();
    try {
      await openAndSettle(page, "/varietes/1");
      const vu = await page.evaluate(() => ({
        filDeLEntete: document.querySelector("[data-fil-ariane-entete]") !== null,
        filDeLaPage: (document.querySelector('nav[aria-label="Fil d\'Ariane"]')?.textContent ?? "").trim(),
      }));
      const compte = await page.evaluate(compter);
      expect(vu.filDeLEntete).toBe(false);
      expect(compte.filsAriane).toBe(1);
      // Le nom vient de la base de test, pas du plan (« Fiche variété »).
      expect(vu.filDeLaPage.length).toBeGreaterThan(0);
      expect(vu.filDeLaPage).not.toContain(ligneDe("/varietes/:id").titre);
    } finally {
      await page.close();
    }
  }, 90_000);
});

describe("lot E, étape 7 : la feuille tactile (mobile-touch.css)", () => {
  /** Pose des éléments nus dans la page et lit le style que le site leur donne. */
  const sondes = () => {
    const poser = (html: string) => {
      const boite = document.createElement("div");
      boite.innerHTML = html;
      document.body.append(boite);
      return boite.firstElementChild as HTMLElement;
    };
    const style = (element: HTMLElement) => getComputedStyle(element);
    const bouton = style(poser("<button>Sonde</button>"));
    const lien = style(poser('<a href="#sonde">Sonde</a>'));
    // Les classes utilitaires de Tailwind, sur les éléments que la feuille vise.
    const boutonCache = style(poser('<button class="hidden"><svg width="10" height="10"></svg></button>'));
    const boutonSansMarge = style(poser('<button class="p-0 min-h-0">Sonde</button>'));
    const lienEnBloc = style(poser('<a href="#sonde" class="block">Sonde</a>'));
    return {
      tactile: matchMedia("(pointer: coarse)").matches,
      // La marge de la feuille est écrite en rem (1,25 rem), et le site réduit le rem sur un petit écran.
      margeDeLaFeuille: `${1.25 * parseFloat(getComputedStyle(document.documentElement).fontSize)}px`,
      bouton: { hauteurMinimale: bouton.minHeight, margeInterieure: bouton.paddingLeft },
      lien: lien.display,
      boutonCache: boutonCache.display,
      boutonSansMarge: { hauteurMinimale: boutonSansMarge.minHeight, margeInterieure: boutonSansMarge.paddingLeft },
      lienEnBloc: lienEnBloc.display,
    };
  };

  it("à la souris, elle n'impose rien : ni 44 px, ni marge, ni lien en « inline-flex »", async () => {
    const page = await context!.newPage();
    try {
      await openAndSettle(page, "/rubriques/molecules");
      const vu = await page.evaluate(sondes);
      expect(vu.tactile).toBe(false);
      expect(vu.bouton.hauteurMinimale).not.toBe("44px");
      expect(vu.bouton.margeInterieure).not.toBe(vu.margeDeLaFeuille);
      expect(vu.lien).toBe("inline");
      expect(vu.boutonCache).toBe("none");
      expect(vu.lienEnBloc).toBe("block");
    } finally {
      await page.close();
    }
  }, 90_000);

  it("au doigt, les cibles gardent 44 px, et une classe Tailwind l'emporte", async () => {
    const telephone = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
    const page = await telephone.newPage();
    try {
      await openAndSettle(page, "/rubriques/molecules");
      const vu = await page.evaluate(sondes);
      // Le test ne passe pas à vide : Chromium se dit bien tactile.
      expect(vu.tactile).toBe(true);
      expect(vu.bouton).toEqual({ hauteurMinimale: "44px", margeInterieure: vu.margeDeLaFeuille });
      expect(vu.lien).toBe("inline-flex");
      // La couche : `hidden`, `p-0`, `min-h-0` et `block` l'emportent sur la feuille.
      expect(vu.boutonCache).toBe("none");
      expect(vu.boutonSansMarge).toEqual({ hauteurMinimale: "0px", margeInterieure: "0px" });
      expect(vu.lienEnBloc).toBe("block");
    } finally {
      await telephone.close();
    }
  }, 90_000);
});

describe("lot E, étape 7 : la barre du bas, sur téléphone", () => {
  const barre = 'nav[aria-label="Navigation mobile"]';
  const allumes = (page: Page) =>
    page.evaluate(selecteur => [...document.querySelectorAll(`${selecteur} [data-onglet]`)].filter(onglet => onglet.getAttribute("aria-current") === "page").map(onglet => onglet.getAttribute("data-onglet")), barre);

  it("quatre onglets ; « Découvrir » mène à sa rubrique et s'allume sur ses pages, « Rechercher » et « Menu » ouvrent la recherche et le menu", async () => {
    const telephone = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
    await telephone.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:" ? route.continue() : route.abort("blockedbyclient");
    });
    const page = await telephone.newPage();
    const errors = consoleErrorsOf(page);
    try {
      // Une page d'une autre rubrique : quatre onglets sur une ligne, dans la fenêtre, aucun allumé.
      await openAndSettle(page, "/molecules");
      const vu = await page.evaluate(selecteur => {
        const onglets = [...document.querySelectorAll(`${selecteur} [data-onglet]`)];
        const cadres = onglets.map(onglet => onglet.getBoundingClientRect());
        return {
          onglets: onglets.map(onglet => ({ cle: onglet.getAttribute("data-onglet"), libelle: (onglet.textContent ?? "").trim(), adresse: onglet.getAttribute("href") })),
          // Chaque onglet est une cible d'au moins 44 px, dans la fenêtre, sans chevaucher son voisin.
          cibles: cadres.every(cadre => cadre.width >= 44 && cadre.height >= 44),
          dansLaFenetre: cadres.every(cadre => cadre.left >= 0 && cadre.right <= window.innerWidth),
          sansChevauchement: cadres.every((cadre, rang) => rang === 0 || cadre.left >= (cadres[rang - 1]?.right ?? 0) - 1),
        };
      }, barre);
      expect(vu).toEqual({
        onglets: [
          { cle: "accueil", libelle: "Accueil", adresse: "/" },
          { cle: "decouvrir", libelle: "Découvrir", adresse: "/rubriques/decouvrir" },
          { cle: "rechercher", libelle: "Rechercher", adresse: null },
          { cle: "menu", libelle: "Menu", adresse: null },
        ],
        cibles: true,
        dansLaFenetre: true,
        sansChevauchement: true,
      });
      expect(await allumes(page)).toEqual([]);

      // « Découvrir » mène à la page de la rubrique, et s'y allume.
      await page.locator(`${barre} [data-onglet="decouvrir"]`).click();
      await page.waitForURL(`${baseUrl}/rubriques/decouvrir`, { timeout: 10_000 });
      await expect.poll(() => allumes(page), { timeout: 5_000 }).toEqual(["decouvrir"]);

      // Une page que le tableur range dans « Découvrir », puis l'accueil.
      await openAndSettle(page, "/glossaire");
      expect(await allumes(page)).toEqual(["decouvrir"]);
      await openAndSettle(page, "/");
      expect(await allumes(page)).toEqual(["accueil"]);

      // « Rechercher » ouvre la recherche globale, telle qu'elle est.
      await page.locator(`${barre} [data-onglet="rechercher"]`).click();
      const recherche = page.getByRole("dialog", { name: "Recherche globale PERFUMUM" });
      await recherche.waitFor({ state: "visible", timeout: 5_000 });
      expect(await recherche.getByPlaceholder(/Molécules, plantes/).isVisible()).toBe(true);
      await page.keyboard.press("Escape");
      await recherche.waitFor({ state: "hidden", timeout: 5_000 });

      // « Menu » ouvre le menu mobile : les sept rubriques du plan.
      await page.locator(`${barre} [data-onglet="menu"]`).click();
      const menu = page.getByRole("dialog", { name: "Menu de navigation" });
      await menu.waitFor({ state: "visible", timeout: 5_000 });
      const texte = (await menu.textContent()) ?? "";
      expect(RUBRIQUES_PUBLIQUES.filter(nom => !texte.includes(nom))).toEqual([]);
      await menu.getByRole("button", { name: "Fermer le menu" }).click();
      await menu.waitFor({ state: "hidden", timeout: 5_000 });

      expect(errors).toEqual([]);
    } finally {
      await telephone.close();
    }
  }, 120_000);
});

describe("lot E, retouche du 29.12 : le menu du téléphone arrive toujours à sa place", () => {
  const PANNEAU = "[role='dialog'][aria-label='Menu de navigation']";
  /** Un téléphone sur /glossaire, dans le site seulement. */
  async function ouvrirUnTelephone() {
    const telephone = await browser!.newContext({ viewport: { width: 380, height: 844 }, hasTouch: true, locale: "fr-FR" });
    await telephone.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:" ? route.continue() : route.abort("blockedbyclient");
    });
    const page = await telephone.newPage();
    const errors = consoleErrorsOf(page);
    await openAndSettle(page, "/glossaire");
    return { page, errors, fermer: () => telephone.close() };
  }
  /** Ce qui dépasse à droite de l'écran, en pixels ; `null` : le panneau n'est plus là. */
  const depassement = (page: Page) => page.evaluate(panneau => {
    const p = document.querySelector(panneau);
    return p ? Math.round(p.getBoundingClientRect().right - window.innerWidth) : null;
  }, PANNEAU);

  // Pressé pendant qu'il glissait, le panneau s'arrêtait là pour de bon, une partie hors de l'écran.
  it.each([300, 200])("un appui sur une rubrique quand il reste au plus %i px à parcourir : la rubrique se déplie, le panneau finit sa course", async reste => {
    const { page, errors, fermer } = await ouvrirUnTelephone();
    try {
      // L'appui part de la page, à l'image près : de l'extérieur, le glissement serait déjà fini.
      await page.evaluate(({ panneau, reste }) => {
        const guetter = () => {
          const p = document.querySelector(panneau);
          const ecart = p ? p.getBoundingClientRect().right - window.innerWidth : Infinity;
          if (ecart > reste) return void requestAnimationFrame(guetter);
          const chevron = p!.querySelector<HTMLElement>("[aria-label='Déplier Traditions et patrimoine']")!;
          const cadre = chevron.getBoundingClientRect();
          const appui = { bubbles: true, cancelable: true, isPrimary: true, pointerId: 1, pointerType: "touch", button: 0, clientX: cadre.left + 10, clientY: cadre.top + 10 };
          chevron.dispatchEvent(new PointerEvent("pointerdown", { ...appui, buttons: 1 }));
          chevron.dispatchEvent(new PointerEvent("pointerup", appui));
          chevron.click();
          document.documentElement.dataset.ecartALAppui = String(ecart);
        };
        requestAnimationFrame(guetter);
      }, { panneau: PANNEAU, reste });
      await page.locator("[data-onglet='menu']").click();
      await page.locator(PANNEAU).getByRole("link", { name: "Les mots de l'odeur", exact: true }).waitFor({ timeout: 5_000 });
      // Le test ne passe pas à vide : le panneau glissait encore.
      expect(Number(await page.evaluate(() => document.documentElement.dataset.ecartALAppui))).toBeGreaterThan(10);
      await expect.poll(() => depassement(page), { timeout: 5_000 }).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await fermer();
    }
  }, 60_000);

  it("tiré un peu vers la droite, il revient ; tiré loin, il se ferme", async () => {
    const { page, errors, fermer } = await ouvrirUnTelephone();
    const tirer = async (de: number) => {
      await page.mouse.move(150, 28);
      await page.mouse.down();
      for (let pas = 1; pas <= 10; pas++) {
        await page.mouse.move(150 + (de * pas) / 10, 28);
        await page.waitForTimeout(40);
      }
      // Arrêté avant d'être lâché : c'est la distance qui compte, pas l'élan.
      await page.waitForTimeout(200);
    };
    try {
      await page.locator("[data-onglet='menu']").click();
      await expect.poll(() => depassement(page), { timeout: 5_000 }).toBe(0);
      await tirer(60);
      expect(await depassement(page)).toBeGreaterThan(10);
      await page.mouse.up();
      await expect.poll(() => depassement(page), { timeout: 5_000 }).toBe(0);
      await tirer(200);
      await page.mouse.up();
      await expect.poll(() => depassement(page), { timeout: 5_000 }).toBe(null);
      expect(errors).toEqual([]);
    } finally {
      await fermer();
    }
  }, 60_000);
});

describe("lot E, retouches de l'étape 7 : sur téléphone", () => {
  /** Un téléphone de 390 px, tactile, qui ne sort pas du site. */
  const ouvrirUnTelephone = async ({ administrateur = false } = {}) => {
    const telephone = await browser!.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: "fr-FR" });
    if (administrateur) {
      await telephone.addCookies(
        cookie.split("; ").map(pair => {
          const index = pair.indexOf("=");
          return { name: pair.slice(0, index), value: pair.slice(index + 1), url: baseUrl };
        })
      );
    }
    await telephone.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:" ? route.continue() : route.abort("blockedbyclient");
    });
    return telephone;
  };

  // `TabsList` avait une hauteur fixe : les rangées d'onglets après la première sortaient de la liste et se
  // cachaient sous le contenu de l'onglet ouvert. `/molecules/1` montrait une rangée sur neuf.
  it.each(["/molecules/1", "/plantes/1"])("%s : tous les onglets sont dans leur liste, et le dernier se clique", async adresse => {
    const telephone = await ouvrirUnTelephone();
    const page = await telephone.newPage();
    try {
      await openAndSettle(page, adresse);
      const liste = page.locator('[role="tablist"]').first();
      await liste.waitFor({ state: "visible", timeout: 15_000 });
      const vu = await liste.evaluate(element => {
        const cadre = element.getBoundingClientRect();
        const onglets = [...element.querySelectorAll('[role="tab"]')].map(onglet => onglet.getBoundingClientRect());
        return {
          onglets: onglets.length,
          rangees: new Set(onglets.map(onglet => Math.round(onglet.top))).size,
          horsDeLaListe: onglets.filter(onglet => onglet.top < cadre.top - 2 || onglet.bottom > cadre.bottom + 2).length,
          // Un onglet recouvert : au milieu de son cadre, c'est un autre élément que lui (ou l'un des siens) qui répond.
          recouverts: [...element.querySelectorAll('[role="tab"]')].filter(onglet => {
            onglet.scrollIntoView({ block: "center", behavior: "instant" });
            const c = onglet.getBoundingClientRect();
            const dessus = document.elementFromPoint(c.left + c.width / 2, c.top + c.height / 2);
            return !(dessus && (dessus === onglet || onglet.contains(dessus)));
          }).length,
        };
      });
      // Le test ne passe pas à vide : à 390 px, la liste a bien plusieurs rangées.
      expect(vu.onglets).toBeGreaterThan(5);
      expect(vu.rangees).toBeGreaterThan(1);
      expect({ horsDeLaListe: vu.horsDeLaListe, recouverts: vu.recouverts }).toEqual({ horsDeLaListe: 0, recouverts: 0 });

      // Un vrai clic, sans le forcer : Playwright refuse de cliquer un onglet caché sous le contenu.
      const dernier = liste.locator('[role="tab"]').last();
      await dernier.click({ timeout: 10_000 });
      await expect.poll(() => dernier.getAttribute("aria-selected"), { timeout: 5_000 }).toBe("true");
    } finally {
      await telephone.close();
    }
  }, 90_000);

  // Mise en couche, la feuille tactile avait cédé devant les règles hors couche d'index.css : 0,75 rem de marge de
  // côté et 1 rem entre deux cartes. Jusqu'à 640 px, index.css donne maintenant ce que la feuille imposait.
  it.each(["/", "/rubriques/molecules"])("%s : 1,5 rem de marge de côté, 1,5 rem entre deux cartes", async adresse => {
    const telephone = await ouvrirUnTelephone();
    const page = await telephone.newPage();
    try {
      await openAndSettle(page, adresse);
      const vu = await page.evaluate(() => {
        const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
        const visibles = (selecteur: string) =>
          [...document.querySelectorAll<HTMLElement>(selecteur)].filter(element => {
            const cadre = element.getBoundingClientRect();
            return cadre.width > 0 && cadre.height > 0;
          });
        const enRem = (valeur: string) => Math.round((parseFloat(valeur) / rem) * 100) / 100;
        const conteneurs = visibles(".container").map(element => {
          const style = getComputedStyle(element);
          return [enRem(style.paddingLeft), enRem(style.paddingRight)];
        });
        const grilles = visibles(".grid").filter(element => getComputedStyle(element).display === "grid");
        // L'écart mesuré, pas seulement déclaré : entre deux cartes qui se suivent dans une grille à une colonne.
        const ecarts: number[] = [];
        for (const grille of grilles) {
          const cartes = [...grille.children].filter(carte => carte.getBoundingClientRect().height > 0);
          for (let rang = 1; rang < cartes.length; rang++) {
            const [avant, apres] = [cartes[rang - 1]!, cartes[rang]!];
            // Une marge propre à l'élément s'ajoute à l'écart de la grille : ces paires ne sont pas mesurées.
            if (parseFloat(getComputedStyle(avant).marginBottom) !== 0 || parseFloat(getComputedStyle(apres).marginTop) !== 0) continue;
            const [haut, bas] = [avant.getBoundingClientRect(), apres.getBoundingClientRect()];
            if (Math.abs(haut.left - bas.left) < 1 && bas.top >= haut.bottom) ecarts.push(Math.round(((bas.top - haut.bottom) / rem) * 100) / 100);
          }
        }
        return {
          largeur: document.documentElement.clientWidth,
          conteneurs: conteneurs.length,
          margesDeCote: [...new Set(conteneurs.flat())],
          grilles: grilles.length,
          ecartsDeclares: [...new Set(grilles.flatMap(grille => [enRem(getComputedStyle(grille).rowGap), enRem(getComputedStyle(grille).columnGap)]))],
          ecartsMesures: [...new Set(ecarts)],
          cartesMesurees: ecarts.length,
        };
      });
      // Le test ne passe pas à vide : la page a des conteneurs, des grilles et des cartes l'une sous l'autre.
      expect(vu.largeur).toBe(390);
      expect(vu.conteneurs).toBeGreaterThan(0);
      expect(vu.grilles).toBeGreaterThan(0);
      expect(vu.cartesMesurees).toBeGreaterThan(0);
      expect({ margesDeCote: vu.margesDeCote, ecartsDeclares: vu.ecartsDeclares, ecartsMesures: vu.ecartsMesures }).toEqual({
        margesDeCote: [1.5],
        ecartsDeclares: [1.5],
        ecartsMesures: [1.5],
      });
    } finally {
      await telephone.close();
    }
  }, 90_000);

  // Sur une page plus large que l'écran, Chromium ancre un élément fixe à une fenêtre agrandie à la largeur de la
  // page : la barre du bas s'étirait (« Menu » à 453 px sur /arbre-genealogique, écran de 390 px) et passait sous
  // le bas de l'écran. L'écran, c'est la fenêtre visuelle : la barre doit y tenir, en largeur et en hauteur.
  it("/arbre-genealogique : la barre du bas reste sur l'écran, même si la page défile de côté", async () => {
    const telephone = await ouvrirUnTelephone();
    const page = await telephone.newPage();
    const onglets = () =>
      page.evaluate(() => {
        const vue = window.visualViewport!;
        // L'écran, dans les coordonnées de la fenêtre de mise en page (celles de getBoundingClientRect).
        const ecran = { gauche: vue.offsetLeft, droite: vue.offsetLeft + vue.width, haut: vue.offsetTop, bas: vue.offsetTop + vue.height };
        const cadres = [...document.querySelectorAll('nav[aria-label="Navigation mobile"] [data-onglet]')].map(onglet => ({ cle: onglet.getAttribute("data-onglet"), cadre: onglet.getBoundingClientRect() }));
        return {
          ecran: [Math.round(vue.width), Math.round(vue.height)],
          pageLarge: window.innerWidth > vue.width * vue.scale + 20,
          onglets: cadres.map(({ cle }) => cle),
          horsDeLEcran: cadres
            // 4 px de tolérance en bas : la case d'un onglet déborde un peu de la barre.
            .filter(({ cadre }) => cadre.left < ecran.gauche - 1 || cadre.right > ecran.droite + 1 || cadre.top < ecran.haut || cadre.bottom > ecran.bas + 4)
            .map(({ cle, cadre }) => `${cle} : ${Math.round(cadre.left)}→${Math.round(cadre.right)} × ${Math.round(cadre.top)}→${Math.round(cadre.bottom)}`),
        };
      });
    try {
      await openAndSettle(page, "/arbre-genealogique");
      expect(await onglets()).toMatchObject({ ecran: [390, 844], onglets: ["accueil", "decouvrir", "rechercher", "menu"], horsDeLEcran: [] });

      // La même page, rendue deux fois plus large que l'écran : le test ne dépend pas de ce qui la fait défiler.
      await page.evaluate(() => {
        const large = document.createElement("div");
        large.style.cssText = "width: 800px; height: 10px;";
        (document.querySelector("main") ?? document.body).append(large);
      });
      await expect.poll(async () => (await onglets()).pageLarge, { timeout: 5_000 }).toBe(true);
      await expect.poll(async () => (await onglets()).horsDeLEcran, { timeout: 5_000 }).toEqual([]);
      expect(await onglets()).toMatchObject({ ecran: [390, 844], pageLarge: true });
      // « Menu » se touche : il ouvre le menu des sept rubriques.
      await page.locator('nav[aria-label="Navigation mobile"] [data-onglet="menu"]').click({ timeout: 10_000 });
      await page.getByRole("dialog", { name: "Menu de navigation" }).waitFor({ state: "visible", timeout: 5_000 });
    } finally {
      await telephone.close();
    }
  }, 90_000);

  // Les pages que l'étape 7 faisait défiler un peu plus de côté : une rangée de boutons qui ne revenait pas à la
  // ligne. Le test ne compte pas les pixels (ils dépendent de la police) : il cherche un bouton, un lien ou un
  // onglet qui sort de l'écran par la droite, hors d'une boîte qui défile et hors d'un élément fixe.
  const RANGEES_QUI_REVIENNENT_A_LA_LIGNE = [
    "/admin/molecule-kg-enrichment",
    "/varietes/1",
    "/admin/gbif-enrichment",
    "/admin/molecules",
    "/admin/synergies",
    "/admin/thermal-matrix",
    "/admin/validation",
    "/arbre-genealogique",
    "/comparateur-terpenes",
    "/admin/enrichissements",
    "/graphe-plante-molecule",
    "/laboratoire/matrice-interactive",
    "/outils/generateur-formules",
    "/programmes-recherche/resines-cbd",
    "/admin/sourcing",
    "/synergies/graphe",
    // Deux pages que les marges retrouvées (1,5 rem) faisaient défiler de côté à leur tour, pour la même raison.
    "/bibliographie",
    "/admin/bibliographie",
  ] as const;

  it("aucun bouton ne sort de l'écran par la droite sur les pages dont une rangée de boutons ne revenait pas à la ligne", async () => {
    const telephone = await ouvrirUnTelephone({ administrateur: true });
    // Sans session, la fiche plante porte un bouton de plus, « Contribuer (connexion requise) » : c'est lui qui sortait.
    const visiteur = await ouvrirUnTelephone();
    const sortis: Record<string, string[]> = {};
    let boutons = 0;
    try {
      for (const adresse of [...RANGEES_QUI_REVIENNENT_A_LA_LIGNE, "/plantes/1"]) {
        const page = await (adresse === "/plantes/1" ? visiteur : telephone).newPage();
        await openAndSettle(page, adresse);
        const vu = await page.evaluate(() => {
          const ecran = document.documentElement.clientWidth;
          const visible = (element: Element) => {
            const cadre = element.getBoundingClientRect();
            return cadre.width > 0 && cadre.height > 0;
          };
          // Dans une boîte qui défile ou qui coupe, ou dans un élément fixe : ce qui dépasse n'élargit pas la page.
          const horsDuFlux = (element: Element) => {
            for (let parent: Element | null = element; parent && parent !== document.body; parent = parent.parentElement) {
              const style = getComputedStyle(parent);
              if (style.position === "fixed") return true;
              if (parent !== element && /auto|scroll|hidden|clip/.test(style.overflowX)) return true;
            }
            return false;
          };
          const cibles = [...document.querySelectorAll('button, a[href], [role="button"], [role="tab"]')].filter(visible).filter(element => !horsDuFlux(element));
          return {
            boutons: cibles.length,
            sortis: cibles
              .filter(element => element.getBoundingClientRect().right > ecran + 1)
              .map(element => `${(element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30)} (jusqu'à ${Math.round(element.getBoundingClientRect().right)} px)`),
          };
        });
        boutons += vu.boutons;
        if (vu.sortis.length > 0) sortis[adresse] = vu.sortis;
        await page.close();
      }
      // Le test ne passe pas à vide : il a bien vu des boutons.
      expect(boutons).toBeGreaterThan(RANGEES_QUI_REVIENNENT_A_LA_LIGNE.length * 5);
      expect(sortis).toEqual({});
    } finally {
      await telephone.close();
      await visiteur.close();
    }
  }, 300_000);
});

/**
 * Lot L, étape 2 — le pilote de la littérature reliée, sur la base de test,
 * réseau du serveur coupé. L'administrateur choisit une plante, lance le
 * pilote et télécharge les candidats. Ce passage vérifie aussi les requêtes
 * du pilote sur le vrai schéma : la méthode D (liens déjà en base) lit la
 * base de test et rend les deux liens de la plante n° 2 (une fiche de la
 * bibliographie, une référence génomique), en disant que le DOI de la
 * fiche n'a pas pu être contrôlé ; les méthodes qui interrogent une source
 * externe disent qu'elle est injoignable, sans erreur dans la console. La garde (page fermée sans session et à un compte
 * ordinaire) est vérifiée par server/garde-admin.test.ts, qui lit App.tsx.
 */
describe("lot L : le pilote de la littérature reliée", () => {
  it("/admin/bibliographie/pilote : chercher une plante, lancer, lire les candidats, télécharger le TSV", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/admin/bibliographie/pilote");
      await page.locator('[data-pilote="saisie"]').fill("2");
      await page.getByRole("button", { name: "Chercher" }).click();
      const entite = page.locator('[data-pilote="entite"]').first();
      await entite.waitFor({ timeout: 15_000 });
      expect(await entite.getAttribute("data-entite-id")).toBe("2");
      await entite.click();
      await page.getByRole("button", { name: "Lancer" }).click();
      const resultat = page.locator('[data-pilote="resultat"]');
      await resultat.waitFor({ timeout: 75_000 });

      const etats = await page.evaluate(() =>
        Object.fromEntries(
          [...document.querySelectorAll("[data-pilote-methode]")].map(ligne => [
            ligne.getAttribute("data-pilote-methode"),
            { etat: ligne.getAttribute("data-etat"), candidats: Number(ligne.getAttribute("data-candidats")) },
          ])
        )
      );
      expect(etats).toEqual({
        A: { etat: "source injoignable", candidats: 0 },
        B: { etat: "source injoignable", candidats: 0 },
        C: { etat: "sans objet", candidats: 0 },
        // Les liens sont lus en base ; le DOI de la fiche n'a pas pu être contrôlé, OpenAlex étant injoignable.
        D: { etat: "source injoignable", candidats: 2 },
        E: { etat: "sans objet", candidats: 0 },
      });
      expect(await page.locator('[data-pilote="candidat"]').count()).toBe(2);
      const liens = await page.locator('[data-pilote="candidat"]').allInnerTexts();
      expect(liens.some(texte => texte.includes("oui (bibliography_entity_links, supporting"))).toBe(true);
      expect(liens.some(texte => texte.includes("oui (genomic_plant_links"))).toBe(true);
      expect(liens.every(texte => texte.includes("déjà en base"))).toBe(true);

      if (artefacts) {
        fs.mkdirSync(artefacts, { recursive: true });
        await page.screenshot({ path: path.join(artefacts, "lot-l-pilote-plante-2.png"), fullPage: true });
      }
      const [telechargement] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Télécharger les candidats (TSV)" }).click(),
      ]);
      expect(telechargement.suggestedFilename()).toMatch(/^pilote-plante-2-.*\.tsv$/);
      const tsv = fs.readFileSync((await telechargement.path())!, "utf8");
      const lignes = tsv.replace(/\n$/, "").split("\n");
      expect(lignes[0]).toMatch(/^# PERFUMUM — pilote de la littérature reliée/);
      const donnees = lignes.filter(ligne => !ligne.startsWith("# "));
      expect(donnees).toHaveLength(3);
      expect(donnees[0].split("\t")[0]).toBe("methode");
      for (const ligne of donnees) expect(ligne.split("\t")).toHaveLength(19);

      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 120_000);

  it("/admin/bibliographie/pilote : « Contrôler tous les DOI » rend un bilan et un TSV", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/admin/bibliographie/pilote");
      await page.getByRole("button", { name: "Contrôler tous les DOI" }).click();
      const bilan = page.locator('[data-pilote="controle"]');
      await bilan.waitFor({ timeout: 75_000 });
      expect(Number(await bilan.getAttribute("data-fiches"))).toBeGreaterThan(0);
      const [telechargement] = await Promise.all([
        page.waitForEvent("download"),
        page.getByRole("button", { name: "Télécharger le contrôle (TSV)" }).click(),
      ]);
      const tsv = fs.readFileSync((await telechargement.path())!, "utf8");
      expect(tsv.split("\n")[0]).toMatch(/^# PERFUMUM — contrôle des DOI/);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 120_000);
});

/**
 * Lot N3d, C9 : les valeurs par défaut vidées par n3-defauts.mjs s'affichent « non renseigné » :
 * une molécule sans point d'ébullition ni radar, une recette sans durées des notes. Écrites dans
 * la base de test le temps du test (première molécule, première recette), puis remises.
 */
describe("lot N3d, C9 : une valeur vidée s'affiche « non renseigné »", () => {
  // Une molécule et une recette à elles, copiées de la première : molecules.getById et
  // recettes.getById gardent leur réponse cinq minutes en mémoire, et d'autres cas du garde-fou
  // ouvrent la molécule 1 et la recette 1 avant celui-ci.
  const moleculeId = 9_712_001;
  const recetteId = 9_712_002;
  const RADAR = ["radar_intensity", "radar_freshness", "radar_warmth", "radar_sweetness", "radar_spiciness", "radar_earthiness"];
  const DUREES = ["duree_tete_min", "duree_coeur_min", "duree_fond_min"];

  async function retirer() {
    await withMysqlConnection(async connection => {
      await connection.query("DELETE FROM molecules WHERE id = ?", [moleculeId]);
      await connection.query("DELETE FROM recettes WHERE id = ?", [recetteId]);
    });
  }

  beforeAll(async () => {
    await retirer();
    await withMysqlConnection(async connection => {
      await connection.query("CREATE TEMPORARY TABLE garde_fou_molecule AS SELECT * FROM molecules ORDER BY id LIMIT 1");
      await connection.query(
        `UPDATE garde_fou_molecule SET id = ?, name = 'AAA molécule garde-fou C9', boilingPoint = NULL, ${RADAR.map(c => `\`${c}\` = NULL`).join(", ")}`,
        [moleculeId]
      );
      await connection.query("INSERT INTO molecules SELECT * FROM garde_fou_molecule");
      await connection.query("DROP TEMPORARY TABLE garde_fou_molecule");

      await connection.query("CREATE TEMPORARY TABLE garde_fou_recette AS SELECT * FROM recettes ORDER BY id LIMIT 1");
      await connection.query(
        `UPDATE garde_fou_recette SET id = ?, notes_tete = COALESCE(notes_tete, 'bergamote'), ${DUREES.map(c => `\`${c}\` = NULL`).join(", ")}`,
        [recetteId]
      );
      await connection.query("INSERT INTO recettes SELECT * FROM garde_fou_recette");
      await connection.query("DROP TEMPORARY TABLE garde_fou_recette");
    });
  });

  afterAll(retirer);

  it("/molecules/:id, onglet « Données scientifiques » : le point d'ébullition est « non renseigné »", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/molecules/${moleculeId}?tab=scientific`);
      const cellule = page.locator('[data-valeur="point-ebullition"]');
      await cellule.waitFor({ timeout: 15_000 });
      expect(await cellule.innerText()).toMatch(/Non renseigné/);
      // Le réseau du serveur est coupé : l'onglet dit que PubChem est injoignable (attendu, voir EXPECTED_ERRORS).
      expect(errors.filter(e => !/PubChem est injoignable/.test(e))).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/programmes-recherche/resines-cbd/:id : les durées des notes sont « non renseignées »", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/programmes-recherche/resines-cbd/${recetteId}`);
      const bloc = page.locator('[data-valeur="durees-notes"]');
      await bloc.waitFor({ timeout: 15_000 });
      const texte = await bloc.innerText();
      expect(texte).toMatch(/non renseignée/);
      expect(texte).not.toMatch(/0-15min|15-60min|60min\+/);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);
});

/**
 * Lot N3d, C10 : une fiche de plante masquée (plantes_masquees) répond 404 à son adresse, la page
 * dit « Plante non trouvée », et la liste des plantes ne la montre pas. Une plante d'essai au nom
 * unique, masquée le temps du test.
 */
describe("lot N3d, C10 : une plante masquée répond 404 et n'est pas listée", () => {
  const JETON_MASQUEE = "n3dgardefou7a1";
  const PLANTE_MASQUEE = 9_711_001;
  // Le contexte principal est celui d'un administrateur, qui voit les fiches
  // masquées : un visiteur, sans cookie, a le sien.
  let visiteur: BrowserContext | undefined;

  beforeAll(async () => {
    await withMysqlConnection(async connection => {
      await connection.query("DELETE FROM plantes_masquees WHERE plant_id = ?", [PLANTE_MASQUEE]);
      await connection.query("DELETE FROM plants WHERE id = ?", [PLANTE_MASQUEE]);
      await connection.query("CREATE TEMPORARY TABLE garde_fou_plante AS SELECT * FROM plants ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_plante SET id = ?, name = ?, latin_name = ?", [PLANTE_MASQUEE, `AAA ${JETON_MASQUEE}`, `Aaa ${JETON_MASQUEE}`]);
      await connection.query("INSERT INTO plants SELECT * FROM garde_fou_plante");
      await connection.query("DROP TEMPORARY TABLE garde_fou_plante");
      await connection.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'C10 : essai du garde-fou', 'essai')", [PLANTE_MASQUEE]);
    });
    visiteur = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    await visiteur.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
      return route.abort("blockedbyclient");
    });
  });

  afterAll(async () => {
    await visiteur?.close();
    await withMysqlConnection(async connection => {
      await connection.query("DELETE FROM plantes_masquees WHERE plant_id = ?", [PLANTE_MASQUEE]);
      await connection.query("DELETE FROM plants WHERE id = ?", [PLANTE_MASQUEE]);
    });
  });

  it("/plantes/:id d'une plante masquée, pour un visiteur : 404, « Plante non trouvée »", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      const response = await page.goto(`${baseUrl}/plantes/${PLANTE_MASQUEE}`, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(404);
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
      await expect.poll(async () => page.getByText("Plante non trouvée").count(), { timeout: 15_000 }).toBeGreaterThan(0);
      expect(await page.locator("body").innerText()).not.toContain(JETON_MASQUEE);
      // Le document de la page est le seul 404 attendu.
      expect(errors.filter(e => !/status of 404/.test(e))).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/plantes ne la montre pas à un visiteur, même cherchée par son nom", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      // Le texte affiché, pas le code de la page : le champ de recherche
      // reprend la requête de l'adresse.
      await openAndSettle(page, `/plantes?q=${JETON_MASQUEE}`);
      expect(await page.locator("body").innerText()).not.toContain(JETON_MASQUEE);
      await openAndSettle(page, "/plantes");
      expect(await page.locator("body").innerText()).not.toContain(JETON_MASQUEE);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("un administrateur l'ouvre, avec la mention « Fiche masquée du site public »", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      const response = await page.goto(`${baseUrl}/plantes/${PLANTE_MASQUEE}`, { waitUntil: "domcontentloaded" });
      expect(response?.status()).toBe(200);
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
      await expect.poll(async () => page.locator('[data-mention="masquee"]').count(), { timeout: 15_000 }).toBeGreaterThan(0);
      expect(await page.locator('[data-mention="masquee"]').first().innerText()).toContain("Fiche masquée du site public");
      expect(await page.locator("body").innerText()).toContain(JETON_MASQUEE);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);
});

/**
 * Lot R1 : les pages qui se déplient. Une plante, une molécule, une fiche de la bibliographie qui
 * rapporte leur couple, deux énoncés de Ted (synthétiques) reliés à la plante : la page de
 * l'article s'ouvre une fois chaque partie du site ; le volet « Pourquoi ce lien ? » s'ouvre et se
 * ferme (Échap, focus rendu) ; un administrateur ouvre la carte d'un énoncé, et sa comparaison.
 * Un visiteur n'appelle jamais une procédure des notes de Ted (sourcesTed.*).
 */
describe("lot R1 : page d'un article, volet « pourquoi ? », carte d'un énoncé", () => {
  const R1 = 9_714_000;
  const PLANTE = R1 + 1;
  const MOLECULE = R1 + 2;
  const FICHE = R1 + 3;
  const LOT = R1 + 4;
  const ENONCE = R1 + 5;
  const VOISIN = R1 + 6;
  const PONTS = [R1 + 7, R1 + 8];
  const JETON = "r1gardefou";
  let visiteur: BrowserContext | undefined;
  /** Les procédures appelées par le visiteur. */
  const appelsDuVisiteur: string[] = [];

  async function retirer() {
    await withMysqlConnection(async connection => {
      await connection.query("DELETE FROM rapprochements_proposes WHERE id IN (?)", [PONTS]);
      await connection.query("DELETE FROM enonce_entree_liens WHERE enonce_id IN (?)", [[ENONCE, VOISIN]]);
      await connection.query("DELETE FROM enonces WHERE id IN (?)", [[ENONCE, VOISIN]]);
      await connection.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
      await connection.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
      await connection.query("DELETE FROM plant_molecules WHERE plant_id = ?", [PLANTE]);
      await connection.query("DELETE FROM bibliography_entries WHERE id = ?", [FICHE]);
      await connection.query("DELETE FROM molecules WHERE id = ?", [MOLECULE]);
      await connection.query("DELETE FROM plants WHERE id = ?", [PLANTE]);
    });
  }

  beforeAll(async () => {
    await retirer();
    await withMysqlConnection(async connection => {
      await connection.query("CREATE TEMPORARY TABLE garde_fou_r1_plante AS SELECT * FROM plants ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_r1_plante SET id = ?, name = ?, latin_name = ?", [PLANTE, `AAA plante ${JETON}`, `Aaa ${JETON}`]);
      await connection.query("INSERT INTO plants SELECT * FROM garde_fou_r1_plante");
      await connection.query("DROP TEMPORARY TABLE garde_fou_r1_plante");
      await connection.query("CREATE TEMPORARY TABLE garde_fou_r1_molecule AS SELECT * FROM molecules ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_r1_molecule SET id = ?, name = ?", [MOLECULE, `AAA molécule ${JETON}`]);
      await connection.query("INSERT INTO molecules SELECT * FROM garde_fou_r1_molecule");
      await connection.query("DROP TEMPORARY TABLE garde_fou_r1_molecule");
      await connection.query("INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', 2020, 'Revue')", [
        FICHE,
        `${JETON}-1`,
        `Article ${JETON}`,
      ]);
      await connection.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [PLANTE, MOLECULE]);
      await connection.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'garde-fou-r1', 'fini')", [LOT]);
      await connection.query(
        `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
         VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
        [PLANTE, MOLECULE, FICHE, PLANTE, MOLECULE, LOT]
      );
      for (const [id, assertion, statut] of [
        [ENONCE, `Affirmation ${JETON}`, "Canonique"],
        [VOISIN, `Autre affirmation ${JETON}`, "Candidate"],
      ] as const)
        await connection.query("INSERT INTO enonces (id, cle, assertion, sujet, statut, methode) VALUES (?, ?, ?, ?, ?, 'test')", [id, `${JETON}-${id}`, assertion, `Plante ${JETON}`, statut]);
      await connection.query("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?)", [ENONCE, FICHE]);
      for (const [n, enonce] of [
        [0, ENONCE],
        [1, VOISIN],
      ] as const)
        await connection.query(
          `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
           VALUES (?, 'enonces', ?, 'sujet', 'Taxon', ?, ?, ?, 'nom contenu', 'Acceptée', 'garde-fou')`,
          [PONTS[n], enonce, PLANTE, `${JETON}-c${n}`, `AAA plante ${JETON}`]
        );
    });
    visiteur = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    await visiteur.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseUrl && url.pathname.startsWith("/api/trpc/")) appelsDuVisiteur.push(...url.pathname.slice("/api/trpc/".length).split(","));
      if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
      return route.abort("blockedbyclient");
    });
  });

  afterAll(async () => {
    await visiteur?.close();
    await retirer();
  });

  it("/articles/:id, pour un visiteur : un en-tête, un pied de page, un fil d'Ariane (… › Bibliographie › titre), la composition, aucune erreur", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/articles/${FICHE}`);
      await page.locator('[data-page="article"]').waitFor({ timeout: 15_000 });
      expect(await page.evaluate(compter)).toEqual({ entetes: 1, pieds: 1, filsAriane: 1 });
      const fil = (await page.locator("[data-fil-ariane-entete]").first().innerText()).replace(/\s+/g, " ");
      expect(fil).toMatch(/Projet et sources.*Bibliographie.*Article r1gardefou/);
      expect(await page.locator(`[data-couple="${PLANTE}-${MOLECULE}"]`).count()).toBe(1);
      // L'atelier est réservé à l'administration.
      expect(await page.locator('[data-section="atelier"]').count()).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/plantes/:id, pour un visiteur : le volet « Pourquoi ce lien ? » s'ouvre, Échap le ferme, le focus revient au bouton", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const bouton = page.locator(`[data-section="liens-et-provenance"] [data-bouton-pourquoi="molécule:${MOLECULE}"]`).first();
      await bouton.waitFor({ timeout: 15_000 });
      await bouton.scrollIntoViewIfNeeded();
      expect(await bouton.getAttribute("aria-label")).toBe("Pourquoi ce lien ?");
      await bouton.click();
      const volet = page.locator('[data-volet-des-liens="pourquoi"]');
      await volet.waitFor({ state: "visible", timeout: 15_000 });
      // Deux lignes : le couple enregistré (B) et l'article qui le rapporte (L).
      await expect.poll(async () => volet.locator("[data-ligne-pourquoi]").count(), { timeout: 15_000 }).toBe(2);
      expect(await volet.locator("[data-volet-contexte]").innerText()).toContain(`AAA plante ${JETON}`);
      await page.keyboard.press("Escape");
      await expect.poll(async () => page.locator('[data-volet-des-liens="pourquoi"]').count(), { timeout: 10_000 }).toBe(0);
      expect(await page.evaluate(() => document.activeElement?.getAttribute("data-bouton-pourquoi") ?? null)).toBe(`molécule:${MOLECULE}`);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("un visiteur n'a appelé aucune procédure des notes de Ted", () => {
    expect(appelsDuVisiteur.length).toBeGreaterThan(0);
    expect(appelsDuVisiteur.filter(nom => nom.startsWith("sourcesTed."))).toEqual([]);
  });

  it("en administrateur : la carte d'un énoncé s'ouvre depuis « Liens et provenance », et compare deux énoncés", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const bouton = page.locator(`[data-section="liens-et-provenance"] [data-bouton-carte="${ENONCE}"]`).first();
      await bouton.waitFor({ timeout: 15_000 });
      await bouton.scrollIntoViewIfNeeded();
      await bouton.click();
      const carte = page.locator('[data-volet-des-liens="carte"]');
      await carte.locator("[data-affirmation]").waitFor({ timeout: 15_000 });
      expect(await carte.locator("[data-affirmation]").innerText()).toContain(`Affirmation ${JETON}`);
      // Le voisin (même sujet écrit) : « comparer » montre deux colonnes, « ≠ » sur ce qui diffère.
      await carte.locator(`[data-voisin="${VOISIN}"] button`, { hasText: "comparer" }).click();
      await carte.locator("[data-comparaison] table").waitFor({ timeout: 15_000 });
      const differe = carte.locator('[data-comparaison] tr[data-differe="oui"]');
      expect(await differe.count()).toBeGreaterThan(0);
      expect(await differe.first().innerText()).toContain("≠");
      await page.keyboard.press("Escape");
      await expect.poll(async () => page.locator('[data-volet-des-liens="carte"]').count(), { timeout: 10_000 }).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("en administrateur : l'atelier de la page d'un article ouvre la carte d'un énoncé", async () => {
    const page = await context!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/articles/${FICHE}`);
      const atelier = page.locator('[data-section="atelier"]');
      await atelier.locator(`[data-enonce="${ENONCE}"]`).waitFor({ timeout: 15_000 });
      await atelier.locator(`[data-bouton-carte="${ENONCE}"]`).first().click();
      await page.locator('[data-volet-des-liens="carte"] [data-affirmation]').waitFor({ timeout: 15_000 });
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);
});

describe("lot R4 : le portrait aux cinq échelles, « Lire une figure »", () => {
  const R4 = 9_716_000;
  const PLANTE = R4 + 1;
  const MASQUEE = R4 + 2;
  const MOLECULES = [R4 + 11, R4 + 12];
  const FICHES = [R4 + 21, R4 + 22];
  const LOT = R4 + 30;
  const JETON = "r4gardefou";
  // Une adresse à ce bloc, comme au bloc S1 : celle de la machine a déjà presque épuisé les 300 appels par
  // quart d'heure du limiteur, et chaque fiche en fait un de plus depuis l'explorateur (lot X1).
  const ADRESSE_DU_BLOC = { "X-Forwarded-For": "10.79.0.2" };
  let visiteur: BrowserContext | undefined;
  const appelsDuVisiteur: string[] = [];

  async function retirer() {
    await withMysqlConnection(async connection => {
      await connection.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
      await connection.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
      await connection.query("DELETE FROM plant_molecules WHERE plant_id IN (?)", [[PLANTE, MASQUEE]]);
      await connection.query("DELETE FROM plantes_masquees WHERE plant_id = ?", [MASQUEE]);
      await connection.query("DELETE FROM bibliography_entries WHERE id IN (?)", [FICHES]);
      await connection.query("DELETE FROM molecules WHERE id IN (?)", [MOLECULES]);
      await connection.query("DELETE FROM plants WHERE id IN (?)", [[PLANTE, MASQUEE]]);
    });
  }

  beforeAll(async () => {
    await retirer();
    await withMysqlConnection(async connection => {
      for (const [id, nom] of [
        [PLANTE, `AAA plante ${JETON}`],
        [MASQUEE, `AAA plante masquée ${JETON}`],
      ] as const) {
        await connection.query("CREATE TEMPORARY TABLE garde_fou_r4_plante AS SELECT * FROM plants ORDER BY id LIMIT 1");
        await connection.query("UPDATE garde_fou_r4_plante SET id = ?, name = ?, latin_name = ?, gbif_countries = NULL", [id, nom, `Aaa ${JETON}`]);
        await connection.query("INSERT INTO plants SELECT * FROM garde_fou_r4_plante");
        await connection.query("DROP TEMPORARY TABLE garde_fou_r4_plante");
      }
      await connection.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'R4 : essai du garde-fou', 'essai')", [MASQUEE]);
      for (const [n, id] of MOLECULES.entries()) {
        await connection.query("CREATE TEMPORARY TABLE garde_fou_r4_molecule AS SELECT * FROM molecules ORDER BY id LIMIT 1");
        await connection.query("UPDATE garde_fou_r4_molecule SET id = ?, name = ?", [id, `AAA molécule ${n + 1} ${JETON}`]);
        await connection.query("INSERT INTO molecules SELECT * FROM garde_fou_r4_molecule");
        await connection.query("DROP TEMPORARY TABLE garde_fou_r4_molecule");
      }
      for (const [n, id] of FICHES.entries())
        await connection.query("INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', ?, 'Revue')", [
          id,
          `${JETON}-${n + 1}`,
          `Article ${n + 1} ${JETON}`,
          2010 + 8 * n,
        ]);
      // La molécule 1 : une ligne de la base (B) et deux articles ; la molécule 2 : le seul article 1.
      await connection.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B'), (?, ?, 'essai', 'B')", [
        PLANTE,
        MOLECULES[0],
        MASQUEE,
        MOLECULES[0],
      ]);
      await connection.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'garde-fou-r4', 'fini')", [LOT]);
      for (const [fiche, molecule] of [
        [FICHES[0], MOLECULES[0]],
        [FICHES[1], MOLECULES[0]],
        [FICHES[0], MOLECULES[1]],
      ])
        await connection.query(
          `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
           VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
          [PLANTE, molecule, fiche, PLANTE, molecule, LOT]
        );
    });
    visiteur = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR", acceptDownloads: true, extraHTTPHeaders: ADRESSE_DU_BLOC });
    await visiteur.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseUrl && url.pathname.startsWith("/api/trpc/")) appelsDuVisiteur.push(...url.pathname.slice("/api/trpc/".length).split(","));
      if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
      return route.abort("blockedbyclient");
    });
  });

  afterAll(async () => {
    await visiteur?.close();
    await retirer();
  });

  it("/plantes/:id, pour un visiteur : le portrait se rend en vignette, en figure et en frise, sans erreur", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const section = page.locator(`[data-portrait-cinq-echelles="${PLANTE}"]`);
      await section.locator('[data-dessin="figure"] svg').waitFor({ timeout: 15_000 });
      const vignette = section.locator('[data-dessin="vignette"] svg');
      expect(await vignette.getAttribute("width")).toBe("36");
      expect(await vignette.locator("text, title").count()).toBe(0);
      expect(await section.locator('[data-dessin="figure"] [data-marque]').count()).toBe(2);
      expect(await section.locator('[data-dessin="frise"] [data-temoin]').count()).toBe(2);
      expect(await section.locator("h2").first().innerText()).toContain("Portrait aux cinq échelles");
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("exclure un témoin change les comptes ; réafficher les rétablit (« empreinte identique »)", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const section = page.locator(`[data-portrait-cinq-echelles="${PLANTE}"]`);
      const comptes = section.locator("[data-comptes-du-portrait]");
      await comptes.waitFor({ timeout: 15_000 });
      const avant = await comptes.innerText();
      expect(avant).toContain("2 marques avec appui");
      await section.locator("[data-liste-des-temoins] summary").click();
      await section.locator(`[data-exclure-temoin="${FICHES[0]}"]`).click();
      await expect.poll(async () => comptes.innerText(), { timeout: 10_000 }).toContain("1 marque avec appui");
      expect(await comptes.innerText()).toContain("1 témoin dans le calcul sur 2");
      expect(await section.locator('[data-dessin="figure"] [data-sans-appui="1"]').count()).toBe(1);
      expect(await section.locator('[data-apres-retrait] [data-couronne-apres="moléculaire"]').innerText()).toContain("2 → 1");
      await section.locator("[data-reafficher]").click();
      await expect.poll(async () => section.locator("[data-message-du-portrait]").innerText(), { timeout: 10_000 }).toContain("empreinte identique");
      expect(await comptes.innerText()).toBe(avant);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("les deux exports produisent un fichier : la planche SVG (date, aucun « var( »), le JSON (spécification et état)", async () => {
    const page = await visiteur!.newPage();
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const section = page.locator(`[data-portrait-cinq-echelles="${PLANTE}"]`);
      await section.locator('[data-exporter="svg"]').waitFor({ timeout: 15_000 });
      const [svg] = await Promise.all([page.waitForEvent("download"), section.locator('[data-exporter="svg"]').click()]);
      const planche = fs.readFileSync((await svg.path())!, "utf8");
      expect(svg.suggestedFilename()).toBe(`portrait-${PLANTE}-${new Date().toISOString().slice(0, 10)}.svg`);
      expect(planche).toContain("Instantané du");
      expect(planche).not.toContain("var(");
      expect((planche.match(/class="ligne-annexe"/g) ?? []).length).toBe(4);
      const [json] = await Promise.all([page.waitForEvent("download"), section.locator('[data-exporter="json"]').click()]);
      const relu = JSON.parse(fs.readFileSync((await json.path())!, "utf8"));
      expect(relu).toMatchObject({ format: "perfumum-figure/1", spec: { figure: "portrait", centre: { id: PLANTE } }, etat: { version: 1 } });
    } finally {
      await page.close();
    }
  }, 90_000);

  it("un clic sur une marque de la vue ouvre « Pourquoi ce lien ? », Échap le ferme", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const marque = page.locator(`[data-dessin="figure"] [data-marque="contient:sortant:molécule|molécule:${MOLECULES[0]}"]`);
      await marque.waitFor({ timeout: 15_000 });
      await marque.dispatchEvent("click");
      const volet = page.locator('[data-volet-des-liens="pourquoi"]');
      await volet.waitFor({ state: "visible", timeout: 15_000 });
      await expect.poll(async () => volet.locator("[data-ligne-pourquoi]").count(), { timeout: 15_000 }).toBe(3);
      await page.keyboard.press("Escape");
      await expect.poll(async () => page.locator('[data-volet-des-liens="pourquoi"]').count(), { timeout: 10_000 }).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("les énoncés publics reliés à la plante entrent dans leur couronne pour un visiteur ; un énoncé masqué ou un pont candidat, jamais (lot S1)", async () => {
    // Écrits le temps de ce test : les comptes des autres tests du bloc ne bougent pas.
    const [PUBLIC, MASQUE, CANDIDAT, AU_BORD] = [R4 + 41, R4 + 42, R4 + 43, R4 + 44];
    const TOUS = [PUBLIC, MASQUE, CANDIDAT, AU_BORD];
    const retirerLesEnonces = () =>
      withMysqlConnection(async connection => {
        await connection.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [TOUS]);
        await connection.query("DELETE FROM enonces WHERE id IN (?)", [TOUS]);
      });
    await retirerLesEnonces();
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await withMysqlConnection(async connection => {
        for (const [id, echelle, publique, pont] of [
          [PUBLIC, "Matière", 1, "Acceptée"],
          [MASQUE, "Matière", 0, "Acceptée"],
          [CANDIDAT, "Matière", 1, "Candidate"],
          [AU_BORD, null, 1, "Acceptée"],
        ] as const) {
          await connection.query("INSERT INTO enonces (id, cle, assertion, sujet, statut, methode, echelle, publique) VALUES (?, ?, ?, 'Sujet', 'Canonique', 'test', ?, ?)", [
            id,
            `${JETON}-${id}`,
            `Affirmation ${id} ${JETON}`,
            echelle,
            publique,
          ]);
          await connection.query(
            `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
             VALUES ('enonces', ?, 'sujet', 'Taxon', ?, ?, 'AAA plante', 'manuel', ?, 'garde-fou')`,
            [id, PLANTE, `${JETON}-${id}`, pont]
          );
        }
      });
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const section = page.locator(`[data-portrait-cinq-echelles="${PLANTE}"]`);
      const marque = (id: number) => section.locator(`[data-dessin="figure"] [data-marque="enonces:matière|énoncé:${id}"]`);
      await marque(PUBLIC).waitFor({ state: "attached", timeout: 15_000 });
      expect(await section.locator('[data-dessin="figure"] [data-marque*="|énoncé:"]').count()).toBe(1);
      expect(await section.locator("[data-au-bord] button").count()).toBe(1);
      const html = await section.innerHTML();
      expect(html).toContain("pont accepté (V)");
      for (const id of [MASQUE, CANDIDAT]) expect(html).not.toContain(`énoncé:${id}`);
      await marque(PUBLIC).dispatchEvent("click");
      const volet = page.locator('[data-volet-des-liens="carte"]');
      await volet.locator("[data-affirmation]").waitFor({ timeout: 15_000 });
      expect(await volet.innerText()).toContain(`Affirmation ${PUBLIC} ${JETON}`);
      expect(await volet.locator(`a[href="/enonces/${PUBLIC}"]`).count()).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
      await retirerLesEnonces();
    }
  }, 90_000);

  it("une plante masquée : 404, et la section n'est pas rendue à un visiteur", async () => {
    const page = await visiteur!.newPage();
    try {
      const reponse = await page.goto(`${baseUrl}/plantes/${MASQUEE}`, { waitUntil: "domcontentloaded" });
      expect(reponse?.status()).toBe(404);
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
      await page.waitForTimeout(1500);
      expect(await page.locator("[data-portrait-cinq-echelles]").count()).toBe(0);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/lire-une-figure : un en-tête, un pied de page, un fil d'Ariane (… › Projet et sources › Lire une figure), les traits et l'exemple, aucune erreur", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/lire-une-figure");
      await page.locator('[data-page="lire-une-figure"]').waitFor({ timeout: 15_000 });
      expect(await page.evaluate(compter)).toEqual({ entetes: 1, pieds: 1, filsAriane: 1 });
      const fil = (await page.locator("[data-fil-ariane-entete]").first().innerText()).replace(/\s+/g, " ");
      expect(fil).toMatch(/Projet et sources.*Lire une figure/);
      // Lot X2 : les huit lignes de la liste des traits ; la corolle d'exemple porte aussi `data-trait`, sur ses traits dessinés.
      expect(await page.locator("li[data-trait]").count()).toBe(8);
      expect(await page.locator("[data-ligne-de-convention]").count()).toBeGreaterThan(20);
      expect(await page.locator('[data-page="lire-une-figure"] svg [data-marque]').count()).toBeGreaterThan(5);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("un visiteur n'a appelé aucune procédure des notes de Ted", () => {
    expect(appelsDuVisiteur.some(nom => nom === "figures.portrait")).toBe(true);
    expect(appelsDuVisiteur.filter(nom => nom.startsWith("sourcesTed."))).toEqual([]);
  });

  it("en administrateur : la plante masquée a son portrait, avec la mention « masquée »", async () => {
    const page = await context!.newPage();
    await page.setExtraHTTPHeaders(ADRESSE_DU_BLOC);
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${MASQUEE}`);
      const section = page.locator(`[data-portrait-cinq-echelles="${MASQUEE}"]`);
      await section.locator('[data-dessin="figure"] svg').waitFor({ timeout: 15_000 });
      expect(await section.locator("h2").first().innerText()).toContain("masquée");
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);
});

/**
 * Lot S1 : les énoncés visibles. Trois énoncés synthétiques : un public, relié à une plante et à un
 * thème ; un public d'une autre échelle, relié à l'axe ; un masqué. Un visiteur lit la liste, la
 * filtre, ouvre une fiche, la carte publique depuis une plante, l'onglet « Énoncés » d'un axe ; un
 * administrateur relie un énoncé à une plante, puis l'en délie. Les ponts de l'essai sont retirés.
 */
describe("lot S1 : les énoncés publics, et les relier", () => {
  const S1 = 9_715_000;
  const PLANTE = S1 + 1;
  const FICHE = S1 + 2;
  const E_PLANTE = S1 + 3;
  const E_AXE = S1 + 4;
  const E_MASQUE = S1 + 5;
  const AXE = S1 + 6;
  const THEME = S1 + 7;
  const JETON = "s1gardefou";
  const SECRET = `source-secrete-${JETON}`;
  // Une adresse à ce bloc, le dernier du fichier : les tests d'avant ont déjà consommé une grande
  // part des requêtes que le limiteur de débit accorde à celle de la machine (TRUST_PROXY, plus haut).
  const ADRESSE_DU_BLOC = { "X-Forwarded-For": "10.79.0.1" };
  let visiteur: BrowserContext | undefined;
  const appelsDuVisiteur: string[] = [];

  async function retirer() {
    await withMysqlConnection(async connection => {
      const enonces = [E_PLANTE, E_AXE, E_MASQUE];
      await connection.query("DELETE FROM archive_valeurs WHERE table_nom = 'rapprochements_proposes' AND ligne_id IN (SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?))", [enonces]);
      await connection.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [enonces]);
      await connection.query("DELETE FROM enonce_entree_liens WHERE enonce_id IN (?)", [enonces]);
      await connection.query("DELETE FROM enonces WHERE id IN (?)", [enonces]);
      await connection.query("DELETE FROM theme_axe WHERE thematic_axis_id = ?", [THEME]);
      await connection.query("DELETE FROM thematic_axes WHERE id = ?", [THEME]);
      await connection.query("DELETE FROM research_axes WHERE id = ?", [AXE]);
      await connection.query("DELETE FROM bibliography_entries WHERE id = ?", [FICHE]);
      await connection.query("DELETE FROM plants WHERE id = ?", [PLANTE]);
    });
  }

  beforeAll(async () => {
    await retirer();
    await withMysqlConnection(async connection => {
      await connection.query("CREATE TEMPORARY TABLE garde_fou_s1_plante AS SELECT * FROM plants ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_s1_plante SET id = ?, name = ?, latin_name = ?", [PLANTE, `AAA plante ${JETON}`, `Aaa ${JETON}`]);
      await connection.query("INSERT INTO plants SELECT * FROM garde_fou_s1_plante");
      await connection.query("DROP TEMPORARY TABLE garde_fou_s1_plante");
      await connection.query("INSERT INTO bibliography_entries (id, entry_key, title, year) VALUES (?, ?, ?, 2021)", [FICHE, `${JETON}-1`, `Article ${JETON}`]);
      await connection.query("CREATE TEMPORARY TABLE garde_fou_s1_axe AS SELECT * FROM research_axes ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_s1_axe SET id = ?, axis_code = 'S1GF', code = 'S1GF', name = ?", [AXE, `Axe ${JETON}`]);
      await connection.query("INSERT INTO research_axes SELECT * FROM garde_fou_s1_axe");
      await connection.query("DROP TEMPORARY TABLE garde_fou_s1_axe");
      await connection.query("CREATE TEMPORARY TABLE garde_fou_s1_theme AS SELECT * FROM thematic_axes ORDER BY id LIMIT 1");
      await connection.query("UPDATE garde_fou_s1_theme SET id = ?, axis_code = 'S1GFT', name = ?", [THEME, `Thème ${JETON}`]);
      await connection.query("INSERT INTO thematic_axes SELECT * FROM garde_fou_s1_theme");
      await connection.query("DROP TEMPORARY TABLE garde_fou_s1_theme");
      await connection.query("INSERT INTO theme_axe (thematic_axis_id, research_axis_id, source) VALUES (?, ?, 'garde-fou')", [THEME, AXE]);
      for (const [id, assertion, echelle, publique] of [
        [E_PLANTE, `Affirmation végétale ${JETON}`, "Matière", 1],
        [E_AXE, `Affirmation moléculaire ${JETON}`, "Moléculaire", 1],
        [E_MASQUE, `Affirmation masquée ${JETON}`, "Matière", 0],
      ] as const)
        await connection.query(
          "INSERT INTO enonces (id, cle, assertion, sujet, statut, methode, echelle, sources_texte, publique) VALUES (?, ?, ?, ?, 'Canonique', 'test', ?, ?, ?)",
          [id, `${JETON}-${id}`, assertion, `Sujet ${id}`, echelle, SECRET, publique]
        );
      // Lot I1 : masqué par décision ; sans publie_par, il serait « en attente ».
      await connection.query("UPDATE enonces SET publie_par = 7 WHERE id = ?", [E_MASQUE]);
      await connection.query("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?)", [E_PLANTE, FICHE]);
      for (const [enonce, champ, type, cible, libelle] of [
        [E_PLANTE, "sujet", "Taxon", PLANTE, `AAA plante ${JETON}`],
        [E_PLANTE, "contexte", "Thème", THEME, `Thème ${JETON}`],
        [E_AXE, "contexte", "Axe", AXE, `Axe ${JETON}`],
      ] as const)
        await connection.query(
          `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
           VALUES ('enonces', ?, ?, ?, ?, ?, ?, 'manuel', 'Acceptée', 'garde-fou')`,
          [enonce, champ, type, cible, `${JETON}-${enonce}-${type}`, libelle]
        );
    });
    visiteur = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR", extraHTTPHeaders: ADRESSE_DU_BLOC });
    await visiteur.route("**/*", async route => {
      const url = new URL(route.request().url());
      if (url.origin === baseUrl && url.pathname.startsWith("/api/trpc/")) appelsDuVisiteur.push(...url.pathname.slice("/api/trpc/".length).split(","));
      if (url.origin === baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
      browserOutbound.push({ via: "navigateur", host: url.hostname, url: `${url.origin}${url.pathname}` });
      return route.abort("blockedbyclient");
    });
  });

  afterAll(async () => {
    await visiteur?.close();
    await retirer();
  });

  it("/enonces, pour un visiteur : la liste, le filtre par échelle, puis la fiche d'un énoncé", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/enonces");
      const ligne = (id: number) => page.locator(`[data-enonce-public="${id}"]`);
      await ligne(E_PLANTE).waitFor({ timeout: 15_000 });
      expect(await ligne(E_AXE).count()).toBe(1);
      expect(await ligne(E_MASQUE).count()).toBe(0);
      expect(await page.evaluate(compter)).toEqual({ entetes: 1, pieds: 1, filsAriane: 1 });
      expect((await page.locator("[data-fil-ariane-entete]").first().innerText()).replace(/\s+/g, " ")).toMatch(/Projet et sources.*Énoncés du projet/);

      await page.locator("#enonces-echelle").click();
      await page.getByRole("option", { name: /^Matière/ }).click();
      await expect.poll(async () => ligne(E_AXE).count(), { timeout: 15_000 }).toBe(0);
      expect(await ligne(E_PLANTE).count()).toBe(1);

      await ligne(E_PLANTE).locator(`a[href="/enonces/${E_PLANTE}"]`).click();
      await page.locator('[data-page="enonce"] [data-affirmation]').waitFor({ timeout: 15_000 });
      expect(new URL(page.url()).pathname).toBe(`/enonces/${E_PLANTE}`);
      const texte = await page.locator('[data-page="enonce"]').innerText();
      expect(texte).toContain(`Affirmation végétale ${JETON}`);
      expect(texte).toContain(`Article ${JETON}`);
      expect(texte).toContain(`Thème ${JETON}`);
      expect(texte).not.toContain(SECRET);
      expect(await page.locator("[data-administrer-enonce]").count()).toBe(0);
      expect(await page.evaluate(compter)).toEqual({ entetes: 1, pieds: 1, filsAriane: 1 });
      expect((await page.locator("[data-fil-ariane-entete]").first().innerText()).replace(/\s+/g, " ")).toMatch(/Projet et sources.*Énoncés du projet.*s1gardef/);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/enonces/:id d'un énoncé masqué, pour un visiteur : « Énoncé introuvable »", async () => {
    const page = await visiteur!.newPage();
    try {
      await openAndSettle(page, `/enonces/${E_MASQUE}`);
      await expect.poll(async () => page.locator("main, body").first().innerText(), { timeout: 15_000 }).toContain("Énoncé introuvable");
      expect(await page.locator("body").innerText()).not.toContain(`Affirmation masquée ${JETON}`);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/plantes/:id, pour un visiteur : le groupe « Énoncés du projet » ouvre la carte publique", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/plantes/${PLANTE}`);
      const section = page.locator('[data-section="liens-et-provenance"]');
      const bouton = section.locator(`[data-bouton-carte="${E_PLANTE}"]`).first();
      await bouton.waitFor({ timeout: 15_000 });
      expect(await section.innerText()).toContain("Énoncés du projet");
      await bouton.scrollIntoViewIfNeeded();
      await bouton.click();
      const carte = page.locator('[data-volet-des-liens="carte"]');
      await carte.locator("[data-affirmation]").waitFor({ timeout: 15_000 });
      expect(await carte.locator('[data-carte="publique"]').count()).toBe(1);
      expect(await carte.innerText()).not.toContain(SECRET);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("la page d'un axe a un onglet « Énoncés », par thème puis reliés à l'axe ; la page d'un article a sa section", async () => {
    const page = await visiteur!.newPage();
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/axes-recherche/S1GF");
      await page.getByRole("tab", { name: "Énoncés" }).click();
      const section = page.locator('[data-section="enonces"]');
      await section.locator(`[data-groupe-enonces="theme-${THEME}"] [data-enonce-public="${E_PLANTE}"]`).waitFor({ timeout: 15_000 });
      expect(await section.locator(`[data-groupe-enonces="axe"] [data-enonce-public="${E_AXE}"]`).count()).toBe(1);
      await openAndSettle(page, `/articles/${FICHE}`);
      await page.locator(`[data-section="enonces"] [data-enonce-public="${E_PLANTE}"]`).waitFor({ timeout: 15_000 });
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("un visiteur n'a appelé aucune procédure des notes de Ted", () => {
    expect(appelsDuVisiteur).toContain("enonces.liste");
    expect(appelsDuVisiteur.filter(nom => nom.startsWith("sourcesTed."))).toEqual([]);
  });

  it("en administrateur : relier un énoncé à une plante, puis l'en délier", async () => {
    const page = await context!.newPage();
    await page.setExtraHTTPHeaders(ADRESSE_DU_BLOC);
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, `/enonces/${E_AXE}`);
      const outils = page.locator(`[data-administrer-enonce="${E_AXE}"]`);
      await outils.waitFor({ timeout: 15_000 });
      await outils.locator(`#relier-q-${E_AXE}`).fill(JETON);
      await outils.locator(`[data-cible-a-relier="${PLANTE}"] button`).click();
      const lien = outils.locator("[data-lien-enonce]", { hasText: `AAA plante ${JETON}` });
      await expect.poll(async () => lien.count(), { timeout: 15_000 }).toBe(1);
      await lien.locator("button").click();
      await expect.poll(async () => lien.count(), { timeout: 15_000 }).toBe(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("/admin/sources/enonces : le bilan, puis le filtre des masqués", async () => {
    const page = await context!.newPage();
    await page.setExtraHTTPHeaders(ADRESSE_DU_BLOC);
    const errors = consoleErrorsOf(page);
    try {
      await openAndSettle(page, "/admin/sources/enonces");
      await expect.poll(async () => page.locator("[data-bilan-enonces]").innerText(), { timeout: 15_000 }).toMatch(/Bilan : \d+ énoncés, \d+ publics/);
      await page.locator("#f-publication").click();
      await page.getByRole("option", { name: "masqués ou rejetés" }).click();
      await expect.poll(async () => page.locator('[data-publication="public"]').count(), { timeout: 15_000 }).toBe(0);
      await expect.poll(async () => page.locator('[data-publication="masque"]').count(), { timeout: 15_000 }).toBeGreaterThan(0);
      expect(errors).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);
});

describe("bilan des requêtes sortantes", () => {
  it("aucune vers un domaine contenant manus, forge ou butterfly-effect", () => {
    const all = [...serverOutbound(), ...browserOutbound];
    const forbidden = all.filter(entry => FORBIDDEN_HOST.test(entry.host));
    expect(forbidden).toEqual([]);
    // Le test a bien vu passer des requêtes : l'interception fonctionne.
    expect(serverOutbound().length).toBeGreaterThan(0);
    expect(browserOutbound.filter(entry => entry.host === TILE_HOST).length).toBeGreaterThan(0);
  });
});
