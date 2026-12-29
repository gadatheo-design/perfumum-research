/**
 * Garde des pages d'administration, dans un vrai navigateur (lot D0).
 *
 * Démarre le site compilé en mode autonome (server/test-support/site-autonome.ts)
 * et ouvre dans Chromium chaque route de `client/src/App.tsx` :
 *
 *   1. sans session, chaque page sous `/admin` mène à la connexion et ne
 *      reçoit aucune donnée : aucun appel au serveur en dehors de la lecture
 *      de la session (`auth.me`) et de ceux que fait la page de connexion ;
 *   2. avec une session qui n'est pas administrateur, chaque page sous
 *      `/admin` affiche « Accès réservé », sans autre appel non plus ;
 *   3. avec une session administrateur, la garde laisse passer ;
 *   3 bis. sans session, une page que le plan du site range « admin » mais
 *      qui est encore à une adresse publique ne reçoit rien d'une procédure
 *      réservée (la garde ne la voit pas : c'est le serveur qui protège) ;
 *   4. sans session, aucune page publique ne reçoit de refus (401 ou 403) :
 *      réserver une procédure ne doit rien retirer à une page publique ;
 *   5. après la connexion, le paramètre `next` ne mène qu'à une page du site.
 *
 * Les routes sont lues dans `App.tsx` à chaque lancement : une page ajoutée
 * ou déplacée sous `/admin` est gardée, et vérifiée, sans toucher à ce test.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:standalone
 * (après `pnpm test:db:load` et `pnpm build:standalone`).
 * GARDE_FOU_ARTEFACTS=<dossier> y dépose garde-admin.json : le relevé de
 * chaque page ouverte.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { isAdminAddress } from "@shared/adminAddress";
import { COOKIE_NAME } from "@shared/const";
import { allProcedures } from "./test-support/appel-procedures";
import { readClientCalls } from "./test-support/appels-client";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const root = path.resolve(import.meta.dirname, "..");
const artefacts = process.env.GARDE_FOU_ARTEFACTS ? path.resolve(process.env.GARDE_FOU_ARTEFACTS) : null;
const CONCURRENCY = 4;
const ACCES_RESERVE = '[data-testid="acces-reserve"]';
/** Ce que la garde montre tant que la session n'est pas lue (client/src/components/AdminGate.tsx). */
const VERIFICATION = '[role="status"][aria-label="Vérification de l\'accès"]';
/** L'écran « Accès réservé », ou la fin de « Vérification de l'accès », est attendu au plus ce temps. */
const ATTENTE_DE_LA_GARDE_MS = 15_000;
/** La garde lit la session : `auth.me` rend le compte du visiteur, ou rien. */
const SESSION_READ = "auth.me";
/** La page de connexion du mode autonome (lot E, étape 5 : `/login` jusque-là). */
const CONNEXION = "/connexion";
/** Son ancienne adresse, qui y mène par la table des redirections. */
const ANCIENNE_CONNEXION = "/login";

/**
 * Pages publiques qui reçoivent déjà un refus sans session, relevées avant
 * le lot D0 et laissées en l'état. Clé : `route procédure`. Chaque entrée
 * donne sa raison. Le test échoue si une entrée ne sert plus.
 */
const REFUS_CONNUS: Record<string, string> = {
  // /historique-formules jusqu'à l'étape 5 du lot E.
  "/outils/historique-formules formulas.getHistory":
    "historique personnel des formules enregistrées : la page demande une connexion, avant le lot comme après",
};

type Visit = {
  route: string;
  address: string;
  /** Chemin et paramètres de l'adresse finale. */
  finalAddress: string;
  /** L'écran « Accès réservé » est affiché. */
  reserved: boolean;
  /** Procédure appelée → code de la réponse (« ok » ou le code d'erreur). */
  calls: Record<string, string>;
  /** Procédures demandées, qu'une réponse soit venue ou non. */
  demandes: string[];
  /** Attendue ouverte, la page en est restée à « Vérification de l'accès », ou vide. */
  enAttente: boolean;
  /** Ce que la page affiche à la fin de la visite, pour un message d'échec. */
  ecran: string;
};

/** L'écran que la garde doit montrer, attendu avant d'être lu. */
type EcranAttendu = "connexion" | "réservé" | "ouvert";

type TrpcEnvelope = { error?: { json?: { data?: { code?: string } } } };

