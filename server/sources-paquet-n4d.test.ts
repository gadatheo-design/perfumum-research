/**
 * Lot N4d : le format « perfumum-lot-notion/2 » (fiches RAR et mentions de molécules) et son plan
 * d'import, sans base. Paquets synthétiques uniquement : le paquet de Ted reste sur son Mac.
 */
import { describe, expect, it } from "vitest";
import { FORMAT_PAQUET, FORMAT_PAQUET_2, lirePaquet, normaliserRarityId } from "./sources/paquet";
import { erreursDeLaBase, etatVide, planifierImport, type EtatBase } from "./sources/import";
import { paquetN4d, paquetSynthetique, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

const MOLECULE = 4242;
const ABSENTE = 999_999_991;
const paquet = () => paquetN4d("n4dunit", { moleculeId: MOLECULE, moleculeAbsente: ABSENTE });
const lu = (p = paquet()) => {
  const lecture = lirePaquet(texteDuPaquet(p));
  expect(lecture.erreurs).toEqual([]);
  return lecture.paquet!;
};

/** La base : RAR-9901 existe (fiche 77), la molécule MOLECULE aussi. */
function etatDeDepart(): EtatBase {
  const etat = etatVide();
  etat.raretes = [{ id: 77, rarity_id: "RAR-9901", name: "Nom du site, à ne pas réécrire" }];
  etat.moleculesConnues = [MOLECULE];
  return etat;
}

describe("format 2 : lecture", () => {
  it("un paquet au format 1 se lit comme avant", () => {
    const { paquet: p, erreurs, avertissements } = lirePaquet(texteDuPaquet(paquetSynthetique()));
    expect(erreurs).toEqual([]);
    expect(avertissements).toEqual([]);
    expect(p!.format).toBe(FORMAT_PAQUET);
    expect(p!.entrees).toHaveLength(3);
    expect(p!.raretes).toEqual([]);
    expect(p!.mentions_raretes).toEqual([]);
  });

  it("au format 1, les deux sections sont des clés inconnues : signalées, pas lues", () => {
    const p = { ...paquetSynthetique(), raretes: paquet().raretes, mentions_raretes: paquet().mentions_raretes };
    const { paquet: l, erreurs, avertissements } = lirePaquet(texteDuPaquet(p));
    expect(erreurs).toEqual([]);
    expect(avertissements).toEqual(["clés ignorées à la racine : raretes, mentions_raretes"]);
    expect(l!.raretes).toEqual([]);
    expect(l!.mentions_raretes).toEqual([]);
  });

  it("lit les deux sections : rarity_id en majuscules, listes découpées", () => {
    const p = lu();
    expect(p.format).toBe(FORMAT_PAQUET_2);
    expect(p.entrees).toHaveLength(3);
    expect(p.raretes.map(r => r.rarity_id)).toEqual(["RAR-9901", "RAR-9902"]);
    expect(p.raretes[1]).toMatchObject({ nom: "Rareté fictive à compléter (n4dunit)", notes: "note inventée" });
    expect(p.mentions_raretes).toHaveLength(4);
    expect(p.mentions_raretes[0]).toMatchObject({
      cle: "n4dunit#M1",
      rarity_id: "RAR-9902",
      molecule: "Molécule fictive",
      molecule_sur_le_site: `molecules:${MOLECULE}`,
      etiquettes: ["test", "archive Notion"],
    });
    expect(p.mentions_raretes[1].etiquettes).toEqual(["test"]);
    expect(p.mentions_raretes[2].molecule_sur_le_site).toBeNull();
  });

  it("une clé inconnue d'une mention ou d'une fiche RAR est signalée", () => {
    const p = paquet();
    p.mentions_raretes[0].couleur = "bleu";
    p.raretes[0].categorie = "résine";
    const { erreurs, avertissements } = lirePaquet(texteDuPaquet(p));
    expect(erreurs).toEqual([]);
    expect(avertissements).toEqual(["raretes : clés ignorées : categorie", "mentions_raretes : clés ignorées : couleur"]);
  });

  it("une clé de mention ou un rarity_id en double sont refusés", () => {
    const p = paquet();
    p.mentions_raretes.push({ ...p.mentions_raretes[0] });
    p.raretes.push({ ...p.raretes[1], rarity_id: "RAR-9902" });
    const { erreurs } = lirePaquet(texteDuPaquet(p));
    expect(erreurs).toEqual([
      "raretes : le rarity_id « RAR-9902 » est en double",
      "mentions_raretes : la clé « n4dunit#M1 » est en double",
    ]);
  });

  it("rarity_id : « RAR-nnn », casse et espaces ignorés", () => {
    expect(normaliserRarityId(" rar-340 ")).toBe("RAR-340");
    expect(normaliserRarityId("RAR-0345")).toBe("RAR-0345");
    expect(normaliserRarityId("RAR 340")).toBeNull();
    expect(normaliserRarityId("340")).toBeNull();
    expect(normaliserRarityId(null)).toBeNull();
  });
});

describe("format 2 : plan d'import", () => {
  it("une fiche RAR absente est à créer ; une fiche existante est « déjà là », jamais réécrite", () => {
    const plan = planifierImport(lu(), etatDeDepart());
    expect(plan.comptes.raretes).toEqual({ total: 2, nouvelles: 1, dejaLa: 1, ignorees: 0 });
    const [existante, nouvelle] = plan.raretes;
    expect(existante).toMatchObject({ rarityId: "RAR-9901", action: "deja_la", ficheId: 77, valeurs: null });
    expect(nouvelle).toMatchObject({ rarityId: "RAR-9902", action: "cree", ficheId: null });
    // Seuls rarity_id, name et notes sont écrits : rien n'est inventé.
    expect(nouvelle.valeurs).toEqual({ rarity_id: "RAR-9902", name: "Rareté fictive à compléter (n4dunit)", notes: "note inventée" });
  });

  it("mentions : reliée, à relier (identifiant absent ou vide), ignorée (fiche RAR inconnue)", () => {
    const plan = planifierImport(lu(), etatDeDepart());
    expect(plan.comptes.mentions).toEqual({ total: 4, nouveaux: 3, remplaces: 0, inchanges: 0, ignores: 1, reliees: 1, aRelier: 2 });
    const parCle = new Map(plan.mentions.map(m => [m.cle, m]));
    expect(parCle.get("n4dunit#M1")).toMatchObject({ action: "cree", rarityId: "RAR-9902", ficheId: null, moleculeId: MOLECULE });
    expect(parCle.get("n4dunit#M1")!.valeurs).toMatchObject({
      molecule_id: MOLECULE,
      molecule_texte: "Molécule fictive",
      marqueur_brut: "[[molécule fictive]]",
      type: "marqueur",
      commentaire: "commentaire inventé",
      etiquettes: JSON.stringify(["test", "archive Notion"]),
    });
    expect(parCle.get("n4dunit#M2")).toMatchObject({ action: "cree", moleculeId: null });
    expect(parCle.get("n4dunit#M3")).toMatchObject({ action: "ignore", rarityId: "RAR-9999" });
    expect(parCle.get("n4dunit#M4")).toMatchObject({ action: "cree", rarityId: "RAR-9901", ficheId: 77, moleculeId: null });
    expect(plan.conflits).toEqual(
      expect.arrayContaining([
        { objet: "mention", cle: "n4dunit#M2", message: `molecules:${ABSENTE} : aucune fiche ; à relier` },
        { objet: "mention", cle: "n4dunit#M3", message: "fiche RAR « RAR-9999 » inconnue : mention ignorée" },
      ])
    );
  });

  it("une fiche RAR sans nom, ou au rarity_id illisible, est ignorée, et ses mentions avec elle", () => {
    const p = paquet();
    p.raretes[1].nom = null;
    p.raretes.push({ rarity_id: "rarete-1", nom: "Mauvais identifiant", notes: null });
    const plan = planifierImport(lu(p), etatDeDepart());
    expect(plan.comptes.raretes).toEqual({ total: 3, nouvelles: 0, dejaLa: 1, ignorees: 2 });
    expect(plan.comptes.mentions).toMatchObject({ nouveaux: 1, ignores: 3 });
    expect(plan.conflits).toEqual(
      expect.arrayContaining([
        { objet: "rarete", cle: "RAR-9902", message: "fiche RAR sans nom : non créée" },
        { objet: "rarete", cle: "rarete-1", message: "rarity_id « rarete-1 » illisible (attendu « RAR-nnn ») : ignorée" },
        { objet: "mention", cle: "n4dunit#M1", message: "fiche RAR « RAR-9902 » inconnue : mention ignorée" },
      ])
    );
  });

  it("un « molecules:<id> » illisible reste à relier, et le dit", () => {
    const p = paquet();
    p.mentions_raretes[0].molecule_sur_le_site = "CID 1234";
    const plan = planifierImport(lu(p), etatDeDepart());
    expect(plan.mentions[0]).toMatchObject({ action: "cree", moleculeId: null });
    expect(plan.conflits).toContainEqual({
      objet: "mention",
      cle: "n4dunit#M1",
      message: "molécule sur le site « CID 1234 » illisible (attendu « molecules:<id> ») : à relier",
    });
  });

  it("un réimport : tout inchangé ; une mention modifiée est remplacée", () => {
    const premier = planifierImport(lu(), etatDeDepart());
    // La base après l'application : la fiche RAR-9902 est créée (78), les trois mentions écrites.
    const etat = etatDeDepart();
    etat.raretes.push({ id: 78, rarity_id: "RAR-9902", name: "Rareté fictive à compléter (n4dunit)" });
    etat.mentionsRaretes = premier.mentions
      .filter(m => m.action === "cree")
      .map((m, i) => ({
        id: 500 + i,
        cle: m.cle,
        ...m.valeurs,
        aromatic_rarity_id: m.rarityId === "RAR-9902" ? 78 : 77,
        provenance: "N",
        import_id: 1,
      }));
    const second = planifierImport(lu(), etat);
    expect(second.comptes.raretes).toEqual({ total: 2, nouvelles: 0, dejaLa: 2, ignorees: 0 });
    expect(second.comptes.mentions).toEqual({ total: 4, nouveaux: 0, remplaces: 0, inchanges: 3, ignores: 1, reliees: 1, aRelier: 2 });

    const p = paquet();
    p.mentions_raretes[3].commentaire = "second commentaire";
    const troisieme = planifierImport(lu(p), etat);
    expect(troisieme.comptes.mentions).toMatchObject({ remplaces: 1, inchanges: 2 });
    const m4 = troisieme.mentions.find(m => m.cle === "n4dunit#M4")!;
    expect(m4).toMatchObject({ action: "remplace", champs: ["commentaire"] });
    expect(m4.avant).toMatchObject({ id: 503, commentaire: "premier commentaire" });
  });

  it("les Entrées comptent aussi celles déjà décrites, inchangées ou remplacées", () => {
    const plan = planifierImport(lu(), etatDeDepart());
    expect(plan.comptes.entrees).toMatchObject({ total: 3, nouvelles: 3, inchangees: 0, remplacees: 0 });
  });

  it("sans les tables du lot N4d, un paquet qui porte ces sections est refusé ; un autre passe", () => {
    const etat = etatDeDepart();
    etat.tablesN4d = false;
    expect(erreursDeLaBase(lu(), etat)).toEqual([
      "tables rarete_molecules et raretes_masquees absentes : jouer d'abord la migration 2026-12-21-lot-n4d-raretes.sql",
    ]);
    const sansSections = { ...paquet(), raretes: [], mentions_raretes: [] };
    expect(erreursDeLaBase(lu(sansSections), etat)).toEqual([]);
    expect(erreursDeLaBase(lu(), etatDeDepart())).toEqual([]);
  });
});
