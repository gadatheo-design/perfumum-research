/**
 * Lot V1 : ce que le projet tire des vocabulaires d'Odeuropa, sans copier leurs fichiers dans le dépôt.
 *
 *   pnpm exec tsx tools/odeuropa.ts index --dossier=<leur dossier vocabularies>
 *       → deploy/glossaire/odeuropa-wikidata.tsv : identifiant Wikidata, adresse du concept
 *   pnpm exec tsx tools/odeuropa.ts proposer --dossier=<…> [--decisions=<v1-decisions.tsv>] [--sortie=<v1-odeuropa.tsv>]
 *       → les rapprochements à décider par Ted, d'après ses décisions. Par défaut, les deux fichiers sont
 *         dans data/, que git ignore : ils ne vont jamais dans le dépôt, qui est public
 *
 * Le dossier est celui de https://github.com/Odeuropa/vocabularies, au commit aa586b1. Les fichiers
 * *-alignments.ttl (syntaxe RDF-star) et raw/iao.html (CC BY-NC) ne sont pas lus.
 *
 * Un rapprochement demande les mêmes mots entiers, dans la même langue, accents compris : « poudré »
 * n'est pas « poudre ». Il n'est jamais proposé « exact ». Une décision déjà écrite est reprise.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
// @ts-ignore : n3, dépendance de développement, sans types.
import { Parser } from "n3";
import { COLONNES_ODEUROPA, VOCABULAIRES_ODEUROPA, ecrireTsv, lireTsv } from "../deploy/glossaire/commun.mjs";
import { adresseDansOdeuropa } from "../shared/concepts";

const SKOS = "http://www.w3.org/2004/02/skos/core#";
const WIKIDATA = /^https?:\/\/www\.wikidata\.org\/entity\/(Q\d+)$/;
const SORTIE = path.resolve(import.meta.dirname, "..", "deploy", "glossaire");

/** Rattachements écartés, chacun avec sa raison. */
export const ECARTES: Record<string, string> = {
  "http://data.odeuropa.eu/vocabulary/olfactory-objects/396": "« Oud » : la définition parle d'un bois, le lien Wikidata (Q191000) d'un instrument à cordes",
};

export type ConceptLu = { uri: string; qids: string[]; libelles: Array<{ forme: string; langue: string }> };

export function lireVocabulaire(turtle: string, debut: string): ConceptLu[] {
  const concepts = new Map<string, ConceptLu>();
  const quads = new Parser({ format: "text/turtle" }).parse(turtle) as Array<{ subject: any; predicate: any; object: any }>;
  for (const q of quads) if (q.object.value === `${SKOS}Concept` && q.subject.value.startsWith(debut)) concepts.set(q.subject.value, { uri: q.subject.value, qids: [], libelles: [] });
  for (const q of quads) {
    const c = concepts.get(q.subject.value);
    if (!c) continue;
    if (q.predicate.value === "http://www.w3.org/2002/07/owl#sameAs") {
      const qid = WIKIDATA.exec(q.object.value)?.[1];
      if (qid) c.qids.push(qid);
    }
    if (q.predicate.value === `${SKOS}prefLabel` || q.predicate.value === `${SKOS}altLabel`) c.libelles.push({ forme: q.object.value, langue: q.object.language });
  }
  return [...concepts.values()];
}

export function indexer(concepts: ConceptLu[]): string {
  const lignes = concepts.filter(c => !ECARTES[c.uri]).flatMap(c => c.qids.map(q => `${q}\t${c.uri}`));
  const rang = (l: string) => Number(/^Q(\d+)/.exec(l)![1]);
  return [...new Set(lignes)].sort((a, b) => rang(a) - rang(b) || (a < b ? -1 : 1)).join("\n");
}

const mots = (t: string) => t.normalize("NFC").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Les rapprochements d'un terme : le libellé entier d'abord ; sinon, l'un contient tous les mots de l'autre. */
export function proposer(termes: Array<{ cle: string; terme: string; formes: Array<{ forme: string; langue: string }> }>, concepts: ConceptLu[]) {
  return termes.flatMap(t =>
    concepts.flatMap(c => {
      let trouve: { forme: string; regle: string } | null = null;
      for (const f of t.formes) {
        const ici = mots(f.forme);
        if (!ici.length) continue;
        for (const l of c.libelles.filter(x => x.langue === f.langue)) {
          const la = mots(l.forme);
          if (ici.join(" ") === la.join(" ")) trouve = { forme: f.forme, regle: "libellé entier" };
          else if (!trouve && ici.join("").length > 3 && ` ${la.join(" ")} `.includes(` ${ici.join(" ")} `)) trouve = { forme: f.forme, regle: "mots contenus dans un libellé plus long" };
        }
      }
      return trouve ? [{ cle: t.cle, terme: t.terme, uri: c.uri, forme_commune: trouve.forme, regle: trouve.regle, propose_type: "alignement_proche", avertissement: ECARTES[c.uri] ?? "" }] : [];
    })
  );
}

