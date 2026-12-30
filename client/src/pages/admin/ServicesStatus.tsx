/**
 * Administration — État des services.
 *
 * Dit, pour chaque service dont dépend une fonction du site, quel
 * fournisseur est choisi et s'il marche : modèle de langage, génération
 * d'images, notifications, stockage des fichiers, cartes, géocodage.
 * À part, OpenAlex (la source des articles) : clé présente ou non, budget
 * du jour utilisé et restant.
 * Lecture seule : les réglages se changent dans les variables
 * d'environnement de l'hébergeur (docs/DEPLOIEMENT.md), pas ici.
 */
import { CacheStatsWidget } from "@/components/CacheStatsWidget";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useServices, type ServiceInfo, type ServiceState } from "@/hooks/useServices";
import { MAP_TILES, mapTilesHost } from "@/lib/mapTiles";
import { trpc } from "@/lib/trpc";
import { Activity, CheckCircle, CircleSlash, Loader2, TriangleAlert } from "lucide-react";

const STATE_LABEL: Record<ServiceState, string> = {
  active: "Actif",
  disabled: "Désactivé",
  unconfigured: "Non configuré",
};

const STATE_CLASS: Record<ServiceState, string> = {
  active: "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400",
  disabled: "bg-muted text-muted-foreground border-border",
  unconfigured: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
};

function StateIcon({ state }: { state: ServiceState }) {
  if (state === "active") return <CheckCircle className="h-5 w-5 text-green-600" aria-hidden />;
  if (state === "unconfigured") return <TriangleAlert className="h-5 w-5 text-amber-600" aria-hidden />;
  return <CircleSlash className="h-5 w-5 text-muted-foreground" aria-hidden />;
}

function ServiceRow({ service }: { service: ServiceInfo }) {
  return (
    <li className="flex items-start gap-4 py-4" data-service={service.key} data-state={service.state}>
      <div className="mt-0.5">
        <StateIcon state={service.state} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-medium">{service.label}</h2>
          <Badge variant="outline" className={STATE_CLASS[service.state]}>
            {STATE_LABEL[service.state]}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-1">{service.detail}</p>
        {service.key === "maps" && (
          <p className="text-sm text-muted-foreground mt-1">
            Fond de carte de cette construction : <code className="text-xs">{mapTilesHost()}</code>
            {MAP_TILES.isDefault ? " (défaut)" : " (VITE_MAP_TILES_URL)"}.
          </p>
        )}
      </div>
      <dl className="text-right text-xs text-muted-foreground shrink-0">
        <dt className="sr-only">Fournisseur</dt>
        <dd className="font-mono text-foreground">{service.provider}</dd>
        {service.variable && (
          <>
            <dt className="sr-only">Variable</dt>
            <dd className="font-mono mt-1">{service.variable}</dd>
          </>
        )}
      </dl>
    </li>
  );
}

/** Un montant en dollars, à quatre décimales : un appel de liste coûte 0,0001 $. */
function usd(value: number | null | undefined): string {
  if (value === null || value === undefined) return "non communiqué";
  return `${value.toLocaleString("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 4 })} $`;
}

/**
 * OpenAlex : la clé, le débit, le budget du jour. Lu une fois à l'ouverture de la page, sans
 * nouvelle tentative : c'est une source externe.
 */
