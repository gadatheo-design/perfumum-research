/**
 * Une décision reste liée à ce qui a été lu (relecture du lot L2, 18.12).
 *
 * Tests du PLAN seulement : planifierImport, fonction pure, sur des objets
 * fictifs au format interne (après lecture du paquet). Ni base, ni réseau.
 * Les cas 0 à 9 reprennent le témoin PERFUMUM_Relecture_L2.mjs.
 *
 * Un énoncé est « sous décision » si son statut en base est « Canonique » ou
 * « Rejetée », ou si son statut a été réglé sur le site (statut_modifie_le).
 * Un changement de fond sous décision — formulation, conditions et autres
 * champs de contenu, cible d'un lien vers une pièce, texte d'une pièce liée —
 * ne s'applique pas en silence : l'énoncé est « suspendu », l'aperçu montre
 * l'ancienne et la nouvelle lecture, et aucun lien nouveau n'est prévu pour lui.
 * Un énoncé candidat sans décision reste éditable ; une pièce sans rapport entre
 * sans alerte ; un paquet partiel ne dit rien de ce qu'il ne contient pas.
 */
import { describe, expect, it } from "vitest";
import { etatVide, planifierImport, type EtatBase } from "./sources/import";
import type { Paquet } from "./sources/paquet";

const DATE = "2001-01-01";
type Doc = Paquet["documents"][number];
type Enonce = Paquet["enonces"][number];

const note = (id: string, texte: string): Doc =>
  ({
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
  }) as Doc;

const E1: Enonce = {
  cle: "E1",
  assertion: "La personne emploie le mot « verger ».",
  sujet: "La personne",
  predicat: "emploie le mot",
  objet: "verger",
  type_de_relation: "Entrée ↔ Contexte",
  statut: "Canonique",
  niveau_de_preuve: "Primaire",
  confiance: "Haute",
  justification: "Le mot est transcrit.",
  date_de_verification: DATE,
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
} as Enonce;

const INITIAL = {
  format: "perfumum-lot-notion/1",
  cree_le: DATE,
  origine: "Exercice fictif",
  entrees: [],
  termes: [],
  lieux_periodes: [],
  documents: [note("D1", "Une personne dit « verger »."), note("D2", "Une affiche représente un verger.")],
  enonces: [E1],
} as unknown as Paquet;

const SENS = {
  assertion: "La personne identifie le contenu de la boîte.",
  predicat: "identifie",
  objet: "le contenu de la boîte",
};

const calcul = (p: Paquet, base: EtatBase) => planifierImport(structuredClone(p), structuredClone(base), { dateImport: DATE });

/** La base après un premier import, E1 réglé sur le site (Canonique), relié à D1. */
function baseDecidee(): EtatBase {
  const premier = calcul(INITIAL, etatVide());
  const db = etatVide();
  db.documents = premier.documents.map((d, i) => ({ ...d.valeurs, notion_id: d.cle, id: 10 + i }));
  db.enonces = [{ ...premier.enonces[0].valeurs, id: 1, cle: "E1", statut_modifie_le: `${DATE} 09:00:00` }];
  db.liensEnonceDocument = [[1, 10]];
  return db;
}

function essai(ajuster: (e: Enonce, p: Paquet, b: EtatBase) => void = () => {}) {
  const p = structuredClone(INITIAL);
  const b = baseDecidee();
  ajuster(p.enonces[0], p, b);
  const plan = calcul(p, b);
  return { plan, e: plan.enonces.find(x => x.cle === "E1"), s: plan.suspensions.find(x => x.cle === "E1") };
}

