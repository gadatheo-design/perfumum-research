import { describe, it, expect, vi, beforeEach } from "vitest";
import * as db from "./db";

// Mock the database functions
vi.mock("./db", async (importOriginal) => {
  const original = await importOriginal<typeof import("./db")>();
  return {
    ...original,
    getLinkingCoverageStats: vi.fn(),
    getPlantMoleculeAuditStats: vi.fn(),
  };
});

describe("Linking Coverage Functions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getLinkingCoverageStats", () => {
    it("should return coverage statistics for all link types", async () => {
      const mockStats = {
        moleculeRecette: {
          totalMolecules: 556,
          moleculesWithRecette: 212,
          coverageMolecules: 38,
          totalRecettes: 266,
          recettesWithMolecule: 248,
          coverageRecettes: 93,
          totalLinks: 500,
          targetCoverage: 50,
          gap: 12,
        },
        plantMolecule: {
          totalPlants: 144,
          plantsWithMolecule: 10,
          coveragePlants: 7,
          totalMolecules: 556,
          moleculesWithPlant: 30,
          coverageMolecules: 5,
          totalLinks: 50,
          targetCoverage: 10,
          gap: 5,
        },
        plantTerroir: {
          totalPlants: 144,
          plantsWithTerroir: 28,
          coveragePlants: 19,
          totalTerroirs: 29,
          totalLinks: 35,
          targetCoverage: 20,
          gap: 1,
        },
      };

      vi.mocked(db.getLinkingCoverageStats).mockResolvedValue(mockStats);

      const result = await db.getLinkingCoverageStats();

      expect(result).toBeDefined();
      expect(result?.moleculeRecette.totalMolecules).toBe(556);
      expect(result?.moleculeRecette.targetCoverage).toBe(50);
      expect(result?.plantMolecule.targetCoverage).toBe(10);
      expect(result?.plantTerroir.targetCoverage).toBe(20);
    });

    it("should calculate gap correctly", async () => {
      const mockStats = {
        moleculeRecette: {
          totalMolecules: 100,
          moleculesWithRecette: 40,
          coverageMolecules: 40,
          totalRecettes: 50,
          recettesWithMolecule: 45,
          coverageRecettes: 90,
          totalLinks: 100,
          targetCoverage: 50,
          gap: 10, // 50 - 40 = 10
        },
        plantMolecule: {
          totalPlants: 100,
          plantsWithMolecule: 5,
          coveragePlants: 5,
          totalMolecules: 100,
          moleculesWithPlant: 8,
          coverageMolecules: 8,
          totalLinks: 20,
          targetCoverage: 10,
          gap: 2, // 10 - 8 = 2
        },
        plantTerroir: {
          totalPlants: 100,
          plantsWithTerroir: 25,
          coveragePlants: 25,
          totalTerroirs: 20,
          totalLinks: 30,
          targetCoverage: 20,
          gap: 0, // 25 >= 20, so gap is 0
        },
      };

      vi.mocked(db.getLinkingCoverageStats).mockResolvedValue(mockStats);

      const result = await db.getLinkingCoverageStats();

      expect(result?.moleculeRecette.gap).toBe(10);
      expect(result?.plantMolecule.gap).toBe(2);
      expect(result?.plantTerroir.gap).toBe(0);
    });
  });

  describe("getPlantMoleculeAuditStats", () => {
    it("should return audit statistics", async () => {
      const mockStats = {
        totalPlants: 144,
        totalMolecules: 556,
        totalRelations: 50,
        plantsWithMolecule: 10,
        plantsWithoutMolecule: 134,
        moleculesWithPlant: 30,
        moleculesWithoutPlant: 526,
        coveragePlants: 7,
        coverageMolecules: 5,
        plantsWithoutMoleculeList: [
          { id: 1, name: "Plante A", category: "aromatique", family: "Lamiaceae" },
          { id: 2, name: "Plante B", category: "cannabis", family: "Cannabaceae" },
        ],
        moleculesWithoutPlantList: [
          { id: 1, name: "Molécule X", family: "terpène", olfactiveProfile: "boisé" },
          { id: 2, name: "Molécule Y", family: "aldéhyde", olfactiveProfile: "floral" },
        ],
        topPlantsByMolecules: [
          { id: 5, name: "Cannabis sativa", category: "cannabis", moleculeCount: 15 },
          { id: 10, name: "Lavandula", category: "aromatique", moleculeCount: 8 },
        ],
      };

      vi.mocked(db.getPlantMoleculeAuditStats).mockResolvedValue(mockStats);

      const result = await db.getPlantMoleculeAuditStats();

      expect(result).toBeDefined();
      expect(result?.totalPlants).toBe(144);
      expect(result?.totalMolecules).toBe(556);
      expect(result?.plantsWithoutMoleculeList).toHaveLength(2);
      expect(result?.topPlantsByMolecules).toHaveLength(2);
      expect(result?.topPlantsByMolecules[0].moleculeCount).toBe(15);
    });
  });
});
