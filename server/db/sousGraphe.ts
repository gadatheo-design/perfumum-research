/**
 * Lot X1 : la lecture de l'explorateur (relations.sousGraphe). Lecture seule.
 *
 * Quatre centres, chacun lu par le module qui en porte déjà la règle de visibilité :
 *   - une plante : le portrait du lot R4 (server/db/portrait.ts), regroupé par catégorie ;
 *   - une molécule, un article : les lignes de la vue relations (server/db/relationsVoisines.ts) ;
 *   - un énoncé : la carte publique (server/db/enoncesPublics.ts) ou, pour l'administration, la
 *     carte complète (server/sources/carteEnonce.ts).
 *
 * Pour un visiteur : ni P ni N (sauf l'appui d'un énoncé public sur un article), ni énoncé non public,
 * ni document, ni lieu-période (son nom seul, sur un énoncé public), ni plante, ni fiche masquée.
 * Aucune table réservée n'est nommée ici : ce qui en vient passe par les modules ci-dessus.
 *
 * Le second saut suit une relation de la vue depuis toutes les marques d'une catégorie et rend un
 * compte par objet atteint (shared/dessin/relations.ts).
 */
import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { carteDUnEnoncePublic, type CentreDesEnonces, datesDesLiensPublics, enoncesPourLExplorateur, idsDesEnoncesPublics, lireAxesEtThemes, nomPublicDuLieuPeriode, ouRien } from "./enoncesPublics";
import { FORMES_MAX, formesDUnObjet, phraseDesFormes } from "./formes";
import { motsDUnePlante } from "./motsDesFiches";
import { formesPriveesDe } from "../_core/jeuLocal";
import { axesDUnArticle } from "./axesDUnArticle";
import { fichesEquivalentes } from "./fichesEquivalentes";
import { autresArticlesDesCouples } from "./pageArticle";
import { lirePortraitAvec } from "./portrait";
import { phraser } from "./sourcesDesLignes";
import { BIN, LIENS_D_UN_VISITEUR, lignesVisibles, lireNoms } from "./relationsVoisines";
import { carteEnonce } from "../sources/carteEnonce";
import { datesDesLiensDesNotes, enoncesDeLObjetPourLAdministration } from "../sources/explorateurAdmin";
import type { ArticlesConnus, LigneBrute, MarqueBrute } from "../../shared/dessin/assembler";
import { GROUPE_DES_ENONCES } from "../../shared/dessin/etat";
import { regleDeDisposition } from "../../shared/dessin/corolle";
import {
  MARQUES_DEVELOPPEES_MAX,
  OBJETS_DU_SECOND_SAUT_MAX,
  assemblerRelations,
  filtrerLesGroupes,
  rangerSecondSaut,
  type CheminDuSecondSaut,
  type GroupeBrutDeRelations,
} from "../../shared/dessin/relations";
import { cleDeMarque, type LigneDessinee, type SecondSaut, type SpecRelations, type TypeDeCentre } from "../../shared/dessin/spec";
import { plusFort } from "../../shared/dessin/etat";
import { lireEchelle } from "../../shared/dessin/teintes";
import { CATEGORIES, GROUPE_DES_NOMS, categorieDe, type Categorie } from "../../shared/categories";
import { secondSautPermis, typeDeLaCle, type ASuivre } from "../../shared/exploration";
import { OBJETS, adresseDUnObjet, adresseOuvrable, echelleDuType, libelleDUnObjet, niveauDUnePlante } from "../../shared/objets";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { lireProvenance, provenancePlusForte, type Provenance } from "../../shared/provenance";
import { ORDRE_DES_RELATIONS, cleDuGroupe, libelleDuGroupe } from "../../shared/relations";
import { VERSION_DE_LA_CONVENTION } from "../../shared/echelles";
import { siglePont, typeDeLaVuePourCible, type CarteDEnonce } from "../../shared/enonces";

type Ligne = Record<string, any>;

export interface OptionsSousGraphe {
  centre: { type: TypeDeCentre; id: number };
  categories: string[];
  sigles: Provenance[];
  profondeur: 1 | 2;
  developper: ASuivre | null;
  depuis: string | null;
  /** Une molécule au centre : la fiche plante d'où l'on vient. */
  fiche?: number | null;
  limite: number;
  offset: number;
  admin: boolean;
  /** Les plantes et les fiches masquées, telles quelles : pour l'administration, elles ne sont qu'annoncées. */
  plantesMasquees: Set<number>;
  fichesMasquees: Set<number>;
}

export interface Lu {
  centre: SpecRelations["centre"];
  groupes: GroupeBrutDeRelations[];
  articles: ArticlesConnus;
}

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  try {
    const [rows] = await conn.query(sql, params);
    return Array.isArray(rows) ? (rows as Ligne[]) : [];
  } catch (erreur) {
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw erreur;
  }
}

const texte = (v: unknown): string => String(v ?? "").trim();
const annee = (v: unknown): number | null => (v === null || v === undefined || !Number.isFinite(Number(v)) ? null : Number(v));

async function lireArticles(conn: PoolConnection, ids: Iterable<number>): Promise<ArticlesConnus> {
  const liste = [...new Set(ids)];
  if (!liste.length) return new Map();
  return new Map(
    (await lignes(conn, "SELECT id, title, year, journal FROM bibliography_entries WHERE id IN (?)", [liste])).map(r => [
      Number(r.id),
      { annee: annee(r.year), titre: texte(r.title), revue: texte(r.journal) || null },
    ])
  );
}

/** Le groupe d'une catégorie connue, ou d'une relation de la vue que la convention n'attend pas. */
function groupe(c: Categorie, marques: MarqueBrute[] = []): GroupeBrutDeRelations {
  const { cle, libelle, regle, absence, genre, echelle, calculee, temoins } = c;
  return { cle, libelle, regle, absence, genre, echelle, calculee, ...(temoins ? { temoins: true as const } : {}), marques };
}

// ——— Une plante : le portrait, par catégorie ———