/** Les deux fichiers de Ted : ceux des options, sinon dans data/, hors du dépôt. */
export function cheminsDeProposer(argv: string[]) {
  const option = (nom: string, defaut: string) => path.resolve(argv.find(a => a.startsWith(`--${nom}=`))?.slice(nom.length + 3) || path.join(import.meta.dirname, "..", "data", defaut));
  return { decisions: option("decisions", "v1-decisions.tsv"), sortie: option("sortie", "v1-odeuropa.tsv") };
}

function principal(argv: string[]): number {
  const dossier = argv.find(a => a.startsWith("--dossier="))?.slice(10);
  if (!dossier || !["index", "proposer"].includes(argv[0])) {
    console.error("Usage : tsx tools/odeuropa.ts index|proposer --dossier=<vocabularies> [--decisions=<fichier>] [--sortie=<fichier>]");
    return 2;
  }
  const concepts = Object.entries(VOCABULAIRES_ODEUROPA).flatMap(([nom, debut]) => lireVocabulaire(readFileSync(path.join(dossier, `${nom}.ttl`), "utf8"), debut as string));
  if (argv[0] === "index") {
    const lignes = indexer(concepts);
    writeFileSync(
      path.join(SORTIE, "odeuropa-wikidata.tsv"),
      `# Vocabulaires d'Odeuropa (https://github.com/Odeuropa/vocabularies, commit aa586b1) : identifiant Wikidata et adresse du concept.\n# Aucun de leurs textes n'est repris. Fait par tools/odeuropa.ts, ne pas modifier à la main.\nqid\turi\n${lignes}\n`
    );
    console.log(`${concepts.length} concepts lus, ${lignes.split("\n").length} liens Wikidata.`);
    return 0;
  }
  const { decisions: source, sortie: fichier } = cheminsDeProposer(argv);
  if (!existsSync(source)) {
    console.error(`Fichier des décisions absent : ${source} (--decisions=<fichier> pour un autre).`);
    return 2;
  }
  const decisions = lireTsv(readFileSync(source, "utf8")) as Array<Record<string, string>>;
  const liste = (v: string) => v.split("|").map(x => x.trim()).filter(Boolean).map(x => ({ forme: x.replace(/@[^@]*$/, "").trim(), langue: /@([A-Za-z-]+|\?)$/.exec(x)?.[1] ?? "fr" }));
  const termes = decisions.filter(d => d.decision === "garder").map(d => ({ cle: d.cle, terme: d.terme, formes: [...liste(d.terme_prefere || d.terme), ...liste(d.synonymes)] }));
  const deja = new Map(existsSync(fichier) ? (lireTsv(readFileSync(fichier, "utf8"), COLONNES_ODEUROPA) as Array<Record<string, string>>).map(l => [`${l.cle} ${l.uri}`, l]) : []);
  const lignes = proposer(termes, concepts).map(p => ({ ...p, decision: deja.get(`${p.cle} ${p.uri}`)?.decision ?? "", type: deja.get(`${p.cle} ${p.uri}`)?.type ?? "" }));
  // Une décision dont la proposition a disparu reste dans le fichier : elle est à Ted.
  const vues = new Set(lignes.map(l => `${l.cle} ${l.uri}`));
  const gardees = [...deja].filter(([k, l]) => !vues.has(k) && l.decision).map(([, l]) => l);
  // La page du concept chez Odeuropa, pour décider : leurs libellés ne sont pas copiés ici.
  const avecPage = [...lignes, ...gardees].map(l => ({ ...l, page: adresseDansOdeuropa(l.uri) }));
  mkdirSync(path.dirname(fichier), { recursive: true });
  writeFileSync(fichier, ecrireTsv(avecPage, [...COLONNES_ODEUROPA, "page"]));
  console.log(`${termes.length} termes, ${lignes.length} propositions.`);
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) process.exit(principal(process.argv.slice(2)));
