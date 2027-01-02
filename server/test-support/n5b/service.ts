/**
 * Lot N5b-1 : PubChem rejoué. `serviceEnregistre()` rend une fonction qui a la forme de `fetch` et
 * répond par server/test-support/n5b/reponses.json ; une demande absente du fichier fait échouer le
 * test (aucun appel au réseau). `horloge()` tient lieu de temps : `attendre` avance l'horloge.
 */
import fs from "node:fs";
import path from "node:path";

export const FICHIER_REPONSES = path.resolve(process.cwd(), "server/test-support/n5b/reponses.json");
export const PUBCHEM = "https://pubchem.ncbi.nlm.nih.gov/rest/pug/";

type Echange = { demande: string; statut: number; corps: unknown; entetes?: Record<string, string> };

export function echangesEnregistres(): Echange[] {
  return JSON.parse(fs.readFileSync(FICHIER_REPONSES, "utf8")).echanges;
}

/** « GET chemin » ou « POST chemin corps » : la clé d'une demande dans le fichier. */
export function cleDeLaDemande(url: string, init?: RequestInit): string {
  const chemin = url.startsWith(PUBCHEM) ? url.slice(PUBCHEM.length) : url;
  const methode = (init?.method ?? "GET").toUpperCase();
  return methode === "GET" ? `GET ${chemin}` : `${methode} ${chemin} ${String(init?.body ?? "")}`;
}

export type Demande = { cle: string; a: number };

export function horloge() {
  let t = 0;
  return {
    maintenant: () => t,
    attendre: async (ms: number) => {
      t += Math.max(0, ms);
    },
    avancer: (ms: number) => {
      t += ms;
    },
  };
}

/**
 * `avant` : des réponses données d'abord, par clé, avant celle du fichier (un échec puis la
 * reprise). Chaque entrée sert une fois.
 */
export function serviceEnregistre(
  options: {
    maintenant?: () => number;
    avant?: Record<string, Array<{ statut: number; corps: string; entetes?: Record<string, string> } | "réseau">>;
  } = {}
) {
  const echanges = new Map(echangesEnregistres().map(e => [e.demande, e]));
  const demandes: Demande[] = [];
  const fetch = async (url: string, init?: RequestInit): Promise<Response> => {
    const cle = cleDeLaDemande(url, init);
    demandes.push({ cle, a: options.maintenant?.() ?? 0 });
    const enTete = options.avant?.[cle]?.shift();
    if (enTete === "réseau") throw new TypeError("fetch failed");
    if (enTete) return new Response(enTete.corps, { status: enTete.statut, headers: enTete.entetes });
    const e = echanges.get(cle);
    if (!e) throw new Error(`Demande absente des réponses enregistrées : ${cle}`);
    const corps = typeof e.corps === "string" ? e.corps : JSON.stringify(e.corps);
    return new Response(corps, { status: e.statut, headers: { "Content-Type": "application/json", ...(e.entetes ?? {}) } });
  };
  return { fetch, demandes };
}

/** Une réponse « occupé » de PubChem, telle que la documente « Dynamic Request Throttling ». */
export const OCCUPE = (message = "") => ({
  statut: 503,
  corps: JSON.stringify({ Fault: { Code: "PUGREST.ServerBusy", Message: "Too many requests or server too busy" } }),
  entetes: {
    "X-Throttling-Control": `Request Count status: Green (0%), Request Time status: Green (0%), Service status: Red (80%)${message ? `, Message: ${message}` : ""}`,
  },
});
