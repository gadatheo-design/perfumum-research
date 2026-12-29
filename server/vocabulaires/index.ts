/**
 * Essai SKOS : l'index en lecture seule des vocabulaires externes (`VOCABULAIRES_EXTERNES=<dossier>`), lu
 * une fois, gardé en mémoire, jamais écrit en base. Sans la variable, rien ne change.
 *
 * Le dossier porte des fichiers Turtle et leur `manifeste.json` (deploy/vocabulaires/telecharger.mjs). Un
 * fichier dont l'empreinte ou les comptes ne sont pas ceux du manifeste est refusé ; les autres servent.
 * L'index est par URI complète : un numéro final ne désigne rien seul.
 *
 * Comme le jeu local privé, il ne s'ouvre que sur un site d'essai (lecture seule et porte d'accès) : les
 * droits des vocabulaires ne sont pas tous établis. `RAPPROCHEMENTS_ESSAI=<fichier>` y ajoute les
 * décisions de PERFUMUM, hors du dépôt elles aussi.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { marquesManquantes } from "../_core/lectureSeule";
import { plierLeLatin } from "../../shared/formes";
import {
  FORMAT_DES_RAPPROCHEMENTS,
  REGLES,
  libelleAMontrer,
  lireRapprochement,
  regleDe,
  repartir,
  type ConceptCourt,
  type FicheConcept,
  type Libelle,
  type LienDeclare,
  type LienSuspendu,
  type Passage,
  type Provenance,
  type Rapprochement,
  type RapprochementMontre,
  type Regle,
  type ResultatDansLesVocabulaires,
  type VocabulaireOuvert,
} from "../../shared/vocabulaires";
import { lireTurtle, type Triplet } from "./turtle";

const SKOS = "http://www.w3.org/2004/02/skos/core#";
const TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const VERBES: ReadonlyMap<string, string> = new Map([
  ...["broader", "narrower", "related", "closeMatch", "exactMatch", "member"].map(v => [SKOS + v, `skos:${v}`] as const),
  ["http://www.w3.org/2002/07/owl#sameAs", "owl:sameAs"],
]);
const INVERSE: Readonly<Record<string, string>> = { "skos:broader": "skos:narrower", "skos:narrower": "skos:broader", "skos:related": "skos:related" };
const WIKIDATA = "http://www.wikidata.org/entity/";
const CAS = "http://www.wikidata.org/prop/direct/P231";

const MANIFESTE = z.object({
  format: z.literal("perfumum-vocabulaires/1"),
  depot: z.string().url(),
  revision: z.string().min(1),
  dossier: z.string(),
  vocabulaires: z
    .array(
      z.object({
        cle: z.string().regex(/^[a-z]{2,20}$/),
        fichier: z.string().regex(/^[\w.-]+\.ttl$/),
        titre: z.string(),
        nature: z.string(),
        base: z.string().url(),
        sha256: z.string(),
        droits: z.string(),
        concepts: z.number().optional(),
        libelles: z.number().optional(),
        renvoisSeulement: z.boolean().optional(),
      })
    )
    .min(1),
});
type Manifeste = z.infer<typeof MANIFESTE>;
type Entree = Manifeste["vocabulaires"][number];

interface Concept {
  uri: string;
  ref: string;
  voc: Entree;
  ligne: number;
  libelles: Libelle[];
}
interface Ecrit extends Triplet {
  voc: Entree;
}

export class IndexDesVocabulaires {
  readonly ouverts: VocabulaireOuvert[] = [];
  readonly refus: string[] = [];
  readonly concepts = new Map<string, Concept>();
  private parRef = new Map<string, Concept>();
  private parSujet = new Map<string, Ecrit[]>();
  private parObjet = new Map<string, Ecrit[]>();

  constructor(
    readonly manifeste: Manifeste,
    lire: (fichier: string) => Buffer,
    readonly suspendus: readonly LienSuspendu[] = []
  ) {
    for (const v of manifeste.vocabulaires) {
      try {
        this.ajouter(v, lire(v.fichier));
      } catch (e) {
        this.refus.push(`${v.fichier} : ${e instanceof Error && !("code" in e) ? e.message : "fichier absent"}`);
      }
    }
  }

  private ajouter(voc: Entree, contenu: Buffer) {
    if (createHash("sha256").update(contenu).digest("hex") !== voc.sha256) throw new Error("l'empreinte n'est pas celle du manifeste");
    const { triplets } = lireTurtle(contenu.toString("utf8"));
    const locaux = new Map<string, Concept>();
    for (const t of triplets) {
      if (t.p !== TYPE || t.o !== `${SKOS}Concept`) continue;
      if (!t.s.startsWith(voc.base)) throw new Error(`le concept ${t.s} est hors de ${voc.base}`);
      locaux.set(t.s, { uri: t.s, ref: `${voc.cle}:${t.s.slice(voc.base.length)}`, voc, ligne: t.ligne, libelles: [] });
    }
    for (const t of triplets) {
      const sorte = t.p === `${SKOS}prefLabel` ? "préféré" : t.p === `${SKOS}altLabel` ? "alternatif" : null;
      if (sorte && typeof t.o !== "string") locaux.get(t.s)?.libelles.push({ texte: t.o.valeur, langue: t.o.langue, sorte });
    }
    const libelles = [...locaux.values()].reduce((n, c) => n + c.libelles.length, 0);
    if ((voc.concepts ?? locaux.size) !== locaux.size || (voc.libelles ?? libelles) !== libelles) throw new Error(`${locaux.size} concepts et ${libelles} libellés lus, ${voc.concepts} et ${voc.libelles} attendus`);
    for (const c of locaux.values()) {
      this.concepts.set(c.uri, c);
      this.parRef.set(c.ref, c);
    }
    for (const t of triplets) {
      const e = { ...t, voc };
      (this.parSujet.get(t.s) ?? this.parSujet.set(t.s, []).get(t.s)!).push(e);
      if (typeof t.o === "string" && VERBES.has(t.p)) (this.parObjet.get(t.o) ?? this.parObjet.set(t.o, []).get(t.o)!).push(e);
    }
    this.ouverts.push({ cle: voc.cle, titre: voc.titre, nature: voc.nature, revision: this.manifeste.revision, droits: voc.droits, concepts: locaux.size, libelles, renvoisSeulement: voc.renvoisSeulement ?? false });
  }

  private provenance(voc: Entree, ligne: number): Provenance {
    const { depot, revision, dossier } = this.manifeste;
    return { fichier: voc.fichier, ligne, adresse: `${depot}/blob/${revision}/${dossier}/${voc.fichier}#L${ligne}` };
  }
  private cherchables = () => [...this.concepts.values()].filter(c => !c.voc.renvoisSeulement);
  uriDe = (ref: string): string | null => this.parRef.get(ref)?.uri ?? null;

  court(uri: string): ConceptCourt | null {
    const c = this.concepts.get(uri);
    if (!c) return null;
    const parents = (this.parSujet.get(uri) ?? []).filter(t => t.p === `${SKOS}broader`).map(t => libelleAMontrer(this.concepts.get(t.o as string)?.libelles ?? [])?.texte ?? "non résolu");
    return { ref: c.ref, uri, vocabulaire: c.voc.titre, nature: c.voc.nature, libelle: libelleAMontrer(c.libelles), parents };
  }

  /** Les liens d'un concept, une fois par relation : dans le sens où la source l'écrit, l'écriture inverse à côté. */
  liensDe(uri: string): LienDeclare[] {
    const liens: LienDeclare[] = [];
    const lire = (t: Ecrit, sens: LienDeclare["sens"]) => {
      const verbe = VERBES.get(t.p);
      if (!verbe || typeof t.o !== "string") return;
      const autre = sens === "sortant" ? t.o : t.s;
      const provenance = this.provenance(t.voc, t.ligne);
      const deja = liens.find(l => l.uri === autre && l.sens !== sens && INVERSE[l.verbe] === verbe);
      if (deja) deja.aussi ??= provenance;
      else {
        const s = this.suspendus.find(x => x.sujet === t.s && x.verbe === verbe && x.cible === t.o);
        liens.push({ sens, verbe, uri: autre, concept: this.court(autre), provenance, aussi: null, suspension: s ? { motif: s.motif, auteur: s.auteur, date: s.date } : null });
      }
    };
    // Une relation écrite des deux côtés se lit d'abord là où un descripteur nomme ses odorants, c'est-à-dire
    // dans le bloc du concept déclaré par le fichier qui l'écrit.
    const chezSoi = (t: Ecrit) => t.s.startsWith(t.voc.base);
    const tous = [...(this.parSujet.get(uri) ?? []).map(t => ({ t, sens: "sortant" as const })), ...(this.parObjet.get(uri) ?? []).map(t => ({ t, sens: "entrant" as const }))];
    for (const { t, sens } of [...tous.filter(x => chezSoi(x.t)), ...tous.filter(x => !chezSoi(x.t))]) lire(t, sens);
    return liens;
  }

  identifiantsDe(uri: string): { cas: string | null; qid: string | null } {
    const ecrits = this.parSujet.get(uri) ?? [];
    const cas = ecrits.find(t => t.p === CAS && typeof t.o !== "string")?.o as { valeur: string } | undefined;
    const qid = this.liensDe(uri).find(l => l.verbe === "owl:sameAs" && l.sens === "sortant" && !l.suspension && l.uri.startsWith(WIKIDATA))?.uri.slice(WIKIDATA.length);
    return { cas: cas?.valeur ?? null, qid: qid ?? null };
  }

  definitionsDe = (uri: string): FicheConcept["definitions"] =>
    (this.parSujet.get(uri) ?? []).flatMap(t => (t.p === `${SKOS}definition` && typeof t.o !== "string" ? [{ texte: t.o.valeur, langue: t.o.langue }] : []));

  lire(ref: string): FicheConcept | null {
    const c = this.parRef.get(ref);
    const court = c && this.court(c.uri);
    if (!c || !court) return null;
    const ecrits = this.parSujet.get(c.uri) ?? [];
    const numero = c.uri.slice(c.voc.base.length);
    const mot = court.libelle?.texte;
    return {
      ...court,
      schema: (ecrits.find(t => t.p === `${SKOS}inScheme`)?.o as string | undefined) ?? null,
      revision: this.manifeste.revision,
      droits: c.voc.droits,
      source: this.provenance(c.voc, c.ligne),
      libelles: c.libelles,
      definitions: this.definitionsDe(c.uri),
      liens: this.liensDe(c.uri),
      identifiants: this.identifiantsDe(c.uri),
      memeNumero: /^\d+$/.test(numero) ? this.manifeste.vocabulaires.filter(v => v.cle !== c.voc.cle && !v.renvoisSeulement).flatMap(v => this.court(v.base + numero) ?? []) : [],
      memeMot: c.voc.renvoisSeulement || !mot ? [] : this.memeMot(mot, c.uri),
    };
  }

  /**
   * Les autres concepts dont un libellé entier répond au mot, en français ou en anglais selon ce que le
   * concept montre : « encens » et « incense » sont tous deux les siens.
   */
  private memeMot(mot: string, sauf: string): FicheConcept["memeMot"] {
    const siens = this.concepts.get(sauf)!.libelles.filter(l => l.sorte === "préféré" && (l.langue === "en" || l.langue === "fr" || l.texte === mot)).map(l => l.texte);
    return this.cherchables().flatMap(c => {
      if (c.uri === sauf) return [];
      const trouve = meilleur(c.libelles, [...new Set([mot, ...siens])]);
      if (!trouve || trouve.regle === "fragment") return [];
      return [{ ...this.court(c.uri)!, definition: this.definitionsDe(c.uri)[0]?.texte ?? null, droits: c.voc.droits, ...trouve }];
    });
  }

  chercher(q: string, translitterations: ResultatDansLesVocabulaires["translitterations"] = []): Omit<ResultatDansLesVocabulaires, "rapprochements"> {
    const parRegle = new Map<Regle, ResultatDansLesVocabulaires["regles"][number]["concepts"]>(REGLES.map(r => [r, []]));
    for (const c of this.cherchables()) {
      const trouve = meilleur(c.libelles, [q], translitterations.map(t => t.texte));
      if (trouve) parRegle.get(trouve.regle)!.push({ ...this.court(c.uri)!, libelleTrouve: trouve.libelleTrouve });
    }
    return {
      q,
      translitterations,
      regles: [...parRegle].filter(([, l]) => l.length).map(([regle, concepts]) => ({ regle, total: concepts.length, concepts })),
      vocabulaires: this.ouverts.filter(v => !v.renvoisSeulement).map(v => v.titre),
    };
  }

  /** Les voisins d'un descripteur, puis les autres descripteurs de ces voisins : ce que l'on garde et ce que l'on quitte. */
  passer(de: string, vers: string): Passage | null {
    const [a, b] = [this.parRef.get(de), this.parRef.get(vers)];
    if (!a || !b) return null;
    const voisins = (c: Concept) => this.liensDe(c.uri).flatMap(l => (l.verbe === "skos:related" && l.concept ? [l.concept] : []));
    const mots = (c: Concept, v: ConceptCourt[]) => [...new Set(v.flatMap(x => voisins(this.concepts.get(x.uri)!)).filter(x => x.uri !== c.uri).flatMap(x => x.libelle?.texte ?? []))].filter(m => !c.libelles.some(l => plierLeLatin(l.texte) === plierLeLatin(m))).sort((x, y) => x.localeCompare(y));
    const [va, vb] = [voisins(a), voisins(b)];
    const commun = a.libelles.find(l => b.libelles.some(m => plierLeLatin(m.texte) === plierLeLatin(l.texte)));
    return { mot: commun?.texte ?? null, de: this.court(a.uri)!, vers: this.court(b.uri)!, voisins: repartir(va, vb, x => x.uri), mots: repartir(mots(a, va), mots(b, vb), plierLeLatin) };
  }

  /** Les odorants qui portent un de ces identifiants, ou ce nom entier. */
  odorantsDe(fiche: { cas: string | null; qid: string | null; noms: string[] }): Array<{ concept: ConceptCourt; identifiants: { cas: string | null; qid: string | null } }> {
    return [...this.concepts.values()].flatMap(c => {
      if (!c.voc.renvoisSeulement) return [];
      const identifiants = this.identifiantsDe(c.uri);
      const parIdentifiant = (fiche.cas && identifiants.cas === fiche.cas.trim()) || (fiche.qid && identifiants.qid === fiche.qid.match(/Q\d+$/)?.[0]);
      const parNom = () => c.libelles.some(l => fiche.noms.some(n => plierLeLatin(n.trim()) === plierLeLatin(l.texte)));
      return parIdentifiant || parNom() ? [{ concept: this.court(c.uri)!, identifiants }] : [];
    });
  }
}

