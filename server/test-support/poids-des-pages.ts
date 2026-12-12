/**
 * Poids des données qu'une page charge à son premier affichage (lot P).
 *
 * Le site construit en mode autonome est démarré sur la base de test
 * (server/test-support/site-autonome.ts) ; chaque page est ouverte dans
 * Chromium, sans session, jusqu'à ce que plus aucun appel à l'API ne soit en
 * cours. Pour chaque page : nombre de réponses de l'API, octets une fois
 * décompressés (ce que le navigateur lit), octets transférés (compressés),
 * procédure la plus lourde.
 *
 * Les octets décompressés sont lus dans le protocole de Chromium
 * (Network.dataReceived), pas dans le corps des réponses : une réponse de
 * plusieurs mégaoctets est comptée même si le navigateur n'en garde pas le
 * corps. Chromium sans écran ne dit pas ce qui a voyagé : chaque lecture
 * (GET) est rejouée hors du navigateur, avec le même en-tête
 * Accept-Encoding, et ses octets bruts sont comptés.
 *
 * Utilisé par tools/mesure-pages.ts et server/poids-des-pages.test.ts.
 * Préalables : base de test chargée, `pnpm build:standalone`, Chromium.
 */
import http from "node:http";
import { chromium, type BrowserContext } from "playwright-core";
import { adresseDExemple } from "./pages-gardees";
import { startStandaloneSite } from "./site-autonome";

export type PageWeight = {
  route: string;
  adresse: string;
  /** Nombre de procédures auxquelles l'API a répondu. */
  reponses: number;
  /** Octets des réponses de l'API, décompressées. */
  octets: number;
  /** Octets des réponses de l'API tels qu'ils ont voyagé (compressés). */
  transferes: number;
  /** Procédure (ou groupe de procédures d'une même requête) la plus lourde. */
  lourde: string;
  octetsLourde: number;
  /** La page ne s'est pas ouverte, ou l'API ne s'est pas tue à temps. */
  defaut?: string;
};

const CONCURRENCY = 3;
/** Sans appel à l'API pendant ce temps, la page a fini de charger. */
const QUIET_MS = 1_500;
const PAGE_TIMEOUT_MS = 90_000;

type Tracked = {
  names: string[];
  url: string;
  method: string;
  decoded: number;
  encoded: number;
  done: boolean;
  abandoned?: boolean;
  /** Code HTTP de la réponse. */
  status?: number;
};

/** Octets bruts (compressés) d'une lecture rejouée hors du navigateur. */
function transferredBytes(url: string, forwardedFor: string): Promise<number> {
  return new Promise(resolve => {
    const request = http.get(
      url,
      { headers: { "accept-encoding": "gzip, deflate, br", "x-forwarded-for": forwardedFor }, timeout: 60_000 },
      response => {
        let bytes = 0;
        response.on("data", (chunk: Buffer) => (bytes += chunk.length));
        response.on("end", () => resolve(bytes));
        response.on("error", () => resolve(0));
      }
    );
    request.on("timeout", () => request.destroy());
    request.on("error", () => resolve(0));
  });
}

