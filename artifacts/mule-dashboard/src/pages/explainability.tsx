import { useGetShapValues, useGetFeatureImportance, useGetMlStatus, getGetShapValuesQueryKey, getGetFeatureImportanceQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingDashboard, ErrorState, PipelineNotReady } from "@/components/ui/loading-state";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend, ReferenceLine } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";

export default function Explainability() {
  const { data: status } = useGetMlStatus();
  const isReady = status?.status === "completed";

  const { data: shapData, isLoading: isShapLoading, error: shapError, refetch: refetchShap } = useGetShapValues({
    query: { enabled: isReady, queryKey: getGetShapValuesQueryKey() }
  });

  const { data: featureData, isLoading: isFeatureLoading, error: featureError, refetch: refetchFeature } = useGetFeatureImportance({
    query: { enabled: isReady, queryKey: getGetFeatureImportanceQueryKey() }
  });

  if (status?.status !== "completed" && status?.status !== "running" && !shapData) {
    return <PipelineNotReady refresh={() => window.location.reload()} />;
  }

  if (isShapLoading || isFeatureLoading) return <LoadingDashboard />;
  if (shapError || featureError) return <ErrorState retry={() => { refetchShap(); refetchFeature(); }} />;
  if (!shapData || !featureData) return null;

  // Transform SHAP data for a bidirectional chart
  const shapChartData = shapData.topFeatures.slice(0, 20).map(f => ({
    feature: f.feature,
    positiveImpact: f.positiveImpact,
    negativeImpact: -f.negativeImpact, // Make it negative for the chart
    meanAbsShap: f.meanAbsShap
  }));

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500 pb-8">
      <Card className="border-border/50 bg-background/50">
        <CardHeader>
          <CardTitle>SHAP Summary</CardTitle>
          <CardDescription>
            Global feature impact on model predictions ({shapData.modelName}, {shapData.sampleSize.toLocaleString()} samples)
            <br/>
            <span className="text-xs mt-1 inline-block">Features pushing predictions towards Mule (Positive) vs Normal (Negative)</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[500px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shapChartData} layout="vertical" margin={{ top: 5, right: 30, left: 100, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" horizontal={true} vertical={false} stroke="hsl(var(--border))" />
                <XAxis 
                  type="number" 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis 
                  dataKey="feature" 
                  type="category" 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={100}
                />
                <RechartsTooltip 
                  cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                  itemStyle={{ color: 'hsl(var(--foreground))' }}
                  formatter={(val: number) => Math.abs(val).toFixed(4)}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine x={0} stroke="hsl(var(--foreground))" strokeWidth={1} />
                <Bar dataKey="positiveImpact" name="Impact towards Mule" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]} stackId="a" />
                <Bar dataKey="negativeImpact" name="Impact towards Normal" fill="hsl(var(--success))" radius={[4, 0, 0, 4]} stackId="a" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50 bg-background/50">
        <CardHeader>
          <CardTitle>Feature Importance Ranking</CardTitle>
          <CardDescription>
            Top features selected from the original {featureData.totalFeatures} features in the dataset
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[80px]">Rank</TableHead>
                  <TableHead>Feature Name</TableHead>
                  <TableHead>Importance Score</TableHead>
                  <TableHead className="w-[200px]">Relative Weight</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {featureData.features.slice(0, 20).map((f) => (
                  <TableRow key={f.feature}>
                    <TableCell className="font-mono text-muted-foreground">#{f.rank}</TableCell>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {f.feature}
                        {f.rank <= 5 && <Badge variant="outline" className="text-[10px] bg-primary/10 border-primary/20 text-primary h-5 px-1.5">Key Factor</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="font-mono">{f.importance.toFixed(4)}</TableCell>
                    <TableCell>
                      <div className="w-full bg-muted rounded-full h-1.5">
                        <div 
                          className="bg-primary h-1.5 rounded-full" 
                          style={{ width: `${(f.importance / featureData.features[0].importance) * 100}%` }}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}