/** Le libellé qui répond le mieux : la règle la plus stricte, puis l'ordre du fichier. */
function meilleur(libelles: readonly Libelle[], cherches: readonly string[], translitterations: readonly string[] = []): { regle: Regle; libelleTrouve: Libelle } | null {
  let m: { regle: Regle; libelleTrouve: Libelle } | null = null;
  for (const l of libelles)
    for (const q of cherches) {
      const regle = regleDe(l.texte, q, translitterations);
      if (regle && (!m || REGLES.indexOf(regle) < REGLES.indexOf(m.regle))) m = { regle, libelleTrouve: l };
    }
  return m;
}

const LIENS_SUSPENDUS = path.resolve("deploy", "vocabulaires", "liens-suspendus.json");
export function lireLesLiensSuspendus(chemin = LIENS_SUSPENDUS): LienSuspendu[] {
  try {
    const lu = JSON.parse(fs.readFileSync(chemin, "utf8")) as { format?: string; liens?: LienSuspendu[] };
    return lu.format === "perfumum-liens-suspendus/1" && Array.isArray(lu.liens) ? lu.liens : [];
  } catch {
    return [];
  }
}

export function ouvrirLeDossier(dossier: string, suspendus = lireLesLiensSuspendus()): IndexDesVocabulaires {
  const manifeste = MANIFESTE.parse(JSON.parse(fs.readFileSync(path.join(dossier, "manifeste.json"), "utf8")));
  return new IndexDesVocabulaires(manifeste, f => fs.readFileSync(path.join(dossier, f)), suspendus);
}

