/**
 * Lieux des cartes (suite du 03.12 du lot A).
 *
 * Trois cartes placent leurs marqueurs d'après un nom de lieu écrit dans la
 * base, et une quatrième dessine des zones d'après un contour. Sur la vraie
 * base, 35 variétés, des fournisseurs de trois pays, deux variétés fantômes
 * et 7 zones sur 15 n'apparaissaient pas, faute de correspondance.
 *
 * Ce test vérifie que chaque valeur relevée dans la base
 * (server/test-support/lieux-de-la-base.ts) trouve sa position, et que les
 * deux formes de contour sont lues — sans rien changer aux données.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  GHOST_LOCATION_COORDINATES,
  SUPPLIER_COUNTRY_COORDINATES,
  VARIETY_COUNTRY_COORDINATES,
  ghostLocationPosition,
  supplierCountryPosition,
  varietyCountryPosition,
} from "../client/src/lib/placeCoordinates";
import { zoneRings } from "../client/src/lib/zoneCoordinates";
import {
  GHOST_LOCATIONS_IN_DATABASE,
  SUPPLIER_COUNTRIES_IN_DATABASE,
  VARIETY_COUNTRIES_IN_DATABASE,
  VARIETY_COUNTRY_VARIANTS,
  ZONE_AS_POINT_LIST,
  ZONE_AS_POLYGON_OBJECTS,
} from "./test-support/lieux-de-la-base";

const clientSrc = path.resolve(import.meta.dirname, "..", "client", "src");
const source = (file: string) => fs.readFileSync(path.join(clientSrc, file), "utf8");

function expectOnGlobe(position: { lat: number; lng: number } | null) {
  expect(position).not.toBeNull();
  expect(Math.abs(position!.lat)).toBeLessThanOrEqual(90);
  expect(Math.abs(position!.lng)).toBeLessThanOrEqual(180);
}

describe("CarteVarietes : pays d'origine des variétés", () => {
  it.each(VARIETY_COUNTRIES_IN_DATABASE)("« %s », présent dans la base, trouve sa position", country => {
    expectOnGlobe(varietyCountryPosition(country));
  });

  it.each(VARIETY_COUNTRY_VARIANTS)("« %s » est le même pays que « %s »", (variant, known) => {
    const expected = varietyCountryPosition(known);
    expect(expected).not.toBeNull();
    expect(varietyCountryPosition(variant)).toEqual(expected);
  });

  it("chaque entrée de la table se retrouve elle-même", () => {
    for (const [name, position] of Object.entries(VARIETY_COUNTRY_COORDINATES)) {
      expect(varietyCountryPosition(name), name).toMatchObject({ lat: position.lat, lng: position.lng });
    }
  });

  it("la casse, les accents et les espaces ne comptent pas", () => {
    expect(varietyCountryPosition("  etats-unis ")).toEqual(varietyCountryPosition("USA"));
    expect(varietyCountryPosition("THAILANDE")).toEqual(varietyCountryPosition("Thaïlande"));
  });

  it("une région inconnue retombe sur son pays, avant ou après la virgule", () => {
    expect(varietyCountryPosition("Vallée inconnue, Inde")).toEqual(varietyCountryPosition("Inde"));
    expect(varietyCountryPosition("Inde, vallée inconnue")).toEqual(varietyCountryPosition("Inde"));
    // Une région connue garde sa propre position.
    expect(varietyCountryPosition("Kerala, Inde")).not.toEqual(varietyCountryPosition("Inde"));
  });

  it("lieu inconnu ou absent : pas de position, plutôt qu'une position fausse", () => {
    expect(varietyCountryPosition("Atlantide")).toBeNull();
    expect(varietyCountryPosition("")).toBeNull();
    expect(varietyCountryPosition(null)).toBeNull();
    expect(varietyCountryPosition(undefined)).toBeNull();
  });

  it("la position ne bouge pas d'un affichage à l'autre : plus de décalage aléatoire", () => {
    expect(varietyCountryPosition("France")).toEqual(varietyCountryPosition("France"));
    const page = source("pages/CarteVarietes.tsx");
    expect(page).not.toMatch(/Math\.random/);
    expect(page).toMatch(/createClusterGroup\(/);
  });

  it("la fenêtre dit que la position est approximative, pour un pays comme pour une région", () => {
    const page = source("pages/CarteVarietes.tsx");
    expect(page).toContain("Position approximative : centre du pays ou de la région indiqués");
    expect(page).not.toContain("centre du pays d'origine");
  });

  it("le regroupement est activé à l'ouverture de la page, et l'interrupteur reste", () => {
    const page = source("pages/CarteVarietes.tsx");
    expect(page).toMatch(/\[clusteringEnabled, setClusteringEnabled\] = useState\(true\)/);
    expect(page).toMatch(/onClick=\{toggleClustering\}/);
  });
});

describe("SourcingHub : pays des fournisseurs", () => {
  it.each(SUPPLIER_COUNTRIES_IN_DATABASE)("« %s », présent dans la base, trouve sa position", country => {
    expectOnGlobe(supplierCountryPosition(country));
  });

  it("chaque entrée de la table se retrouve elle-même", () => {
    for (const [name, position] of Object.entries(SUPPLIER_COUNTRY_COORDINATES)) {
      expect(supplierCountryPosition(name), name).toEqual(position);
    }
  });

  it("variantes d'écriture d'un même pays", () => {
    expect(supplierCountryPosition("États-Unis")).toEqual(supplierCountryPosition("USA"));
    expect(supplierCountryPosition("nepal")).toEqual(supplierCountryPosition("Népal"));
    expect(supplierCountryPosition("Atlantide")).toBeNull();
  });
});

describe("GhostVarietiesExplorer : dernier lieu documenté", () => {
  it.each(GHOST_LOCATIONS_IN_DATABASE)("« %s », présent dans la base, trouve sa position", location => {
    expectOnGlobe(ghostLocationPosition(location));
  });

  it("chaque entrée de la table se retrouve elle-même", () => {
    for (const [name, position] of Object.entries(GHOST_LOCATION_COORDINATES)) {
      expect(ghostLocationPosition(name), name).toEqual(position);
    }
  });

  it("le pays peut s'écrire autrement ; un lieu inconnu n'a pas de position", () => {
    expect(ghostLocationPosition("Virginie, USA")).toEqual(ghostLocationPosition("Virginie, États-Unis"));
    expect(ghostLocationPosition("Atlantide")).toBeNull();
    expect(ghostLocationPosition(null)).toBeNull();
  });
});

describe("les pages lisent la table commune", () => {
  it.each([
    ["pages/CarteVarietes.tsx", "varietyCountryPosition"],
    ["pages/SourcingHub.tsx", "supplierCountryPosition"],
    ["pages/GhostVarietiesExplorer.tsx", "ghostLocationPosition"],
    ["pages/PatrimoineMenace.tsx", "zoneRings"],
  ])("%s passe par %s", (file, helper) => {
    expect(source(file)).toContain(`${helper}(`);
  });
});

describe("PatrimoineMenace : contour des zones", () => {
  it("liste de { lat, lng } : un contour, dans l'ordre", () => {
    expect(zoneRings(ZONE_AS_POINT_LIST)).toEqual([
      [
        [43, 5],
        [44, 5],
        [44, 7],
        [43, 7],
      ],
    ]);
  });

  it.each(ZONE_AS_POLYGON_OBJECTS)("objet Polygon lu comme [latitude, longitude] : $name", ({ coordinates, firstPoint }) => {
    const rings = zoneRings(coordinates);
    expect(rings).toHaveLength(1);
    expect(rings[0]).toHaveLength(coordinates.coordinates[0].length);
    // Pas d'inversion vers la norme GeoJSON : le premier nombre est la latitude.
    expect(rings[0][0]).toEqual([firstPoint.lat, firstPoint.lng]);
  });

  it("Sumatra reste sous l'équateur par endroits, pas au milieu de l'Arctique", () => {
    const [ring] = zoneRings(ZONE_AS_POLYGON_OBJECTS[1].coordinates);
    for (const [lat, lng] of ring) {
      expect(Math.abs(lat)).toBeLessThanOrEqual(10);
      expect(lng).toBeGreaterThanOrEqual(95);
    }
  });

  it("les deux formes arrivent aussi en texte JSON", () => {
    expect(zoneRings(JSON.stringify(ZONE_AS_POINT_LIST))).toEqual(zoneRings(ZONE_AS_POINT_LIST));
    expect(zoneRings(JSON.stringify(ZONE_AS_POLYGON_OBJECTS[0].coordinates))).toEqual(
      zoneRings(ZONE_AS_POLYGON_OBJECTS[0].coordinates)
    );
  });

  it("un polygone troué garde ses deux contours", () => {
    const rings = zoneRings({
      type: "Polygon",
      coordinates: [
        [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]],
        [[4, 4], [6, 4], [6, 6], [4, 4]],
      ],
    });
    expect(rings).toHaveLength(2);
    expect(rings[1][0]).toEqual([4, 4]);
  });

  it("nombres écrits en texte acceptés, points illisibles ou hors du globe écartés", () => {
    expect(zoneRings([{ lat: "43", lng: "5" }, { lat: 44, lng: 5 }, { lat: 44, lng: 7 }, { lat: "x", lng: 7 }, { lat: 95, lng: 7 }])).toEqual([
      [
        [43, 5],
        [44, 5],
        [44, 7],
      ],
    ]);
  });

  it("rien à dessiner : liste vide, pas d'erreur", () => {
    for (const value of [null, undefined, "", "pas du JSON", [], {}, 12, { type: "Polygon" }, { type: "Point", coordinates: [1, 2] }, [{ lat: 1, lng: 1 }]]) {
      expect(zoneRings(value), JSON.stringify(value)).toEqual([]);
    }
  });
});