export async function lirePlante(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  const p = await lirePortraitAvec(conn, { id: o.centre.id, admin: o.admin, plantesMasquees: o.plantesMasquees, fichesMasquees: o.fichesMasquees, parPage: Infinity });
  if (!p) return null;
  const parMarque = new Map<string, LigneBrute[]>();
  const enBrut = (l: LigneDessinee): LigneBrute => ({ table: l.table, ligne: l.ligne, provenance: l.provenance, temoin: l.temoin });
  for (const l of p.lignes) if (l.marque) (parMarque.get(l.marque) ?? parMarque.set(l.marque, []).get(l.marque)!).push(enBrut(l));
  const parCle = new Map(p.couronnes.flatMap(c => c.groupes).map(g => [g.cle, g]));

  const articles = await lireArticles(conn, p.temoins.map(t => t.id));
  const enonces = await lireEnonces(conn, o, "plante");
  for (const [id, a] of enonces.articles) if (!articles.has(id)) articles.set(id, a);

  const surLeTaxon = await moleculesDuTaxon(
    conn,
    ["matiere_de:sortant:plante", "variete_de:sortant:plante"].flatMap(cle => (parCle.get(cle)?.marques ?? []).map(m => Number(m.id))),
    o.admin
  );

  const groupes = CATEGORIES.plante.map((c): GroupeBrutDeRelations => {
    if (c.cle === GROUPE_DES_ENONCES) return groupe({ ...c, libelle: libelleDuGroupe("porte_sur", "entrant", "énoncé", o.admin) }, enonces.marques);
    if (c.temoins)
      return groupe(
        c,
        marquesDeLignes(
          p.lignes.filter(l => !l.marque && l.temoin !== null).map(l => ({ type: "article", id: l.temoin!, ligne: enBrut(l) })),
          (_t, id) => articles.get(id)?.titre ?? null
        )
      );
    const g = parCle.get(c.cle);
    const base = groupe(c, (g?.marques ?? []).map(m => ({ type: m.type, id: m.id, nom: m.nom, adresse: m.adresse, details: m.details, dansLaVue: m.dansLaVue, lignes: parMarque.get(m.cle) ?? [], ...(m.type === "molécule" && c.cle === MOLECULES_DE_LA_PLANTE && surLeTaxon.has(Number(m.id)) ? { aussiSurLeTaxon: true as const } : {}) })));
    if (g?.liste) base.liste = g.liste;
    if (g?.calculee) base.mention = () => g.mention ?? g.libelle;
    return base;
  });
  const equivalentes = groupes.find(g => g.cle === "fiches_equivalentes")!;
  const [fiche] = await lignes(conn, "SELECT id, name, latin_name, synonyms, wikidata_qid FROM plants WHERE id = ?", [o.centre.id]);
  if (fiche) equivalentes.marques = await fichesEquivalentes(conn, fiche, { admin: o.admin, plantesHors: o.admin ? new Set() : o.plantesMasquees, fichesHors: o.admin ? new Set() : o.fichesMasquees });
  equivalentes.mention = k => `${k} fiche${k > 1 ? "s désignent" : " désigne"} peut-être la même plante (calculé, aucune décision)`;
  return { centre: { ...p.centre }, groupes, articles };
}

const MOLECULES_DE_LA_PLANTE = "contient:sortant:molécule";
/** Les molécules des taxons auxquels la fiche est rattachée, d'après leurs lignes de composition visibles : une trace, rien n'est additionné. */
async function moleculesDuTaxon(conn: PoolConnection, taxons: number[], admin: boolean): Promise<Set<number>> {
  if (!taxons.length) return new Set();
  const lues = await lignes(conn, "SELECT molecule_id, provenance FROM plant_molecules WHERE plant_id IN (?)", [taxons]);
  return new Set(lues.filter(r => admin || !["P", "N"].includes(lireProvenance(r.provenance))).map(r => Number(r.molecule_id)));
}

/** Les énoncés reliés à une plante ou à une molécule : le sigle de leur pont, leurs notices en témoins. */
async function lireEnonces(conn: PoolConnection, o: OptionsSousGraphe, type: CentreDesEnonces): Promise<{ marques: MarqueBrute[]; articles: ArticlesConnus }> {
  const lus = o.admin
    ? await ouRien(() => enoncesDeLObjetPourLAdministration(conn, type, o.centre.id), [])
    : await ouRien(() => enoncesPourLExplorateur(conn, type, o.centre.id), []);
  const articles = await lireArticles(conn, lus.flatMap(e => e.articles));
  const marques = lus.map((e): MarqueBrute => {
    const echelle = lireEchelle(e.echelle);
    const pont = (temoin: number | null): LigneBrute => ({ table: "rapprochements_proposes", ligne: String(e.pontId), provenance: e.sigle, temoin });
    return {
      type: "énoncé",
      id: e.id,
      nom: e.cle,
      adresse: adresseDUnObjet("énoncé", e.id),
      details: [
        ...(e.assertion ? [{ cle: "affirmation", libelle: "affirmation", valeur: e.assertion }] : []),
        { cle: "pont", libelle: "pont vers la fiche", valeur: e.sigle === "V" ? "accepté (V)" : "candidat (P)" },
        { cle: "statut", libelle: "statut de l'énoncé", valeur: e.statut },
        ...(echelle ? [{ cle: "echelle", libelle: "échelle", valeur: echelle }] : []),
        ...(o.admin && !e.publique ? [{ cle: "visibilite", libelle: "visibilité", valeur: "non public" }] : []),
      ],
      dansLaVue: true,
      // La clé qu'il a dans la couronne du portrait : une même marque, une même commande.
      cle: cleDeMarque(echelle ? `enonces:${echelle}` : GROUPE_DES_ENONCES, "énoncé", e.id),
      echelle,
      lignes: e.articles.length ? e.articles.map(a => pont(a)) : [pont(null)],
    };
  });
  return { marques, articles };
}

/** Réunit des lignes par objet lié. */
function marquesDeLignes(lues: Array<{ type: string; id: number; ligne: LigneBrute }>, nom: (type: string, id: number) => string | null): MarqueBrute[] {
  const parObjet = new Map<string, MarqueBrute>();
  for (const l of lues) {
    const cle = `${l.type}:${l.id}`;
    if (!parObjet.has(cle))
      parObjet.set(cle, { type: l.type, id: l.id, nom: nom(l.type, l.id) || `${libelleDUnObjet(l.type)} ${l.id}`, adresse: adresseDUnObjet(l.type, l.id), details: [], dansLaVue: true, lignes: [] });
    parObjet.get(cle)!.lignes.push(l.ligne);
  }
  return [...parObjet.values()];
}

