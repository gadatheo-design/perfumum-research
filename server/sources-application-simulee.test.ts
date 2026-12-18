/**
 * Une décision reste liée à ce qui a été lu : l'APPLICATION, sur une connexion
 * simulée (relecture du lot L2, 18.12). Ni base, ni réseau.
 *
 * La fausse connexion répond aux lectures de lireEtatBase et d'appliquerImport
 * à partir d'un état en mémoire, et note chaque écriture. appliquerImport
 * recalcule le plan au moment d'écrire : si, entre l'aperçu et l'application,
 * Ted a relu et décidé localement un énoncé que le paquet reformule, la
 * décision ne doit pas passer à la nouvelle phrase. Le paquet est suspendu
 * (PaquetSuspendu), aucune écriture métier n'a lieu, et un nouvel aperçu est
 * exigé. Un avertissement au journal ne suffit pas.
 */
import type { PoolConnection } from "mysql2/promise";
import { describe, expect, it } from "vitest";
import { empreinteDuTexte, type Paquet } from "./sources/paquet";
import * as importModule from "./sources/import";
import { apercuImport, appliquerImport, etatVide, planifierImport } from "./sources/import";

const DATE = "2001-01-01";
const TABLES_METIER = [
  "bibliography_entries",
  "entrees_notion",
  "documents_travail",
  "enonces",
  "termes",
  "lieux_periodes",
  "document_entree_liens",
  "enonce_document_liens",
  "enonce_entree_liens",
  "archive_valeurs",
];

type Ligne = Record<string, any>;
type Etat = { documents: Ligne[]; enonces: Ligne[]; liensEnonceDocument: Array<[number, number]> };

/** Une connexion simulée : lectures servies depuis `etat`, écritures notées (et appliquées aux énoncés et documents). */
function connexionSimulee(etat: Etat) {
  const ecritures: Array<{ sql: string; params: unknown[] }> = [];
  const evenements: string[] = [];
  let prochainId = 1000;
  const rows = (r: unknown[]) => [r, []] as const;
  const conn = {
    async beginTransaction() {
      evenements.push("begin");
    },
    async commit() {
      evenements.push("commit");
    },
    async rollback() {
      evenements.push("rollback");
    },
    async query(sql: string, params: unknown[] = []) {
      const s = sql.replace(/\s+/g, " ").trim();
      if (/^(INSERT|UPDATE|DELETE)/i.test(s)) {
        ecritures.push({ sql: s, params });
        const m = /^UPDATE `?(\w+)`? SET (.+) WHERE id = \?$/i.exec(s);
        if (m && (m[1] === "enonces" || m[1] === "documents_travail")) {
          const table = m[1] === "enonces" ? etat.enonces : etat.documents;
          const colonnes = [...m[2].matchAll(/`(\w+)` = \?/g)].map(x => x[1]);
          const ligne = table.find(l => l.id === params[colonnes.length]);
          if (ligne) colonnes.forEach((c, i) => (ligne[c] = params[i]));
        }
        return [{ insertId: prochainId++, affectedRows: 1 }, []];
      }
      if (s === "SELECT id, doi, title FROM bibliography_entries") return rows([]);
      if (s === "SELECT * FROM entrees_notion") return rows([]);
      if (s === "SELECT * FROM documents_travail") return rows(structuredClone(etat.documents));
      if (s.startsWith("SELECT *, DATE_FORMAT(date_verification")) return rows(structuredClone(etat.enonces));
      if (s === "SELECT * FROM termes" || s === "SELECT * FROM lieux_periodes") return rows([]);
      if (s.startsWith("SELECT enonce_id, document_id FROM enonce_document_liens")) {
        return rows(etat.liensEnonceDocument.map(([enonce_id, document_id]) => ({ enonce_id, document_id })));
      }
      if (s.startsWith("SELECT document_id, bibliography_entry_id") || s.startsWith("SELECT enonce_id, bibliography_entry_id")) return rows([]);
      if (s === "SELECT id, notion_id FROM documents_travail") return rows(etat.documents.map(d => ({ id: d.id, notion_id: d.notion_id })));
      if (s === "SELECT id, cle FROM enonces") return rows(etat.enonces.map(e => ({ id: e.id, cle: e.cle })));
      const parId = /^SELECT \* FROM `(\w+)` WHERE id = \? FOR UPDATE$/.exec(s);
      if (parId) {
        const table = parId[1] === "enonces" ? etat.enonces : parId[1] === "documents_travail" ? etat.documents : [];
        return rows(structuredClone(table.filter(l => l.id === params[0])));
      }
      if (/^SELECT id FROM bibliography_entries WHERE entry_key = \?/.test(s)) return rows([]);
      throw new Error(`requête non simulée : ${s}`);
    },
  };
  const metier = () => ecritures.filter(w => TABLES_METIER.some(t => new RegExp(`^(INSERT( IGNORE)? INTO|UPDATE|DELETE FROM) \`?${t}\`?[ (]`, "i").test(w.sql)));
  return { conn: conn as unknown as PoolConnection, ecritures, evenements, metier };
}

