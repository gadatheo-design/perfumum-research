/**
 * Essai SKOS : deux petits vocabulaires et leurs odorants, inventés, avec la forme des vrais fichiers : un
 * descripteur associé à deux odorants, le même mot dans trois catégories, un numéro partagé, une cible
 * absente, un renvoi contredit par la définition. Aucun texte d'un fichier réel.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { withMysqlConnection } from "../db/mysqlPool";

const B = "http://essai.invalid/voc/";
const TETE = `@prefix skos: <http://www.w3.org/2004/02/skos/core#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix wd: <http://www.wikidata.org/entity/> .
@prefix wdt: <http://www.wikidata.org/prop/direct/> .
@prefix chose: <${B}choses/> .
@prefix geste: <${B}gestes/> .
@prefix nez: <${B}nez/> .
@prefix corps: <${B}corps/> .
`;
export const URI = { chose: `${B}choses/`, geste: `${B}gestes/`, nez: `${B}nez/`, corps: `${B}corps/` };
export const CONFLIT = { sujet: `${URI.chose}396`, verbe: "owl:sameAs", cible: "http://www.wikidata.org/entity/Q990001", auteur: "essai", date: "2026-12-29", motif: "la définition parle d'un bois, le renvoi d'un instrument", revision: "essai" };

export const FICHIERS = {
  "choses.ttl": `${TETE}
chose:29 a skos:Concept ; # un commentaire ; avec un point.
    skos:broader chose:554 ;
    skos:closeMatch <http://iconclass.org/(> ;
    skos:definition "Un vase qui \\"tient\\" ce qui brûle"@fr ;
    skos:prefLabel "Brûleur"@fr, "Burner"@en, "Räuchertopf"@de ;
    skos:related chose:269 .
chose:269 a skos:Concept ; skos:prefLabel "Fumée"@fr, "Voile"@en ; skos:definition """Une matière
sur deux lignes"""@fr .
chose:140 a skos:Concept ; skos:broader chose:554 ; skos:prefLabel "Sachou"@fr .
chose:216 a skos:Concept ; skos:prefLabel "Poudre noire"@fr ; skos:altLabel "Poudrol"@fr .
chose:396 a skos:Concept ; owl:sameAs wd:Q990001 ; skos:definition "Un bois inventé"@en ; skos:prefLabel "Oudil"@en, "Oudil"@nl .
chose:554 a skos:Concept ; skos:prefLabel "Contenant"@fr .
`,
  "gestes.ttl": `${TETE}
geste:29 a skos:Concept ; skos:prefLabel "Parfumer"@fr ; skos:related <${B}ancien/405> .
`,
  "nez.ttl": `${TETE}
corps:38 skos:related nez:aro_voile, nez:aro_miel .
corps:39 skos:related nez:aro_voile .
nez:aro a skos:Concept ; skos:prefLabel "Aro"@en .
nez:min a skos:Concept ; skos:prefLabel "Min"@en .
nez:mai a skos:Concept ; skos:prefLabel "Mai"@en .
nez:aro_voile a skos:Concept ; skos:broader nez:aro ; skos:prefLabel "voile"@en ; skos:related corps:38, corps:39 .
nez:aro_miel a skos:Concept ; skos:broader nez:aro ; skos:prefLabel "miel"@en ; skos:related corps:38 .
nez:min_voile a skos:Concept ; skos:broader nez:min ; skos:prefLabel "voile"@en ; skos:related corps:109 .
nez:min_miel a skos:Concept ; skos:broader nez:min ; skos:prefLabel "miel"@en ; skos:related corps:109 .
nez:mai_voile a skos:Concept ; skos:broader nez:mai ; skos:prefLabel "voile"@en ; skos:related corps:39, corps:361 .
`,
  "corps.ttl": `${TETE}
corps:38 a skos:Concept ; owl:sameAs wd:Q990038 ; skos:prefLabel "fictacol"@en ; wdt:P231 "990-38-1" .
corps:39 a skos:Concept ; owl:sameAs wd:Q990039 ; skos:prefLabel "syrinfictol"@en ; wdt:P231 "990-39-2" .
corps:109 a skos:Concept ; skos:prefLabel "p-fictol"@en ; wdt:P231 "990-10-9" .
corps:361 a skos:Concept ; skos:prefLabel "autrol"@en .
`,
};
const ENTREES = [
  ["choses", "Choses d'essai", "objet ou matière", URI.chose, false],
  ["gestes", "Gestes d'essai", "geste", URI.geste, false],
  ["nez", "Nez d'essai", "descripteur d'odeur", URI.nez, false],
  ["corps", "Corps d'essai", "odorant", URI.corps, true],
] as const;

export function ecrireLesVocabulaires(fichiers: Record<string, string> = FICHIERS, revision = "essai"): { dossier: string; retirer: () => void } {
  const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-vocabulaires-"));
  for (const [nom, contenu] of Object.entries(fichiers)) fs.writeFileSync(path.join(dossier, nom), contenu);
  const vocabulaires = ENTREES.map(([cle, titre, nature, base, renvoisSeulement]) => ({ cle, fichier: `${cle}.ttl`, titre, nature, base, renvoisSeulement, droits: "inventé pour l'essai", sha256: createHash("sha256").update(fichiers[`${cle}.ttl`] ?? "").digest("hex") }));
  fs.writeFileSync(path.join(dossier, "manifeste.json"), JSON.stringify({ format: "perfumum-vocabulaires/1", depot: "https://essai.invalid/depot", revision, dossier: "v", vocabulaires }));
  return { dossier, retirer: () => fs.rmSync(dossier, { recursive: true, force: true }) };
}

const commun = { auteur: "essai", date: "2026-12-29", statut: "proposé", portee: "l'usage, pas la matière" };
export const MENTION = "虛構囊";
export const SANS_CIBLE = "motfictif";
export const DECISIONS = {
  format: "perfumum-rapprochements/1",
  decisions: [
    { ...commun, id: "E-1", emploi: { type: "énoncé", id: "1", graphie: MENTION, langue: "chinois", source: "Article inventé" }, cible: `${URI.chose}29`, sens: "de l'emploi vers le concept", lien: "rapprochement fonctionnel", motif: "l'objet brûle quelque chose", inconnu: "la matière brûlée", revision: "essai" },
    { ...commun, id: "E-2", emploi: { graphie: SANS_CIBLE }, cible: null, motif: "aucune forme voisine" },
    { ...commun, id: "E-3", emploi: { graphie: "glose" }, cible: `${URI.chose}269`, sens: "de l'emploi vers le concept", lien: "skos:closeMatch", motif: "à refuser", revision: "essai" },
  ],
};

// ——— Les fiches molécule de l'essai, sur la base de test ———

const BASE = 9_829_000;
export const V = { DEPART: BASE + 1, ARRIVEE: BASE + 2, JUMELLE: BASE + 3, NOM_SEUL: BASE + 4, CONTREDITE: BASE + 5, SANS_CONCEPT: BASE + 6 } as const;
export const retirerLesFiches = () => withMysqlConnection(c => c.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", [BASE, BASE + 999]));
/** `reelles` : les identifiants publics du gaïacol et du syringol, pour l'essai sur les vrais fichiers. */
export async function installerLesFiches(reelles = false): Promise<void> {
  await retirerLesFiches();
  const [a, b] = reelles ? [["Guaiacol", "90-05-1", "Q412403"], ["Syringol", "91-10-1", "Q421420"]] : [["Fictacol de l'essai", "990-38-1", "Q990038"], ["Syrinfictol de l'essai", "990-39-2", null]];
  await withMysqlConnection(c =>
    c.query("INSERT INTO molecules (id, name, cas_number, wikidata_qid) VALUES ?", [[
      [V.DEPART, ...a],
      [V.ARRIVEE, ...b],
      ...(reelles ? [] : [[V.JUMELLE, "Jumelle de l'essai", "990-38-1", null], [V.NOM_SEUL, "p-fictol", null, null], [V.CONTREDITE, "Contredite de l'essai", "990-39-2", "Q1"], [V.SANS_CONCEPT, "Sans concept", null, null]]),
    ]])
  );
}
