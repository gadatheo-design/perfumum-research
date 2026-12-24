/**
 * Lot S1 : ce qui se vérifie sans base — la règle de publication, les champs publics d'un énoncé,
 * la clé courte, l'adresse, les identifiants lus dans le texte des sources (textes synthétiques),
 * la correspondance étiquette → axe, et la règle de lecture des tables des notes de Ted.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  CHAMPS_JAMAIS_PUBLICS,
  adresseDeLAxe,
  cleCourte,
  estMasqueALaMain,
  estPublieParLaRegle,
  sansLienDesNotes,
} from "../shared/enonces";
import { TYPES_RESERVES, TYPE_RESERVE_SAUF_PUBLIC, adresseDe, libelleDuGroupe } from "../shared/relations";
import { DETAILS_PAR_TABLE, TYPES_DE_LA_VUE } from "../shared/pourquoi";
import { COLONNES_DE_LA_CARTE_PUBLIQUE, ENONCE_PUBLIC } from "./db/enoncesPublics";
import { extraireIdentifiants } from "./sources/identifiantsDArticles";
import { ETIQUETTES_CONNUES, FICHIER_ETIQUETTES, lireCorrespondanceEtiquettes, propositionsDAxes } from "./sources/etiquettesAxes";
import { reservedTablesIn } from "./test-support/champs-sensibles";
// @ts-expect-error module JavaScript sans types
import { CONDITION_DE_LA_REGLE as CONDITION_DU_SCRIPT } from "../deploy/sources/s1-publier-enonces.mjs";
import { CONDITION_DE_LA_REGLE } from "./sources/publicationEnonces";

const racine = path.resolve(import.meta.dirname, "..");
const lire = (f: string) => fs.readFileSync(path.join(racine, f), "utf8");

describe("la règle de publication (décision de Ted, 24.12)", () => {
  it("tous les énoncés sauf les rejetés", () => {
    for (const statut of ["Canonique", "Candidate", "À vérifier"]) expect(estPublieParLaRegle({ statut, publique: false, publiePar: null }), statut).toBe(true);
    expect(estPublieParLaRegle({ statut: "Rejetée", publique: false, publiePar: null })).toBe(false);
  });

  it("un énoncé masqué à la main le reste ; déjà public, rien à faire", () => {
    expect(estMasqueALaMain({ publique: false, publiePar: 7 })).toBe(true);
    expect(estMasqueALaMain({ publique: false, publiePar: null })).toBe(false);
    expect(estMasqueALaMain({ publique: true, publiePar: 7 })).toBe(false);
    expect(estPublieParLaRegle({ statut: "Canonique", publique: false, publiePar: 7 })).toBe(false);
    expect(estPublieParLaRegle({ statut: "Canonique", publique: true, publiePar: 0 })).toBe(false);
  });

  it("le script et l'administration appliquent la même condition", () => {
    expect(CONDITION_DU_SCRIPT).toBe(CONDITION_DE_LA_REGLE);
  });
});

describe("ce qu'un visiteur lit d'un énoncé", () => {
  it("les colonnes de la carte publique : toutes, sauf celles qui ne sortent jamais", () => {
    for (const c of ["sources_texte", "import_id", "sujet_sur_le_site", "objet_sur_le_site", "publie_par"]) {
      expect(CHAMPS_JAMAIS_PUBLICS).toContain(c);
      expect(COLONNES_DE_LA_CARTE_PUBLIQUE).not.toContain(c);
    }
    // Chaque colonne de la table est soit publique, soit jamais publique : aucune oubliée.
    const schema = lire("drizzle/schema-modules/sources-ted.ts");
    const bloc = schema.slice(schema.indexOf('export const enonces = mysqlTable("enonces"'), schema.indexOf("export const enonceDocumentLiens"));
    const colonnes = [...bloc.matchAll(/^ {2}\w+: \w+\("([a-z_]+)"/gm)].map(m => m[1]).filter(n => !n.startsWith("enonces_")); // « enonces_… » : un index
    expect(colonnes).toContain("publique");
    expect([...COLONNES_DE_LA_CARTE_PUBLIQUE, ...CHAMPS_JAMAIS_PUBLICS].sort()).toEqual(colonnes.sort());
  });

  it("la clé courte : la partie après le « # »", () => {
    expect(cleCourte("corpus-invente#T12")).toBe("T12");
    expect(cleCourte("a#b#C3")).toBe("C3");
    expect(cleCourte("sans-diese")).toBe("sans-diese");
    expect(cleCourte("vide#")).toBe("vide#");
  });

  it("un lien vers l'espace de notes est retiré d'un texte public ; un autre lien reste", () => {
    expect(sansLienDesNotes("Voir https://www.notion.so/invente-123?pvs=4 et https://doi.org/10.9999/a")).toBe("Voir [lien retiré] et https://doi.org/10.9999/a");
    expect(sansLienDesNotes("[note](https://exemple.notion.site/abc)")).toBe("[note]([lien retiré])");
    expect(sansLienDesNotes("https://app.notion.com/p/abc")).toBe("[lien retiré]");
    expect(sansLienDesNotes(null)).toBeNull();
  });

  it("adresses : un énoncé a sa page ; un document et un lieu-période, aucune", () => {
    expect(adresseDe("énoncé", 12)).toBe("/enonces/12");
    expect(adresseDe("document", 1)).toBeNull();
    expect(adresseDe("lieu-période", 1)).toBeNull();
    expect(adresseDeLAxe("AX 4")).toBe("/axes-recherche/AX%204");
    expect([...TYPES_RESERVES]).toEqual(["document", "lieu-période"]);
    expect(TYPE_RESERVE_SAUF_PUBLIC).toBe("énoncé");
    expect(TYPES_DE_LA_VUE).toEqual(expect.arrayContaining(["axe", "thème"]));
  });

  it("« Énoncés du projet » pour un visiteur, « Énoncés des notes de Ted » pour l'administration", () => {
    expect(libelleDuGroupe("porte_sur", "entrant", "énoncé")).toBe("Énoncés du projet");
    expect(libelleDuGroupe("porte_sur", "entrant", "énoncé", true)).toBe("Énoncés des notes de Ted");
  });

  it("pourquoi : les champs d'un énoncé pour tous, le reste pour l'administration", () => {
    expect([...DETAILS_PAR_TABLE.enonces.tous]).toEqual(["assertion", "statut", "echelle", "niveau_preuve", "confiance", "date_verification"]);
    expect(DETAILS_PAR_TABLE.enonces.admin).not.toContain("sources_texte");
    expect(DETAILS_PAR_TABLE.enonces.reservee).toBeUndefined();
  });
});

describe("la règle de lecture des tables des notes de Ted (champs sensibles)", () => {
  it("enonces : seulement avec publique = 1, jamais sources_texte, jamais toutes les colonnes", () => {
    expect(reservedTablesIn(`SELECT e.id FROM enonces e WHERE ${ENONCE_PUBLIC}`)).toEqual([]);
    expect(reservedTablesIn("SELECT e.id FROM enonces e")).toEqual(["enonces"]);
    expect(reservedTablesIn(`SELECT e.sources_texte FROM enonces e WHERE ${ENONCE_PUBLIC}`)).toEqual(["enonces"]);
    expect(reservedTablesIn(`SELECT e.* FROM enonces e WHERE ${ENONCE_PUBLIC}`)).toEqual(["enonces"]);
  });

  it("enonce_entree_liens : seulement avec des énoncés publics ; rapprochements_proposes : acceptés, sur un énoncé", () => {
    expect(reservedTablesIn(`SELECT l.id FROM enonce_entree_liens l JOIN enonces e ON e.id = l.enonce_id WHERE ${ENONCE_PUBLIC}`)).toEqual([]);
    expect(reservedTablesIn("SELECT id FROM enonce_entree_liens")).toEqual(["enonce_entree_liens"]);
    expect(reservedTablesIn("SELECT r.id FROM rapprochements_proposes r WHERE r.objet_table = 'enonces' AND r.statut = 'Acceptée'")).toEqual([]);
    expect(reservedTablesIn("SELECT r.id FROM rapprochements_proposes r WHERE r.objet_table = 'enonces'")).toEqual(["rapprochements_proposes"]);
    expect(reservedTablesIn("SELECT r.id FROM rapprochements_proposes r WHERE r.objet_table = 'enonces' AND r.statut IN ('Acceptée', 'Candidate')")).toEqual(["rapprochements_proposes"]);
  });

  it("les documents et les lieux-périodes restent réservés", () => {
    expect(reservedTablesIn("SELECT id FROM documents_travail")).toEqual(["documents_travail"]);
    expect(reservedTablesIn(`SELECT l.id FROM enonce_document_liens l JOIN enonces e ON e.id = l.enonce_id WHERE ${ENONCE_PUBLIC}`)).toEqual(["enonce_document_liens"]);
    expect(reservedTablesIn("SELECT nom FROM lieux_periodes")).toEqual(["lieux_periodes"]);
  });
});

describe("les identifiants d'articles dans le texte des sources", () => {
  it("un DOI nu, un lien doi.org, un lien PubMed", () => {
    expect(extraireIdentifiants("Durand 2020, 10.9999/Invente.2020.12.")).toEqual({ dois: ["10.9999/invente.2020.12"], pmids: [] });
    expect(extraireIdentifiants("https://doi.org/10.9999/abc-1")).toEqual({ dois: ["10.9999/abc-1"], pmids: [] });
    expect(extraireIdentifiants("https://pubmed.ncbi.nlm.nih.gov/12345678/")).toEqual({ dois: [], pmids: ["12345678"] });
    expect(extraireIdentifiants("https://www.ncbi.nlm.nih.gov/pubmed/87654321")).toEqual({ dois: [], pmids: ["87654321"] });
  });

  it("deux identifiants dans une phrase ; un doublon une seule fois", () => {
    expect(extraireIdentifiants("Voir (10.9999/x1) et https://pubmed.ncbi.nlm.nih.gov/111 ; puis https://doi.org/10.9999/X1.")).toEqual({ dois: ["10.9999/x1"], pmids: ["111"] });
    expect(extraireIdentifiants("10.9999/a1; 10.9999/b2, fin")).toEqual({ dois: ["10.9999/a1", "10.9999/b2"], pmids: [] });
  });

  it("un lien Markdown, des parenthèses dans le DOI, un DOI codé dans l'adresse", () => {
    expect(extraireIdentifiants("[Durand](https://doi.org/10.9999/abc.1) et la suite").dois).toEqual(["10.9999/abc.1"]);
    expect(extraireIdentifiants("(voir 10.9999/s0000(99)00012-3)").dois).toEqual(["10.9999/s0000(99)00012-3"]);
    expect(extraireIdentifiants("https://doi.org/10.9999%2Fcode.7").dois).toEqual(["10.9999/code.7"]);
    expect(extraireIdentifiants("https://doi.org/10.9999/abc?utm=1").dois).toEqual(["10.9999/abc"]);
  });

  it("aucun identifiant", () => {
    expect(extraireIdentifiants("Un carnet fictif, page 10.")).toEqual({ dois: [], pmids: [] });
    expect(extraireIdentifiants("https://www.notion.so/invente-12345678")).toEqual({ dois: [], pmids: [] });
    expect(extraireIdentifiants(null)).toEqual({ dois: [], pmids: [] });
  });
});

describe("la correspondance étiquette → axe", () => {
  const ENTETE = "etiquette\taxe_code\tremarque\n";
  const enonces = [
    { id: 1, etiquettes: ["Chimie", "Tabac"] },
    { id: 2, etiquettes: ["Histoire"] },
    { id: 3, etiquettes: ["Étiquette inventée"] },
  ];

  it("le fichier du dépôt : les neuf étiquettes, à remplir par Ted ; vide, zéro proposition", () => {
    const c = lireCorrespondanceEtiquettes(lire(FICHIER_ETIQUETTES));
    expect([...c.keys()].sort()).toEqual([...ETIQUETTES_CONNUES].sort());
    expect(ETIQUETTES_CONNUES).toHaveLength(9);
    const vide = lireCorrespondanceEtiquettes(`${ENTETE}Chimie\t\t\n`);
    expect(propositionsDAxes(enonces, vide)).toEqual([]);
    expect(propositionsDAxes(enonces, lireCorrespondanceEtiquettes(ENTETE))).toEqual([]);
  });

  it("une étiquette rangée propose son axe ; deux étiquettes du même axe, une seule proposition", () => {
    const c = lireCorrespondanceEtiquettes(`# commentaire\n${ENTETE}Chimie\tAX4\t\nTabac\tAX4\tessai\nHistoire\tAX8\n`);
    expect(propositionsDAxes(enonces, c)).toEqual([
      { enonceId: 1, axeCode: "AX4", etiquettes: ["Chimie", "Tabac"] },
      { enonceId: 2, axeCode: "AX8", etiquettes: ["Histoire"] },
    ]);
  });

  it("une étiquette inconnue, un code mal écrit, une étiquette en double, un en-tête absent : erreur de lecture", () => {
    expect(() => lireCorrespondanceEtiquettes(`${ENTETE}Chimi\tAX4\t`)).toThrow(/étiquette inconnue/i);
    expect(() => lireCorrespondanceEtiquettes(`${ENTETE}Chimie\tquatre\t`)).toThrow(/code d'axe/i);
    expect(() => lireCorrespondanceEtiquettes(`${ENTETE}Chimie\tAX4\t\nChimie\tAX5\t`)).toThrow(/deux fois/i);
    expect(() => lireCorrespondanceEtiquettes("Chimie\tAX4\t")).toThrow(/en-tête/i);
  });
});

describe("le client", () => {
  it("les deux pages ont leur route ; la carte publique lit enonces.carte", () => {
    const app = lire("client/src/App.tsx");
    expect(app).toContain('path="/enonces"');
    expect(app).toContain('path="/enonces/:id"');
    expect(lire("client/src/components/CarteEnonce.tsx")).toContain("trpc.enonces.carte.useQuery(");
  });

  it("aucune page publique n'écrit un énoncé : publier, relier et proposer sont des procédures sourcesTed.*", () => {
    for (const f of ["client/src/pages/Enonces.tsx", "client/src/pages/EnoncePage.tsx", "client/src/components/EnoncesDeLObjet.tsx"]) {
      expect(lire(f), f).not.toMatch(/\.useMutation\(/);
    }
  });
});