async function weighOne(context: BrowserContext, baseUrl: string, route: string, visit: number): Promise<PageWeight> {
  const adresse = adresseDExemple(route);
  const page = await context.newPage();
  // Une adresse de visiteur par page : la limite de débit compte par adresse.
  const forwardedFor = `10.${(visit >> 16) & 255}.${(visit >> 8) & 255}.${visit & 255}`;
  await page.setExtraHTTPHeaders({ "x-forwarded-for": forwardedFor });
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable", { maxTotalBufferSize: 400 * 1024 * 1024, maxResourceBufferSize: 100 * 1024 * 1024 });

  const requests = new Map<string, Tracked>();
  let lastActivity = Date.now();
  cdp.on("Network.requestWillBeSent", event => {
    const url = new URL(event.request.url);
    if (!url.pathname.startsWith("/api/trpc/")) return;
    requests.set(event.requestId, {
      names: decodeURIComponent(url.pathname.slice("/api/trpc/".length)).split(","),
      url: event.request.url,
      method: event.request.method,
      decoded: 0,
      encoded: 0,
      done: false,
    });
    lastActivity = Date.now();
  });
  cdp.on("Network.responseReceived", event => {
    const tracked = requests.get(event.requestId);
    if (tracked) tracked.status = event.response.status;
  });
  cdp.on("Network.dataReceived", event => {
    const tracked = requests.get(event.requestId);
    if (!tracked) return;
    tracked.decoded += event.dataLength;
    lastActivity = Date.now();
  });
  const finish = (requestId: string) => {
    const tracked = requests.get(requestId);
    if (!tracked) return;
    tracked.done = true;
    lastActivity = Date.now();
    // Une page qui se remonte relance la même requête et abandonne la
    // première ; Chromium sans écran n'en dit rien. La requête identique qui
    // aboutit clôt donc celles qui l'ont précédée.
    for (const earlier of requests.values()) {
      if (earlier === tracked) break;
      if (!earlier.done && earlier.url === tracked.url && earlier.method === tracked.method) {
        earlier.done = true;
        earlier.abandoned = true;
      }
    }
  };
  cdp.on("Network.loadingFinished", event => finish(event.requestId));
  cdp.on("Network.loadingFailed", event => finish(event.requestId));
  const result: PageWeight = { route, adresse, reponses: 0, octets: 0, transferes: 0, lourde: "", octetsLourde: 0 };
  try {
    await page.goto(`${baseUrl}${adresse}`, { waitUntil: "domcontentloaded", timeout: 30_000 });
    // Le code de la page (morceaux chargés à la demande) arrive d'abord ; ses appels viennent ensuite.
    await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);
    lastActivity = Date.now();
    const deadline = Date.now() + PAGE_TIMEOUT_MS;
    for (;;) {
      const pending = [...requests.values()].some(tracked => !tracked.done);
      if (!pending && Date.now() - lastActivity >= QUIET_MS) break;
      if (Date.now() > deadline) {
        const waiting = [...requests.values()].filter(tracked => !tracked.done).flatMap(tracked => tracked.names);
        result.defaut = `l'API répond encore après ${PAGE_TIMEOUT_MS / 1000} s${waiting.length ? ` (${waiting.join(", ")})` : ""}`;
        break;
      }
      await page.waitForTimeout(250);
    }
    // Une requête que le serveur refuse pour sa forme (400) est un défaut de
    // la page : elle demande quelque chose que la procédure n'accepte pas.
    const refused = new Set<string>();
    for (const [requestId, tracked] of requests) {
      if (tracked.abandoned) continue;
      if (tracked.status === 400) for (const name of tracked.names) refused.add(name);
      result.reponses += tracked.names.length;
      result.octets += tracked.decoded;
      // Une écriture (POST) n'est pas rejouée : comptée telle quelle.
      result.transferes += tracked.method === "GET" ? await transferredBytes(tracked.url, forwardedFor) : tracked.decoded;
      // Une requête groupée porte une réponse par procédure, dans l'ordre.
      let parts: { name: string; bytes: number }[] = [{ name: tracked.names.join(","), bytes: tracked.decoded }];
      if (tracked.names.length > 1) {
        try {
          const { body, base64Encoded } = await cdp.send("Network.getResponseBody", { requestId });
          const parsed = JSON.parse(base64Encoded ? Buffer.from(body, "base64").toString("utf8") : body);
          if (Array.isArray(parsed) && parsed.length === tracked.names.length) {
            parts = tracked.names.map((name, index) => ({ name, bytes: Buffer.byteLength(JSON.stringify(parsed[index]), "utf8") }));
            parsed.forEach((part, index) => {
              if (part?.error?.json?.data?.httpStatus === 400 || part?.error?.data?.httpStatus === 400) refused.add(tracked.names[index]);
            });
          }
        } catch {
          // Corps non gardé par le navigateur : le groupe est compté d'un bloc.
        }
      }
      for (const part of parts) {
        if (part.bytes > result.octetsLourde) {
          result.octetsLourde = part.bytes;
          result.lourde = part.name;
        }
      }
    }
    if (refused.size && !result.defaut) result.defaut = `requête refusée par le serveur (400) : ${[...refused].join(", ")}`;
  } catch (error) {
    result.defaut = `page non ouverte : ${(error as Error).message.split("\n")[0]}`;
  } finally {
    await page.close().catch(() => undefined);
  }
  return result;
}

/** Ouvre chaque route sans session et pèse ce que l'API lui envoie. */
export async function weighPages(routes: string[]): Promise<PageWeight[]> {
  const site = await startStandaloneSite();
  // Aucune requête du navigateur ne sort de la machine : pas de mandataire, et
  // seul 127.0.0.1 se résout. Pas d'interception des requêtes : elle fausserait
  // la mesure.
  const browser = await chromium.launch({
    args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"],
  });
  const results: PageWeight[] = new Array(routes.length);
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    let next = 0;
    let visit = 0;
    await Promise.all(
      Array.from({ length: CONCURRENCY }, async () => {
        for (;;) {
          const index = next++;
          if (index >= routes.length) return;
          results[index] = await weighOne(context, site.baseUrl, routes[index], ++visit);
        }
      })
    );
  } finally {
    await browser.close().catch(() => undefined);
    await site.stop();
  }
  return results;
}