const note = (id: string, texte: string) => ({
  notion_id: id,
  titre: `Carnet ${id}`,
  type: "Note",
  nature: null,
  rubrique: null,
  ligne_de_la_base: null,
  pourquoi: null,
  indices_origine: null,
  entrees: [],
  texte_markdown: texte,
});

const ENONCE = {
  cle: "E1",
  assertion: "La personne emploie le mot « verger ».",
  sujet: "La personne",
  predicat: "emploie le mot",
  objet: "verger",
  type_de_relation: "Entrée ↔ Contexte",
  statut: "Candidate",
  niveau_de_preuve: "Primaire",
  confiance: null,
  justification: null,
  date_de_verification: null,
  conditions: "Lecture de la transcription",
  mecanisme: null,
  type_de_transformation: null,
  entree_avant_transformation: null,
  entree_apres_transformation: null,
  produits_emissions: null,
  effet_olfactif: null,
  echelle: null,
  reversibilite: null,
  processus_central: null,
  etiquettes: [],
  sources_texte: "Carnet de salle",
  documents_sources: ["D1"],
  entrees: [],
  sujet_sur_le_site: null,
  objet_sur_le_site: null,
};

const paquet = (enonce: Partial<typeof ENONCE> = {}, documents = [note("D1", "Une personne dit « verger ».")]) => ({
  format: "perfumum-lot-notion/1",
  cree_le: DATE,
  origine: "Exercice fictif",
  entrees: [],
  documents,
  enonces: [{ ...ENONCE, ...enonce }],
  termes: [],
  lieux_periodes: [],
});

/** La base après un premier import du paquet d'origine : E1 candidat, sans décision, relié à D1. */
function etatInitial(): Etat {
  const premier = planifierImport(paquet() as unknown as Paquet, etatVide(), { dateImport: DATE });
  return {
    documents: premier.documents.map((d, i) => ({ ...d.valeurs, notion_id: d.cle, id: 10 + i, statut: "a_classer", origine: null, public: 0 })),
    enonces: [{ ...premier.enonces[0].valeurs, id: 1, cle: "E1", statut_modifie_le: null }],
    liensEnonceDocument: [[1, 10]],
  };
}

const SENS = { assertion: "La personne identifie le contenu de la boîte.", predicat: "identifie", objet: "le contenu de la boîte" };

/** Ce que fait changerStatut sur le site : statut, date, justification, statut_modifie_le. */
function relireLocalement(etat: Etat, statut: string) {
  Object.assign(etat.enonces[0], {
    statut,
    date_verification: "2001-01-02",
    justification: "relu sur la transcription",
    statut_modifie_le: "2001-01-02 10:00:00",
  });
}

describe("application simulée : la connexion répond comme la base", () => {
  it("sans décision, une reformulation s'applique (la simulation écrit bien)", async () => {
    const etat = etatInitial();
    const { conn, metier } = connexionSimulee(etat);
    const texte = JSON.stringify(paquet(SENS));
    await appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: 1 });
    expect(metier().some(w => w.sql.startsWith("UPDATE `enonces`"))).toBe(true);
    expect(etat.enonces[0].assertion).toBe(SENS.assertion);
  });
});