// ——— La vue relations : une molécule, un article ———

/** Les groupes de la vue autour d'un objet, chacun ses marques ; les relations symétriques réunies. */
async function lireLaVue(conn: PoolConnection, o: OptionsSousGraphe): Promise<{ groupes: Map<string, MarqueBrute[]>; preuves: Set<number> }> {
  const { type, id } = o.centre as { type: "molécule" | "article"; id: number };
  const lues = await lignesVisibles(conn, { type, id, admin: o.admin, plantesMasquees: o.plantesMasquees, fichesMasquees: o.fichesMasquees }).catch(erreur => {
    // La vue naît avec la migration du lot N4 : avant, aucune relation.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw erreur;
  });
  const ids = new Map<string, Set<number>>();
  const parCle = new Map<string, Array<{ type: string; id: number; ligne: LigneBrute }>>();
  const preuves = new Set<number>();
  for (const l of lues) {
    const autre = Number(l.autre_id);
    if (l.autre_type === type && autre === id) continue;
    // Une synergie, une interaction n'ont pas de sens : un seul groupe pour les deux côtés de la vue.
    const symetrique = l.relation === "synergie" || l.relation === "interaction";
    const cle = cleDuGroupe(l.relation, symetrique ? "sortant" : l.sens, l.autre_type);
    if (cle === GROUPE_DES_ENONCES) continue;
    const temoin = l.preuve_type === "article" && l.preuve_id !== null ? Number(l.preuve_id) : l.relation === "traite_de" && l.autre_type === "article" ? autre : null;
    if (temoin !== null) preuves.add(temoin);
    (ids.get(l.autre_type) ?? ids.set(l.autre_type, new Set()).get(l.autre_type)!).add(autre);
    (parCle.get(cle) ?? parCle.set(cle, []).get(cle)!).push({ type: l.autre_type, id: autre, ligne: { table: l.table_origine, ligne: l.ligne_origine, provenance: lireProvenance(l.provenance), temoin } });
  }
  const noms = await lireNoms(conn, o.admin, ids);
  return { groupes: new Map([...parCle].map(([cle, l]) => [cle, marquesDeLignes(l, (t, i) => noms.get(`${t}:${i}`) ?? null)])), preuves };
}

/** Les catégories attendues d'un centre, remplies ; puis ce que la vue porte en plus, dans l'ordre des relations. */
function ranger(o: OptionsSousGraphe, lus: Map<string, MarqueBrute[]>): GroupeBrutDeRelations[] {
  const attendues = CATEGORIES[o.centre.type].filter(c => (o.admin || !c.administration) && (!c.avecFiche || o.fiche));
  const connues = new Set(attendues.map(c => c.cle));
  const ordre = (cle: string) => {
    const i = (ORDRE_DES_RELATIONS as readonly string[]).indexOf(cle.split(":")[0]);
    return i < 0 ? ORDRE_DES_RELATIONS.length : i;
  };
  const enPlus = [...lus.keys()]
    .filter(cle => !connues.has(cle))
    .sort((a, b) => ordre(a) - ordre(b) || a.localeCompare(b))
    .map(cle => {
      const [relation, sens] = cle.split(":");
      const type = typeDeLaCle(cle);
      return categorieDe(cle, libelleDuGroupe(relation, sens as "sortant" | "entrant", type, o.admin), echelleDuType(type));
    });
  return [...attendues, ...enPlus].map(c => groupe(c, lus.get(c.cle) ?? []));
}

/**
 * Les notices reliées à un couple plante–molécule, en deux groupes : celles du couple (la fiche d'où l'on
 * vient, cette molécule), et celles d'un autre couple de la même molécule, qui nomment le niveau de
 * l'autre fiche. Les couples de l'espèce d'une matière, ou des matières d'une espèce, passent d'abord :
 * c'est le changement de niveau à voir avant d'ouvrir. Rien de plus n'est lu que les lignes de la vue.
 */
async function noticesDesCouples(conn: PoolConnection, o: OptionsSousGraphe, molecule: string, plantes: MarqueBrute[], articles: ArticlesConnus) {
  const rapportes = plantes.flatMap(p => p.lignes.filter(l => l.table === "litterature_liens" && l.temoin !== null).map(l => ({ plante: Number(p.id), nom: p.nom, notice: l.temoin!, ligne: l })));
  const ids = [...new Set([...rapportes.map(r => r.plante), ...(o.fiche ? [o.fiche] : [])])];
  const fiches = new Map((ids.length ? await lignes(conn, "SELECT id, name, nature FROM plants WHERE id IN (?)", [ids]) : []).map(r => [Number(r.id), { nom: texte(r.name), niveau: niveauDUnePlante(r.nature) }]));
  const depart = o.fiche ? fiches.get(o.fiche) : undefined;
  if (!depart) o = { ...o, fiche: null };
  const rattachements = depart ? await lignes(conn, "SELECT plant_id, espece_id FROM plante_rattachements WHERE plant_id = ? OR espece_id = ?", [o.fiche, o.fiche]) : [];
  const proches = new Set(rattachements.flatMap(r => [Number(r.plant_id), Number(r.espece_id)]));
  const couple = (plante: number) => `${fiches.get(plante)?.niveau ?? "fiche"} ${fiches.get(plante)?.nom ?? plante} (${plante}) – ${molecule}`;

  const reunir = (siennes: typeof rapportes): MarqueBrute[] => {
    const parNotice = new Map<number, typeof rapportes>();
    for (const r of siennes) (parNotice.get(r.notice) ?? parNotice.set(r.notice, []).get(r.notice)!).push(r);
    return [...parNotice].map(([id, lues]) => {
      const des = [...new Set(lues.map(l => l.plante))].sort((a, b) => Number(proches.has(b)) - Number(proches.has(a)) || comparerNaturel(couple(a), couple(b)));
      const premiere = des[0];
      const niveau = fiches.get(premiere)?.niveau;
      const change = depart && premiere !== o.fiche && proches.has(premiere) ? `la notice est reliée au couple de l'autre fiche (${niveau}), pas à celui de la fiche d'où vous venez (${depart.niveau} ${depart.nom}, ${o.fiche})` : null;
      return {
        type: "article",
        id,
        nom: articles.get(id)?.titre || `article ${id}`,
        adresse: adresseDUnObjet("article", id),
        details: [
          { cle: "couple", libelle: "reliée au couple", valeur: `${couple(premiere)}${des.length > 1 ? ` ; et ${des.length - 1} autre${des.length > 2 ? "s" : ""} couple${des.length > 2 ? "s" : ""} de cette molécule` : ""}` },
          ...(change ? [{ cle: "niveau", libelle: "changement de niveau", valeur: change }] : []),
        ],
        dansLaVue: false,
        rang: proches.has(premiere) || premiere === o.fiche ? 0 : 1,
        objetDeLaPhrase: couple(premiere),
        lignes: lues.map(l => l.ligne),
      };
    });
  };
  return {
    fiche: o.fiche ?? null,
    nomDuCouple: depart ? couple(o.fiche!) : null,
    duCouple: depart ? reunir(rapportes.filter(r => r.plante === o.fiche)) : [],
    dUnAutre: reunir(rapportes.filter(r => r.plante !== o.fiche)),
  };
}

