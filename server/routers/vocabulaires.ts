/**
 * Essai SKOS : lire les vocabulaires externes depuis l'explorateur. Aucune écriture, aucun appel au réseau :
 * tout vient des fichiers ouverts au démarrage (server/vocabulaires/index.ts). Sans eux, `etat` répond
 * « inactif » et le reste répond NOT_FOUND. La base n'est lue que pour les identifiants d'une molécule.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { RowDataPacket } from "mysql2";
import { publicProcedure, router } from "../_core/trpc";
import { formesPriveesQuiPortent } from "../_core/jeuLocal";
import { withMysqlConnection } from "../db/mysqlPool";
import { corpusDesMots } from "../lexique/corpus";
import { essaiDesVocabulaires, montrer, type IndexDesVocabulaires } from "../vocabulaires";
import { RECHERCHE_MAX, estCherchable, plierLeLatin } from "../../shared/formes";
import { adresseDUnObjet } from "../../shared/objets";
import { CHEMIN_MAX, comparerLIdentite, estUneRef, type DepartDUneMolecule, type FicheLocale, type ResultatDansLesVocabulaires } from "../../shared/vocabulaires";

const absent = (message: string) => new TRPCError({ code: "NOT_FOUND", message });
function ouvert(): { index: IndexDesVocabulaires; essai: ReturnType<typeof essaiDesVocabulaires> } {
  const essai = essaiDesVocabulaires();
  if (!essai.index) throw absent("Aucun vocabulaire externe n'est ouvert.");
  return { index: essai.index, essai };
}
const REF = z.string().max(120).refine(estUneRef, "Une référence de concept, « vocabulaire:nom ».");

interface LigneMolecule extends RowDataPacket {
  id: number;
  name: string;
  name_en: string | null;
  cas_number: string | null;
  wikidata_qid: string | null;
  inchi_key: string | null;
}
const COLONNES = "id, name, name_en, cas_number, wikidata_qid, inchi_key";
const lireMolecules = (ou: string, valeurs: Array<string | number>) =>
  withMysqlConnection(async c => (await c.query<LigneMolecule[]>(`SELECT ${COLONNES} FROM molecules WHERE ${ou} ORDER BY id LIMIT 20`, valeurs))[0]);

/** Les fiches qui portent un identifiant de cette substance : toutes, sans en choisir ni en réunir. */
async function fichesDe(source: { cas: string | null; qid: string | null }): Promise<FicheLocale[]> {
  const [ou, valeurs] = [[source.cas && "TRIM(cas_number) = ?", source.qid && "wikidata_qid LIKE ?"].filter(Boolean).join(" OR "), [source.cas, source.qid && `%${source.qid}`].filter((v): v is string => !!v)];
  if (!ou) return [];
  return (await lireMolecules(ou, valeurs)).map(m => ({ id: m.id, nom: m.name, adresse: adresseDUnObjet("molécule", m.id)!, identite: comparerLIdentite({ cas: m.cas_number, qid: m.wikidata_qid }, source) })).filter(f => f.identite.etat !== "nom seulement");
}

/** Les translittérations déjà écrites pour cette graphie exacte : corpus des mots, jeu local privé. */
function translitterationsDe(q: string): ResultatDansLesVocabulaires["translitterations"] {
  const mots = (corpusDesMots().corpus?.termes ?? []).filter(t => t.forme === q && t.translitteration).flatMap(t => t.translitteration!.split("/").map(texte => ({ texte: texte.trim(), source: `corpus des mots, « ${t.cle} »` })));
  const privees = (formesPriveesQuiPortent(q) ?? []).filter(f => f.graphie === q && f.translitteration).map(f => ({ texte: f.translitteration!, source: "jeu local privé" }));
  return [...mots, ...privees];
}

export const vocabulairesRouter = router({
  etat: publicProcedure.query(() => {
    const { index } = essaiDesVocabulaires();
    return index ? { actif: true as const, vocabulaires: index.ouverts, refus: index.refus } : { actif: false as const };
  }),

  // D'où partir : les odorants que les identifiants de la fiche désignent, ou, à défaut, son nom (référence temporaire).
  molecule: publicProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const { index } = ouvert();
    const [m] = await lireMolecules("id = ?", [input.id]);
    if (!m) throw absent("Cette molécule n'existe pas.");
    const fiche = { cas: m.cas_number, qid: m.wikidata_qid };
    const departs: DepartDUneMolecule[] = index.odorantsDe({ ...fiche, noms: [m.name, m.name_en].filter((n): n is string => !!n) }).map(o => ({ concept: o.concept, identite: comparerLIdentite(fiche, o.identifiants) }));
    const jumelles = (await fichesDe(fiche)).filter(f => f.id !== m.id && f.identite.etat === "vérifiée").map(({ id, nom, adresse }) => ({ id, nom, adresse }));
    return { fiche: { id: m.id, nom: m.name, ...fiche, inchi: m.inchi_key }, departs, jumelles };
  }),

  // La dernière étape du chemin, lue en entier ; ce qui change depuis l'avant-dernière ; le nom des autres.
  concept: publicProcedure.input(z.object({ chemin: z.array(REF).min(1).max(CHEMIN_MAX) })).query(async ({ input: { chemin } }) => {
    const { index, essai } = ouvert();
    const concept = index.lire(chemin[chemin.length - 1]);
    if (!concept) throw absent("Ce concept n'est dans aucun fichier ouvert.");
    // Les fiches locales de chaque substance montrée : le concept lui-même, et ses voisins.
    const fiches: Record<string, FicheLocale[]> = {};
    for (const uri of new Set([concept.uri, ...concept.liens.filter(l => l.verbe === "skos:related" && l.concept).map(l => l.uri)])) {
      const source = index.identifiantsDe(uri);
      if (source.cas) fiches[uri] = await fichesDe(source);
    }
    return { concept, fiches, passage: chemin.length > 1 ? index.passer(chemin[chemin.length - 2], concept.ref) : null, etapes: chemin.map(ref => index.court(index.uriDe(ref) ?? "")), rapprochements: essai.rapprochements.filter(r => r.cible === concept.uri).map(r => montrer(index, r)) };
  }),

  chercher: publicProcedure.input(z.object({ q: z.string().max(4 * RECHERCHE_MAX).refine(estCherchable, `Une graphie de 1 à ${RECHERCHE_MAX} caractères.`) })).query(({ input }): ResultatDansLesVocabulaires => {
    const { index, essai } = ouvert();
    return { ...index.chercher(input.q, translitterationsDe(input.q)), rapprochements: essai.rapprochements.filter(r => plierLeLatin(r.emploi.graphie) === plierLeLatin(input.q)).map(r => montrer(index, r)) };
  }),
});
