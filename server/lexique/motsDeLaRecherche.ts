/**
 * Lot S2 : les mots du corpus dans la recherche générale. N'y entre qu'un mot trouvé par son écriture ;
 * ce qui passe par une chose, un lien ou une définition reste à /mots. Le corpus est en mémoire : rien
 * n'est lu dans la base. Sans corpus, aucun mot, sans erreur.
 */
import { RAISONS_DE_LA_RECHERCHE, type MotDeLaRecherche } from "../../shared/lexique";
import { adresseDUnObjet } from "../../shared/objets";
import { chercherDesMots } from "./chercher";
import { corpusDesMots, type Corpus } from "./corpus";
import { ficheDuSite } from "./fiche";

/** `masquees` : les plantes à ne pas nommer pour ce lecteur. */
export function motsDeLaRecherche(q: string, limite: number, masquees: ReadonlySet<number>, c: Corpus | null = corpusDesMots().corpus): { items: MotDeLaRecherche[]; total: number } {
  if (!c) return { items: [], total: 0 };
  const trouves = chercherDesMots(c, q)
    .filter(g => RAISONS_DE_LA_RECHERCHE.includes(g.raison))
    .flatMap(g => g.resultats.map(r => ({ ...r.mot, raison: g.raison, precision: r.precision })));
  const nommables = new Map(
    c.entites.flatMap(e => {
      const f = ficheDuSite(e.identifiants.site);
      return f?.type === "plante" && masquees.has(f.id) ? [] : [[e.id, e.nom] as const];
    })
  );
  const termes = new Map(c.termes.map(t => [t.cle, t]));
  return {
    items: trouves.slice(0, limite).map(m => ({
      ...m,
      designe: [...new Set(termes.get(m.cle)!.sens.flatMap(s => (s.designe && nommables.get(s.designe)) || []))],
      adresse: adresseDUnObjet("mot", m.cle)!,
    })),
    total: trouves.length,
  };
}
