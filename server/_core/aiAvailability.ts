/**
 * Disponibilité des fonctions d'IA (modèle de langage).
 *
 * Toute procédure qui appelle `invokeLLM` commence par
 * `assertLlmAvailable()`. Sans fournisseur, elle répond par une erreur tRPC
 * typée (PRECONDITION_FAILED, HTTP 412) que l'interface sait reconnaître,
 * au lieu de l'erreur 500 que levait `invokeLLM`.
 *
 * server/ai-disabled.test.ts vérifie que chaque fichier qui appelle
 * `invokeLLM` passe par cette garde.
 */
import { TRPCError } from "@trpc/server";
import { getLlmProvider } from "./llm";

export const AI_DISABLED_MESSAGE = "Fonction d'IA désactivée sur cette installation";
export const AI_UNCONFIGURED_MESSAGE = "Fonction d'IA non configurée sur cette installation";

export type AiAvailability =
  | { available: true; provider: string; model: string }
  | { available: false; provider: string; reason: "disabled" | "unconfigured"; message: string };

export function getLlmAvailability(): AiAvailability {
  const provider = getLlmProvider();
  if (provider.name === "disabled") {
    return { available: false, provider: provider.name, reason: "disabled", message: AI_DISABLED_MESSAGE };
  }
  if (!provider.apiKey) {
    // Fournisseur choisi mais sans clé : l'appel échouerait de toute façon.
    return { available: false, provider: provider.name, reason: "unconfigured", message: AI_UNCONFIGURED_MESSAGE };
  }
  return { available: true, provider: provider.name, model: provider.model };
}

/** À appeler en première ligne de toute procédure qui utilise le modèle de langage. */
export function assertLlmAvailable(): void {
  const availability = getLlmAvailability();
  if (!availability.available) {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: availability.message });
  }
}
