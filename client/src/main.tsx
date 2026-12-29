import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from '@shared/const';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { getLoginUrl } from "./const";
import { BreadcrumbProvider } from "@/contexts/BreadcrumbContext";
import "./index.css";
import "./mobile-touch.css";
import { Toaster } from "@/components/ui/sonner";
import { initializeAnalytics } from "@/lib/analytics";

// Initialize Google Analytics if measurement ID is provided
const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID;
if (measurementId) {
  initializeAnalytics(measurementId);
}

const queryClient = new QueryClient();

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  window.location.href = getLoginUrl();
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const trpcClient = trpc.createClient({
  links: [
    httpBatchLink({
      url: "/api/trpc",
      transformer: superjson,
      fetch(input, init) {
        return globalThis.fetch(input, {
          ...(init ?? {}),
          credentials: "include",
        });
      },
    }),
  ],
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <BreadcrumbProvider>
        <App />
        <Toaster position="bottom-right" />
      </BreadcrumbProvider>
    </trpc.Provider>
  </QueryClientProvider>
);

// Service Worker avec stratégie Network First
if ('serviceWorker' in navigator) {
  // Lue avant l'inscription : à la première visite, aucun service worker ne tient encore la page.
  let dejaTenue = navigator.serviceWorker.controller !== null;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((registration) => {
        if (import.meta.env.DEV) console.debug('[PWA] Service Worker v2 registered:', registration.scope);
        
        // Vérifier les mises à jour toutes les 30 minutes
        setInterval(() => {
          registration.update();
        }, 30 * 60 * 1000);
        
        // Gérer les mises à jour du Service Worker
        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (newWorker) {
            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                // Nouvelle version disponible
                if (import.meta.env.DEV) console.debug('[PWA] New version available. Refresh to update.');
                // Optionnel : afficher une notification à l'utilisateur
                if (confirm('Une nouvelle version de PERFUMUM est disponible. Voulez-vous actualiser ?')) {
                  newWorker.postMessage({ type: 'SKIP_WAITING' });
                  window.location.reload();
                }
              }
            });
          }
        });
      })
      .catch((error) => {
        console.error('[PWA] Service Worker registration failed:', error);
      });
    
    // Un service worker qui en remplace un autre recharge la page ; le premier installé, non : ce qui est
    // déjà tapé serait perdu, et la page vient d'arriver du réseau.
    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!dejaTenue) {
        dejaTenue = true;
        return;
      }
      if (!refreshing) {
        refreshing = true;
        window.location.reload();
      }
    });
  });
}
