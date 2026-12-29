/**
 * Essai SKOS : deux versions d'une même sélection. Rien n'est corrigé : la comparaison dit quels concepts
 * ont changé et quelles décisions sont à relire, avec la raison.
 */
import type { LienSuspendu, Rapprochement } from "../../shared/vocabulaires";
import type { IndexDesVocabulaires } from "./index";

export interface Comparaison {
  de: string;
  a: string;
  vocabulaires: Array<{ titre: string; ajoutes: string[]; retires: string[]; changes: Array<{ uri: string; quoi: string[] }> }>;
  aRelire: Array<{ quoi: string; raison: string }>;
}

function portrait(i: IndexDesVocabulaires, uri: string): Record<string, string> {
  const dire = (l: unknown[]) => JSON.stringify(l.map(x => JSON.stringify(x)).sort());
  return {
    "libellés": dire(i.concepts.get(uri)!.libelles),
    "définition": dire(i.definitionsDe(uri)),
    liens: dire(i.liensDe(uri).map(l => [l.sens, l.verbe, l.uri])),
    identifiants: JSON.stringify(i.identifiantsDe(uri)),
  };
}

export function comparerLesVersions(avant: IndexDesVocabulaires, apres: IndexDesVocabulaires, rapprochements: readonly Rapprochement[] = [], suspendus: readonly LienSuspendu[] = []): Comparaison {
  const changes = new Map<string, string[]>();
  for (const uri of avant.concepts.keys()) {
    if (!apres.concepts.has(uri)) continue;
    const [a, b] = [portrait(avant, uri), portrait(apres, uri)];
    const quoi = Object.keys(a).filter(k => a[k] !== b[k]);
    if (quoi.length) changes.set(uri, quoi);
  }
  const vocabulaires = avant.manifeste.vocabulaires.map(v => {
    const du = (i: IndexDesVocabulaires) => [...i.concepts.keys()].filter(u => i.concepts.get(u)!.voc.cle === v.cle);
    return {
      titre: v.titre,
      ajoutes: du(apres).filter(u => !avant.concepts.has(u)),
      retires: du(avant).filter(u => !apres.concepts.has(u)),
      changes: du(avant).flatMap(uri => (changes.has(uri) ? [{ uri, quoi: changes.get(uri)! }] : [])),
    };
  });
  const raisonDe = (uri: string): string | null =>
    !apres.concepts.has(uri) ? (avant.concepts.has(uri) ? "le concept n'est plus dans les fichiers" : "le concept n'est dans aucune des deux versions") : changes.has(uri) ? `ont changé : ${changes.get(uri)!.join(", ")}` : null;
  const aRelire = [
    ...rapprochements.flatMap(r => {
      const raison = r.cible && r.statut !== "retiré" ? raisonDe(r.cible) : null;
      return raison ? [{ quoi: `rapprochement ${r.id}`, raison }] : [];
    }),
    ...suspendus.flatMap(s => {
      const encore = apres.concepts.has(s.sujet) && apres.liensDe(s.sujet).some(l => l.sens === "sortant" && l.verbe === s.verbe && l.uri === s.cible);
      const raison = encore ? raisonDe(s.sujet) : "la source n'écrit plus ce lien : la suspension peut être levée";
      return raison ? [{ quoi: `lien suspendu ${s.sujet} ${s.verbe} ${s.cible}`, raison }] : [];
    }),
  ];
  return { de: avant.manifeste.revision, a: apres.manifeste.revision, vocabulaires, aRelire };
}