async function lireMolecule(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  const id = o.centre.id;
  const [m] = await lignes(conn, "SELECT * FROM molecules WHERE id = ?", [id]);
  if (!m) return null;
  const vue = await lireLaVue(conn, o);
  const enonces = await lireEnonces(conn, o, "molécule");
  vue.groupes.set(GROUPE_DES_ENONCES, enonces.marques);
  const articles = await lireArticles(conn, vue.preuves);
  for (const [k, a] of enonces.articles) articles.set(k, a);
  const visible = o.fiche && (o.admin || !o.plantesMasquees.has(o.fiche)) ? o.fiche : null;
  const notices = await noticesDesCouples(conn, { ...o, fiche: visible }, texte(m.name) || `molécule ${id}`, vue.groupes.get("contient:entrant:plante") ?? [], articles);
  o = { ...o, fiche: notices.fiche };
  vue.groupes.set("notices_du_couple", notices.duCouple);
  vue.groupes.set("notices_d_un_autre_couple", notices.dUnAutre);
  if (!notices.fiche) vue.groupes.delete("notices_du_couple");
  const groupes = ranger(o, vue.groupes);
  for (const g of groupes) {
    if (g.cle === "notices_du_couple") g.libelle = `Notices reliées au couple ${notices.nomDuCouple}`;
    if (g.cle === "notices_d_un_autre_couple" && notices.fiche) g.libelle = "Notices reliées à un autre couple de la même molécule";
  }
  const descripteurs = await lignes(conn, "SELECT descriptor, dataset FROM pyrfume_olfactory_descriptors WHERE molecule_id = ? ORDER BY dataset, descriptor", [id]);
  const jeux = [...new Set(descripteurs.map(d => texte(d.dataset)))];
  const vus = new Map<string, Set<string>>();
  for (const d of descripteurs) (vus.get(texte(d.descriptor)) ?? vus.set(texte(d.descriptor), new Set()).get(texte(d.descriptor))!).add(texte(d.dataset));
  groupes.find(g => g.cle === "odeur_decrite")!.liste = {
    total: vus.size,
    phrase: vus.size
      ? `${vus.size} descripteur${vus.size > 1 ? "s" : ""} d'odeur dans ${jeux.length} jeu${jeux.length > 1 ? "x" : ""} importé${jeux.length > 1 ? "s" : ""} (${jeux.join(", ")}) : présent dans la base (B), pas une mesure du site.`
      : "aucune odeur décrite dans un catalogue importé",
    elements: [...vus].sort((a, b) => comparerNaturel(a[0], b[0])).slice(0, 400).map(([d, j]) => ({ id: d, nom: `${d} (${[...j].join(", ")})`, adresse: null })),
  };
  const cas = texte(m.cas_number ?? m.casNumber ?? m.cas);
  return { centre: { type: "molécule", id, nom: texte(m.name) || `molécule ${id}`, nomLatin: null, nature: cas ? `CAS ${cas}` : "molécule", adresse: adresseDUnObjet("molécule", id)! }, groupes, articles };
}

