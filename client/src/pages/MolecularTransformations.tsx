// @ts-nocheck
import { useState } from "react";
import { useLocation, useSearch } from "wouter";
import { useEffect } from "react";
// Lot E, étape 2 (06.12.2026) : la page est publique. Elle rendait DashboardLayout, qui exige une session.
import { PageOuverte } from "@/components/PageOuverte";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Flame, ArrowRight, Thermometer, FlaskConical, Plus, Search, BarChart3 } from "lucide-react";
import TransformationChainGraph from "@/components/TransformationChainGraph";
import { SigleProvenance } from "@/components/SigleProvenance";

// Transformation type labels and colors
const transformationTypes: Record<string, { label: string; color: string; icon: string }> = {
  pyrolysis: { label: "Pyrolyse", color: "bg-orange-500", icon: "🔥" },
  oxidation: { label: "Oxydation", color: "bg-blue-500", icon: "💨" },
  isomerization: { label: "Isomérisation", color: "bg-purple-500", icon: "🔄" },
  dehydration: { label: "Déshydratation", color: "bg-yellow-500", icon: "💧" },
  cyclization: { label: "Cyclisation", color: "bg-green-500", icon: "⭕" },
  ring_opening: { label: "Ouverture de cycle", color: "bg-red-500", icon: "🔓" },
  polymerization: { label: "Polymérisation", color: "bg-indigo-500", icon: "🔗" },
  degradation: { label: "Dégradation", color: "bg-gray-500", icon: "📉" },
  maillard: { label: "Réaction de Maillard", color: "bg-amber-600", icon: "🍞" },
  caramelization: { label: "Caramélisation", color: "bg-amber-400", icon: "🍯" },
  other: { label: "Autre", color: "bg-slate-500", icon: "❓" },
};

// Relevance context labels
const relevanceContexts: Record<string, string> = {
  tobacco_combustion: "Combustion du tabac",
  tobacco_heating: "Chauffage du tabac",
  incense_burning: "Combustion d'encens",
  essential_oil_distillation: "Distillation d'huiles essentielles",
  perfume_aging: "Vieillissement de parfum",
  food_cooking: "Cuisson alimentaire",
  industrial_process: "Processus industriel",
  natural_degradation: "Dégradation naturelle",
  other: "Autre",
};

