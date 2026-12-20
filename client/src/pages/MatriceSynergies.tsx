import { useState } from "react";
import { useAllMolecules } from "@/hooks/useAllPages";
import { Header } from "@/components/layout/Header";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Footer } from "@/components/layout/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { trpc } from "@/lib/trpc";
import { Network, Info, Filter } from "lucide-react";
import { CLE_TYPE_NON_PRECISE, TYPES_SYNERGIE, cleTypeSynergie, libelleTypeSynergie } from "@shared/typeSynergie";

/**
 * Lot N4 : la matrice lit molecule_synergies (terpene_synergies y a été reportée). Elle ne montre
 * plus de note de compatibilité (0 à 100, rouge, jaune, vert) : chaque cellule dit le type de la
 * synergie documentée, ou « type non précisé », et la fenêtre de détail sa description.
 */

/** Les clés de filtre : chaque type, puis les synergies sans type. */
const CLES_DE_TYPE = [...TYPES_SYNERGIE, CLE_TYPE_NON_PRECISE];

type SynergieDeLaMatrice = {
  type: string | null;
  description: string;
  chemicalMechanism: string | null;
  applications: string | null;
};

export default function MatriceSynergies() {
  const [selectedPair, setSelectedPair] = useState<{
    terpene1: string;
    terpene2: string;
    synergy: SynergieDeLaMatrice | null;
  } | null>(null);
  const [filterType, setFilterType] = useState<string>("all");
  
  // Charger tous les terpènes avec profils radar
  const { data: allMolecules } = useAllMolecules({ fields: ["name", "family", "olfactiveProfile", "notes", "radarIntensity", "radarFreshness", "radarWarmth", "radarSweetness", "radarSpiciness", "radarEarthiness", "smiles"] });
  const { data: allSynergies } = trpc.terpeneSynergies.listAll.useQuery();
  
  const terpenes = allMolecules?.filter(m => 
    m.family?.toLowerCase().includes('terpène') && 
    (m.radarIntensity || m.radarFreshness)
  ).slice(0, 7) || [];
  
  // Un style fixe : une cellule avec une synergie documentée, une cellule sans (aucune note).
  const getColorClass = (synergy: SynergieDeLaMatrice | null) =>
    synergy
      ? "bg-primary/10 hover:bg-primary/20 border-primary/30"
      : "bg-muted/50 hover:bg-muted border-border";
  
  const getSynergy = (t1Id: number, t2Id: number): SynergieDeLaMatrice | null => {
    if (t1Id === t2Id) return null;
    const synergy = allSynergies?.find(s => 
      (s.molecule1Id === t1Id && s.molecule2Id === t2Id) ||
      (s.molecule1Id === t2Id && s.molecule2Id === t1Id)
    );
    return synergy ?? null;
  };
  
  const handleCellClick = (t1: typeof terpenes[0], t2: typeof terpenes[0]) => {
    if (t1.id === t2.id) return;
    setSelectedPair({
      terpene1: t1.name,
      terpene2: t2.name,
      synergy: getSynergy(t1.id, t2.id),
    });
  };
  
  const shouldShowCell = (synergy: SynergieDeLaMatrice | null): boolean => {
    if (filterType === "all") return true;
    return !!synergy && cleTypeSynergie(synergy.type) === filterType;
  };
  
  // Nombre de synergies par type (les synergies sans type comptées à part)
  const stats = CLES_DE_TYPE.map(cle => ({
    cle,
    count: allSynergies?.filter(s => cleTypeSynergie(s.type) === cle).length || 0,
  }));
  
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Breadcrumbs />
      <Header />
      
      <main className="flex-1 container mx-auto py-8 space-y-6">
        <div>
          <h1 className="text-4xl font-bold mb-2">Matrice de Synergies Terpéniques</h1>
          <p className="text-muted-foreground">
            Tableau interactif des synergies documentées entre 7 terpènes principaux
          </p>
        </div>
        
        {/* Statistiques et filtres */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Network className="w-5 h-5" />
                Statistiques Synergies
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {stats.map(({ cle, count }) => (
                <div key={cle} className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 rounded bg-primary/10 border border-primary/30"></div>
                    <span className="text-sm">{libelleTypeSynergie(cle)}</span>
                  </div>
                  <Badge variant="secondary">{count}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
          
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Filter className="w-5 h-5" />
                Filtrer par type
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant={filterType === "all" ? "default" : "outline"}
                  onClick={() => setFilterType("all")}
                  className="w-full"
                >
                  Toutes
                </Button>
                {CLES_DE_TYPE.map(cle => (
                  <Button
                    key={cle}
                    variant={filterType === cle ? "default" : "outline"}
                    onClick={() => setFilterType(cle)}
                    className="w-full"
                  >
                    {libelleTypeSynergie(cle)}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
        
        {/* Matrice 7x7 */}
        <Card>
          <CardHeader>
            <CardTitle>Matrice Interactive</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    <th className="p-2 border border-border bg-muted/50"></th>
                    {terpenes.map(t => (
                      <th key={t.id} className="p-2 border border-border bg-muted/50 text-xs font-semibold text-center min-w-[80px]">
                        <div className="rotate-0 whitespace-nowrap">{t.name}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {terpenes.map(t1 => (
                    <tr key={t1.id}>
                      <td className="p-2 border border-border bg-muted/50 text-xs font-semibold whitespace-nowrap">
                        {t1.name}
                      </td>
                      {terpenes.map(t2 => {
                        const synergy = getSynergy(t1.id, t2.id);
                        const isVisible = shouldShowCell(synergy);
                        const isDiagonal = t1.id === t2.id;
                        
                        return (
                          <td
                            key={t2.id}
                            className={`p-2 border border-border text-center cursor-pointer transition-all ${
                              isDiagonal 
                                ? 'bg-muted/30' 
                                : isVisible
                                ? getColorClass(synergy)
                                : 'bg-muted/10 opacity-30'
                            }`}
                            onClick={() => !isDiagonal && handleCellClick(t1, t2)}
                          >
                            {isDiagonal ? (
                              <span className="text-muted-foreground text-xs">—</span>
                            ) : synergy ? (
                              <span className="text-xs font-medium">{libelleTypeSynergie(synergy.type)}</span>
                            ) : (
                              <span className="text-muted-foreground text-xs">aucune</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            
            <div className="mt-4 p-4 bg-muted/50 rounded-lg">
              <div className="flex items-start gap-2">
                <Info className="w-5 h-5 text-muted-foreground mt-0.5" />
                <div className="text-sm text-muted-foreground space-y-1">
                  <p>• <strong>Cliquez sur une cellule</strong> pour voir les détails de la synergie</p>
                  <p>• Chaque cellule donne le type de la synergie documentée, ou « type non précisé » ; « aucune » : pas de synergie documentée</p>
                  <p>• La diagonale (—) représente un terpène avec lui-même (non applicable)</p>
                  <p>• Utilisez les filtres pour isoler un type de synergie</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
      
      <Footer />
      
      {/* Modal détails synergie */}
      <Dialog open={!!selectedPair} onOpenChange={() => setSelectedPair(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl">
              {selectedPair?.terpene1} + {selectedPair?.terpene2}
            </DialogTitle>
            <DialogDescription>
              Détails de la synergie terpénique
            </DialogDescription>
          </DialogHeader>
          
          {/* Lot N4 : le type et la description de la synergie ; plus de note ni de recommandations
              tirées d'une note. Mécanisme et applications : seulement s'ils sont dans la base. */}
          {selectedPair && (
            selectedPair.synergy ? (
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <Badge variant="secondary" className="text-base px-4 py-2">
                    {libelleTypeSynergie(selectedPair.synergy.type)}
                  </Badge>
                </div>
                
                <div className="p-4 bg-muted/50 rounded-lg">
                  <h4 className="font-semibold mb-2">Description</h4>
                  <p className="text-sm leading-relaxed">{selectedPair.synergy.description}</p>
                </div>
                
                {selectedPair.synergy.chemicalMechanism && (
                  <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
                    <h4 className="font-semibold mb-2 text-sm">Mécanisme chimique</h4>
                    <p className="text-sm text-muted-foreground">{selectedPair.synergy.chemicalMechanism}</p>
                  </div>
                )}
                
                {selectedPair.synergy.applications && (
                  <div className="p-4 bg-primary/5 rounded-lg border border-primary/20">
                    <h4 className="font-semibold mb-2 text-sm">Applications</h4>
                    <p className="text-sm text-muted-foreground">{selectedPair.synergy.applications}</p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 bg-muted/50 rounded-lg">
                <p className="text-sm text-muted-foreground">Aucune synergie documentée entre ces deux molécules.</p>
              </div>
            )
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