function OpenAlexCard() {
  const { data, isLoading, error } = trpc.system.openAlex.useQuery(undefined, {
    retry: false,
    refetchOnWindowFocus: false,
  });
  return (
    <Card className="mt-6" data-service="openalex">
      <CardHeader>
        <CardTitle className="text-lg">OpenAlex</CardTitle>
        <CardDescription>
          La source des articles : recherche, lecture par DOI, résumés. Tous les appels passent par un seul client, qui
          borne le débit, garde les réponses en mémoire et suit le budget du jour.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading && (
          <div className="flex items-center gap-2 text-muted-foreground py-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
          </div>
        )}
        {error && <p className="text-sm text-destructive">État d'OpenAlex illisible : {error.message}</p>}
        {data && (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
            <div>
              <dt className="text-muted-foreground">Clé (OPENALEX_API_KEY)</dt>
              <dd className="font-medium" data-openalex="cle" data-cle={data.keyPresent ? "presente" : "absente"}>
                {data.keyPresent ? "Présente" : "Absente — usage léger, sans clé"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Débit du client</dt>
              <dd className="font-medium">{data.requestsPerSecond} requêtes par seconde au plus</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Budget du jour utilisé</dt>
              <dd className="font-medium" data-openalex="utilise">
                {data.budget ? usd(data.budget.usedUsd) : "inconnu"}
              </dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Budget du jour restant</dt>
              <dd className="font-medium" data-openalex="restant">
                {data.budget
                  ? `${usd(data.budget.remainingUsd)}${data.budget.limitUsd !== null ? ` sur ${usd(data.budget.limitUsd)}` : ""}`
                  : "inconnu"}
              </dd>
            </div>
            <div className="sm:col-span-2 text-muted-foreground">
              {data.error ? (
                <p role="alert" className="text-amber-700 dark:text-amber-400">
                  {data.error}
                </p>
              ) : data.budget ? (
                <p>
                  {data.budget.source === "/rate-limit"
                    ? "Lu à l'instant auprès d'OpenAlex (/rate-limit, sans coût)."
                    : "D'après les en-têtes de la dernière réponse d'OpenAlex : sans clé, /rate-limit ne répond pas."}{" "}
                  Remise à zéro : {new Date(data.budget.resetsAt).toLocaleString("fr-FR", { timeZone: "UTC" })} (UTC).
                </p>
              ) : (
                <p>
                  {data.keyPresent
                    ? "Budget non lu."
                    : "Aucun appel à OpenAlex depuis le démarrage du serveur : le budget sera connu après le premier. Sans clé, /rate-limit ne répond pas."}
                </p>
              )}
              <p className="mt-1">
                Sous {usd(data.publicMinBudgetUsd)} restants, une page publique répond depuis le cache ou annonce que la
                source est indisponible (OPENALEX_PUBLIC_MIN_BUDGET_USD). Réponses gardées en mémoire :{" "}
                {data.cacheEntries}.
              </p>
            </div>
          </dl>
        )}
      </CardContent>
    </Card>
  );
}

export default function ServicesStatus() {
  const { data, isLoading, error } = useServices();

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-4xl">
        <Breadcrumbs customItems={[{ label: "Administration", path: "/admin" }, { label: "État des services" }]} />

        <div className="mb-8">
          <div className="flex items-center gap-3 mb-2">
            <Activity className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">État des services</h1>
          </div>
          <p className="text-muted-foreground">
            Ce dont dépendent certaines fonctions du site, et ce qui est en service sur cette installation. Une fonction
            désactivée grise ses boutons et l'annonce par un bandeau ; le reste du site fonctionne.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Fournisseurs</CardTitle>
            <CardDescription>
              {data ? (
                <>
                  Mode d'exécution : <code className="text-xs">{data.platform}</code>. Les réglages se changent dans les
                  variables d'environnement de l'hébergeur, puis par un redéploiement.
                </>
              ) : (
                "Lecture de l'état des services."
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading && (
              <div className="flex items-center gap-2 text-muted-foreground py-6">
                <Loader2 className="h-4 w-4 animate-spin" /> Chargement…
              </div>
            )}
            {error && <p className="text-sm text-destructive py-6">État des services illisible : {error.message}</p>}
            {data && (
              <ul className="divide-y">
                {(data.services as ServiceInfo[]).map(service => (
                  <ServiceRow key={service.key} service={service} />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <OpenAlexCard />

        {/* Lot D2a : le cache vient de l'ancienne page « Gestion du projet ». */}
        <div className="mt-6" id="cache">
          <CacheStatsWidget />
        </div>
      </div>
    </div>
  );
}