export default function MolecularTransformations() {
  const searchString = useSearch();
  const [, setLocation] = useLocation();
  
  // Parse URL parameters
  const urlParams = new URLSearchParams(searchString);
  const initialMolecule = urlParams.get('molecule') || '';
  const initialMode = urlParams.get('mode') || '';
  
  const [searchTerm, setSearchTerm] = useState("");
  const [transformationType, setTransformationType] = useState("all");
  const [relevanceContext, setRelevanceContext] = useState("all");
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(initialMode === 'cascade' ? 'graph' : 'list');
  const [graphMoleculeFilter, setGraphMoleculeFilter] = useState(initialMolecule);
  const [cascadeMode, setCascadeMode] = useState(initialMode === 'cascade');
  
  // Effect to handle URL parameters on mount
  useEffect(() => {
    if (initialMolecule) {
      setGraphMoleculeFilter(initialMolecule);
    }
    if (initialMode === 'cascade') {
      setActiveTab('graph');
      setCascadeMode(true);
    }
  }, [initialMolecule, initialMode]);

  // Form state for new transformation
  const [newTransformation, setNewTransformation] = useState({
    sourceMoleculeName: "",
    productMoleculeName: "",
    transformationType: "pyrolysis" as const,
    temperatureMin: undefined as number | undefined,
    temperatureMax: undefined as number | undefined,
    temperatureOptimal: undefined as number | undefined,
    yieldPercent: undefined as number | undefined,
    olfactoryChangeDescription: "",
    sourceOlfactoryNotes: "",
    productOlfactoryNotes: "",
    relevanceContext: "tobacco_combustion" as const,
    sourceReference: "",
    notes: "",
  });

  // Fetch transformations
  const { data: transformationsData, isLoading, refetch } = trpc.research.getMolecularTransformations.useQuery({
    transformationType: transformationType === "all" ? undefined : transformationType,
    relevanceContext: relevanceContext === "all" ? undefined : relevanceContext,
    sourceMoleculeName: searchTerm || undefined,
    limit: 100,
  });

  // Fetch stats
  const { data: statsData } = trpc.research.getMolecularTransformationStats.useQuery();

  // Fetch type distribution
  const { data: distributionData } = trpc.research.getTransformationTypesDistribution.useQuery();

  const { user } = useAuth();
  const isAdmin = user?.role === "admin";

  // Create mutation
  const createMutation = trpc.research.createMolecularTransformation.useMutation({
    onSuccess: () => {
      setIsAddDialogOpen(false);
      refetch();
      setNewTransformation({
        sourceMoleculeName: "",
        productMoleculeName: "",
        transformationType: "pyrolysis",
        temperatureMin: undefined,
        temperatureMax: undefined,
        temperatureOptimal: undefined,
        yieldPercent: undefined,
        olfactoryChangeDescription: "",
        sourceOlfactoryNotes: "",
        productOlfactoryNotes: "",
        relevanceContext: "tobacco_combustion",
        sourceReference: "",
        notes: "",
      });
    },
  });

  const transformations = transformationsData?.data || [];
  // Stats peut être un tableau ou un objet selon la réponse de l'API
  const rawStats = statsData?.stats;
  const stats = Array.isArray(rawStats) ? rawStats[0] : rawStats;

  return (
    <PageOuverte>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight flex items-center gap-2">
              <Flame className="h-8 w-8 text-orange-500" />
              Transformations Moléculaires
            </h1>
            <p className="text-muted-foreground mt-1">
              Documentation des transformations par pyrolyse, oxydation et autres processus thermiques
            </p>
          </div>
          {/* Lot E, étape 2 : l'ajout est réservé à l'administrateur (research.createMolecularTransformation) ;
              son bouton ne s'affiche qu'à lui. Le serveur le vérifie de toute façon. */}
          {isAdmin && (
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                Ajouter une transformation
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Nouvelle transformation moléculaire</DialogTitle>
                <DialogDescription>
                  Documentez une transformation chimique par pyrolyse ou autre processus
                </DialogDescription>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="source">Molécule source</Label>
                    <Input
                      id="source"
                      placeholder="ex: Limonène"
                      value={newTransformation.sourceMoleculeName}
                      onChange={(e) => setNewTransformation({ ...newTransformation, sourceMoleculeName: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="product">Molécule produite</Label>
                    <Input
                      id="product"
                      placeholder="ex: p-Cymène"
                      value={newTransformation.productMoleculeName}
                      onChange={(e) => setNewTransformation({ ...newTransformation, productMoleculeName: e.target.value })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Type de transformation</Label>
                    <Select
                      value={newTransformation.transformationType}
                      onValueChange={(v) => setNewTransformation({ ...newTransformation, transformationType: v as any })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(transformationTypes).map(([key, { label, icon }]) => (
                          <SelectItem key={key} value={key}>
                            {icon} {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Contexte d'application</Label>
                    <Select
                      value={newTransformation.relevanceContext}
                      onValueChange={(v) => setNewTransformation({ ...newTransformation, relevanceContext: v as any })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(relevanceContexts).map(([key, label]) => (
                          <SelectItem key={key} value={key}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="tempMin">Temp. min (°C)</Label>
                    <Input
                      id="tempMin"
                      type="number"
                      placeholder="200"
                      value={newTransformation.temperatureMin || ""}
                      onChange={(e) => setNewTransformation({ ...newTransformation, temperatureMin: e.target.value ? parseInt(e.target.value) : undefined })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tempMax">Temp. max (°C)</Label>
                    <Input
                      id="tempMax"
                      type="number"
                      placeholder="400"
                      value={newTransformation.temperatureMax || ""}
                      onChange={(e) => setNewTransformation({ ...newTransformation, temperatureMax: e.target.value ? parseInt(e.target.value) : undefined })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="tempOpt">Temp. optimale (°C)</Label>
                    <Input
                      id="tempOpt"
                      type="number"
                      placeholder="300"
                      value={newTransformation.temperatureOptimal || ""}
                      onChange={(e) => setNewTransformation({ ...newTransformation, temperatureOptimal: e.target.value ? parseInt(e.target.value) : undefined })}
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="sourceOlfactory">Notes olfactives (source)</Label>
                    <Input
                      id="sourceOlfactory"
                      placeholder="ex: Agrumes, citron"
                      value={newTransformation.sourceOlfactoryNotes}
                      onChange={(e) => setNewTransformation({ ...newTransformation, sourceOlfactoryNotes: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="productOlfactory">Notes olfactives (produit)</Label>
                    <Input
                      id="productOlfactory"
                      placeholder="ex: Épicé, cumin"
                      value={newTransformation.productOlfactoryNotes}
                      onChange={(e) => setNewTransformation({ ...newTransformation, productOlfactoryNotes: e.target.value })}
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="olfactoryChange">Description du changement olfactif</Label>
                  <Textarea
                    id="olfactoryChange"
                    placeholder="Décrivez comment l'odeur change pendant la transformation..."
                    value={newTransformation.olfactoryChangeDescription}
                    onChange={(e) => setNewTransformation({ ...newTransformation, olfactoryChangeDescription: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="reference">Référence scientifique</Label>
                  <Input
                    id="reference"
                    placeholder="DOI, article, livre..."
                    value={newTransformation.sourceReference}
                    onChange={(e) => setNewTransformation({ ...newTransformation, sourceReference: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="notes">Notes additionnelles</Label>
                  <Textarea
                    id="notes"
                    placeholder="Informations complémentaires..."
                    value={newTransformation.notes}
                    onChange={(e) => setNewTransformation({ ...newTransformation, notes: e.target.value })}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                  Annuler
                </Button>
                <Button
                  onClick={() => createMutation.mutate(newTransformation)}
                  disabled={!newTransformation.sourceMoleculeName || !newTransformation.productMoleculeName || createMutation.isPending}
                >
                  {createMutation.isPending ? "Création..." : "Créer"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          )}
        </div>

        {/* Stats Cards */}
        <div className="grid gap-4 md:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Transformations</CardTitle>
              <Flame className="h-4 w-4 text-orange-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.total_transformations || 0}</div>
              <p className="text-xs text-muted-foreground">documentées</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Molécules sources</CardTitle>
              <FlaskConical className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.unique_sources || 0}</div>
              <p className="text-xs text-muted-foreground">uniques</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Produits</CardTitle>
              <ArrowRight className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.unique_products || 0}</div>
              <p className="text-xs text-muted-foreground">molécules formées</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Types</CardTitle>
              <BarChart3 className="h-4 w-4 text-purple-500" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.transformation_types || 0}</div>
              <p className="text-xs text-muted-foreground">de réactions</p>
            </CardContent>
          </Card>
        </div>

        {/* Main Content */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList>
            <TabsTrigger value="list">Liste des transformations</TabsTrigger>
            <TabsTrigger value="graph">
              Graphe des transformations
              {cascadeMode && initialMolecule && (
                <Badge variant="secondary" className="ml-2 text-xs">
                  Cascade: {initialMolecule}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="impacts">Recettes (calculé)</TabsTrigger>
          </TabsList>

          <TabsContent value="list" className="space-y-4">
            {/* Filters */}
            <Card>
              <CardContent className="pt-6">
                <div className="flex flex-col gap-4 md:flex-row">
                  <div className="flex-1">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder="Rechercher une molécule..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                      />
                    </div>
                  </div>
                  <Select value={transformationType} onValueChange={setTransformationType}>
                    <SelectTrigger className="w-[200px]">
                      <SelectValue placeholder="Type de transformation" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tous les types</SelectItem>
                      {Object.entries(transformationTypes).map(([key, { label, icon }]) => (
                        <SelectItem key={key} value={key}>
                          {icon} {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={relevanceContext} onValueChange={setRelevanceContext}>
                    <SelectTrigger className="w-[220px]">
                      <SelectValue placeholder="Contexte" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">Tous les contextes</SelectItem>
                      {Object.entries(relevanceContexts).map(([key, label]) => (
                        <SelectItem key={key} value={key}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Transformations List */}
            {isLoading ? (
              <Card>
                <CardContent className="py-10 text-center text-muted-foreground">
                  Chargement des transformations...
                </CardContent>
              </Card>
            ) : transformations.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center">
                  <Flame className="mx-auto h-12 w-12 text-muted-foreground/50" />
                  <h3 className="mt-4 text-lg font-semibold">Aucune transformation trouvée</h3>
                  <p className="text-muted-foreground mt-2">
                    Commencez par ajouter des transformations moléculaires par pyrolyse
                  </p>
                  <Button className="mt-4" onClick={() => setIsAddDialogOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    Ajouter une transformation
                  </Button>
                </CardContent>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {transformations.map((t: any) => {
                  const typeInfo = transformationTypes[t.transformation_type] || transformationTypes.other;
                  return (
                    <Card key={t.id} className="overflow-hidden">
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <Badge className={`${typeInfo.color} text-white`}>
                            {typeInfo.icon} {typeInfo.label}
                          </Badge>
                          {t.temperature_optimal && (
                            <span className="text-sm text-muted-foreground flex items-center gap-1">
                              <Thermometer className="h-3 w-3" />
                              {t.temperature_optimal}°C
                            </span>
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-center gap-2 text-lg font-medium">
                          <span className="text-blue-600">{t.source_molecule_name}</span>
                          <ArrowRight className="h-4 w-4 text-muted-foreground" />
                          <span className="text-green-600">{t.product_molecule_name}</span>
                        </div>
                        {(t.source_olfactory_notes || t.product_olfactory_notes) && (
                          <div className="mt-3 text-sm">
                            {t.source_olfactory_notes && (
                              <p className="text-muted-foreground">
                                <span className="font-medium">Source:</span> {t.source_olfactory_notes}
                              </p>
                            )}
                            {t.product_olfactory_notes && (
                              <p className="text-muted-foreground">
                                <span className="font-medium">Produit:</span> {t.product_olfactory_notes}
                              </p>
                            )}
                          </div>
                        )}
                        {t.olfactory_change_description && (
                          <p className="mt-2 text-sm text-muted-foreground line-clamp-2">
                            {t.olfactory_change_description}
                          </p>
                        )}
                        <div className="mt-3 flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {relevanceContexts[t.relevance_context] || t.relevance_context}
                          </Badge>
                          {t.yield_percent && (
                            <Badge variant="secondary" className="text-xs">
                              Rendement: {t.yield_percent}%
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="graph">
            <TransformationChainGraph 
              initialMolecule={graphMoleculeFilter}
              initialCascadeMode={cascadeMode}
            />
          </TabsContent>

          <TabsContent value="impacts">
            <TransformationImpactsTab />
          </TabsContent>
        </Tabs>
      </div>
    </PageOuverte>
  );
}


/** Couples recette–transformation affichés par page. */
const IMPACTS_PAR_PAGE = 50;

// Onglet « Recettes (calculé) ». Depuis le lot N4a, les couples recette–transformation sont
// calculés : une transformation va à une recette quand sa molécule source est une molécule de la
// recette. Lien déduit (D), jamais enregistré ; aucun degré d'impact n'est inventé.
function TransformationImpactsTab() {
  // Une page de couples à la fois, avec leur total (lot P).
  const [impactsOffset, setImpactsOffset] = useState(0);
  const { data: impactsData, isLoading: impactsLoading } = trpc.research.getTransformationRecipeImpacts.useQuery(
    { limit: IMPACTS_PAR_PAGE, offset: impactsOffset },
    { placeholderData: previous => previous }
  );
  const { data: statsData, isLoading: statsLoading } = trpc.research.getTransformationImpactStats.useQuery();

  const impacts = impactsData?.impacts || [];
  const impactsTotal = Number(impactsData?.total ?? impacts.length);
  const premiereLigne = impactsTotal === 0 ? 0 : impactsOffset + 1;
  const derniereLigne = impactsOffset + impacts.length;
  const stats = statsData?.stats;

  if (impactsLoading || statsLoading) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto" />
          <p className="mt-4 text-muted-foreground">Calcul des transformations des recettes...</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card data-provenance="D">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2 flex-wrap">
            Transformations des molécules des recettes
            <SigleProvenance provenance="D" avecStatut />
          </CardTitle>
          <CardDescription>
            Liste calculée, non enregistrée : une transformation est rapprochée d'une recette quand sa molécule source est
            une molécule de la recette. Elle dit ce que la molécule peut devenir, pas un effet mesuré sur la recette.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-2xl font-bold">{impactsTotal}</div>
          <p className="text-xs text-muted-foreground">couples recette–transformation calculés</p>
        </CardContent>
      </Card>

      {/* Top Transformations */}
      {stats?.topTransformations && stats.topTransformations.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Transformations les plus fréquentes</CardTitle>
            <CardDescription>Transformations dont la molécule source est dans le plus de recettes (calculé)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.topTransformations.slice(0, 5).map((t: any) => (
                <div key={`${t.table_origine}:${t.transformation_id}`} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span className="text-orange-500">🔥</span>
                    <div>
                      <span className="font-medium">{t.source_molecule_name}</span>
                      <ArrowRight className="inline h-4 w-4 mx-2 text-muted-foreground" />
                      <span className="font-medium">{t.product_molecule_name}</span>
                    </div>
                  </div>
                  <Badge variant="secondary">{t.recipe_count} recettes</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Top Recipes */}
      {stats?.topRecipes && stats.topRecipes.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Recettes aux transformations les plus nombreuses</CardTitle>
            <CardDescription>Recettes dont les molécules ont le plus de transformations connues (calculé)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.topRecipes.slice(0, 5).map((r: any) => (
                <div key={r.id} className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div className="flex items-center gap-3">
                    <span>📜</span>
                    <div>
                      <span className="font-medium">{r.name}</span>
                      <Badge variant="outline" className="ml-2">{r.category}</Badge>
                    </div>
                  </div>
                  <Badge variant="secondary">{r.transformation_count} transformations</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Tous les couples calculés */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Tous les couples recette–transformation</CardTitle>
          <CardDescription>
            Calculés depuis les molécules de chaque recette
            {impactsTotal > 0 && ` — ${premiereLigne} à ${derniereLigne} sur ${impactsTotal}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {impacts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Flame className="mx-auto h-12 w-12 text-orange-500/30" />
              <p className="mt-4">Aucune transformation connue pour les molécules des recettes</p>
            </div>
          ) : (
            <div className="space-y-4">
              {impacts.map((impact: any) => (
                <div key={impact.id} className="border rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <SigleProvenance provenance="D" />
                      <span className="font-medium">{impact.source_molecule_name}</span>
                      <ArrowRight className="h-4 w-4 text-muted-foreground" />
                      <span className="font-medium">{impact.product_molecule_name}</span>
                    </div>
                    <Badge variant="outline">{impact.transformation_type}</Badge>
                  </div>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span>📜</span>
                    <span className="font-medium">{impact.recette_name}</span>
                    <Badge variant="secondary" className="text-xs">{impact.recette_category}</Badge>
                  </div>
                  {impact.olfactory_change_description && (
                    <p className="text-sm text-muted-foreground">{impact.olfactory_change_description}</p>
                  )}
                </div>
              ))}
            </div>
          )}
          {impactsTotal > IMPACTS_PAR_PAGE && (
            <div className="flex flex-wrap items-center justify-between gap-2 mt-4">
              <Button
                variant="outline"
                size="sm"
                disabled={impactsOffset === 0}
                onClick={() => setImpactsOffset(Math.max(0, impactsOffset - IMPACTS_PAR_PAGE))}
              >
                Précédentes
              </Button>
              <span className="text-sm text-muted-foreground">
                {premiereLigne} à {derniereLigne} sur {impactsTotal}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={derniereLigne >= impactsTotal}
                onClick={() => setImpactsOffset(impactsOffset + IMPACTS_PAR_PAGE)}
              >
                Suivantes
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