async function lireArticle(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  const id = o.centre.id;
  const articles = await lireArticles(conn, [id]);
  const a = articles.get(id);
  if (!a) return null;
  const vue = await lireLaVue(conn, o);
  const plantesHors = o.admin ? new Set<number>() : o.plantesMasquees;
  const fichesHors = o.admin ? new Set<number>() : o.fichesMasquees;

  // Ce qu'il rapporte : les couples de ses liens, vus par leurs plantes et par leurs molécules.
  const couples = (
    await lignes(
      conn,
      `SELECT id, entite_id AS plante, entite_id2 AS molecule, statut FROM litterature_liens
        WHERE bibliography_entry_id = ? AND entite_type = 'couple' AND statut IN ('automatique', 'validé')`,
      [id]
    )
  ).filter(l => !plantesHors.has(Number(l.plante)));
  const noms = await lireNoms(conn, o.admin, new Map([["plante", new Set(couples.map(l => Number(l.plante)))], ["molécule", new Set(couples.map(l => Number(l.molecule)))]]));
  for (const [cle, type, colonne, autre] of [
    ["rapporte:sortant:plante", "plante", "plante", "molecule"],
    ["rapporte:sortant:molécule", "molécule", "molecule", "plante"],
  ] as const) {
    const marques = marquesDeLignes(
      couples.map(l => ({ type, id: Number(l[colonne]), ligne: { table: "litterature_liens", ligne: String(l.id), provenance: l.statut === "validé" ? ("V" as const) : ("L" as const), temoin: id } })),
      (t, i) => noms.get(`${t}:${i}`) ?? null
    );
    for (const m of marques) {
      const n = new Set(couples.filter(l => Number(l[colonne]) === m.id).map(l => Number(l[autre]))).size;
      m.details = [{ cle: "couples", libelle: "couples rapportés", valeur: String(n) }];
      // La vue relie la plante à la molécule, avec l'article pour preuve : pas l'article à la plante.
      m.dansLaVue = false;
    }
    vue.groupes.set(cle, marques);
  }

  const ranges = await axesDUnArticle(conn, id);
  const enLignes = (l: Array<{ table: string; ligne: string }>) => l.map(x => ({ ...x, provenance: "B" as const, temoin: null }));
  vue.groupes.set("axes_de_l_article", ranges.axes.map(a => ({ type: "axe", id: a.id, nom: a.nom, adresse: adresseDUnObjet("axe", a.code), details: [], dansLaVue: false, voie: a.voie, chemins: a.chemins, lignes: enLignes(a.lignes) })));
  vue.groupes.set(
    "themes_de_l_article",
    ranges.themes.map(x => ({ type: "thème", id: x.id, nom: x.nom, adresse: null, details: x.reference ? [{ cle: "reference", libelle: "par la référence", valeur: x.reference }] : [], dansLaVue: false, voie: x.voie, lignes: enLignes(x.lignes) }))
  );
  const autres = await autresArticlesDesCouples(conn, id, plantesHors, fichesHors, 1000);
  vue.groupes.set(
    "autres_articles",
    autres.articles.map(r => ({
      type: "article",
      id: r.id,
      nom: r.titre,
      adresse: r.adresse,
      details: [{ cle: "communs", libelle: "couples communs", valeur: String(r.communs) }],
      dansLaVue: false,
      lignes: [{ table: "litterature_liens", ligne: `articles ${id} et ${r.id}`, provenance: "D" as const, temoin: null }],
    }))
  );
  const groupes = ranger(o, vue.groupes);
  const d = groupes.find(g => g.cle === "autres_articles")!;
  d.plafonne = autres.total > autres.articles.length;
  d.mention = k => `${k} autre${k > 1 ? "s" : ""} article${k > 1 ? "s rapportent" : " rapporte"} les mêmes couples (calculé)`;
  return {
    centre: {
      type: "article",
      id,
      nom: a.titre || `article ${id}`,
      nomLatin: null,
      nature: a.annee === null ? "sans date" : String(a.annee),
      adresse: adresseDUnObjet("article", id)!,
      ...(o.admin ? { masquee: o.fichesMasquees.has(id) } : {}),
    },
    groupes,
    articles,
  };
}

// ——— Un lieu-période : sans page, son nom et les énoncés dont un pont le vise ———

async function lireLieuPeriode(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  const id = o.centre.id;
  const nom = o.admin
    ? ((await lireNoms(conn, true, new Map([["lieu-période", new Set([id])]]))).get(`lieu-période:${id}`) ?? null)
    : await ouRien(() => nomPublicDuLieuPeriode(conn, id), null);
  if (nom === null) return null;
  const { marques, articles } = await lireEnonces(conn, o, "lieu-période");
  return {
    centre: { type: "lieu-période", id, nom, nomLatin: null, nature: "sans page", adresse: adresseOuvrable("lieu-période", id)! },
    groupes: ranger(o, new Map([[GROUPE_DES_ENONCES, marques]])),
    articles,
  };
}

// ——— Un énoncé ———

