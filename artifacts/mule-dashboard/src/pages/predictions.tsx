import { useState } from "react";
import { useGetPredictions, usePredictSingle, useGetMlStatus, getGetPredictionsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingDashboard, ErrorState, PipelineNotReady } from "@/components/ui/loading-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ChevronLeft, ChevronRight, Calculator, Loader2 } from "lucide-react";
import { GetPredictionsRiskLevel } from "@workspace/api-client-react";
import { Progress } from "@radix-ui/react-progress";

export default function Predictions() {
  const [page, setPage] = useState(1);
  const [riskLevel, setRiskLevel] = useState<GetPredictionsRiskLevel>("all");
  const limit = 15;

  const { data: status } = useGetMlStatus();
  const isReady = status?.status === "completed";

  const { data: preds, isLoading, error, refetch } = useGetPredictions(
    { page, limit, riskLevel },
    { query: { enabled: isReady, queryKey: getGetPredictionsQueryKey({ page, limit, riskLevel }) } }
  );

  const predictMutation = usePredictSingle();

  // Manual prediction form state
  const [features, setFeatures] = useState<Record<string, string>>({
    'amount': '',
    'oldbalanceOrg': '',
    'newbalanceOrig': '',
    'oldbalanceDest': '',
    'newbalanceDest': ''
  });

  const handlePredict = (e: React.FormEvent) => {
    e.preventDefault();
    const numericFeatures: Record<string, number> = {};
    for (const [k, v] of Object.entries(features)) {
      numericFeatures[k] = Number(v) || 0;
    }
    
    predictMutation.mutate({ data: { features: numericFeatures } });
  };

  if (status?.status !== "completed" && status?.status !== "running" && !preds) {
    return <PipelineNotReady refresh={() => window.location.reload()} />;
  }

  if (isLoading && !preds) return <LoadingDashboard />;
  if (error) return <ErrorState retry={refetch} />;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500 pb-8">
      <Tabs defaultValue="table" className="w-full">
        <TabsList className="grid w-full max-w-[400px] grid-cols-2 mb-6">
          <TabsTrigger value="table">Predictions Database</TabsTrigger>
          <TabsTrigger value="manual">Manual Predict</TabsTrigger>
        </TabsList>
        
        <TabsContent value="table" className="space-y-4">
          <Card className="border-border/50 bg-background/50">
            <CardHeader className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 pb-4">
              <div>
                <CardTitle>Account Predictions</CardTitle>
                <CardDescription>Browse through test set predictions and verify outcomes</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Select value={riskLevel} onValueChange={(val: any) => { setRiskLevel(val); setPage(1); }}>
                  <SelectTrigger className="w-[150px]">
                    <SelectValue placeholder="Filter by Risk" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Risk Levels</SelectItem>
                    <SelectItem value="high">High Risk Only</SelectItem>
                    <SelectItem value="medium">Medium Risk Only</SelectItem>
                    <SelectItem value="low">Low Risk Only</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardHeader>
            <CardContent>
              {preds && (
                <>
                  <div className="rounded-md border">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[80px]">ID</TableHead>
                          <TableHead>Risk Score</TableHead>
                          <TableHead>Level</TableHead>
                          <TableHead>Predicted</TableHead>
                          <TableHead>Actual</TableHead>
                          <TableHead className="text-right">Outcome</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {preds.predictions.map((pred) => (
                          <TableRow key={pred.id}>
                            <TableCell className="font-mono text-muted-foreground">#{pred.id}</TableCell>
                            <TableCell className="font-mono">
                              <span className={pred.riskLevel === 'high' ? 'text-destructive font-bold' : pred.riskLevel === 'medium' ? 'text-warning font-semibold' : ''}>
                                {pred.riskScore.toFixed(1)}
                              </span>
                            </TableCell>
                            <TableCell>
                              {pred.riskLevel === 'high' && <Badge variant="destructive" className="bg-destructive/20 text-destructive border-transparent">High</Badge>}
                              {pred.riskLevel === 'medium' && <Badge variant="outline" className="bg-warning/20 text-warning border-transparent">Med</Badge>}
                              {pred.riskLevel === 'low' && <Badge variant="outline" className="bg-success/10 text-success border-transparent">Low</Badge>}
                            </TableCell>
                            <TableCell className="font-mono">
                              {pred.predictedLabel === 1 ? 'Mule (1)' : 'Normal (0)'}
                            </TableCell>
                            <TableCell className="font-mono text-muted-foreground">
                              {pred.trueLabel === 1 ? 'Mule (1)' : pred.trueLabel === 0 ? 'Normal (0)' : 'Unknown'}
                            </TableCell>
                            <TableCell className="text-right">
                              {pred.isCorrect ? (
                                <Badge variant="outline" className="bg-success/10 text-success border-success/20">Correct</Badge>
                              ) : pred.isCorrect === false ? (
                                <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">Incorrect</Badge>
                              ) : (
                                <span className="text-muted-foreground text-xs">-</span>
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                        {preds.predictions.length === 0 && (
                          <TableRow>
                            <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                              No predictions found.
                            </TableCell>
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </div>
                  
                  <div className="flex items-center justify-between mt-4">
                    <div className="text-sm text-muted-foreground">
                      Showing {((page - 1) * limit) + 1} to {Math.min(page * limit, preds.total)} of {preds.total}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page === 1}
                      >
                        <ChevronLeft className="h-4 w-4 mr-1" /> Prev
                      </Button>
                      <div className="text-sm font-medium px-2">Page {page} of {preds.totalPages}</div>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        onClick={() => setPage(p => Math.min(preds.totalPages, p + 1))}
                        disabled={page === preds.totalPages}
                      >
                        Next <ChevronRight className="h-4 w-4 ml-1" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="manual">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="border-border/50 bg-background/50">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Calculator className="h-5 w-5" />
                  Manual Prediction
                </CardTitle>
                <CardDescription>Input transaction features to get a live risk score</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handlePredict} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="amount">Transaction Amount</Label>
                    <Input 
                      id="amount" 
                      type="number" 
                      placeholder="e.g. 50000" 
                      value={features.amount} 
                      onChange={e => setFeatures({...features, amount: e.target.value})} 
                      required
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="oldbalanceOrg">Old Balance Org</Label>
                      <Input 
                        id="oldbalanceOrg" 
                        type="number" 
                        value={features.oldbalanceOrg} 
                        onChange={e => setFeatures({...features, oldbalanceOrg: e.target.value})} 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="newbalanceOrig">New Balance Org</Label>
                      <Input 
                        id="newbalanceOrig" 
                        type="number" 
                        value={features.newbalanceOrig} 
                        onChange={e => setFeatures({...features, newbalanceOrig: e.target.value})} 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="oldbalanceDest">Old Balance Dest</Label>
                      <Input 
                        id="oldbalanceDest" 
                        type="number" 
                        value={features.oldbalanceDest} 
                        onChange={e => setFeatures({...features, oldbalanceDest: e.target.value})} 
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="newbalanceDest">New Balance Dest</Label>
                      <Input 
                        id="newbalanceDest" 
                        type="number" 
                        value={features.newbalanceDest} 
                        onChange={e => setFeatures({...features, newbalanceDest: e.target.value})} 
                      />
                    </div>
                  </div>
                  <Button type="submit" className="w-full mt-4" disabled={predictMutation.isPending}>
                    {predictMutation.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                    Run Prediction
                  </Button>
                </form>
              </CardContent>
            </Card>

            {predictMutation.data && (
              <Card className="border-border/50 bg-background/50 border-primary/20 bg-primary/5 animate-in slide-in-from-right-4 duration-300">
                <CardHeader>
                  <CardTitle>Prediction Result</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex flex-col items-center justify-center p-6 border rounded-lg bg-card text-center">
                    <span className="text-sm text-muted-foreground mb-2">Risk Score</span>
                    <span className={`text-6xl font-bold font-mono ${
                      predictMutation.data.riskLevel === 'high' ? 'text-destructive' : 
                      predictMutation.data.riskLevel === 'medium' ? 'text-warning' : 'text-success'
                    }`}>
                      {predictMutation.data.riskScore.toFixed(1)}
                    </span>
                    <Badge variant="outline" className={`mt-4 px-3 py-1 ${
                      predictMutation.data.riskLevel === 'high' ? 'bg-destructive/10 text-destructive border-destructive/20' : 
                      predictMutation.data.riskLevel === 'medium' ? 'bg-warning/10 text-warning border-warning/20' : 
                      'bg-success/10 text-success border-success/20'
                    }`}>
                      {predictMutation.data.riskLevel.toUpperCase()} RISK
                    </Badge>
                  </div>

                  <div>
                    <h4 className="text-sm font-medium mb-3">Top Driving Factors</h4>
                    <div className="space-y-3">
                      {predictMutation.data.topFactors.map((factor, i) => (
                        <div key={i} className="flex flex-col gap-1">
                          <div className="flex justify-between text-sm">
                            <span className="font-mono text-muted-foreground">{factor.feature}</span>
                            <span className={factor.impact > 0 ? "text-destructive" : "text-success"}>
                              {factor.impact > 0 ? "+" : ""}{factor.impact.toFixed(3)}
                            </span>
                          </div>
                          <Progress 
                            value={Math.min(100, Math.abs(factor.impact) * 100)} 
                            className="h-1.5" 
                            // @ts-ignore - custom styling for progress bar indicator color
                            style={{ '--progress-background': factor.impact > 0 ? 'hsl(var(--destructive))' : 'hsl(var(--success))' } as any}
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}