describe("relecture locale entre l'aperçu et l'application, fichier identique", () => {
  for (const statut of ["Canonique", "Rejetée"]) {
    it(`Ted relit E1 (${statut}) après l'aperçu : le paquet est suspendu, aucune écriture métier, la décision reste sur l'ancienne phrase`, async () => {
      const etat = etatInitial();
      const { conn, metier, evenements } = connexionSimulee(etat);
      const texte = JSON.stringify(paquet(SENS));

      // 1. L'aperçu : E1 est candidat, la reformulation est permise.
      const apercu = await apercuImport(conn, texte);
      expect(apercu.enonces.find(e => e.cle === "E1")).toMatchObject({ action: "remplace" });
      expect(apercu.suspensions).toEqual([]);

      // 2. Entre les deux, Ted relit l'ancienne phrase et décide sur le site.
      relireLocalement(etat, statut);

      // 3. L'application, même fichier, même empreinte : le plan est recalculé.
      await expect(appliquerImport(conn, texte, { empreinteAttendue: apercu.empreinte, userId: 1 })).rejects.toBeInstanceOf(
        (importModule as Record<string, any>).PaquetSuspendu ?? class Absente {}
      );
      expect(metier()).toEqual([]);
      expect(evenements).not.toContain("commit");
      expect(etat.enonces[0]).toMatchObject({ assertion: ENONCE.assertion, statut, justification: "relu sur la transcription" });
    });
  }

  it("le refus nomme l'énoncé et exige un nouvel aperçu", async () => {
    const etat = etatInitial();
    const { conn } = connexionSimulee(etat);
    const texte = JSON.stringify(paquet(SENS));
    await apercuImport(conn, texte);
    relireLocalement(etat, "Canonique");
    await expect(appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: 1 })).rejects.toThrow(
      /E1.*nouvel aperçu/s
    );
  });
});

describe("décision déjà présente à l'aperçu", () => {
  it("l'aperçu montre la suspension ; appliquer est refusé sans écriture métier", async () => {
    const etat = etatInitial();
    relireLocalement(etat, "Canonique");
    const { conn, metier } = connexionSimulee(etat);
    const texte = JSON.stringify(paquet(SENS));
    const apercu = await apercuImport(conn, texte);
    expect(apercu.suspensions.map(s => s.cle)).toEqual(["E1"]);
    expect(apercu.suspensions[0]).toMatchObject({
      ancienne: { assertion: ENONCE.assertion },
      nouvelle: { assertion: SENS.assertion },
    });
    await expect(appliquerImport(conn, texte, { empreinteAttendue: apercu.empreinte, userId: 1 })).rejects.toThrow(/nouvel aperçu/);
    expect(metier()).toEqual([]);
  });

  it("le texte de la pièce change sous la décision : ni la pièce ni l'énoncé ne sont réécrits", async () => {
    const etat = etatInitial();
    relireLocalement(etat, "Canonique");
    const { conn, metier } = connexionSimulee(etat);
    const texte = JSON.stringify(paquet({}, [note("D1", "Le mot « verger » est imprimé sur la boîte. La personne se tait.")]));
    await expect(appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: 1 })).rejects.toThrow(/nouvel aperçu/);
    expect(metier()).toEqual([]);
    expect(etat.documents[0].texte_markdown).toBe("Une personne dit « verger ».");
  });

  it("une pièce sans rapport ajoutée sous la décision s'applique : pas de fausse alerte", async () => {
    const etat = etatInitial();
    relireLocalement(etat, "Canonique");
    const { conn, metier } = connexionSimulee(etat);
    const texte = JSON.stringify(paquet({}, [note("D1", "Une personne dit « verger »."), note("D3", "Une porte est ouverte.")]));
    const r = await appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: 1 });
    expect(r.comptes.documents).toMatchObject({ nouveaux: 1 });
    expect(metier().map(w => w.sql.split(" (")[0])).toEqual(["INSERT INTO `documents_travail`"]);
  });
});