async function lireEnonce(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  const id = o.centre.id;
  const carte: CarteDEnonce | null = o.admin ? await carteEnonce(conn, id) : await ouRien(() => carteDUnEnoncePublic(conn, id), null);
  if (!carte) return null;
  const lus = new Map<string, MarqueBrute[]>();
  const poser = (cle: string, m: MarqueBrute) => {
    const liste = lus.get(cle) ?? lus.set(cle, []).get(cle)!;
    const connue = liste.find(x => x.type === m.type && x.id === m.id);
    if (!connue) return void liste.push(m);
    connue.lignes.push(...m.lignes);
    if (m.voie === "direct") connue.voie = "direct";
    for (const c of m.chemins ?? []) if (!connue.chemins!.includes(c)) connue.chemins!.push(c);
    for (const d of m.details) if (!connue.details.some(x => x.cle === d.cle && x.valeur === d.valeur)) connue.details.push(d);
  };

  // Les ponts : acceptés pour un visiteur ; l'administration voit aussi les candidats.
  const ponts = carte.ponts.flatMap(p => {
    const sigle = siglePont(p.statut);
    const type = typeDeLaVuePourCible(p.cibleType);
    return sigle && type && type !== "article" ? [{ ...p, sigle, type }] : [];
  });
  const aNommer = new Map<string, Set<number>>();
  for (const p of ponts) if (p.cibleId !== null && p.type !== "lieu-période") (aNommer.get(p.type) ?? aNommer.set(p.type, new Set()).get(p.type)!).add(p.cibleId);
  const noms = await lireNoms(conn, o.admin, aNommer);
  const { axes, themes } = await axesDesThemes(conn);
  for (const p of ponts) {
    const cle = p.cibleId ?? `pont-${p.id}`;
    const axe = p.type === "axe" ? axes.find(a => a.id === p.cibleId) : undefined;
    poser(`porte_sur:sortant:${p.type}`, {
      type: p.type,
      id: cle,
      nom: (p.cibleId !== null ? noms.get(`${p.type}:${p.cibleId}`) : null) ?? p.cibleLibelle ?? `${libelleDUnObjet(p.type)} ${cle}`,
      adresse: p.type === "axe" ? (axe ? adresseDUnObjet("axe", axe.code) : null) : p.cibleId === null ? null : adresseDUnObjet(p.type, p.cibleId),
      details: [{ cle: "champ", libelle: "côté de l'énoncé", valeur: p.champ }],
      // Le nom d'un lieu-période se dit ; la vue ne l'ouvre pas à un visiteur.
      dansLaVue: p.cibleId !== null && (o.admin || p.type !== "lieu-période"),
      ...(p.type === "axe" || p.type === "thème" ? { voie: "direct" as const, chemins: [`pont vers ${p.type === "axe" ? "l'axe" : "le thème"}`] } : {}),
      lignes: [{ table: "rapprochements_proposes", ligne: String(p.id), provenance: p.sigle, temoin: null }],
    });
    // Un thème emporte son axe.
    const theme = p.type === "thème" ? themes.find(t => t.id === p.cibleId) : undefined;
    const porte = theme ? axes.find(a => a.id === theme.axeId) : undefined;
    if (theme && porte)
      poser("porte_sur:sortant:axe", {
        type: "axe",
        id: porte.id,
        nom: porte.nom,
        adresse: adresseDUnObjet("axe", porte.code),
        details: [],
        dansLaVue: false,
        voie: "thème",
        chemins: [`par le thème ${theme.code} « ${theme.nom} »`],
        lignes: [{ table: "rapprochements_proposes", ligne: String(p.id), provenance: p.sigle, temoin: null }],
      });
  }

  const articles: ArticlesConnus = await lireArticles(conn, carte.articles.map(a => a.id));
  for (const a of carte.articles)
    poser("s_appuie_sur:sortant:article", {
      type: "article",
      id: a.id,
      nom: a.titre || `article ${a.id}`,
      adresse: a.adresse,
      details: [...(a.annee !== null ? [{ cle: "annee", libelle: "année", valeur: String(a.annee) }] : []), ...(a.masquee ? [{ cle: "visibilite", libelle: "visibilité", valeur: "fiche masquée" }] : [])],
      dansLaVue: true,
      lignes: [{ table: "enonce_entree_liens", ligne: `${id}-${a.id}`, provenance: "N", temoin: a.id }],
    });
  for (const d of carte.documents ?? [])
    poser("s_appuie_sur:sortant:document", {
      type: "document",
      id: d.id,
      nom: d.titre,
      adresse: d.adresse,
      details: [],
      dansLaVue: true,
      lignes: [{ table: "enonce_document_liens", ligne: `${id}-${d.id}`, provenance: "N", temoin: null }],
    });
  for (const [cle, voisins] of [
    ["meme_sujet_ecrit", carte.voisins.memeSujet],
    ["meme_objet_relie", carte.voisins.memeObjet],
  ] as const)
    for (const v of voisins.enonces)
      poser(cle, {
        type: "énoncé",
        id: v.id,
        nom: v.cle,
        adresse: adresseDUnObjet("énoncé", v.id),
        details: [{ cle: "affirmation", libelle: "affirmation", valeur: v.affirmation }, { cle: "statut", libelle: "statut de l'énoncé", valeur: v.statut }],
        dansLaVue: false,
        echelle: lireEchelle(v.echelle),
        lignes: [{ table: "enonces", ligne: `${id} et ${v.id}`, provenance: "D", temoin: null }],
      });

  const groupes = ranger(o, lus);
  for (const [cle, total, quoi] of [
    ["meme_sujet_ecrit", carte.voisins.memeSujet.total, "le même sujet écrit"],
    ["meme_objet_relie", carte.voisins.memeObjet.total, "le même objet relié"],
  ] as const) {
    const g = groupes.find(x => x.cle === cle)!;
    g.plafonne = total > g.marques.length;
    g.mention = k => `${total} autre${total > 1 ? "s" : ""} énoncé${total > 1 ? "s ont" : " a"} ${quoi} (calculé)${total > k ? ` ; les ${k} premiers sont lus` : ""}`;
  }
  const e = carte.enonce as { cle: string; statut: string };
  return { centre: { type: "énoncé", id, nom: String(e.cle), nomLatin: null, nature: String(e.statut), adresse: adresseDUnObjet("énoncé", id)! }, groupes, articles };
}

// ——— Le second saut ———

async function lireSecondSaut(conn: PoolConnection, o: OptionsSousGraphe, dev: ASuivre, g: GroupeBrutDeRelations): Promise<SecondSaut | null> {
  const premiers = g.marques
    .filter(m => typeof m.id === "number")
    .map(m => ({ cle: m.cle ?? cleDeMarque(g.cle, m.type, m.id), type: m.type, id: Number(m.id), nom: m.nom, sigle: plusFort(m.lignes.map(l => l.provenance))!, temoins: new Set(m.lignes.map(l => l.temoin).filter(t => t !== null)).size }))
    .sort((a, b) => b.temoins - a.temoins || comparerNaturel(a.nom, b.nom) || a.id - b.id);
  const type = premiers[0]?.type ?? typeDeLaCle(g.cle);
  if (!secondSautPermis(dev, type)) return null;
  const [relation, sens] = dev.relation.split(":");
  const vers = typeDeLaCle(dev.relation);
  const chemins: CheminDuSecondSaut[] = [];
  if (premiers.length) {
    const [de, a] = sens === "sortant" ? ["a", "b"] : ["b", "a"];
    // L'appui d'un énoncé sur un article (N) suit la règle du lot S1, pas les sigles cochés.
    const parSigle = relation === "s_appuie_sur" ? "" : ` AND provenance IN (${(o.sigles.length ? o.sigles : [""]).map(s => `${conn.escape(s)} ${BIN}`).join(", ")})`;
    const visiteur = o.admin ? "" : ` AND ${LIENS_D_UN_VISITEUR}`;
    const params: unknown[] = [type, premiers.map(p => p.id), relation, vers];
    const lues = await lignes(
      conn,
      `SELECT DISTINCT ${de}_id AS premier, ${a}_id AS atteint, provenance, preuve_type, preuve_id, ${o.depuis ? "table_origine, ligne_origine" : "NULL AS table_origine, NULL AS ligne_origine"}
         FROM relations
        WHERE ${de}_type = ? ${BIN} AND ${de}_id IN (?) AND relation = ? ${BIN} AND ${a}_type = ? ${BIN}${parSigle}${visiteur}`,
      params
    );
    const publics = vers === "énoncé" && !o.admin ? await idsDesEnoncesPublics(conn, lues.map(l => Number(l.atteint))) : null;
    const recentes = o.depuis ? await lignesRecentes(conn, o, lues.map(l => ({ table: String(l.table_origine), ligne: String(l.ligne_origine) }))) : null;
    const parId = new Map(premiers.map(p => [p.id, p]));
    const forts = new Map<string, CheminDuSecondSaut>();
    for (const l of lues) {
      const id = Number(l.atteint);
      if (vers === o.centre.type && id === o.centre.id) continue;
      if (!o.admin) {
        if (vers === "plante" && o.plantesMasquees.has(id)) continue;
        if (vers === "article" && o.fichesMasquees.has(id)) continue;
        if (publics && !publics.has(id)) continue;
        if (l.preuve_type === "article" && l.preuve_id !== null && o.fichesMasquees.has(Number(l.preuve_id))) continue;
      }
      if (recentes && !recentes.garde(String(l.table_origine), String(l.ligne_origine))) continue;
      const p = parId.get(Number(l.premier))!;
      const cle = `${p.cle}>${id}`;
      const sigle = lireProvenance(l.provenance);
      const connu = forts.get(cle);
      if (connu) connu.sigle = provenancePlusForte(connu.sigle, sigle);
      else forts.set(cle, { premier: p.cle, siglePremier: p.sigle, type: vers, id, sigle });
    }
    chemins.push(...forts.values());
  }
  const noms = await lireNoms(conn, o.admin, new Map([[vers, new Set(chemins.map(c => c.id))]]));
  const developpees = premiers.slice(0, MARQUES_DEVELOPPEES_MAX);
  const { total, objets } = rangerSecondSaut(chemins, (t, id) => ({ nom: noms.get(`${t}:${id}`) || `${libelleDUnObjet(t)} ${id}`, adresse: adresseDUnObjet(t, id) }), new Set(developpees.map(p => p.cle)));
  return {
    categorie: dev.categorie,
    relation: dev.relation,
    phrase: `${total} ${libelleDUnObjet(vers, total)} atteint${feminin(vers) ? "e" : ""}${total > 1 ? "s" : ""} par ${premiers.length} ${libelleDUnObjet(type, premiers.length)}`,
    developpees: { nombre: developpees.length, total: premiers.length },
    total,
    objets,
  };
}
const feminin = (type: string) => ["plante", "molécule", "matière", "recette"].includes(type);

