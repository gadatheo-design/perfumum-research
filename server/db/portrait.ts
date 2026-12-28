/**
 * Lot R4 : la lecture du portrait aux cinq échelles d'une fiche plante (`figures.portrait`).
 * Lecture seule. Elle suit la convention « relation → échelle » (shared/echelles.ts), groupe par
 * groupe, et rend la spécification de figure (shared/dessin/spec.ts) que les rendus lisent.
 *
 * Visibilité, comme relations.voisins : pour un visiteur, ni ligne P ni ligne N, ni fiche de
 * bibliographie masquée parmi les témoins, ni plante masquée dans une marque (rattachement, variété),
 * qui n'est alors ni montrée ni comptée. La fiche ouverte elle-même, masquée, répond NOT_FOUND à un
 * visiteur (server/routers/figures.ts). Aucune table réservée n'est lue ici : la page ajoute les
 * énoncés (avecEnonces), lus par enonces.parObjet (publics) ou, pour l'administration seule, par
 * sourcesTed.enonces.parFiche.
 *
 * Les détails d'une marque sont lus par liste blanche : chaque requête nomme ses colonnes.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { assemblerPortrait, type CouronneBrute, type GroupeBrut, type LigneBrute, type MarqueBrute } from "../../shared/dessin/assembler";
import type { DetailDeMarque, SpecPortrait } from "../../shared/dessin/spec";
import { REGLE_DE_DISPOSITION } from "../../shared/dessin/portrait";
import { CONVENTION, VERSION_DE_LA_CONVENTION, nommeDansLeTexte, type LigneDeConvention } from "../../shared/echelles";
import { ECHELLES, nomDEchelle, type Echelle } from "../../shared/dessin/teintes";
import { lireProvenance, provenancePlusForte, RANG_DE_PROVENANCE, type Provenance } from "../../shared/provenance";
import { nomDeCategorie } from "../../shared/preparations";
import { adresseDe } from "../../shared/relations";

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  try {
    const [rows] = await conn.query(sql, params);
    return Array.isArray(rows) ? (rows as Ligne[]) : [];
  } catch (erreur) {
    // Une table d'un lot plus récent absente de cette base : rien à lire.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return [];
    throw erreur;
  }
}

export interface OptionsPortrait {
  id: number;
  admin: boolean;
  plantesMasquees: Set<number>;
  fichesMasquees: Set<number>;
  /** Une page d'un groupe (offset) ; les autres groupes commencent à 0. */
  page?: { groupe: string; offset: number };
  /** Marques par groupe ; MARQUES_PAR_PAGE sans autre demande (l'explorateur les lit toutes, puis coupe). */
  parPage?: number;
}

const TEXTE_MAX = 300;
const texte = (v: unknown): string => {
  const t = String(v ?? "").trim();
  return [...t].length > TEXTE_MAX ? `${[...t].slice(0, TEXTE_MAX - 1).join("").trimEnd()}…` : t;
};
const rempli = (v: unknown) => v !== null && v !== undefined && String(v).trim() !== "";
const nombre = (v: unknown): string => {
  const x = Number(v);
  return Number.isFinite(x) ? String(Math.round(x * 100) / 100).replace(".", ",") : texte(v);
};

/** Un détail, s'il a une valeur. */
function detail(cle: string, libelle: string, valeur: unknown): DetailDeMarque[] {
  return rempli(valeur) ? [{ cle, libelle, valeur: texte(valeur) }] : [];
}

/** Le plus faible de deux sigles (une relation en deux sauts). */
const plusFaible = (a: Provenance, b: Provenance): Provenance => (RANG_DE_PROVENANCE.indexOf(a) >= RANG_DE_PROVENANCE.indexOf(b) ? a : b);

const PUBLICS_LITTERATURE = "('automatique', 'validé')";

function groupeVide(l: LigneDeConvention): GroupeBrut {
  return { cle: l.cle, libelle: l.libelle, regle: l.regle, absence: l.absence, genre: l.genre === "liste" ? "liste" : "marques", marques: [], calculee: l.calculee };
}

