/**
 * Lot R1 : trois procédures d'administration sont appelées depuis des pages publiques (la page
 * d'un article, l'onglet « Littérature » des fiches, la carte d'un énoncé ouverte depuis
 * « Liens et provenance ») : sourcesTed.enonces.carte, sourcesTed.entrees.passage et
 * sourcesTed.enonces.parFiche. Le serveur les refuse à un visiteur (adminProcedure, vérifié par
 * server/acces-reserve.test.ts) ; ici, on vérifie que le client ne les envoie pas : chaque appel
 * porte `enabled: admin`, et `admin` vient du rôle de la session (`role === "admin"`).
 * Le garde-fou (server/standalone-garde-fou.test.ts, bloc « lot R1 ») le vérifie aussi dans
 * Chromium : un visiteur n'appelle aucune procédure sourcesTed.*.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { allProcedures, createPublicContext } from "./test-support/appel-procedures";
import { callersByProcedure, readClientCalls } from "./test-support/appels-client";

const RACINE = path.resolve(__dirname, "..");
const PROCEDURES_R1 = ["sourcesTed.enonces.carte", "sourcesTed.entrees.passage", "sourcesTed.enonces.parFiche"];

const procedures = allProcedures();
const calls = readClientCalls(procedures.map(procedure => procedure.name));
const callers = callersByProcedure(calls);

/** Les fichiers du client qui appellent la procédure, d'après la lecture du client. */
function fichiersQuiAppellent(nom: string): string[] {
  return [...calls.parFichier.entries()].filter(([, noms]) => noms.has(nom)).map(([fichier]) => fichier);
}

/** Les appels `trpc.<nom>.useQuery(…)` d'un fichier, avec leurs options (jusqu'à la fin de l'appel). */
function appelsDansLeTexte(texte: string, nom: string): string[] {
  const appels: string[] = [];
  const marque = `trpc.${nom}.`;
  let depart = texte.indexOf(marque);
  while (depart >= 0) {
    const ouverture = texte.indexOf("(", depart);
    let profondeur = 0;
    let fin = ouverture;
    for (; fin < texte.length; fin++) {
      if (texte[fin] === "(") profondeur++;
      else if (texte[fin] === ")" && --profondeur === 0) break;
    }
    appels.push(texte.slice(depart, fin + 1));
    depart = texte.indexOf(marque, fin);
  }
  return appels;
}

describe("lot R1 : les procédures d'administration appelées par des pages publiques", () => {
  it.each(PROCEDURES_R1)("%s : existe, et refuse un visiteur (UNAUTHORIZED) avant toute lecture", async nom => {
    expect(procedures.find(p => p.name === nom), nom).toBeDefined();
    const caller = appRouter.createCaller(createPublicContext()) as unknown as Record<string, Record<string, Record<string, (input: unknown) => Promise<unknown>>>>;
    const [routeur, sous, feuille] = nom.split(".");
    const entree = nom.endsWith("parFiche") ? { type: "plante", id: 1 } : { id: 1 };
    await expect(caller[routeur][sous][feuille](entree)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it.each(PROCEDURES_R1)("%s : appelée par une page publique ou par l'habillage commun (sinon ce test ne garde rien)", nom => {
    const appelants = callers.get(nom);
    // La carte d'un énoncé est ouverte par l'hôte des volets (VoletsDesLiens), monté une fois dans
    // App.tsx : elle compte dans l'habillage, présent sur toutes les pages.
    expect((appelants?.pagesPubliques.length ?? 0) > 0 || appelants?.habillage === true).toBe(true);
  });

  it.each(PROCEDURES_R1)("%s : chaque appel du client porte `enabled: admin`, `admin` tiré du rôle de la session", nom => {
    const fichiers = fichiersQuiAppellent(nom);
    expect(fichiers.length).toBeGreaterThan(0);
    for (const fichier of fichiers) {
      const texte = fs.readFileSync(path.join(RACINE, fichier), "utf8");
      const appels = appelsDansLeTexte(texte, nom);
      expect(appels.length, fichier).toBeGreaterThan(0);
      for (const appel of appels) {
        expect(appel, `${fichier} : ${appel}`).toMatch(/\.useQuery\(/);
        expect(appel, `${fichier} : ${appel}`).toMatch(/enabled:\s*admin\b/);
      }
      expect(texte, fichier).toMatch(/const admin = (useAuth\(\)\.)?user\?\.role === "admin"/);
    }
  });
});

/**
 * L'hôte des volets (VoletsDesLiens) est monté une fois, dans App.tsx, hors des pages : ce qu'il
 * rend sans condition (VoletPourquoi, CarteEnonce) ne doit rien demander au serveur tant qu'aucun
 * volet n'est ouvert. Un useAuth() à ce niveau lisait auth.me dès le démarrage, puis l'en-tête de
 * chaque page le relisait : une requête de plus par page, que le limiteur de débit compte (le
 * garde-fou ouvre des centaines de pages depuis la même adresse).
 */
describe("lot R1 : fermé, l'hôte des volets ne demande rien au serveur", () => {
  const COMPOSANTS: Array<[string, string]> = [
    ["client/src/components/PourquoiCeLien.tsx", "VoletPourquoi"],
    ["client/src/components/CarteEnonce.tsx", "CarteEnonce"],
  ];

  it("VoletsDesLiens rend ces deux composants, et App.tsx le monte hors des routes", () => {
    const hote = fs.readFileSync(path.join(RACINE, "client/src/components/VoletsDesLiens.tsx"), "utf8");
    for (const [, nom] of COMPOSANTS) expect(hote).toContain(`<${nom} `);
    expect(fs.readFileSync(path.join(RACINE, "client/src/App.tsx"), "utf8")).toContain("<VoletsDesLiens />");
  });

  it.each(COMPOSANTS)("%s, %s : ni useAuth(), ni requête sans `enabled` lié à la demande", (fichier, nom) => {
    const texte = fs.readFileSync(path.join(RACINE, fichier), "utf8");
    const debut = texte.indexOf(`export function ${nom}(`);
    expect(debut).toBeGreaterThanOrEqual(0);
    // Le corps du composant jusqu'à son rendu : les hooks appelés à chaque montage.
    const corps = texte.slice(debut, texte.indexOf("return (", debut));
    expect(corps).not.toMatch(/useAuth\(/);
    for (const appel of corps.match(/\.useQuery\([^;]*\)/g) ?? []) expect(appel).toMatch(/enabled:\s*!!demande\b/);
  });
});