/** Adresse d'exemple d'une route : chaque paramètre vaut une ligne semée. */
function exampleAddress(route: string): string {
  return route
    .split("/")
    .map(segment => {
      if (!segment.startsWith(":")) return segment;
      const name = segment.slice(1).replace(/[?*+]$/, "");
      return /id$/i.test(name) ? "1" : `${name}-1`;
    })
    .join("/");
}

let site: StandaloneSite;
let browser: Browser;
let anonymous: BrowserContext;
let ordinary: BrowserContext;
let admin: BrowserContext;
let visitCount = 0;
const report: Record<string, unknown> = {};

async function newContext(cookie?: string): Promise<BrowserContext> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
  if (cookie) {
    await context.addCookies([{ name: COOKIE_NAME, value: cookie.slice(COOKIE_NAME.length + 1), url: site.baseUrl }]);
  }
  // Aucune requête du navigateur ne sort de la machine.
  await context.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === site.baseUrl || url.protocol === "data:" || url.protocol === "blob:") return route.continue();
    return route.abort("blockedbyclient");
  });
  return context;
}

function within<T>(ms: number, work: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  return Promise.race([
    work,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`délai de ${ms / 1000} s dépassé`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

const proceduresDe = (url: string): string[] => {
  const { pathname } = new URL(url);
  return pathname.startsWith("/api/trpc/") ? decodeURIComponent(pathname.slice("/api/trpc/".length)).split(",") : [];
};

/** Le texte visible, et le nom des indicateurs d'attente, qui n'ont pas de texte. */
const ecranDe = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const attentes = [...document.querySelectorAll('[role="status"][aria-label]')].map(e => `[${e.getAttribute("aria-label")}]`);
    return [...attentes, document.body.innerText.replace(/\s+/g, " ").trim()].filter(Boolean).join(" ").slice(0, 400) || "(page vide)";
  });

async function visit(context: BrowserContext, route: string, attendu?: EcranAttendu): Promise<Visit> {
  const address = exampleAddress(route);
  const page = await context.newPage();
  // Une adresse de visiteur par page : la limite de débit compte par adresse.
  const n = ++visitCount;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}` });
  const calls: Record<string, string> = {};
  const demandes = new Set<string>();
  const pending: Promise<void>[] = [];
  page.on("request", request => proceduresDe(request.url()).forEach(nom => demandes.add(nom)));
  page.on("response", response => {
    const names = proceduresDe(response.url());
    if (!names.length) return;
    pending.push(
      (async () => {
        let envelopes: TrpcEnvelope[] = [];
        try {
          // Une réponse qui ne se termine pas (appel externe coupé) ne retient pas le test.
          const body = (await within(5_000, response.json())) as TrpcEnvelope | TrpcEnvelope[];
          envelopes = Array.isArray(body) ? body : [body];
        } catch {
          // Réponse perdue par un changement de page : seul le statut est connu.
        }
        names.forEach((name, index) => {
          const envelope = envelopes[index] ?? envelopes[0];
          calls[name] = envelope?.error?.json?.data?.code ?? (response.ok() || response.status() === 207 ? "ok" : `HTTP ${response.status()}`);
        });
      })()
    );
  });
  try {
    await page.goto(`${site.baseUrl}${address}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    if (attendu === "connexion") await page.waitForURL(url => url.pathname === CONNEXION, { timeout: 8_000 }).catch(() => undefined);
    await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
    await page.waitForTimeout(300);
    if (attendu === "réservé") {
      // Le réseau peut sembler calme avant que la page soit montée, ou pendant « Vérification de l'accès » : la
      // lecture de la session, relayée par le service worker, ne se voit pas tant qu'elle n'a pas répondu. Une
      // page ouverte à tort ne montre jamais cet écran : l'attente expire, et il manque plus bas.
      await page.locator(ACCES_RESERVE).waitFor({ timeout: ATTENTE_DE_LA_GARDE_MS }).catch(() => undefined);
      await page.waitForTimeout(300);
    }
    let enAttente = false;
    if (attendu === "ouvert") {
      // La session est lue, la page montée, et la garde a fini : avant cela, l'écran ne dit rien d'un refus.
      const passee = async () =>
        SESSION_READ in calls && (await page.evaluate(sel => !!document.querySelector("#root")?.childElementCount && !document.querySelector(sel), VERIFICATION).catch(() => false));
      const fin = Date.now() + ATTENTE_DE_LA_GARDE_MS;
      while ((enAttente = !(await passee())) && Date.now() < fin) await page.waitForTimeout(100);
      await page.waitForTimeout(300);
    }
    await Promise.all(pending);
    const final = new URL(page.url());
    const reserved = (await within(10_000, page.locator(ACCES_RESERVE).count())) > 0;
    const ecran = await within(5_000, ecranDe(page)).catch(() => "(illisible)");
    return { route, address, finalAddress: `${final.pathname}${final.search}`, reserved, calls, demandes: [...demandes], enAttente, ecran };
  } finally {
    await within(5_000, page.close()).catch(() => undefined);
  }
}