/** Quel axe porte quel thème, par le module qui en a la seule lecture publique permise. */
async function axesDesThemes(conn: PoolConnection) {
  const { axes, themes } = await ouRien(() => lireAxesEtThemes(conn), { axes: new Map(), themes: new Map() });
  return { axes: [...axes.values()], themes: [...themes.values()] };
}

// ——— Le filtre « depuis » ———

/** La colonne de date de chaque table, et la façon d'y retrouver une ligne ; story_elements compte en millisecondes. */
const DATES: Readonly<Record<string, { colonne: string; millisecondes?: true }>> = {
  litterature_liens: { colonne: "cree_le" },
  bibliography_entity_links: { colonne: "created_at" },
  bibliography_axis_links: { colonne: "created_at" },
  raw_materials: { colonne: "created_at" },
  plante_rattachements: { colonne: "cree_le" },
  recette_raw_materials: { colonne: "created_at" },
  molecules_recettes: { colonne: "created_at" },
  tabac_molecule_links: { colonne: "created_at" },
  molecule_synergies: { colonne: "createdAt" },
  molecular_interactions: { colonne: "created_at" },
  molecular_transformations: { colonne: "created_at" },
  pyrolysis_transformations: { colonne: "created_at" },
  gene_terpene_links: { colonne: "created_at" },
  chemotypes: { colonne: "created_at" },
  seasonal_variations: { colonne: "created_at" },
  plant_perfumes: { colonne: "created_at" },
  journey_items: { colonne: "created_at" },
  sample_images: { colonne: "created_at" },
  olfactive_experiences: { colonne: "created_at" },
  descriptor_plant_links: { colonne: "created_at" },
  plant_terroirs: { colonne: "created_at" },
  civilizational_markers: { colonne: "created_at" },
  story_elements: { colonne: "created_at", millisecondes: true },
};
const TABLES_DES_NOTES = new Set(["rapprochements_proposes", "enonce_entree_liens", "enonce_document_liens", "document_entree_liens", "rarete_molecules"]);
const PAR_LOT = 5000;

/** Parmi ces lignes, celles d'après la date ; une table sans date est gardée entière, et nommée. */
async function lignesRecentes(conn: PoolConnection, o: OptionsSousGraphe, lues: Array<{ table: string; ligne: string }>) {
  const depuis = `${o.depuis} 00:00:00`;
  const parTable = new Map<string, Set<string>>();
  for (const l of lues) (parTable.get(l.table) ?? parTable.set(l.table, new Set()).get(l.table)!).add(l.ligne);
  const gardees = new Map<string, Set<string>>();
  const sansDate: string[] = [];
  for (const [table, ensemble] of parTable) {
    const cles = [...ensemble];
    if (table === "plant_molecules") {
      const couples = cles.map(c => c.split("-").map(Number));
      const garde = new Set<string>();
      for (let i = 0; i < couples.length; i += PAR_LOT)
        for (const r of await lignes(conn, "SELECT plant_id, molecule_id FROM plant_molecules WHERE (plant_id, molecule_id) IN (?) AND created_at >= ?", [couples.slice(i, i + PAR_LOT), depuis])) garde.add(`${r.plant_id}-${r.molecule_id}`);
      gardees.set(table, garde);
    } else if (TABLES_DES_NOTES.has(table)) {
      gardees.set(table, await (o.admin ? datesDesLiensDesNotes(conn, table, cles, depuis) : datesDesLiensPublics(conn, table, cles, depuis)));
    } else if (DATES[table]) {
      const { colonne, millisecondes } = DATES[table];
      const garde = new Set<string>();
      for (let i = 0; i < cles.length; i += PAR_LOT)
        for (const r of await lignes(conn, `SELECT id FROM \`${table}\` WHERE id IN (?) AND \`${colonne}\` >= ?`, [cles.slice(i, i + PAR_LOT).map(Number), millisecondes ? Date.parse(`${o.depuis}T00:00:00Z`) : depuis])) garde.add(String(r.id));
      gardees.set(table, garde);
    } else sansDate.push(table);
  }
  return { garde: (table: string, ligne: string) => gardees.get(table)?.has(ligne) ?? true, sansDate: sansDate.sort() };
}

