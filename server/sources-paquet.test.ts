/**
 * Lot L2, étape 2 : lecture du paquet « perfumum-lot-notion/1 » et plan
 * d'import, sans base. Paquets synthétiques uniquement.
 */
import { describe, expect, it } from "vitest";
import {
  empreinteDuTexte,
  lireAnnee,
  lireCoordonnees,
  lireDate,
  lirePaquet,
  normaliserDoi,
  normaliserTitre,
} from "./sources/paquet";
import { etatVide, planifierImport } from "./sources/import";
import { paquetSynthetique, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

describe("normalisations", () => {
  it("DOI : préfixes retirés, minuscules", () => {
    expect(normaliserDoi("https://doi.org/10.5555/AB.C")).toBe("10.5555/ab.c");
    expect(normaliserDoi(" doi:10.5555/X ")).toBe("10.5555/x");
    expect(normaliserDoi("http://dx.doi.org/10.5555/Y")).toBe("10.5555/y");
    expect(normaliserDoi("pas un doi")).toBeNull();
    expect(normaliserDoi(null)).toBeNull();
  });

  it("titre : sans accents, sans ponctuation, espaces réduits", () => {
    expect(normaliserTitre("  L'Évolution des   Parfums : 1900–2000 ! ")).toBe("l evolution des parfums 1900 2000");
  });

  it("dates, années, coordonnées", () => {
    expect(lireDate("2026-12-01")).toEqual({ date: "2026-12-01", texte: null });
    expect(lireDate("2026-12-01T08:00:00Z")).toEqual({ date: "2026-12-01", texte: null });
    expect(lireDate("01/12/2026")).toEqual({ date: "2026-12-01", texte: null });
    expect(lireDate("fin 2026")).toEqual({ date: null, texte: "fin 2026" });
    expect(lireDate("2026-02-31")).toEqual({ date: null, texte: "2026-02-31" });
    expect(lireDate(null)).toEqual({ date: null, texte: null });
    expect(lireAnnee("-300")).toBe(-300);
    expect(lireAnnee(1450)).toBe(1450);
    expect(lireAnnee("XVe siècle")).toBeNull();
    expect(lireCoordonnees("45.5, 4.25")).toEqual({ latitude: 45.5, longitude: 4.25 });
    expect(lireCoordonnees("45.5 4.25")).toEqual({ latitude: 45.5, longitude: 4.25 });
    expect(lireCoordonnees("95, 4")).toBeNull();
    expect(lireCoordonnees("Lyon")).toBeNull();
  });

  it("empreinte : sha256 du texte reçu", () => {
    expect(empreinteDuTexte("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("lirePaquet", () => {
  it("lit un paquet synthétique complet, sans erreur", () => {
    const { paquet, erreurs } = lirePaquet(texteDuPaquet(paquetSynthetique()));
    expect(erreurs).toEqual([]);
    expect(paquet!.entrees).toHaveLength(3);
    expect(paquet!.entrees[0].auteurs).toBe("Exemple, A.; Fictif, B.");
    expect(paquet!.documents[0].entrees).toEqual(["E0001", "E0002"]);
    expect(paquet!.enonces[0].etiquettes).toEqual(["test", "résine"]);
    expect(paquet!.termes[0]).toMatchObject({ titre: "Terme fictif", resume: "Un terme inventé.", axes: ["AX1"] });
    expect(paquet!.lieux_periodes[0]).toMatchObject({ nom: "Lieu fictif antique", coordonnees: "45.5, 4.25", debut: "-300" });
  });

  it("refuse ce qui n'est pas du JSON, ou pas ce format", () => {
    expect(lirePaquet("{").erreurs[0]).toMatch(/JSON illisible/);
    expect(lirePaquet(JSON.stringify({ ...paquetSynthetique(), format: "autre/2" })).erreurs[0]).toMatch(/format/);
    expect(lirePaquet("[]").erreurs[0]).toMatch(/objet/);
  });

  it("signale les clés en double dans le paquet", () => {
    const p = paquetSynthetique();
    p.entrees.push({ ...p.entrees[0] });
    p.documents.push({ ...p.documents[0] });
    p.enonces.push({ ...p.enonces[0] });
    const { erreurs } = lirePaquet(JSON.stringify(p));
    expect(erreurs).toEqual([
      "entrees : la clé « E0001 » est en double",
      "documents : le notion_id « l2test-doc-0001 » est en double",
      "enonces : la clé « corpus-v0.1#T1 » est en double",
    ]);
  });

  it("une valeur de liste écrite en texte se découpe ; une étiquette seule devient une liste", () => {
    const p = paquetSynthetique();
    p.documents[0].entrees = "E0001, E0002";
    p.enonces[0].etiquettes = "test";
    const { paquet } = lirePaquet(JSON.stringify(p));
    expect(paquet!.documents[0].entrees).toEqual(["E0001", "E0002"]);
    expect(paquet!.enonces[0].etiquettes).toEqual(["test"]);
  });
});

describe("planifierImport", () => {
  const lu = () => lirePaquet(texteDuPaquet(paquetSynthetique())).paquet!;

  it("base vide : tout est à créer, rien n'est public", () => {
    const plan = planifierImport(lu(), etatVide());
    expect(plan.comptes.entrees).toMatchObject({ total: 3, presentes: 0, nouvelles: 3 });
    expect(plan.comptes.documents).toMatchObject({ total: 2, nouveaux: 2, remplaces: 0, inchanges: 0 });
    expect(plan.comptes.enonces).toMatchObject({ total: 2, nouveaux: 2 });
    expect(plan.comptes.termes).toMatchObject({ total: 1, nouveaux: 1 });
    expect(plan.comptes.lieux).toMatchObject({ total: 1, nouveaux: 1 });
    expect(plan.comptes.liens).toEqual({ documentEntree: 2, enonceDocument: 1, enonceEntree: 2 });
    expect(plan.conflits).toEqual([]);
  });

  it("une Entrée déjà sur le site se relie, par DOI (normalisé) ou par titre", () => {
    const etat = etatVide();
    etat.fiches = [
      { id: 501, doi: "10.5555/l2-test.0003", title: "Autre titre" },
      { id: 502, doi: null, title: "Un livre inventé sur les parfums anciens." },
    ];
    const plan = planifierImport(lu(), etat);
    expect(plan.entreesPresentes.map(e => [e.cle, e.ficheId, e.par])).toEqual([
      ["E0002", 502, "titre"],
      ["E0003", 501, "doi"],
    ]);
    expect(plan.entreesNouvelles.map(e => e.cle)).toEqual(["E0001"]);
  });

  it("id_sur_le_site l'emporte ; un identifiant introuvable est un conflit", () => {
    const p = lu();
    p.entrees[0].id_sur_le_site = "777";
    p.entrees[1].id_sur_le_site = "999";
    const etat = etatVide();
    etat.fiches = [{ id: 777, doi: null, title: "Titre du site" }];
    const plan = planifierImport(p, etat);
    expect(plan.entreesPresentes[0]).toMatchObject({ cle: "E0001", ficheId: 777, par: "id_sur_le_site" });
    expect(plan.conflits).toContainEqual({ objet: "entree", cle: "E0002", message: "id_sur_le_site 999 : aucune fiche ; rapprochée par DOI ou titre" });
  });

  it("un DOI porté par deux fiches : reliée à la plus ancienne, et signalé", () => {
    const etat = etatVide();
    etat.fiches = [
      { id: 9, doi: "10.5555/l2-test.0001", title: "x" },
      { id: 4, doi: "https://doi.org/10.5555/L2-test.0001", title: "y" },
    ];
    const plan = planifierImport(lu(), etat);
    expect(plan.entreesPresentes.find(e => e.cle === "E0001")).toMatchObject({ ficheId: 4, par: "doi" });
    expect(plan.conflits).toContainEqual({ objet: "entree", cle: "E0001", message: "DOI porté par 2 fiches (4, 9) : reliée à la plus ancienne (4)" });
  });

  it("référence inconnue : document ou Entrée absents du paquet et de la base", () => {
    const p = lu();
    p.documents[0].entrees.push("E9999");
    p.enonces[0].documents_sources.push("inconnu-0001");
    const plan = planifierImport(p, etatVide());
    expect(plan.conflits).toEqual([
      { objet: "document", cle: "l2test-doc-0001", message: "Entrée « E9999 » absente du paquet" },
      { objet: "enonce", cle: "corpus-v0.1#T1", message: "document « inconnu-0001 » absent du paquet et du site" },
    ]);
  });

  it("statut hors des quatre valeurs de Ted : gardé tel quel, signalé", () => {
    const p = lu();
    p.enonces[1].statut = "Peut-être";
    const plan = planifierImport(p, etatVide());
    expect(plan.enonces[1].valeurs.statut).toBe("Peut-être");
    expect(plan.conflits).toContainEqual({ objet: "enonce", cle: "corpus-v0.1#T2", message: "statut « Peut-être » hors des quatre valeurs (Candidate, Canonique, À vérifier, Rejetée) : gardé tel quel" });
  });

  it("statut absent : « Candidate », confiance laissée vide", () => {
    const p = lu();
    p.enonces[1].statut = null;
    const plan = planifierImport(p, etatVide());
    expect(plan.enonces[1].valeurs).toMatchObject({ statut: "Candidate", confiance: null, methode: "notion" });
  });
});