async function visitAll(context: BrowserContext, routes: string[], attendu?: EcranAttendu): Promise<Visit[]> {
  const results: Visit[] = new Array(routes.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      for (;;) {
        const index = next++;
        if (index >= routes.length) return;
        results[index] = await visit(context, routes[index], attendu);
      }
    })
  );
  return results;
}

function listing(lines: string[], limit = 30): string {
  return `\n  ${lines.slice(0, limit).join("\n  ")}${lines.length > limit ? `\n  … et ${lines.length - limit} autres` : ""}\n`;
}

const pages = readClientCalls(allProcedures().map(procedure => procedure.name)).pages.filter(
  page => page.route !== "*" && page.route !== "/404"
);
const adminRoutes = pages.filter(page => isAdminAddress(page.route)).map(page => page.route).sort();
const publicRoutes = pages.filter(page => page.classe === "publique").map(page => page.route).sort();
/** Pages que le plan du site range « admin » mais qui sont encore à une adresse publique. */
const planAdminRoutes = pages
  .filter(page => page.classe === "admin" && !isAdminAddress(page.route))
  .map(page => page.route)
  .sort();
const reservedProcedures = new Set(
  allProcedures()
    .filter(procedure => procedure.access === "admin")
    .map(procedure => procedure.name)
);

beforeAll(async () => {
  site = await startStandaloneSite();
  browser = await chromium.launch();
  anonymous = await newContext();
  ordinary = await newContext(site.ordinaryCookie);
  admin = await newContext(site.adminCookie);
}, 120_000);

afterAll(async () => {
  for (const context of [anonymous, ordinary, admin]) await context?.close().catch(() => undefined);
  await browser?.close().catch(() => undefined);
  await site?.stop();
  if (artefacts) {
    fs.mkdirSync(artefacts, { recursive: true });
    fs.writeFileSync(path.join(artefacts, "garde-admin.json"), JSON.stringify(report, null, 2));
  }
});

