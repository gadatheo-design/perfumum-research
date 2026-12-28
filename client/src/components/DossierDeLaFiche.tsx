/**
 * Lot X1 : le rendu « dossier » d'une fiche plante. La même spécification et la même lecture que la liste
 * et le graphe, rangées par niveau : la fiche, son taxon ou ses matières, ses préparations, ses molécules
 * par source de ligne, ses articles, ses énoncés, ses noms. Rien ne s'additionne d'une fiche à l'autre : une
 * molécule du taxon n'est pas ici une molécule de la matière, la trace le dit et s'arrête là.
 */
import type { ReactNode } from "react";
import type { GroupeDeRelationsLu, MarqueLue, SpecRelations } from "@shared/dessin";
import { GROUPE_DES_ENONCES } from "@shared/dessin";
import { GROUPE_DES_NOMS } from "@shared/categories";
import { niveauDUnePlante } from "@shared/objets";
import { FormesPrivees, FormesRelevees } from "@/components/FormesRelevees";

const RATTACHEMENTS = ["matiere_de:sortant:plante", "matiere_de:entrant:plante", "variete_de:sortant:plante", "variete_de:entrant:plante"];
const PREPARATIONS = "issue_de:entrant:matière";
const MOLECULES = "contient:sortant:molécule";
const ARTICLES = "traite_de:entrant:article";
const EQUIVALENTES = "fiches_equivalentes";
const RANGES = new Set([...RATTACHEMENTS, PREPARATIONS, "recettes_par_matiere", MOLECULES, ARTICLES, GROUPE_DES_ENONCES, GROUPE_DES_NOMS, EQUIVALENTES]);

export interface ProprietesDuDossier {
  spec: SpecRelations;
  lecture: GroupeDeRelationsLu[];
  /** Une catégorie entière, comme dans la liste. */
  categorie: (g: GroupeDeRelationsLu) => ReactNode;
  /** Une marque, comme dans la liste. */
  ligne: (m: MarqueLue) => ReactNode;
  /** La suite d'une catégorie dont toutes les marques ne sont pas servies. */
  suite: (cle: string) => ReactNode;
}

function Niveau({ titre, cle, children }: { titre: string; cle: string; children: ReactNode }) {
  return (
    <section className="border-l-2 pl-3 space-y-2" data-niveau={cle}>
      <h3 className="text-base md:text-base font-semibold">{titre}</h3>
      {children}
    </section>
  );
}