/** Ajoute une ligne à la marque d'un objet, créée au besoin. */
function ajouter(marques: Map<string, MarqueBrute>, cle: string, base: Omit<MarqueBrute, "lignes" | "details">, ligne: LigneBrute, details: DetailDeMarque[] = []): void {
  let m = marques.get(cle);
  if (!m) {
    m = { ...base, details: [], lignes: [] };
    marques.set(cle, m);
  }
  m.lignes.push(ligne);
  for (const d of details) if (!m.details.some(x => x.cle === d.cle && x.valeur === d.valeur)) m.details.push(d);
}

export async function lirePortrait(o: OptionsPortrait): Promise<SpecPortrait | null> {
  return withMysqlConnection(conn => lirePortraitAvec(conn, o));
}

export async function lirePortraitAvec(conn: PoolConnection, o: OptionsPortrait): Promise<SpecPortrait | null> {
  const [p] = await lignes(conn, "SELECT id, name, latin_name, nature, olfactive_signature, gbif_countries FROM plants WHERE id = ?", [o.id]);
  if (!p) return null;
  const instantane = new Date().toISOString();
  const id = o.id;
  const plantes = o.admin ? new Set<number>() : o.plantesMasquees;
  const fiches = o.admin ? new Set<number>() : o.fichesMasquees;
  const visible = (sigle: Provenance) => o.admin || (sigle !== "P" && sigle !== "N");
  const groupes = new Map<string, GroupeBrut>(CONVENTION.filter(l => (ECHELLES as readonly string[]).includes(l.echelle) && l.genre !== "voile").map(l => [l.cle, groupeVide(l)]));
  const remplir = (cle: string, marques: Map<string, MarqueBrute>) => (groupes.get(cle)!.marques = [...marques.values()]);

  // ——— Moléculaire ———
  const molecules = new Map<string, MarqueBrute>();
  const nomsDeMolecules = new Map<number, string>();
  const pm = await lignes(
    conn,
    `SELECT pm.molecule_id, pm.provenance, pm.percentage_typical, pm.percentage, pm.role, pm.source, m.name
       FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id
      WHERE pm.plant_id = ?`,
    [id]
  );
  const moleculesDeLaBase = new Set<number>();
  for (const r of pm) {
    const sigle = lireProvenance(r.provenance);
    if (!visible(sigle)) continue;
    const mol = Number(r.molecule_id);
    moleculesDeLaBase.add(mol);
    nomsDeMolecules.set(mol, String(r.name ?? ""));
    const part = rempli(r.percentage_typical) ? r.percentage_typical : r.percentage;
    ajouter(
      molecules,
      `m${mol}`,
      { type: "molécule", id: mol, nom: String(r.name ?? `molécule ${mol}`), adresse: adresseDe("molécule", mol), dansLaVue: true },
      { table: "plant_molecules", ligne: `${id}-${mol}`, provenance: sigle, temoin: null },
      [...(rempli(part) ? [{ cle: "part", libelle: "part", valeur: `${nombre(part)} %` }] : []), ...detail("role", "rôle", r.role), ...detail("source", "source", r.source)]
    );
  }
  const ll = await lignes(
    conn,
    `SELECT id, entite_id2 AS molecule_id, statut, bibliography_entry_id FROM litterature_liens
      WHERE entite_type = 'couple' AND entite_id = ? AND statut IN ${PUBLICS_LITTERATURE}`,
    [id]
  );
  const sansNom = [...new Set(ll.map(r => Number(r.molecule_id)).filter(m => !nomsDeMolecules.has(m)))];
  if (sansNom.length) for (const r of await lignes(conn, "SELECT id, name FROM molecules WHERE id IN (?)", [sansNom])) nomsDeMolecules.set(Number(r.id), String(r.name ?? ""));
  for (const r of ll) {
    const fiche = Number(r.bibliography_entry_id);
    if (fiches.has(fiche)) continue;
    const mol = Number(r.molecule_id);
    if (!nomsDeMolecules.has(mol)) continue;
    ajouter(
      molecules,
      `m${mol}`,
      { type: "molécule", id: mol, nom: nomsDeMolecules.get(mol) || `molécule ${mol}`, adresse: adresseDe("molécule", mol), dansLaVue: true },
      { table: "litterature_liens", ligne: String(r.id), provenance: r.statut === "validé" ? "V" : "L", temoin: fiche }
    );
  }
  remplir("contient:sortant:molécule", molecules);

  const genes = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, gene_name, terpene_product, terpene_class, molecule_id FROM gene_terpene_links WHERE plant_id = ? ORDER BY id", [id]))
    ajouter(
      genes,
      `g${r.id}`,
      { type: "gène", id: Number(r.id), nom: `${texte(r.gene_name)} → ${texte(r.terpene_product)}`, adresse: r.molecule_id ? adresseDe("molécule", Number(r.molecule_id)) : null, dansLaVue: false },
      { table: "gene_terpene_links", ligne: String(r.id), provenance: "B", temoin: null },
      detail("classe", "classe de terpène", r.terpene_class)
    );
  remplir("genes_terpenes", genes);

  // ——— Matière ———
  const matieres = new Map<string, MarqueBrute>();
  const matieresDeLaPlante = await lignes(conn, `SELECT rm.id, rm.name, rm.latin_name, rm.category, rm.plant_part, rm.origin_country, x.name AS methode
       FROM raw_materials rm LEFT JOIN extraction_methods x ON x.id = rm.extraction_method_id WHERE rm.plant_id = ?`, [id]);
  const recettesParMatiere = (
    await lignes(
      conn,
      `SELECT rrm.id, rrm.recette_id, rrm.provenance, rm.id AS matiere_id, rm.name AS matiere, r.name
       FROM raw_materials rm
       JOIN recette_raw_materials rrm ON rrm.raw_material_id = rm.id
       JOIN recettes r ON r.id = rrm.recette_id
      WHERE rm.plant_id = ?`,
      [id]
    )
  ).filter(r => visible(lireProvenance(r.provenance)));
  /** Les recettes qui emploient une préparation : trois noms, puis un compte. */
  const emplois = (matiere: number) => {
    const n = [...new Map(recettesParMatiere.filter(r => Number(r.matiere_id) === matiere).map(r => [Number(r.recette_id), texte(r.name)])).values()];
    return n.length ? `${n.slice(0, 3).join(" ; ")}${n.length > 3 ? ` ; et ${n.length - 3} autre${n.length > 4 ? "s" : ""}` : ""}` : null;
  };
  for (const r of matieresDeLaPlante)
    ajouter(
      matieres,
      `rm${r.id}`,
      { type: "matière", id: Number(r.id), nom: texte(r.name), adresse: adresseDe("matière", Number(r.id)), dansLaVue: true },
      { table: "raw_materials", ligne: String(r.id), provenance: "B", temoin: null },
      [
        ...detail("categorie", "catégorie", rempli(r.category) ? nomDeCategorie(String(r.category)) : null),
        ...detail("partie", "partie de la plante", r.plant_part),
        ...detail("latin", "nom latin écrit sur la préparation", r.latin_name),
        ...detail("pays", "pays d'origine", r.origin_country),
        ...detail("methode", "méthode d'extraction", r.methode),
        ...detail("emplois", "recettes qui l'emploient", emplois(Number(r.id))),
      ]
    );
  remplir("issue_de:entrant:matière", matieres);

  const rattachements = await lignes(
    conn,
    `SELECT r.id, r.plant_id, r.espece_id, r.type, r.raison, r.origine, a.name AS nom_plante, e.name AS nom_espece
       FROM plante_rattachements r
       JOIN plants a ON a.id = r.plant_id
       JOIN plants e ON e.id = r.espece_id
      WHERE r.plant_id = ? OR r.espece_id = ?`,
    [id, id]
  );
  const parGroupe = new Map<string, Map<string, MarqueBrute>>();
  for (const r of rattachements) {
    const sortant = Number(r.plant_id) === id;
    const autre = sortant ? Number(r.espece_id) : Number(r.plant_id);
    if (autre === id || plantes.has(autre)) continue;
    const type = String(r.type) === "variete_de" ? "variete_de" : "matiere_de";
    const cle = `${type}:${sortant ? "sortant" : "entrant"}:plante`;
    if (!groupes.has(cle)) continue;
    const m = parGroupe.get(cle) ?? new Map();
    ajouter(
      m,
      `p${autre}`,
      { type: "plante", id: autre, nom: texte(sortant ? r.nom_espece : r.nom_plante), adresse: adresseDe("plante", autre), dansLaVue: true },
      { table: "plante_rattachements", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("type", "rattachement", type === "variete_de" ? "variété de" : "matière tirée de"), ...detail("raison", "raison du rattachement", r.raison), ...detail("origine", "origine du rattachement", r.origine)]
    );
    parGroupe.set(cle, m);
  }
  for (const [cle, m] of parGroupe) remplir(cle, m);

  const chimiotypes = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, name, dominant_molecule_name FROM chemotypes WHERE plant_id = ? ORDER BY id", [id]))
    ajouter(
      chimiotypes,
      `c${r.id}`,
      { type: "chimiotype", id: Number(r.id), nom: texte(r.name), adresse: null, dansLaVue: false },
      { table: "chemotypes", ligne: String(r.id), provenance: "B", temoin: null },
      detail("dominante", "molécule dominante", r.dominant_molecule_name)
    );
  remplir("chimiotypes", chimiotypes);

  const SAISONS: Record<string, string> = { printemps: "printemps", ete: "été", automne: "automne", hiver: "hiver" };
  const saisons = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, season, harvest_period FROM seasonal_variations WHERE plant_id = ? ORDER BY id", [id]))
    ajouter(
      saisons,
      `s${r.id}`,
      { type: "saison", id: Number(r.id), nom: SAISONS[String(r.season)] ?? texte(r.season), adresse: null, dansLaVue: false },
      { table: "seasonal_variations", ligne: String(r.id), provenance: "B", temoin: null },
      detail("recolte", "période de récolte", r.harvest_period)
    );
  remplir("variations_saisonnieres", saisons);

  // ——— Objet ———
  const recettes = new Map<string, MarqueBrute>();
  for (const r of recettesParMatiere) {
    const sigle = plusFaible(lireProvenance(r.provenance), "B");
    ajouter(
      recettes,
      `r${r.recette_id}`,
      { type: "recette", id: Number(r.recette_id), nom: texte(r.name), adresse: adresseDe("recette", Number(r.recette_id)), dansLaVue: false },
      { table: "recette_raw_materials", ligne: String(r.id), provenance: sigle, temoin: null },
      detail("par", "par la matière", r.matiere)
    );
  }
  remplir("recettes_par_matiere", recettes);

  const parfums = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, perfume_name, perfume_house, year FROM plant_perfumes WHERE plant_id = ? ORDER BY id", [id]))
    ajouter(
      parfums,
      `pf${r.id}`,
      { type: "parfum", id: Number(r.id), nom: texte(r.perfume_name), adresse: "/parfums", dansLaVue: false },
      { table: "plant_perfumes", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("maison", "maison", r.perfume_house), ...detail("annee", "année", r.year)]
    );
  remplir("parfums", parfums);

  const cigarillos = new Map<string, MarqueBrute>();
  for (const r of await lignes(
    conn,
    `SELECT i.id, c.id AS recette_id, c.name, c.slug FROM cigarillo_recipe_ingredients i JOIN cigarillo_recipes c ON c.id = i.recipe_id WHERE i.plant_id = ? ORDER BY i.id`,
    [id]
  ))
    ajouter(
      cigarillos,
      `cg${r.recette_id}`,
      { type: "recette de cigarillo", id: Number(r.recette_id), nom: texte(r.name), adresse: adresseDe("recette de cigarillo", String(r.slug)), dansLaVue: false },
      { table: "cigarillo_recipe_ingredients", ligne: String(r.id), provenance: "B", temoin: null }
    );
  remplir("recettes_cigarillos", cigarillos);

  const parcours = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, `SELECT j.id, c.id AS parcours_id, c.name, c.code FROM journey_items j JOIN curated_journeys c ON c.id = j.journey_id WHERE j.plant_id = ? ORDER BY j.id`, [id]))
    ajouter(
      parcours,
      `pc${r.parcours_id}`,
      { type: "parcours", id: Number(r.parcours_id), nom: texte(r.name), adresse: adresseDe("parcours", String(r.code)), dansLaVue: false },
      { table: "journey_items", ligne: String(r.id), provenance: "B", temoin: null }
    );
  remplir("parcours", parcours);

  const echantillons = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, title, file_name, category FROM sample_images WHERE plant_id = ? ORDER BY sort_order, id", [id]))
    ajouter(
      echantillons,
      `e${r.id}`,
      { type: "échantillon", id: Number(r.id), nom: texte(r.title) || texte(r.file_name) || `échantillon ${r.id}`, adresse: null, dansLaVue: false },
      { table: "sample_images", ligne: String(r.id), provenance: "B", temoin: null },
      detail("categorie", "catégorie", r.category)
    );
  remplir("echantillons", echantillons);

  // La couche calculée : les recettes qui nomment la plante dans leur texte (D, jamais enregistré).
  const noms = [String(p.name ?? ""), String(p.latin_name ?? "")];
  const nommant = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, name, description, formula FROM recettes ORDER BY id")) {
    if (recettes.has(`r${r.id}`)) continue;
    const champ = ([["name", "le nom"], ["description", "la description"], ["formula", "la formule"]] as const).find(([c]) => nommeDansLeTexte(r[c], noms));
    if (!champ) continue;
    ajouter(
      nommant,
      `rn${r.id}`,
      { type: "recette", id: Number(r.id), nom: texte(r.name), adresse: adresseDe("recette", Number(r.id)), dansLaVue: false },
      { table: "recettes", ligne: String(r.id), provenance: "D", temoin: null },
      [{ cle: "trouve", libelle: "nommée dans", valeur: champ[1] }]
    );
  }
  remplir("recettes_nommant", nommant);
  groupes.get("recettes_nommant")!.mention = k => `${k} recette${k > 1 ? "s" : ""} ${k > 1 ? "nomment" : "nomme"} cette plante dans leur texte (calculé)`;

  // ——— Corps ———
  const experiences = new Map<string, MarqueBrute>();
  for (const r of await lignes(
    conn,
    "SELECT id, perception_label, experiencer_name, period_label, year_approx, place_name, source_reference FROM olfactive_experiences WHERE plant_id = ? ORDER BY id",
    [id]
  ))
    ajouter(
      experiences,
      `x${r.id}`,
      { type: "expérience", id: Number(r.id), nom: texte(r.perception_label) || texte(r.experiencer_name) || `expérience ${r.id}`, adresse: null, dansLaVue: false },
      { table: "olfactive_experiences", ligne: String(r.id), provenance: "B", temoin: null },
      [
        ...detail("temoin", "témoin ou source", r.experiencer_name),
        ...detail("periode", "période", r.period_label),
        ...detail("annee", "année", r.year_approx),
        ...detail("lieu", "lieu", r.place_name),
        ...(rempli(r.source_reference) ? [{ cle: "reference", libelle: "référence non vérifiée", valeur: texte(r.source_reference) }] : []),
      ]
    );
  remplir("experiences", experiences);

  const descripteurs = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, descriptor_name, force_level, source FROM descriptor_plant_links WHERE plant_id = ? ORDER BY id", [id]))
    ajouter(
      descripteurs,
      `d${r.id}`,
      { type: "descripteur", id: Number(r.id), nom: texte(r.descriptor_name), adresse: null, dansLaVue: false },
      { table: "descriptor_plant_links", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("source", "source", r.source), ...detail("force", "force", r.force_level)]
    );
  remplir("descripteurs", descripteurs);

  // L'odeur décrite pour ses molécules : un compte et une liste, pas une marque.
  const decrites = moleculesDeLaBase.size
    ? await lignes(conn, "SELECT DISTINCT molecule_id FROM pyrfume_olfactory_descriptors WHERE molecule_id IN (?) ORDER BY molecule_id", [[...moleculesDeLaBase]])
    : [];
  const listeDecrites = decrites
    .map(r => Number(r.molecule_id))
    .map(m => ({ id: m, nom: nomsDeMolecules.get(m) || `molécule ${m}`, adresse: adresseDe("molécule", m) }))
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true }) || Number(a.id) - Number(b.id));
  groupes.get("odeur_decrite")!.liste = {
    total: listeDecrites.length,
    phrase: `${listeDecrites.length} de ses ${moleculesDeLaBase.size} molécules ont une odeur décrite dans un catalogue importé ; ce n'est pas une mesure sur la plante.`,
    elements: listeDecrites.slice(0, 1000),
  };

  // ——— Espace ———
  const terroirs = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT pt.id, t.id AS terroir_id, t.name, t.country, t.latitude, t.longitude FROM plant_terroirs pt JOIN terroirs t ON t.id = pt.terroir_id WHERE pt.plant_id = ? ORDER BY pt.id", [id]))
    ajouter(
      terroirs,
      `t${r.terroir_id}`,
      { type: "terroir", id: Number(r.terroir_id), nom: texte(r.name), adresse: adresseDe("terroir", Number(r.terroir_id)), dansLaVue: false },
      { table: "plant_terroirs", ligne: String(r.id), provenance: "B", temoin: null },
      [
        ...detail("pays", "pays", r.country),
        {
          cle: "coordonnees",
          libelle: "coordonnées",
          valeur: rempli(r.latitude) && rempli(r.longitude) ? `${nombre(r.latitude)}, ${nombre(r.longitude)}` : "sans coordonnées",
        },
      ]
    );
  remplir("terroirs", terroirs);

  const zones = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT pz.id, z.id AS zone_id, z.name, z.region, pz.is_primary_zone FROM plant_geographic_zones pz JOIN geographic_zones z ON z.id = pz.zone_id WHERE pz.plant_id = ? ORDER BY pz.id", [id]))
    ajouter(
      zones,
      `z${r.zone_id}`,
      { type: "zone", id: Number(r.zone_id), nom: texte(r.name), adresse: null, dansLaVue: false },
      { table: "plant_geographic_zones", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("region", "région", r.region), ...(Number(r.is_primary_zone) ? [{ cle: "principale", libelle: "zone", valeur: "principale" }] : [])]
    );
  remplir("zones", zones);

  const marqueurs = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, civilization, period, start_year, end_year, usage_type FROM civilizational_markers WHERE plant_id = ? ORDER BY id", [id])) {
    const annees = rempli(r.start_year) || rempli(r.end_year) ? `${rempli(r.start_year) ? r.start_year : "?"} – ${rempli(r.end_year) ? r.end_year : "?"}` : null;
    ajouter(
      marqueurs,
      `k${r.id}`,
      { type: "marqueur", id: Number(r.id), nom: texte(r.civilization), adresse: null, dansLaVue: false },
      { table: "civilizational_markers", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("civilisation", "civilisation", r.civilization), ...detail("periode", "période", r.period), ...detail("annees", "années", annees), ...detail("usage", "usage", r.usage_type)]
    );
  }
  remplir("marqueurs", marqueurs);

  const fils = new Map<string, MarqueBrute>();
  for (const r of await lignes(
    conn,
    "SELECT se.id, s.id AS fil_id, s.title, s.slug, s.status, se.role_in_story FROM story_elements se JOIN storylines s ON s.id = se.storyline_id WHERE se.entity_type = 'plant' AND se.entity_id = ? ORDER BY se.id",
    [id]
  ))
    ajouter(
      fils,
      `f${r.fil_id}`,
      { type: "fil narratif", id: Number(r.fil_id), nom: texte(r.title), adresse: adresseDe("fil narratif", String(r.slug)), dansLaVue: false },
      { table: "story_elements", ligne: String(r.id), provenance: "B", temoin: null },
      [...detail("role", "rôle dans le récit", r.role_in_story), ...(String(r.status) !== "active" && rempli(r.status) ? [{ cle: "statut", libelle: "statut du récit", valeur: String(r.status) }] : [])]
    );
  remplir("fils_narratifs", fils);

  // Les pays d'occurrence (GBIF) : un groupe, une liste ; importé, pas une relation posée.
  const pays = lirePays(p.gbif_countries);
  groupes.get("pays_gbif")!.liste = {
    total: pays.length,
    phrase: `${pays.length} pays d'occurrence importés de GBIF (liste) : importé, pas une relation posée.`,
    elements: pays,
  };

  const traditions = new Map<string, MarqueBrute>();
  for (const r of await lignes(conn, "SELECT id, name, symbolicMaterials, longDescription FROM traditions_olfactives ORDER BY id")) {
    const champ = ([["symbolicMaterials", "les matériaux symboliques"], ["longDescription", "la description"]] as const).find(([c]) => nommeDansLeTexte(r[c], noms));
    if (!champ) continue;
    ajouter(
      traditions,
      `tr${r.id}`,
      { type: "tradition", id: Number(r.id), nom: texte(r.name), adresse: adresseDe("tradition", Number(r.id)), dansLaVue: false },
      { table: "traditions_olfactives", ligne: String(r.id), provenance: "D", temoin: null },
      [{ cle: "trouve", libelle: "nommée dans", valeur: champ[1] }]
    );
  }
  remplir("traditions_nommant", traditions);
  groupes.get("traditions_nommant")!.mention = k => `${k} tradition${k > 1 ? "s" : ""} ${k > 1 ? "nomment" : "nomme"} cette plante dans leur texte (calculé)`;

  // ——— Témoins ———
  const traites: Array<LigneBrute & { temoin: number }> = [];
  for (const r of await lignes(conn, "SELECT id, bibliography_id, provenance FROM bibliography_entity_links WHERE entity_type = 'plant' AND entity_id = ? ORDER BY id", [id])) {
    const sigle = lireProvenance(r.provenance);
    const fiche = Number(r.bibliography_id);
    if (!visible(sigle) || fiches.has(fiche)) continue;
    traites.push({ table: "bibliography_entity_links", ligne: String(r.id), provenance: sigle, temoin: fiche });
  }
  const idsArticles = new Set<number>(traites.map(t => t.temoin));
  for (const m of molecules.values()) for (const l of m.lignes) if (l.temoin !== null) idsArticles.add(l.temoin);
  const articles = new Map<number, { annee: number | null; titre: string; revue: string | null }>();
  if (idsArticles.size)
    for (const r of await lignes(conn, "SELECT id, title, year, journal FROM bibliography_entries WHERE id IN (?)", [[...idsArticles]]))
      articles.set(Number(r.id), { annee: r.year === null || r.year === undefined || !Number.isFinite(Number(r.year)) ? null : Number(r.year), titre: String(r.title ?? ""), revue: rempli(r.journal) ? texte(r.journal) : null });

  // ——— Les couronnes ———
  const voileDuCorps = rempli(p.olfactive_signature) ? ["profil olfactif en prose, sans auteur ni source"] : [];
  const couronnes: CouronneBrute[] = ECHELLES.map((echelle: Echelle) => ({
    echelle,
    libelle: nomDEchelle(echelle),
    voile: echelle === "corps" ? voileDuCorps : [],
    groupes: CONVENTION.filter(l => l.echelle === echelle && groupes.has(l.cle)).map(l => groupes.get(l.cle)!),
  }));

  return assemblerPortrait({
    instantane,
    centre: {
      type: "plante",
      id,
      nom: String(p.name ?? `plante ${id}`),
      nomLatin: rempli(p.latin_name) ? String(p.latin_name) : null,
      nature: rempli(p.nature) ? String(p.nature) : "nature non précisée",
      adresse: adresseDe("plante", id)!,
      ...(o.admin ? { masquee: o.plantesMasquees.has(id) } : {}),
    },
    couronnes,
    articles,
    traites,
    regles: {
      convention: VERSION_DE_LA_CONVENTION,
      disposition: REGLE_DE_DISPOSITION,
      couchesCalculees: CONVENTION.filter(l => l.calculee).map(l => l.cle),
    },
    page: o.page,
    parPage: o.parPage,
  });
}

/** plants.gbif_countries : des textes ou des objets { country, count }. */
function lirePays(v: unknown): Array<{ id: string; nom: string; adresse: null }> {
  let brut: unknown = v;
  if (typeof v === "string") {
    try {
      brut = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(brut)) return [];
  const vus = new Set<string>();
  const r: Array<{ id: string; nom: string; adresse: null }> = [];
  for (const e of brut) {
    const nom = typeof e === "string" ? e : e && typeof e === "object" ? String((e as { country?: unknown }).country ?? "") : "";
    if (!nom.trim() || vus.has(nom)) continue;
    vus.add(nom);
    const k = e && typeof e === "object" ? Number((e as { count?: unknown }).count) : NaN;
    r.push({ id: nom, nom: Number.isFinite(k) ? `${texte(nom)} (${k} occurrences)` : texte(nom), adresse: null });
  }
  return r.slice(0, 300);
}

export { provenancePlusForte };
