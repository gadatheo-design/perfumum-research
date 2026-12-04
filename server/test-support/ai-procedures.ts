/**
 * Les procédures qui appellent le modèle de langage, avec le plus petit
 * argument que leur validation accepte. Partagé par server/ai-disabled.test.ts
 * (appel direct) et server/standalone-garde-fou.test.ts (appel HTTP).
 *
 * Ajouter ici toute nouvelle procédure qui appelle `invokeLLM` :
 * server/ai-disabled.test.ts compte les appels dans le code et échoue si
 * cette liste est en retard.
 */
export type AiProcedure = { path: string; type: "query" | "mutation"; input: unknown };

export const AI_PROCEDURES: AiProcedure[] = [
  { path: "ai.classifyMolecule", type: "mutation", input: { name: "linalol" } },
  { path: "ai.classifyMoleculesBatch", type: "mutation", input: [{ id: 1, name: "linalol" }] },
  { path: "ai.suggestOlfactiveProfile", type: "mutation", input: { name: "linalol" } },
  { path: "ai.classifyMoleculesBatchEnhanced", type: "mutation", input: { moleculeIds: [1] } },
  { path: "ai.classifyAllUnclassified", type: "mutation", input: {} },
  { path: "aiEnrichMolecule.preview", type: "query", input: { id: 1 } },
  { path: "aiEnrichMolecule.enrich", type: "mutation", input: { id: 1 } },
  { path: "aiEnrichPlant.enrich", type: "mutation", input: { plantId: 1 } },
  { path: "aiEnrichPlant.preview", type: "mutation", input: { plantId: 1 } },
  { path: "aiEnrichRawMaterial.enrich", type: "mutation", input: { rawMaterialId: 1 } },
  { path: "aiEnrichRawMaterial.preview", type: "mutation", input: { rawMaterialId: 1 } },
  { path: "bibliography.autoLinkByLLM", type: "mutation", input: {} },
];