/** Les décisions de PERFUMUM ; une ligne refusée est dite par son identifiant, jamais par son contenu. */
export function lireLesRapprochements(brut: string): { lus: Rapprochement[]; refus: string[] } {
  const e = JSON.parse(brut.replace(/^\uFEFF/, "")) as { format?: string; decisions?: unknown };
  if (e?.format !== FORMAT_DES_RAPPROCHEMENTS || !Array.isArray(e.decisions)) throw new Error(`le format attendu est « ${FORMAT_DES_RAPPROCHEMENTS} »`);
  const lus: Rapprochement[] = [];
  const refus: string[] = [];
  for (const d of e.decisions) {
    const r = lireRapprochement(d);
    if ("refus" in r) refus.push(r.refus);
    else if (lus.some(x => x.id === r.lu.id)) refus.push(`${r.lu.id} : identifiant déjà pris`);
    else lus.push(r.lu);
  }
  return { lus, refus };
}

export interface Essai {
  index: IndexDesVocabulaires | null;
  rapprochements: Rapprochement[];
  /** Ce que le journal dit. */
  messages: string[];
}
export function ouvrirLEssai(env: { dossier?: string; rapprochements?: string }): Essai {
  const vide: Essai = { index: null, rapprochements: [], messages: [] };
  if (!env.dossier?.trim()) return vide;
  const manquantes = marquesManquantes();
  if (manquantes.length) return { ...vide, messages: [`vocabulaires externes : ignorés, il manque ${manquantes.join(" et ")} ; le site sert sans eux`] };
  let index: IndexDesVocabulaires;
  try {
    index = ouvrirLeDossier(env.dossier);
  } catch {
    return { ...vide, messages: ["vocabulaires externes : le manifeste de VOCABULAIRES_EXTERNES est absent ou ne se lit pas ; le site sert sans eux"] };
  }
  if (!index.ouverts.length) return { ...vide, messages: ["vocabulaires externes : aucun fichier ne s'ouvre ; le site sert sans eux", ...index.refus] };
  const messages = [`vocabulaires externes : ${index.ouverts.length} fichiers, ${index.concepts.size} concepts, révision ${index.manifeste.revision.slice(0, 7)}`, ...index.refus.map(r => `vocabulaire refusé, ${r}`)];
  if (!env.rapprochements?.trim()) return { index, rapprochements: [], messages };
  try {
    const { lus, refus } = lireLesRapprochements(fs.readFileSync(env.rapprochements, "utf8"));
    return { index, rapprochements: lus, messages: [...messages, `rapprochements à l'essai : ${lus.length} lus`, ...refus.map(r => `rapprochement refusé, ${r}`)] };
  } catch {
    return { index, rapprochements: [], messages: [...messages, "rapprochements à l'essai : le fichier est absent ou ne se lit pas"] };
  }
}

let garde: Essai | null = null;
export const essaiDesVocabulaires = (): Essai => (garde ??= ouvrirLEssai({ dossier: process.env.VOCABULAIRES_EXTERNES, rapprochements: process.env.RAPPROCHEMENTS_ESSAI }));
/** Pour les tests : les variables sont relues à la prochaine demande. */
export const oublierLesVocabulaires = (): void => void (garde = null);

export const montrer = (index: IndexDesVocabulaires, r: Rapprochement): RapprochementMontre => ({ ...r, concept: r.cible ? index.court(r.cible) : null });
