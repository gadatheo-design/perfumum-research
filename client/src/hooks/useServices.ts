/**
 * État des services du site (modèle de langage, stockage, géocodage…),
 * lu une fois auprès du serveur (system.services) et gardé cinq minutes.
 *
 *   const ai = useService("llm");
 *   <Button disabled={!ai.available || mutation.isPending}>…</Button>
 *
 * Tant que la réponse n'est pas arrivée, `available` vaut true : un bouton
 * n'est grisé que si l'on sait que la fonction est indisponible. Le serveur
 * refuse de toute façon l'appel (PRECONDITION_FAILED) si elle l'est.
 */
import { trpc } from "@/lib/trpc";

export type ServiceKey = "llm" | "imageGeneration" | "notifications" | "storage" | "maps" | "geocoding";
export type ServiceState = "active" | "disabled" | "unconfigured";

export type ServiceInfo = {
  key: ServiceKey;
  label: string;
  provider: string;
  state: ServiceState;
  detail: string;
  variable: string | null;
};

export function useServices() {
  return trpc.system.services.useQuery(undefined, {
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
}

export function useService(key: ServiceKey): {
  available: boolean;
  isLoading: boolean;
  service: ServiceInfo | undefined;
} {
  const { data, isLoading } = useServices();
  const service = data?.services.find(item => item.key === key) as ServiceInfo | undefined;
  return {
    available: service ? service.state === "active" : true,
    isLoading,
    service,
  };
}

/**
 * Vrai si l'erreur tRPC dit qu'une source externe est injoignable pour le
 * moment (PubChem, Nominatim) : la page l'écrit à la place du contenu, et
 * ne retente pas l'appel.
 */
export function isSourceUnavailableError(error: unknown): boolean {
  return (error as { data?: { code?: string } } | null)?.data?.code === "SERVICE_UNAVAILABLE";
}

/** Vrai si l'erreur tRPC vient d'une fonction désactivée sur l'installation. */
export function isServiceDisabledError(error: unknown): boolean {
  return (error as { data?: { code?: string } } | null)?.data?.code === "PRECONDITION_FAILED";
}
