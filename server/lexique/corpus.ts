/**
 * Lot M1 : lire et vérifier le corpus des mots, `research/mots/mots.json`.
 *
 * Lu une fois, au démarrage, et gardé en mémoire. Rien n'est écrit, rien ne vient de la base. Un
 * fichier absent ou mal formé est refusé en entier, avec les raisons au journal : le site sert quand
 * même, les pages disent que le corpus est indisponible. Une erreur se corrige dans le fichier.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { FORMAT_DU_CORPUS, STATUTS_DE_LIEN, type StatutDeLien } from "../../shared/lexique";

export const FICHIER_DES_MOTS = "research/mots/mots.json";

const texte = z.string().refine(s => s.trim() !== "", "texte vide");
const ouNul = texte.nullable();
const nfc = texte.refine(s => s === s.normalize("NFC"), "n'est pas en NFC");
/** `plants:2280002`, `raw_materials:120183`. */
const idDuSite = z.string().regex(/^(plants|raw_materials):[1-9]\d*$/);

const schema = z.object({
  format: z.literal(FORMAT_DU_CORPUS),
  consulte_le: texte,
  avertissement: texte,
  /** Celle des textes de PERFUMUM ; ce qui est cité garde la licence de sa source. */
  licence: z.object({ nom: texte, url: z.string().regex(/^https?:\/\//), auteur: texte, depuis: texte, couvre: texte, ne_couvre_pas: texte, citer: texte }),
  langues: z.record(z.string(), texte),
  facettes: z.array(texte).min(1),
  sources: z.array(
    z.object({ id: texte, court: texte, reference: texte, url: z.string().regex(/^https?:\/\//).nullish(), licence: texte, lecture: texte, genre: texte })
  ),
  entites: z.array(
    z.object({
      id: texte,
      nom: texte,
      classe: texte,
      identifiants: z.object({ site: idDuSite.nullish(), qid: z.string().regex(/^Q\d+$/).nullish(), gbif: z.string().regex(/^\d+$/).nullish() }),
    })
  ),
  termes: z
    .array(
      z.object({
        cle: z.string().regex(/^[a-z0-9-]+$/),
        langue: texte,
        ecriture: z.string().regex(/^[A-Z][a-z]{3}$/),
        forme: nfc,
        translitteration: ouNul,
        cas: z.number().int().positive(),
        sens: z
          .array(
            z
              .object({ definition: texte, facettes: z.array(texte).min(1), source: texte, lieu: ouNul, designe: ouNul, original: texte.nullish(), original_extrait: z.boolean().optional() })
              .refine(s => !s.original || s.original_extrait !== undefined, { path: ["original_extrait"], message: "à dire (vrai ou faux) quand le sens a une définition d'origine" })
          )
          .min(1),
        formes: z.array(z.object({ graphie: texte, ecriture: texte, type: texte, source: texte })),
        note: ouNul,
        prudence: ouNul,
        relecture: z.object({ etat: texte, par: ouNul, le: ouNul }),
      })
    )
    .min(1),
  relations: z.array(
    z.object({
      de: texte,
      type: texte,
      vers: texte,
      statut: z.enum(Object.keys(STATUTS_DE_LIEN) as [StatutDeLien, ...StatutDeLien[]]),
      source: texte,
      note: ouNul,
    })
  ),
  attestations: z.array(
    // Une traduction vide : le passage est en français, ou il est lui-même une traduction.
    z.object({ terme: texte, texte, langue: texte, traduction: z.string(), traduction_par: z.string(), reference: texte, source: texte })
  ),
  mesures: z.array(
    z.object({
      cible: texte,
      recherche: texte,
      travaux: z.number().int().nullable(),
      sans_nom_latin: z.number().int().nullable(),
      humaines: z.number().int().nullable(),
      contenu: texte,
      homonymes: ouNul,
      source: texte,
      date: texte,
    })
  ),
});

export type Corpus = z.infer<typeof schema>;
export type Terme = Corpus["termes"][number];

/** Un bout de lien hors du corpus : « (tamoul) akil » → précision « tamoul », forme « akil ». */
export function horsCorpus(vers: string): { precision: string | null; forme: string } | null {
  const m = vers.match(/^\(([^)]+)\)\s*(\S.*)$/s);
  return m ? { precision: m[1], forme: m[2] } : null;
}

/** Les renvois internes : tout identifiant cité existe, aucun n'est écrit deux fois. */
function renvoisFautifs(c: Corpus): string[] {
  const fautes: string[] = [];
  const cles = (nom: string, liste: string[]) => {
    const vues = new Set<string>();
    for (const cle of liste) vues.has(cle) ? fautes.push(`${nom} « ${cle} » écrit deux fois`) : vues.add(cle);
    return vues;
  };
  const mots = cles("mot", c.termes.map(t => t.cle));
  const sources = cles("source", c.sources.map(s => s.id));
  const choses = cles("chose", c.entites.map(e => e.id));
  const facettes = new Set(c.facettes);
  const exiger = (connu: boolean, ou: string, quoi: string) => connu || fautes.push(`${ou} : ${quoi}`);
  const source = (id: string, ou: string) => exiger(sources.has(id), ou, `source inconnue « ${id} »`);

  for (const t of c.termes) {
    const ou = `mot « ${t.cle} »`;
    exiger(Object.hasOwn(c.langues, t.langue), ou, `langue inconnue « ${t.langue} »`);
    for (const s of t.sens) {
      source(s.source, ou);
      if (s.designe) exiger(choses.has(s.designe), ou, `chose inconnue « ${s.designe} »`);
      for (const f of s.facettes) exiger(facettes.has(f), ou, `facette inconnue « ${f} »`);
    }
    for (const f of t.formes) source(f.source, ou);
  }
  for (const [n, r] of c.relations.entries()) {
    const ou = `lien ${n + 1}`;
    exiger(mots.has(r.de), ou, `part d'un mot inconnu « ${r.de} »`);
    exiger(mots.has(r.vers) || horsCorpus(r.vers) !== null, ou, `mène à un mot inconnu « ${r.vers} »`);
    source(r.source, ou);
  }
  for (const [n, a] of c.attestations.entries()) {
    exiger(mots.has(a.terme), `passage ${n + 1}`, `mot inconnu « ${a.terme} »`);
    source(a.source, `passage ${n + 1}`);
  }
  for (const [n, m] of c.mesures.entries()) {
    exiger(mots.has(m.cible) || choses.has(m.cible), `mesure ${n + 1}`, `cible inconnue « ${m.cible} »`);
    source(m.source, `mesure ${n + 1}`);
  }
  return fautes;
}

/** Le corpus, ou une erreur qui dit tout ce qui ne va pas. */
export function verifierLeCorpus(brut: unknown): Corpus {
  const lu = schema.safeParse(brut);
  const fautes = lu.success ? renvoisFautifs(lu.data) : lu.error.issues.map(i => `${i.path.join(".") || "fichier"} : ${i.message}`);
  if (!lu.success || fautes.length) throw new Error(fautes.slice(0, 10).join(" ; ") + (fautes.length > 10 ? ` ; et ${fautes.length - 10} autres` : ""));
  return lu.data;
}

export interface EtatDuCorpus {
  corpus: Corpus | null;
  /** Ce que le journal dit. */
  message: string;
}

export function lireLeCorpus(chemin = path.resolve(process.cwd(), FICHIER_DES_MOTS)): EtatDuCorpus {
  const refus = (raison: string): EtatDuCorpus => ({ corpus: null, message: `corpus des mots indisponible (${FICHIER_DES_MOTS}) : ${raison} ; le site sert sans lui` });
  let brut: string;
  try {
    brut = readFileSync(chemin, "utf8");
  } catch {
    return refus("le fichier est absent ou ne peut pas être ouvert");
  }
  try {
    const corpus = verifierLeCorpus(JSON.parse(brut.replace(/^\uFEFF/, "")));
    return { corpus, message: `corpus des mots lu : ${corpus.termes.length} mots, ${corpus.sources.length} sources` };
  } catch (erreur) {
    return refus(erreur instanceof SyntaxError ? "ce n'est pas du JSON" : (erreur as Error).message);
  }
}

let lu: EtatDuCorpus | null = null;
/** Le corpus gardé en mémoire ; la première demande, au démarrage, lit le fichier. */
export const corpusDesMots = (): EtatDuCorpus => (lu ??= lireLeCorpus());