describe("ce qui ne change pas le fond n'est pas suspendu", () => {
  it("0 · rejeu identique : rien à écrire, aucune suspension, aucune alerte", () => {
    const { plan, e } = essai();
    expect(e?.action).toBe("inchange");
    expect(plan.suspensions).toEqual([]);
    expect(plan.conflits).toEqual([]);
    expect(plan.liens.enonceDocument).toEqual([]);
  });

  it("5 · paquet partiel sans E1 ni D1 : l'absence ne dit rien, rien n'est retiré ni suspendu", () => {
    const { plan, e } = essai((_, p) => {
      p.enonces = [];
      p.documents = p.documents.slice(1);
    });
    expect(e).toBeUndefined();
    expect(plan.suspensions).toEqual([]);
    expect(plan.conflits).toEqual([]);
  });

  it("7 · énoncé candidat sans arbitrage local : il reste éditable", () => {
    const { plan, e } = essai((x, _, b) => {
      b.enonces[0].statut_modifie_le = null;
      x.statut = b.enonces[0].statut = "Candidate";
      Object.assign(x, SENS);
    });
    expect(e?.action).toBe("remplace");
    expect(e?.valeurs.assertion).toBe(SENS.assertion);
    expect(plan.suspensions).toEqual([]);
  });

  it("« À vérifier » venu du paquet, sans arbitrage local : éditable aussi", () => {
    const { plan, e } = essai((x, _, b) => {
      b.enonces[0].statut_modifie_le = null;
      x.statut = b.enonces[0].statut = "À vérifier";
      Object.assign(x, SENS);
    });
    expect(e?.action).toBe("remplace");
    expect(plan.suspensions).toEqual([]);
  });

  it("9 · une pièce nouvelle sans rapport avec E1 entre sans fausse alerte", () => {
    const { plan, e } = essai((_, p) => {
      p.documents.push(note("D3", "Une porte est ouverte."));
    });
    expect(plan.documents.filter(d => d.action === "cree").map(d => d.cle)).toEqual(["D3"]);
    expect(e?.action).toBe("inchange");
    expect(plan.suspensions).toEqual([]);
    expect(plan.conflits).toEqual([]);
  });

  it("une pièce sans rapport dont le texte change ne suspend pas E1", () => {
    const { plan, e } = essai((_, p) => {
      p.documents[1].texte_markdown = "Une affiche représente une porte.";
    });
    expect(plan.documents.find(d => d.cle === "D2")?.action).toBe("remplace");
    expect(e?.action).toBe("inchange");
    expect(plan.suspensions).toEqual([]);
  });

  it("le lien vers D1 absent du paquet, rien d'autre : le lien est gardé, la portée dite inconnue, rien n'est suspendu", () => {
    const { plan, e } = essai(x => {
      x.documents_sources = [];
    });
    expect(e?.action).toBe("inchange");
    expect(plan.suspensions).toEqual([]);
    expect(plan.liens.enonceDocument).toEqual([]);
    expect(plan.conflits).toEqual([
      {
        objet: "enonce",
        cle: "E1",
        message: "lien vers « D1 » absent du paquet : gardé ; portée inconnue (retrait ou paquet partiel)",
      },
    ]);
  });
});

