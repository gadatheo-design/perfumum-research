/**
 * Lot M1 : chercher un mot. Les règles sont celles de la page autonome (research/mots/index.html) :
 * dix raisons, essayées dans l'ordre ; un mot paraît une fois, à la première qui le trouve. Rien
 * n'est calculé par proximité de sens, et un résultat dit toujours pourquoi il est là.
 */
import { compte, trouve } from "../../shared/comparerLesMots";
import { RAISONS, type GroupeDeResultats, type Raison } from "../../shared/lexique";
import type { Corpus, Terme } from "./corpus";
import { motCourt } from "./fiche";

/** Variantes de caractère reconnues : la seconde graphie sert de repère, aucune n'est corrigée. */
const VARIANTES: Readonly<Record<string, string>> = { 沈: "沉", 熏: "薰", 薫: "薰", 籠: "笼", 陸: "陆", 駱: "骆", 駝: "驼", 習: "习" };

/** Sans accents, voyelles brèves arabes, allongement ni signes de hamza et d'ayn. */
const nu = (s: string): string =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f\u064b-\u0655\u0640\u0670]/g, "")
    .replace(/[ʕʔʿʾ'’‘ʼ]/g, "")
    .toLowerCase()
    .trim();
const sansVariante = (s: string): string => [...nu(s)].map(c => VARIANTES[c] ?? c).join("");
/** Une translittération, sans espace, tiret ni numéro d'homonyme : « vāsa (1) » → « vasa ». */
const serre = (s: string): string => nu(s).replace(/[\s\-()\d]/g, "");
/** Les noms d'un terme : sa forme, ses graphies, ses translittérations. */
const nomsDe = (t: Terme): Array<{ nom: string; type: string }> => [
  { nom: t.forme, type: "forme du mot" },
  ...t.formes.map(f => ({ nom: f.graphie, type: f.type })),
  ...(t.translitteration?.split("/") ?? []).map(y => ({ nom: y.trim(), type: "translittération" })),
];
/** Au moins deux mots qui comptent, séparés par une espace ou un trait d'union : « rue de Syrie », pas « vāsa (1) ». */
const estCompose = (nom: string): boolean => nom.split(/[\s-]+/).filter(compte).length > 1;

export function chercherDesMots(c: Corpus, demande: string): GroupeDeResultats[] {
  const q = demande.normalize("NFC").trim();
  const n = nu(q);
  if (!n) return [];
  const parCle = new Map(c.termes.map(t => [t.cle, t]));
  const nomDe = new Map(c.entites.map(e => [e.id, e.nom]));
  const groupes = new Map<Raison, GroupeDeResultats["resultats"]>(RAISONS.map(r => [r, []]));
  const vus = new Set<string>();
  const mettre = (raison: Raison, t: Terme, precision: string | null = null) => {
    if (vus.has(t.cle)) return;
    vus.add(t.cle);
    groupes.get(raison)!.push({ mot: motCourt(c, t), precision });
  };

  for (const t of c.termes) if (t.forme === q) mettre("forme exacte", t);
  for (const t of c.termes) {
    const f = t.formes.find(f => f.graphie === q || (f.ecriture === "Latn" && nu(f.graphie) === n));
    if (f) mettre("autre graphie ou autre nom", t, `${f.graphie} : ${f.type}`);
  }
  for (const t of c.termes) if (nu(t.forme) === n || t.formes.some(f => nu(f.graphie) === n)) mettre("même mot, accents ou voyelles près", t);
  const v = sansVariante(q);
  for (const t of c.termes) if (sansVariante(t.forme) === v || t.formes.some(f => sansVariante(f.graphie) === v)) mettre("variante de caractère", t, "par la table de variantes");
  const s = serre(q);
  if (s) for (const t of c.termes) if (t.translitteration?.split("/").some(y => serre(y) === s)) mettre("translittération", t, t.translitteration);
  // Les raisons dérivées partent des mots écrits en entier : « sauvage » n'a pas à amener tout ce que désigne « rue sauvage ».
  const trouves = new Set(vus);

  // Lot S2. Un nom écrit en entier a déjà été trouvé : ce qui arrive ici n'en est qu'une partie.
  const motsDeLaDemande = q.split(/\s+/).filter(compte);
  if (motsDeLaDemande.length)
    for (const t of c.termes) {
      const x = nomsDe(t).find(({ nom }) => estCompose(nom) && motsDeLaDemande.every(m => trouve(nom, m) === 3));
      if (x) mettre("mot d'un nom composé", t, `${x.nom} : ${x.type}`);
    }

  const han = /\p{Script=Han}/u.test(q);
  if (han) for (const t of c.termes) if ([...t.forme].length > [...q].length && sansVariante(t.forme).includes(v)) mettre("composé avec ce caractère", t);
  const choses = new Set([...trouves].flatMap(cle => parCle.get(cle)!.sens.map(x => x.designe)).filter(d => d !== null));
  for (const t of c.termes) {
    const commun = t.sens.find(x => x.designe !== null && choses.has(x.designe));
    if (commun) mettre("autre langue, même chose désignée", t, nomDe.get(commun.designe!) ?? null);
  }
  for (const r of c.relations) {
    const precision = `${r.type} (${r.statut})`;
    const [de, vers] = [parCle.get(r.de), parCle.get(r.vers)];
    if (vers && trouves.has(r.de)) mettre("lien documenté", vers, precision);
    if (de && trouves.has(r.vers)) mettre("lien documenté", de, precision);
  }
  if (!han && n.length > 2) {
    for (const t of c.termes) {
      const x = t.sens.find(x => trouve(x.definition, q) === 3);
      if (x) mettre("mot de la définition", t, x.definition);
    }
  }
  return [...groupes].filter(([, resultats]) => resultats.length).map(([raison, resultats]) => ({ raison, resultats }));
}