describe("garde des pages d'administration", () => {
  it("les routes sous /admin sont lues dans App.tsx", () => {
    expect(adminRoutes.length).toBeGreaterThan(50);
    expect(publicRoutes.length).toBeGreaterThan(200);
  });

  it(
    "sans session, chaque page /admin mène à la connexion et ne reçoit aucune donnée",
    async () => {
      // Seuls appels permis : la lecture de la session par la garde, et ce
      // que la page de connexion appelle elle-même.
      const baseline = new Set([SESSION_READ, ...Object.keys((await visit(anonymous, CONNEXION)).calls)]);
      const visits = await visitAll(anonymous, adminRoutes, "connexion");
      const notRedirected: string[] = [];
      const withData: string[] = [];
      for (const result of visits) {
        const final = new URL(result.finalAddress, site.baseUrl);
        if (final.pathname !== CONNEXION || final.searchParams.get("next") !== result.address) {
          notRedirected.push(`${result.address} → ${result.finalAddress}`);
        }
        const extra = Object.entries(result.calls).filter(([name]) => !baseline.has(name));
        if (extra.length) withData.push(`${result.address} : ${extra.map(([name, code]) => `${name} (${code})`).join(", ")}`);
      }
      report.sansSession = {
        pages: visits.length,
        nonRedirigees: notRedirected.length,
        // « Lisible » : au moins une procédure a répondu avec des données.
        lisibles: visits.filter(result => Object.entries(result.calls).some(([name, code]) => !baseline.has(name) && code === "ok")).length,
        detail: visits,
      };
      console.log(
        `[garde admin] sans session : ${visits.length} pages /admin, ${notRedirected.length} sans renvoi à la connexion, ` +
          `${(report.sansSession as { lisibles: number }).lisibles} ont reçu des données.`
      );
      expect(notRedirected, `pages /admin ouvertes sans session :${listing(notRedirected)}`).toEqual([]);
      expect(withData, `appels au serveur depuis une page /admin sans session :${listing(withData)}`).toEqual([]);
    },
    20 * 60_000
  );

  it(
    "avec une session sans rôle administrateur, chaque page /admin affiche « Accès réservé »",
    async () => {
      const baseline = new Set([SESSION_READ, ...Object.keys((await visit(ordinary, CONNEXION)).calls)]);
      const visits = await visitAll(ordinary, adminRoutes, "réservé");
      const open: string[] = [];
      const withData: string[] = [];
      for (const result of visits) {
        if (!result.reserved || new URL(result.finalAddress, site.baseUrl).pathname !== result.address) {
          const appels = result.demandes.map(nom => `${nom} (${result.calls[nom] ?? "sans réponse"})`).join(", ") || "aucun vu (un appel relayé par le service worker ne se voit qu'une fois servi)";
          open.push(`${result.address} → ${result.finalAddress}${result.reserved ? "" : " (pas d'écran « Accès réservé »)"} ; affiché : ${result.ecran} ; appels : ${appels}`);
        }
        const extra = Object.entries(result.calls).filter(([name]) => !baseline.has(name));
        if (extra.length) withData.push(`${result.address} : ${extra.map(([name, code]) => `${name} (${code})`).join(", ")}`);
      }
      report.sansRoleAdministrateur = { pages: visits.length, sansEcranReserve: open.length, detail: visits };
      console.log(`[garde admin] compte ordinaire : ${visits.length} pages /admin, ${open.length} sans écran « Accès réservé ».`);
      expect(open, `pages /admin ouvertes à un compte ordinaire :${listing(open)}`).toEqual([]);
      expect(withData, `appels au serveur depuis une page /admin, compte ordinaire :${listing(withData)}`).toEqual([]);
    },
    20 * 60_000
  );

  it(
    "tant que la session n'est pas lue, un compte ordinaire ne voit que l'attente ; puis « Accès réservé »",
    async () => {
      // Tout se regarde au niveau du contexte : le service worker du site relaie les requêtes, et une requête
      // relayée échappe à la page (et à son « réseau calme ») tant que la réponse n'est pas venue.
      const context = await newContext(site.ordinaryCookie);
      const page = await context.newPage();
      const demandes: string[] = [];
      context.on("request", request => demandes.push(...proceduresDe(request.url())));
      let lireLaSession = () => {};
      const session = new Promise<void>(resolve => (lireLaSession = resolve));
      try {
        // auth.me est retenue jusqu'à ce que l'attente ait été regardée.
        await context.route(url => proceduresDe(url.href).includes(SESSION_READ), async route => {
          await session;
          await route.continue().catch(() => undefined);
        });
        await page.goto(`${site.baseUrl}/admin/wikidata-sync`, { waitUntil: "domcontentloaded" });
        await page.locator(VERIFICATION).waitFor({ timeout: 30_000 });
        await page.waitForTimeout(1_500);
        // Lu jusqu'à ce qu'il soit monté : l'écran peut être vide un instant.
        await expect.poll(() => ecranDe(page).catch(() => ""), { timeout: 10_000 }).toBe("[Vérification de l'accès]");
        expect(await page.locator(ACCES_RESERVE).count()).toBe(0);
        expect([...new Set(demandes)]).toEqual([SESSION_READ]);

        lireLaSession();
        await page.locator(ACCES_RESERVE).waitFor({ timeout: ATTENTE_DE_LA_GARDE_MS });
        await page.waitForLoadState("networkidle", { timeout: 15_000 });
        expect(await page.locator(VERIFICATION).count()).toBe(0);
        expect([...new Set(demandes)]).toEqual([SESSION_READ]);
      } finally {
        lireLaSession();
        await context.close();
      }
    },
    90_000
  );

  it(
    "avec une session administrateur, la garde laisse passer",
    async () => {
      const visits = await visitAll(admin, adminRoutes, "ouvert");
      const blocked = visits
        .filter(result => result.reserved || new URL(result.finalAddress, site.baseUrl).pathname === CONNEXION)
        .map(result => `${result.address} → ${result.finalAddress}`);
      const refused = visits.flatMap(result =>
        Object.entries(result.calls)
          .filter(([, code]) => code === "UNAUTHORIZED" || code === "FORBIDDEN")
          .map(([name, code]) => `${result.address} : ${name} (${code})`)
      );
      const waiting = visits.filter(result => result.enAttente).map(result => `${result.address} : ${result.ecran}`);
      report.administrateur = { pages: visits.length, enAttente: waiting.length, bloquees: blocked.length, refus: refused.length };
      expect(waiting, `pages /admin restées en attente après ${ATTENTE_DE_LA_GARDE_MS / 1000} s :${listing(waiting)}`).toEqual([]);
      expect(blocked, `pages /admin fermées à l'administrateur :${listing(blocked)}`).toEqual([]);
      expect(refused, `procédures refusées à l'administrateur :${listing(refused)}`).toEqual([]);
    },
    20 * 60_000
  );
});

