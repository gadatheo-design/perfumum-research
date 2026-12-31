import { useState } from "react";
import { Link } from "wouter";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
  Target,
  TrendingUp,
  Beaker,
  Leaf,
  MapPin,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RefreshCw
} from "lucide-react";

export default function LinkingDashboard() {
  const [activeTab, setActiveTab] = useState("overview");
  // Queries
  const { data: coverageStats, isLoading: loadingStats, refetch: refetchStats } = trpc.linkingCoverage.getStats.useQuery();

  if (loadingStats) {
    return (
      <div className="min-h-screen flex flex-col bg-background">
        <Header />
        <main className="flex-1 flex items-center justify-center">
          <div className="flex items-center gap-3">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
            <span className="text-muted-foreground">Chargement des statistiques...</span>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  const moleculeRecette = coverageStats?.moleculeRecette;
  const plantMolecule = coverageStats?.plantMolecule;
  const plantTerroir = coverageStats?.plantTerroir;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <Header />
      <Breadcrumbs />
      
      <main className="flex-1">
        <section className="section-spacing bg-gradient-to-b from-background to-muted/30">
          <div className="container">
            <div className="max-w-4xl mx-auto">
              <div className="flex items-center gap-4 mb-6">
                <div className="p-3 rounded-xl bg-primary/10">
                  <Target className="h-8 w-8 text-primary" />
                </div>
                <div>
                  <h1 className="text-4xl font-bold">Tableau de Bord des Liaisons</h1>
                  <p className="text-muted-foreground">
                    Suivez la couverture des liaisons et atteignez vos objectifs
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetchStats()} className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Actualiser
              </Button>
            </div>
          </div>
        </section>

        <section className="py-8">
          <div className="container">
            <div className="max-w-6xl mx-auto">
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="grid w-full grid-cols-2 mb-8">
                  <TabsTrigger value="overview" className="flex items-center gap-2">
                    <TrendingUp className="h-4 w-4" />
                    <span>Vue d'ensemble</span>
                  </TabsTrigger>
                  <TabsTrigger value="tools" className="flex items-center gap-2">
                    <Beaker className="h-4 w-4" />
                    <span>Outils</span>
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="overview" className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                    <Card className={moleculeRecette && moleculeRecette.coverageMolecules >= 50 ? "border-green-500/50" : "border-amber-500/50"}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                            <Beaker className="h-4 w-4" />
                            Molécule → Recette
                          </CardTitle>
                          {moleculeRecette && moleculeRecette.coverageMolecules >= 50 ? (
                            <CheckCircle2 className="h-5 w-5 text-green-500" />
                          ) : (
                            <AlertTriangle className="h-5 w-5 text-amber-500" />
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-end gap-2 mb-2">
                          <span className="text-3xl font-bold">{moleculeRecette?.coverageMolecules || 0}%</span>
                          <span className="text-sm text-muted-foreground mb-1">/ {moleculeRecette?.targetCoverage}%</span>
                        </div>
                        <Progress value={moleculeRecette?.coverageMolecules || 0} className="h-2 mb-2" />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{moleculeRecette?.moleculesWithRecette}/{moleculeRecette?.totalMolecules} mol.</span>
                          <span>{moleculeRecette?.totalLinks} liaisons</span>
                        </div>
                        {moleculeRecette && moleculeRecette.gap > 0 && (
                          <Badge variant="outline" className="mt-2 text-amber-600">-{moleculeRecette.gap}%</Badge>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={plantMolecule && plantMolecule.coverageMolecules >= 10 ? "border-green-500/50" : "border-amber-500/50"}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                            <Leaf className="h-4 w-4" />
                            Molécule → Plante
                          </CardTitle>
                          {plantMolecule && plantMolecule.coverageMolecules >= 10 ? (
                            <CheckCircle2 className="h-5 w-5 text-green-500" />
                          ) : (
                            <AlertTriangle className="h-5 w-5 text-amber-500" />
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-end gap-2 mb-2">
                          <span className="text-3xl font-bold">{plantMolecule?.coverageMolecules || 0}%</span>
                          <span className="text-sm text-muted-foreground mb-1">/ {plantMolecule?.targetCoverage}%</span>
                        </div>
                        <Progress value={(plantMolecule?.coverageMolecules || 0) * 10} className="h-2 mb-2" />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{plantMolecule?.moleculesWithPlant}/{plantMolecule?.totalMolecules} mol.</span>
                          <span>{plantMolecule?.totalLinks} liaisons</span>
                        </div>
                        {plantMolecule && plantMolecule.gap > 0 && (
                          <Badge variant="outline" className="mt-2 text-amber-600">-{plantMolecule.gap}%</Badge>
                        )}
                      </CardContent>
                    </Card>

                    <Card className={plantTerroir && plantTerroir.coveragePlants >= 20 ? "border-green-500/50" : "border-amber-500/50"}>
                      <CardHeader className="pb-2">
                        <div className="flex items-center justify-between">
                          <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
                            <MapPin className="h-4 w-4" />
                            Plante → Terroir
                          </CardTitle>
                          {plantTerroir && plantTerroir.coveragePlants >= 20 ? (
                            <CheckCircle2 className="h-5 w-5 text-green-500" />
                          ) : (
                            <AlertTriangle className="h-5 w-5 text-amber-500" />
                          )}
                        </div>
                      </CardHeader>
                      <CardContent>
                        <div className="flex items-end gap-2 mb-2">
                          <span className="text-3xl font-bold">{plantTerroir?.coveragePlants || 0}%</span>
                          <span className="text-sm text-muted-foreground mb-1">/ {plantTerroir?.targetCoverage}%</span>
                        </div>
                        <Progress value={(plantTerroir?.coveragePlants || 0) * 5} className="h-2 mb-2" />
                        <div className="flex justify-between text-xs text-muted-foreground">
                          <span>{plantTerroir?.plantsWithTerroir}/{plantTerroir?.totalPlants} plantes</span>
                          <span>{plantTerroir?.totalLinks} liaisons</span>
                        </div>
                        {plantTerroir && plantTerroir.coveragePlants >= 20 ? (
                          <Badge variant="outline" className="mt-2 text-green-600">✓ Atteint</Badge>
                        ) : (
                          <Badge variant="outline" className="mt-2 text-amber-600">-{plantTerroir?.gap || 0}%</Badge>
                        )}
                      </CardContent>
                    </Card>
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle>Objectifs de Couverture</CardTitle>
                      <CardDescription>Progression vers les objectifs définis</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Beaker className="h-5 w-5 text-muted-foreground" />
                            <div>
                              <p className="font-medium">Molécule → Recette : 50%</p>
                              <p className="text-sm text-muted-foreground">Actuellement : {moleculeRecette?.coverageMolecules}%</p>
                            </div>
                          </div>
                          {moleculeRecette && moleculeRecette.coverageMolecules >= 50 ? (
                            <Badge className="bg-green-500">Atteint</Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600">En cours</Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <Leaf className="h-5 w-5 text-muted-foreground" />
                            <div>
                              <p className="font-medium">Molécule → Plante : 10%</p>
                              <p className="text-sm text-muted-foreground">Actuellement : {plantMolecule?.coverageMolecules}%</p>
                            </div>
                          </div>
                          {plantMolecule && plantMolecule.coverageMolecules >= 10 ? (
                            <Badge className="bg-green-500">Atteint</Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600">En cours</Badge>
                          )}
                        </div>
                        <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                          <div className="flex items-center gap-3">
                            <MapPin className="h-5 w-5 text-muted-foreground" />
                            <div>
                              <p className="font-medium">Plante → Terroir : 20%</p>
                              <p className="text-sm text-muted-foreground">Actuellement : {plantTerroir?.coveragePlants}%</p>
                            </div>
                          </div>
                          {plantTerroir && plantTerroir.coveragePlants >= 20 ? (
                            <Badge className="bg-green-500">Atteint ✓</Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600">En cours</Badge>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>

                <TabsContent value="tools" className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Beaker className="h-5 w-5" />Molécule ↔ Recette</CardTitle>
                        <CardDescription>Outils pour gérer les liaisons molécule-recette</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <Link href="/admin/audits/molecules-recettes"><Button variant="outline" className="w-full justify-between">Audit des liaisons<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/liaisons/molecules-recettes-en-masse"><Button variant="outline" className="w-full justify-between">Création en masse<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/imports/molecules-recettes"><Button variant="outline" className="w-full justify-between">Import CSV<ArrowRight className="h-4 w-4" /></Button></Link>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Leaf className="h-5 w-5" />Plante ↔ Molécule</CardTitle>
                        <CardDescription>Outils pour gérer les liaisons plante-molécule</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <Link href="/admin/liaisons/plantes-molecules"><Button variant="outline" className="w-full justify-between">Interface de liaison<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/audits/plantes-molecules"><Button variant="outline" className="w-full justify-between">Audit des liaisons<ArrowRight className="h-4 w-4" /></Button></Link>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2"><MapPin className="h-5 w-5" />Plante ↔ Terroir</CardTitle>
                        <CardDescription>Outils pour gérer les liaisons plante-terroir</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <Link href="/admin/audits/plantes-terroirs"><Button variant="outline" className="w-full justify-between">Audit des liaisons<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/liaisons/plantes-terroirs-en-masse"><Button variant="outline" className="w-full justify-between">Création en masse<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/imports/plantes-terroirs"><Button variant="outline" className="w-full justify-between">Import CSV<ArrowRight className="h-4 w-4" /></Button></Link>
                      </CardContent>
                    </Card>

                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2"><Target className="h-5 w-5" />Contribution</CardTitle>
                        <CardDescription>Ajouter de nouvelles données</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <Link href="/admin/contributions/ajouter"><Button variant="outline" className="w-full justify-between">Interface Contributeur<ArrowRight className="h-4 w-4" /></Button></Link>
                        <Link href="/admin/import-csv"><Button variant="outline" className="w-full justify-between">Import CSV Global<ArrowRight className="h-4 w-4" /></Button></Link>
                      </CardContent>
                    </Card>
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