// ——— Ce qui n'est pas public, dit à l'administration ———

/** Marque le centre et les objets qu'un visiteur ne verrait pas : un export public du fil les laisse de côté. */
async function direCeQuiEstPrive(conn: PoolConnection, o: OptionsSousGraphe, spec: SpecRelations): Promise<void> {
  const marques = spec.groupes.flatMap(g => g.marques);
  const enonces = [...marques, spec.centre].filter(x => x.type === "énoncé").map(x => Number(x.id));
  const publics = await idsDesEnoncesPublics(conn, enonces);
  const lieux = new Set<number>();
  for (const x of [...marques, spec.centre])
    if (x.type === "lieu-période" && typeof x.id === "number" && !lieux.has(x.id) && (await ouRien(() => nomPublicDuLieuPeriode(conn, Number(x.id)), null)) !== null) lieux.add(x.id);
  const prive = (x: { type: string; id: number | string }) => {
    const id = Number(x.id);
    if (x.type === "plante") return o.plantesMasquees.has(id);
    if (x.type === "article") return o.fichesMasquees.has(id);
    if (x.type === "énoncé") return !publics.has(id);
    if (x.type === "lieu-période") return !lieux.has(id);
    return OBJETS[x.type]?.nature === "réservée";
  };
  if (prive(spec.centre)) spec.centre.prive = true;
  for (const m of marques) if (prive(m)) m.prive = true;
}

// ——— La procédure ———

export async function lireSousGraphe(o: OptionsSousGraphe): Promise<SpecRelations | null> {
  return withMysqlConnection(conn => lireSousGrapheAvec(conn, o));
}

/** Lit un centre, toutes catégories, sans plafond : ce que l'explorateur montre et ce que la comparaison compte. */
export function lireLeCentre(conn: PoolConnection, o: OptionsSousGraphe): Promise<Lu | null> {
  return { plante: lirePlante, "molécule": lireMolecule, article: lireArticle, "énoncé": lireEnonce, "lieu-période": lireLieuPeriode }[o.centre.type](conn, o);
}

export async function lireSousGrapheAvec(conn: PoolConnection, o: OptionsSousGraphe): Promise<SpecRelations | null> {
  const lu = await lireLeCentre(conn, o);
  if (!lu) return null;
  const noms = lu.groupes.find(g => g.cle === GROUPE_DES_NOMS);
  if (noms) {
    const formes = await formesDUnObjet(conn, lu.centre);
    noms.liste = phraseDesFormes(formes);
    const choisi = !o.categories.length || o.categories.includes(GROUPE_DES_NOMS);
    noms.formes = choisi ? formes.slice(0, FORMES_MAX) : [];
    if (choisi && lu.centre.type === "plante") noms.mots = await motsDUnePlante(conn, lu.centre);
  }
  const calculees = new Set(lu.groupes.filter(g => g.calculee).map(g => g.cle));
  const recentes = o.depuis
    ? await lignesRecentes(conn, o, lu.groupes.filter(g => !g.calculee).flatMap(g => g.marques.flatMap(m => m.lignes)))
    : null;
  const sigles = new Set(o.sigles);
  const garder = (l: LigneBrute, cle: string) =>
    calculees.has(cle) || ((sigles.has(l.provenance) || cle.startsWith("s_appuie_sur:")) && (!recentes || recentes.garde(l.table, l.ligne)));

  const plafonds = [`Au plus ${o.limite} marques par catégorie, les plus attestées.`];
  if (o.profondeur === 2) plafonds.push(`Second saut : ${MARQUES_DEVELOPPEES_MAX} marques développées au plus, ${OBJETS_DU_SECOND_SAUT_MAX} objets rendus au plus ; les comptes portent sur toutes les marques.`);
  const spec = assemblerRelations({
    instantane: new Date().toISOString(),
    centre: lu.centre,
    groupes: lu.groupes,
    articles: lu.articles,
    regles: { convention: VERSION_DE_LA_CONVENTION, disposition: regleDeDisposition(o.centre.type, false), couchesCalculees: [...calculees].sort(), plafonds, sansDate: recentes?.sansDate ?? [] },
    categories: o.categories,
    limite: o.limite,
    offset: o.offset,
    garder,
  });
  const objets = new Map(lu.groupes.flatMap(g => g.marques.flatMap(m => (m.objetDeLaPhrase ? [[`${g.cle}\n${m.type}:${m.id}`, m.objetDeLaPhrase] as const] : []))));
  await phraser(conn, spec, lu.articles, objets);
  spec.empreinte = createHash("sha256")
    .update(JSON.stringify([spec.centre, spec.groupes.map(g => [g.cle, g.total, g.liste?.total ?? 0, ...(g.formes ?? []).map(f => f.graphie), ...(g.mots ?? []).flatMap(v => v.parts.flatMap(p => p.mots.map(m => `${v.voie}:${p.par.id}:${m.cle}`)))]), spec.lignes.map(l => [l.table, l.ligne, l.provenance, l.marque, l.temoin]).sort((a, b) => (a.join() < b.join() ? -1 : 1))]))
    .digest("hex")
    .slice(0, 12);
  // Après l'empreinte : le jeu local n'est pas une donnée du site.
  const prives = spec.groupes.find(g => g.cle === GROUPE_DES_NOMS)?.choisi ? formesPriveesDe(o.centre.type, o.centre.id) : undefined;
  if (prives?.length) spec.jeuLocal = prives;
  if (o.admin) await direCeQuiEstPrive(conn, o, spec);
  if (o.profondeur === 2 && o.developper && o.centre.type !== "lieu-période") {
    const g = filtrerLesGroupes(lu.groupes, garder).find(x => x.cle === o.developper!.categorie && x.genre === "marques");
    const second = g ? await lireSecondSaut(conn, o, o.developper, g) : null;
    if (second) spec.second = second;
    // Lot X2 : un second saut dessiné garde les anneaux, et la règle le dit.
    if (second?.objets.length) spec.regles.disposition = regleDeDisposition(o.centre.type, true);
  }
  return spec;
}