describe("page de connexion", () => {
  /**
   * Se connecte par le formulaire de `/connexion?next=…` ; rend l'adresse d'arrivée.
   * `depuis` : l'adresse ouverte, pour passer par l'ancienne (`/login?next=…`).
   */
  async function loginThrough(next: string, depuis: string = CONNEXION): Promise<URL> {
    // Le service worker reste actif : à la première visite, il ne recharge plus la page (server/premiere-visite-garde-fou.test.ts).
    const context = await newContext();
    const page = await context.newPage();
    try {
      const n = ++visitCount;
      await page.setExtraHTTPHeaders({ "x-forwarded-for": `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}` });
      await page.goto(`${site.baseUrl}${depuis}?next=${encodeURIComponent(next)}`, { waitUntil: "domcontentloaded" });
      // Quelle que soit l'adresse ouverte, le formulaire est celui de /connexion, et next y est intact.
      await page.waitForURL(url => url.pathname === CONNEXION, { timeout: 10_000 });
      expect(new URL(page.url()).searchParams.get("next"), `next à ${CONNEXION}, ouvert par ${depuis}`).toBe(next);
      // Après une redirection, la transition entre pages (PageTransition.tsx, sortie de 0,2 s) remonte le formulaire
      // vide : n'écrire que dans un formulaire en place depuis une demi-seconde et trente images.
      await page.waitForFunction(() => {
        const suivi = window as unknown as { champ?: Element | null; depuis: number; images: number };
        const champ = document.querySelector("#email");
        if (suivi.champ !== champ) Object.assign(suivi, { champ, depuis: performance.now(), images: 0 });
        suivi.images += 1;
        return champ !== null && suivi.images >= 30 && performance.now() - suivi.depuis >= 500;
      });
      await page.fill("#email", site.adminEmail);
      await page.fill("#password", site.adminPassword);
      await page.click('button[type="submit"]');
      // La page se recharge à l'adresse choisie ; une adresse hors du site
      // serait coupée par le test et laisserait une page d'erreur.
      await page.waitForURL(url => url.pathname !== CONNEXION, { timeout: 20_000, waitUntil: "commit" }).catch(() => undefined);
      await page.waitForTimeout(500);
      return new URL(page.url());
    } finally {
      await within(5_000, context.close()).catch(() => undefined);
    }
  }

  it(
    "après la connexion, next ramène à la page demandée du site, jamais ailleurs",
    async () => {
      const kept = await loginThrough("/admin/services?vue=test");
      expect(kept.origin).toBe(site.baseUrl);
      expect(`${kept.pathname}${kept.search}`).toBe("/admin/services?vue=test");

      for (const next of ["//exemple.test/admin", "/\\exemple.test", "https://exemple.test/", "/\t/exemple.test"]) {
        const arrival = await loginThrough(next);
        expect(arrival.origin, JSON.stringify(next)).toBe(site.baseUrl);
        expect(arrival.pathname, JSON.stringify(next)).toBe("/");
      }
    },
    3 * 60_000
  );

  // Lot E, étape 5 : /login est devenue /connexion. Un lien ou un favori vers
  // l'ancienne adresse doit arriver au même formulaire sans perdre next.
  it(
    "l'ancienne adresse /login?next=… mène à /connexion?next=…, et la connexion ramène à la page demandée",
    async () => {
      const kept = await loginThrough("/admin/services?vue=test", ANCIENNE_CONNEXION);
      expect(kept.origin).toBe(site.baseUrl);
      expect(`${kept.pathname}${kept.search}`).toBe("/admin/services?vue=test");

      // Une valeur hors du site reste refusée après la redirection.
      const refused = await loginThrough("//exemple.test/admin", ANCIENNE_CONNEXION);
      expect(refused.origin).toBe(site.baseUrl);
      expect(refused.pathname).toBe("/");
    },
    3 * 60_000
  );
});

