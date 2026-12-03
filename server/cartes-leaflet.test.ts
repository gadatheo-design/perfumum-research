/**
 * Cartes (lot A, étape 1) : Leaflet partout, plus rien de Google ni du
 * relais Manus côté navigateur, et un fond de carte réglable.
 *
 * Lecture du code et du réglage seulement ; le rendu réel de chaque carte
 * est vérifié dans un navigateur par server/standalone-garde-fou.test.ts.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAP_ATTRIBUTION,
  DEFAULT_MAP_TILES_URL,
  isValidTilesUrl,
  mapTilesHost,
  resolveMapTiles,
} from "../client/src/lib/mapTiles";

const root = path.resolve(import.meta.dirname, "..");
const clientSrc = path.join(root, "client", "src");

function collect(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) collect(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

const rel = (file: string) => path.relative(root, file).split(path.sep).join("/");

/** Les 13 fichiers qui affichaient Google Maps par l'ancien Map.tsx. */
const MAP_FILES = [
  "client/src/components/TerroirMap.tsx",
  "client/src/components/TerroirsMap.tsx",
  "client/src/components/content/CarteContent.tsx",
  "client/src/pages/CarteTerroirsRecherche.tsx",
  "client/src/pages/CarteVarietes.tsx",
  "client/src/pages/CarteInteractiveTerroirs.tsx",
  "client/src/pages/CartePlantesGPS.tsx",
  "client/src/pages/admin/EuropeanaMap.tsx",
  "client/src/pages/CarteOrigines.tsx",
  "client/src/pages/SourcingHub.tsx",
  "client/src/pages/CarteTerroirsPlantes.tsx",
  "client/src/pages/PatrimoineMenace.tsx",
  "client/src/pages/GhostVarietiesExplorer.tsx",
];

describe("fond de carte", () => {
  it("par défaut : tuiles standard d'OpenStreetMap, avec l'attribution exigée", () => {
    const tiles = resolveMapTiles({});
    expect(tiles.url).toBe("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(tiles.url).toBe(DEFAULT_MAP_TILES_URL);
    expect(tiles.isDefault).toBe(true);
    // Politique d'usage des tuiles : « © OpenStreetMap contributors », avec
    // un lien vers la page de licence.
    expect(tiles.attribution).toContain("OpenStreetMap</a> contributors");
    expect(tiles.attribution).toContain('href="https://www.openstreetmap.org/copyright"');
    expect(tiles.maxZoom).toBe(19);
  });

  it("VITE_MAP_TILES_URL et VITE_MAP_ATTRIBUTION changent de fournisseur", () => {
    const tiles = resolveMapTiles({
      VITE_MAP_TILES_URL: " https://tuiles.exemple.test/{z}/{x}/{y}.png ",
      VITE_MAP_ATTRIBUTION: "© Exemple",
    });
    expect(tiles.url).toBe("https://tuiles.exemple.test/{z}/{x}/{y}.png");
    expect(tiles.attribution).toBe("© Exemple");
    expect(tiles.isDefault).toBe(false);
    expect(mapTilesHost(tiles)).toBe("tuiles.exemple.test");
  });

  it("une adresse changée sans attribution garde celle d'OpenStreetMap", () => {
    const tiles = resolveMapTiles({ VITE_MAP_TILES_URL: "https://{s}.tuiles.exemple.test/{z}/{x}/{y}{r}.png" });
    expect(tiles.attribution).toBe(DEFAULT_MAP_ATTRIBUTION);
    expect(mapTilesHost(tiles)).toBe("tuiles.exemple.test");
  });

  it("une adresse inutilisable est ignorée", () => {
    for (const bad of ["", "   ", "tuiles.exemple.test/{z}/{x}/{y}.png", "https://tuiles.exemple.test/carte.png", "javascript:alert(1)//{z}{x}{y}"]) {
      expect(isValidTilesUrl(bad), bad).toBe(false);
      expect(resolveMapTiles({ VITE_MAP_TILES_URL: bad }).url).toBe(DEFAULT_MAP_TILES_URL);
    }
  });

  it("l'adresse des tuiles n'est écrite qu'à un endroit", () => {
    const offenders = collect(clientSrc)
      .filter(file => rel(file) !== "client/src/lib/mapTiles.ts")
      .filter(file => /tile\.openstreetmap\.org|basemaps\.cartocdn\.com|L\.tileLayer\(\s*["'`]/.test(fs.readFileSync(file, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });
});

describe("plus de Google Maps ni de relais Manus dans le client", () => {
  const files = collect(clientSrc);

  it("aucune lecture de VITE_FRONTEND_FORGE_*, aucune adresse du relais", () => {
    const offenders = files
      .filter(file => /VITE_FRONTEND_FORGE|forge\.butterfly-effect|forge\.manus/.test(fs.readFileSync(file, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("aucune API Google Maps", () => {
    const offenders = files
      .filter(file => /google\.maps|@googlemaps\/|window\.google\b|maps\/api\/js/.test(fs.readFileSync(file, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("Map.tsx a disparu et plus rien ne l'importe", () => {
    expect(fs.existsSync(path.join(clientSrc, "components", "Map.tsx"))).toBe(false);
    const offenders = files
      .filter(file => /from\s+["'](@\/components\/Map|\.\/Map|\.\.\/Map|\.\.\/components\/Map)["']/.test(fs.readFileSync(file, "utf8")))
      .map(rel);
    expect(offenders).toEqual([]);
  });

  it("les 13 fichiers de carte existent toujours et passent par Leaflet", () => {
    for (const file of MAP_FILES) {
      const full = path.join(root, file);
      expect(fs.existsSync(full), file).toBe(true);
      expect(fs.readFileSync(full, "utf8"), file).toMatch(/@\/components\/LeafletMap|\.\/LeafletMap/);
    }
  });

  it("les paquets Google ne sont plus des dépendances", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    expect(Object.keys(all).filter(name => /google.*maps|googlemaps/.test(name))).toEqual([]);
    expect(all.leaflet).toBeTruthy();
    expect(all["leaflet.markercluster"]).toBeTruthy();
  });

  it("les exemples de configuration et l'intégration continue ne citent plus les variables du relais", () => {
    const offenders = [".env.example", ".env.docker.example", ".env.manus.example", ".github/workflows/main.yml", "Dockerfile"]
      .filter(file => fs.existsSync(path.join(root, file)))
      .filter(file => /VITE_FRONTEND_FORGE/.test(fs.readFileSync(path.join(root, file), "utf8")));
    expect(offenders).toEqual([]);
  });
});