describe("un changement de fond sous décision est suspendu, avec l'ancienne et la nouvelle lecture", () => {
  it("1 · sens modifié, même statut : suspendu, rien n'est transféré à la nouvelle phrase", () => {
    const { plan, e, s } = essai(x => Object.assign(x, SENS));
    expect(e?.action).toBe("suspendu");
    expect(plan.comptes.enonces).toMatchObject({ remplaces: 0, suspendus: 1 });
    expect(s).toMatchObject({
      cle: "E1",
      decision: { statut: "Canonique", locale: true, justification: "Le mot est transcrit." },
      motifs: ["formulation"],
      champs: ["assertion", "predicat", "objet"],
      ancienne: { assertion: "La personne emploie le mot « verger ».", predicat: "emploie le mot", objet: "verger", documents: [{ notionId: "D1", reserve: null }] },
      nouvelle: { ...SENS, documents: ["D1"] },
      liens: null,
      pieces: [],
    });
  });

  it("2 · sens modifié et statut entrant différent : suspendu, le statut local n'est pas changé", () => {
    const { e, s, plan } = essai(x => Object.assign(x, SENS, { statut: "Candidate" }));
    expect(e?.action).toBe("suspendu");
    expect(s?.decision.statut).toBe("Canonique");
    expect(s?.nouvelle.statut).toBe("Candidate");
    expect(plan.conflits.map(c => c.message)).toContain("statut changé sur le site (Canonique) : gardé ; le paquet dit « Candidate »");
  });

  it("3 · source D2 au lieu de D1, texte de la source identique : suspendu, portée incertaine, aucun lien prévu", () => {
    const { plan, e, s } = essai(x => {
      x.documents_sources = ["D2"];
    });
    expect(e?.action).toBe("suspendu");
    expect(e?.valeurs.sources_texte).toBe("Carnet de salle");
    expect(s?.motifs).toEqual(["cible du lien"]);
    expect(s?.champs).toEqual([]);
    // Le format v1 ne déclare pas de remplacement : ajout ou remplacement, on ne sait pas.
    expect(s?.liens).toEqual({ ajoutes: ["D2"], absents: ["D1"], portee: "incertaine" });
    expect(s?.ancienne.documents).toEqual([
      { notionId: "D1", reserve: "D1 n'est plus citée par le paquet (retrait, remplacement non déclaré ou paquet partiel : on ne sait pas) : l'ancienne lecture reste sous réserve" },
    ]);
    expect(s?.nouvelle.documents).toEqual(["D2"]);
    // Le lien E1 → D2 n'est pas écrit : la décision prise sur D1 ne passe pas à D2.
    expect(plan.liens.enonceDocument).toEqual([]);
  });

  it("une source ajoutée sous décision (D1 et D2) : suspendue comme ajout, D2 ne devient pas une seconde confirmation", () => {
    const { plan, e, s } = essai(x => {
      x.documents_sources = ["D1", "D2"];
    });
    expect(e?.action).toBe("suspendu");
    expect(s?.liens).toEqual({ ajoutes: ["D2"], absents: [], portee: "ajout" });
    expect(s?.ancienne.documents).toEqual([{ notionId: "D1", reserve: null }]);
    expect(plan.liens.enonceDocument).toEqual([]);
  });

  it("deux liens archivés vers la même pièce ne valent pas deux confirmations", () => {
    const { s } = essai((x, _, b) => {
      b.liensEnonceDocument = [
        [1, 10],
        [1, 10],
      ];
      Object.assign(x, SENS);
    });
    expect(s?.ancienne.documents).toEqual([{ notionId: "D1", reserve: null }]);
  });

  it("4 · le texte de D1 change, E1 inchangé : E1 suspendu, réserve sur l'ancienne lecture", () => {
    const { plan, e, s } = essai((_, p) => {
      p.documents[0].texte_markdown = "Le mot « verger » est imprimé sur la boîte. La personne se tait.";
    });
    expect(plan.documents.find(d => d.cle === "D1")?.action).toBe("remplace");
    expect(e?.action).toBe("suspendu");
    expect(s?.motifs).toEqual(["texte de la pièce"]);
    expect(s?.pieces).toEqual([
      { notionId: "D1", avant: "Une personne dit « verger ».", apres: "Le mot « verger » est imprimé sur la boîte. La personne se tait." },
    ]);
    expect(s?.ancienne.documents).toEqual([
      { notionId: "D1", reserve: "le texte de D1 a changé depuis la décision : l'ancienne lecture n'est plus garantie par sa source" },
    ]);
  });

  it("6 · décision de rejet locale, contenu modifié : « Rejetée » est protégée comme « Canonique »", () => {
    const { e, s } = essai((x, _, b) => {
      x.statut = b.enonces[0].statut = "Rejetée";
      Object.assign(x, SENS);
    });
    expect(e?.action).toBe("suspendu");
    expect(s?.decision.statut).toBe("Rejetée");
  });

  it("« Canonique » venu du paquet, sans arbitrage local : c'est aussi une décision", () => {
    const { e, s } = essai((x, _, b) => {
      b.enonces[0].statut_modifie_le = null;
      Object.assign(x, SENS);
    });
    expect(e?.action).toBe("suspendu");
    expect(s?.decision).toMatchObject({ statut: "Canonique", locale: false });
  });

  it("« À vérifier » réglé sur le site : l'arbitrage local est une décision", () => {
    const { e } = essai((x, _, b) => {
      x.statut = b.enonces[0].statut = "À vérifier";
      Object.assign(x, SENS);
    });
    expect(e?.action).toBe("suspendu");
  });

  it("8 · les conditions changent seules : suspendu", () => {
    const { e, s } = essai(x => {
      x.conditions = "Identification à partir du seul objet";
    });
    expect(e?.action).toBe("suspendu");
    expect(s?.motifs).toEqual(["conditions"]);
    expect(s?.champs).toEqual(["conditions"]);
    expect(s?.ancienne.conditions).toBe("Lecture de la transcription");
    expect(s?.nouvelle.conditions).toBe("Identification à partir du seul objet");
  });

  it("plusieurs motifs à la fois : formulation, conditions, cible du lien, texte de la pièce", () => {
    const { s } = essai((x, p) => {
      Object.assign(x, SENS, { conditions: "Autre lecture", documents_sources: ["D2"] });
      p.documents[0].texte_markdown = "Texte révisé.";
    });
    expect(s?.motifs).toEqual(["formulation", "conditions", "cible du lien", "texte de la pièce"]);
  });

  it("les étiquettes seules ne sont pas du fond", () => {
    const { e, plan } = essai(x => {
      x.etiquettes = ["salle"];
    });
    expect(e?.action).toBe("remplace");
    expect(plan.suspensions).toEqual([]);
  });
});