export function DossierDeLaFiche({ spec, lecture, categorie, ligne, suite }: ProprietesDuDossier) {
  const { centre } = spec;
  const de = (cle: string) => lecture.find(g => g.groupe.cle === cle && g.groupe.choisi);
  const rien = (phrase: string) => <p className="text-sm text-muted-foreground">{phrase}.</p>;
  /** Une catégorie remplie, son absence, ou qu'elle n'est pas dans la sélection. */
  const simple = (cle: string) => {
    const g = de(cle);
    if (!g) return rien("cette catégorie n'est pas dans la sélection");
    return g.groupe.total ? categorie(g) : rien(g.groupe.absence);
  };

  const rattachees = RATTACHEMENTS.map(de).filter((g): g is GroupeDeRelationsLu => Boolean(g?.groupe.total));
  const preparations = de(PREPARATIONS);
  const parCategorie = new Map<string, MarqueLue[]>();
  for (const m of preparations?.marques ?? []) {
    const c = m.marque.details.find(d => d.cle === "categorie")?.valeur ?? "catégorie non renseignée";
    (parCategorie.get(c) ?? parCategorie.set(c, []).get(c)!).push(m);
  }
  const emplois = de("recettes_par_matiere");
  const molecules = de(MOLECULES);
  const parCle = new Map(molecules?.marques.map(m => [m.marque.cle, m]) ?? []);
  const surLeTaxon = molecules?.marques.filter(m => m.marque.aussiSurLeTaxon).length ?? 0;
  const comparees = molecules?.marques.some(m => m.marque.aussiSurLeTaxon !== undefined);
  const noms = de(GROUPE_DES_NOMS);
  const equivalentes = de(EQUIVALENTES);
  const autres = lecture.filter(g => g.groupe.choisi && g.dessine && !RANGES.has(g.groupe.cle) && g.groupe.genre === "marques" && g.groupe.total > 0);

  return (
    <div className="space-y-5" data-dossier={centre.id}>
      <Niveau titre="La fiche" cle="fiche">
        <p className="text-sm">
          <span className="font-medium">{centre.nom}</span>
          {centre.nomLatin && <i> {centre.nomLatin}</i>} — {niveauDUnePlante(centre.nature === "non précisée" ? null : centre.nature)}
        </p>
        <p className="text-xs text-muted-foreground">{centre.details?.map(d => `${d.libelle} : ${d.valeur}`).join(" · ") || "ni type de matière, ni partie, ni origine, ni QID écrits sur la fiche"}</p>
      </Niveau>
      <Niveau titre="Taxon, matières et variétés" cle="taxon">
        {rattachees.length ? rattachees.map(categorie) : rien("aucun rattachement dans cette sélection")}
      </Niveau>
      <Niveau titre="Préparations, par catégorie" cle="preparations">
        {!preparations?.groupe.total
          ? simple(PREPARATIONS)
          : [...parCategorie].map(([c, siennes]) => (
              <div key={c} data-preparations={c}>
                <h4 className="text-sm font-semibold">
                  {c} <span className="font-normal text-muted-foreground">({siennes.length})</span>
                </h4>
                <ul className="divide-y text-sm">{siennes.map(ligne)}</ul>
              </div>
            ))}
        {suite(PREPARATIONS)}
        {emplois && emplois.groupe.total > 0 && categorie(emplois)}
      </Niveau>
      <Niveau titre="Molécules, par source de ligne" cle="molecules">
        {!molecules?.groupe.total ? (
          simple(MOLECULES)
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              {molecules.groupe.total} molécules sur cette fiche. Une molécule compte une fois par source : la somme des sources peut dépasser ce total.
              {comparees && ` ${surLeTaxon} des ${molecules.marques.length} molécules chargées ont aussi une ligne sur le taxon : une trace, pas un ajout.`}
            </p>
            {molecules.groupe.parSource?.map(s => (
              <details key={s.source} className="text-sm" data-source-de-ligne={s.source}>
                <summary className="cursor-pointer">
                  {s.source} · {s.total}
                  {s.marques.length < s.total && ` (${s.marques.length} chargées)`}
                </summary>
                <ul className="divide-y">{s.marques.flatMap(c => (parCle.has(c) ? [ligne(parCle.get(c)!)] : []))}</ul>
              </details>
            ))}
            {suite(MOLECULES)}
          </>
        )}
      </Niveau>
      <Niveau titre="Articles qui en traitent" cle="articles">
        {simple(ARTICLES)}
      </Niveau>
      <Niveau titre="Énoncés" cle="enonces">
        {simple(GROUPE_DES_ENONCES)}
      </Niveau>
      <Niveau titre="Noms" cle="noms">
        {!noms ? rien("cette catégorie n'est pas dans la sélection") : noms.groupe.formes?.total ? <FormesRelevees formes={noms.groupe.formes} /> : rien(noms.groupe.absence)}
        <FormesPrivees formes={spec.essaiPrive ?? []} />
      </Niveau>
      {equivalentes?.dessine && (
        <Niveau titre="Fiches peut-être équivalentes" cle="equivalentes">
          <p className="text-xs text-muted-foreground">{equivalentes.groupe.regle}</p>
          {simple(EQUIVALENTES)}
        </Niveau>
      )}
      {autres.length > 0 && (
        <p className="text-xs text-muted-foreground" data-hors-du-dossier>
          Aussi dans cette sélection, à lire en liste : {autres.map(g => `${g.groupe.libelle.toLowerCase()} (${g.groupe.total})`).join(", ")}.
        </p>
      )}
    </div>
  );
}
