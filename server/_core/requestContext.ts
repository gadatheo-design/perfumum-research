/**
 * Contexte de la requête HTTP en cours, suivi à travers les appels
 * asynchrones (AsyncLocalStorage).
 *
 * Sert à une chose : que toute ligne de journal écrite pendant le traitement
 * d'une requête porte son identifiant, sans que chaque fonction ait à le
 * recevoir en paramètre. Hors requête (démarrage, tâches de fond), il n'y a
 * pas de contexte et les lignes n'ont pas d'identifiant.
 */
import { AsyncLocalStorage } from "node:async_hooks";

export interface RequestContext {
  requestId: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

export function runWithRequestContext<T>(context: RequestContext, fn: () => T): T {
  return storage.run(context, fn);
}

export function currentRequestId(): string | undefined {
  return storage.getStore()?.requestId;
}