describe("pages d'administration encore à une adresse publique", () => {
  it(
    "sans session, une page rangée « admin » par le plan du site ne reçoit rien d'une procédure réservée",
    async () => {
      // La garde ne voit pas ces pages : elles ne sont pas sous /admin. C'est
      // le serveur qui les protège, le temps que le lot E les y range.
      const visits = await visitAll(anonymous, planAdminRoutes);
      const served: string[] = [];
      let toLogin = 0;
      let withPublicData = 0;
      for (const result of visits) {
        for (const [name, code] of Object.entries(result.calls)) {
          if (code === "ok" && reservedProcedures.has(name)) served.push(`${result.address} : ${name}`);
        }
        if (new URL(result.finalAddress, site.baseUrl).pathname === CONNEXION) toLogin++;
        else if (Object.entries(result.calls).some(([name, code]) => code === "ok" && name !== SESSION_READ)) withPublicData++;
      }
      report.planAdmin = {
        pages: visits.length,
        renvoyeesALaConnexion: toLogin,
        ouvertesAvecDesLecturesPubliques: withPublicData,
        detail: visits.map(result => ({ route: result.route, arrivee: result.finalAddress, appels: result.calls })),
      };
      console.log(
        `[garde admin] ${visits.length} pages « admin » du plan à une adresse publique, sans session : ` +
          `${toLogin} renvoyées à la connexion, ${withPublicData} ouvertes avec des lectures publiques seulement, ` +
          `${served.length} réponses d'une procédure réservée.`
      );
      expect(served, `procédures réservées servies sans session :${listing(served)}`).toEqual([]);
    },
    20 * 60_000
  );
});

describe("pages publiques", () => {
  it(
    "sans session, aucune page publique ne reçoit de refus",
    async () => {
      const visits = await visitAll(anonymous, publicRoutes);
      const refused: string[] = [];
      const seen = new Set<string>();
      for (const result of visits) {
        for (const [name, code] of Object.entries(result.calls)) {
          if (code !== "UNAUTHORIZED" && code !== "FORBIDDEN") continue;
          seen.add(`${result.route} ${name}`);
          if (!(`${result.route} ${name}` in REFUS_CONNUS)) refused.push(`${result.address} : ${name} (${code})`);
        }
        const knownRefusal = Object.keys(REFUS_CONNUS).some(key => key.startsWith(`${result.route} `));
        if (result.route !== CONNEXION && result.route !== ANCIENNE_CONNEXION && !knownRefusal && new URL(result.finalAddress, site.baseUrl).pathname === CONNEXION) {
          refused.push(`${result.address} : renvoyée à la connexion`);
        }
      }
      report.pagesPubliques = { pages: visits.length, refus: refused, detail: visits.filter(result => Object.values(result.calls).some(code => code !== "ok")) };
      console.log(`[garde admin] ${visits.length} pages publiques ouvertes sans session, ${refused.length} refus.`);
      expect(refused, `refus reçus par une page publique sans session :${listing(refused)}`).toEqual([]);
      const stale = Object.keys(REFUS_CONNUS).filter(key => !seen.has(key));
      expect(stale, "entrées de REFUS_CONNUS qui ne servent plus").toEqual([]);
    },
    30 * 60_000
  );

  // Le balayage ci-dessus n'ouvre la route /rubriques/:nom qu'à une adresse
  // d'exemple, qui n'est pas une rubrique. Les sept pages de rubrique et
  // l'accueil sont les portes du menu (lot E, étape 6) : chacune s'ouvre ici
  // à sa vraie adresse.
  it(
    "sans session, l'accueil et les sept pages de rubrique s'ouvrent sans aucun refus",
    async () => {
      const rubriques = (
        JSON.parse(fs.readFileSync(path.join(root, "client/src/config/rubriques.json"), "utf8")) as {
          rubriques: { slug: string }[];
        }
      ).rubriques.map(rubrique => `/rubriques/${rubrique.slug}`);
      expect(rubriques).toHaveLength(7);
      const visits = await visitAll(anonymous, ["/", ...rubriques]);
      const refused: string[] = [];
      for (const result of visits) {
        for (const [name, code] of Object.entries(result.calls)) {
          if (code === "UNAUTHORIZED" || code === "FORBIDDEN") refused.push(`${result.address} : ${name} (${code})`);
        }
        if (result.finalAddress !== result.address) refused.push(`${result.address} : arrivée à ${result.finalAddress}`);
        if (result.reserved) refused.push(`${result.address} : « Accès réservé »`);
      }
      report.portesDuMenu = { pages: visits.map(result => result.address), refus: refused };
      expect(refused, `refus à l'accueil ou sur une page de rubrique, sans session :${listing(refused)}`).toEqual([]);
    },
    5 * 60_000
  );
});
