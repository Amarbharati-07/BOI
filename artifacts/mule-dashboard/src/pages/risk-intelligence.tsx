import { useGetRiskDistribution, useGetPredictions, useGetMlStatus, getGetRiskDistributionQueryKey, getGetPredictionsQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingDashboard, ErrorState, PipelineNotReady } from "@/components/ui/loading-state";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Cell } from "recharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ShieldAlert, AlertTriangle, Info } from "lucide-react";
import { Progress } from "@/components/ui/progress";

export default function RiskIntelligence() {
  const { data: status } = useGetMlStatus();
  const isReady = status?.status === "completed";

  const { data: riskData, isLoading: isRiskLoading, error: riskError, refetch: refetchRisk } = useGetRiskDistribution({
    query: { enabled: isReady, queryKey: getGetRiskDistributionQueryKey() }
  });

  const { data: highRiskPreds, isLoading: isPredsLoading, error: predsError, refetch: refetchPreds } = useGetPredictions(
    { limit: 10, riskLevel: "high" },
    { query: { enabled: isReady, queryKey: getGetPredictionsQueryKey({ limit: 10, riskLevel: "high" }) } }
  );

  if (status?.status !== "completed" && status?.status !== "running" && !riskData) {
    return <PipelineNotReady refresh={() => window.location.reload()} />;
  }

  if (isRiskLoading || isPredsLoading) return <LoadingDashboard />;
  if (riskError || predsError) return <ErrorState retry={() => { refetchRisk(); refetchPreds(); }} />;
  if (!riskData || !highRiskPreds) return null;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500 pb-8">
      <div className="grid gap-6 md:grid-cols-3">
        {riskData.buckets.map((bucket) => {
          let icon, color, bgClass;
          if (bucket.bucket === "High Risk (>80%)") {
            icon = <ShieldAlert className="h-5 w-5 text-destructive" />;
            color = "text-destructive";
            bgClass = "bg-destructive/10 border-destructive/20";
          } else if (bucket.bucket === "Medium Risk (50-80%)") {
            icon = <AlertTriangle className="h-5 w-5 text-warning" />;
            color = "text-warning";
            bgClass = "bg-warning/10 border-warning/20";
          } else {
            icon = <Info className="h-5 w-5 text-success" />;
            color = "text-success";
            bgClass = "bg-success/10 border-success/20";
          }

          return (
            <Card key={bucket.bucket} className={`border-border/50 ${bgClass}`}>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium">{bucket.bucket}</CardTitle>
                {icon}
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold font-mono">{bucket.count.toLocaleString()}</div>
                <div className="flex items-center gap-2 mt-1">
                  <span className={`text-xs font-medium ${color}`}>{bucket.percentage.toFixed(1)}% of total</span>
                </div>
                <div className="mt-4 pt-4 border-t border-border/20 space-y-2">
                  <div className="flex justify-between text-xs">
                    <span className="text-muted-foreground">True Positive Rate</span>
                    <span className="font-mono">{(bucket.truePositiveRate * 100).toFixed(1)}%</span>
                  </div>
                  <Progress value={bucket.truePositiveRate * 100} className="h-1.5" />
                  <div className="flex justify-between text-xs pt-1">
                    <span className="text-muted-foreground">Avg Score</span>
                    <span className="font-mono">{bucket.avgRiskScore.toFixed(1)}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="border-border/50 bg-background/50">
        <CardHeader>
          <CardTitle>Detailed Risk Score Distribution</CardTitle>
          <CardDescription>Histogram of predicted probabilities across the entire dataset</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[350px] w-full mt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={riskData.histogram} margin={{ top: 20, right: 30, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis 
                  dataKey="range" 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  angle={-45}
                  textAnchor="end"
                />
                <YAxis 
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value) => `${value}`}
                />
                <RechartsTooltip 
                  cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                  itemStyle={{ color: 'hsl(var(--foreground))' }}
                />
                <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                  {riskData.histogram.map((entry, index) => {
                    const value = parseInt(entry.range.split('-')[0]);
                    let fill = "hsl(var(--success))";
                    if (value >= 80) fill = "hsl(var(--destructive))";
                    else if (value >= 50) fill = "hsl(var(--warning))";
                    return <Cell key={`cell-${index}`} fill={fill} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/50 bg-background/50">
        <CardHeader>
          <CardTitle>Top High-Risk Accounts</CardTitle>
          <CardDescription>Accounts with the highest predicted risk scores</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px]">ID</TableHead>
                  <TableHead>Risk Level</TableHead>
                  <TableHead className="text-right">Risk Score</TableHead>
                  <TableHead className="text-right">Probability</TableHead>
                  <TableHead className="text-center">Actual Label</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {highRiskPreds.predictions.map((pred) => (
                  <TableRow key={pred.id}>
                    <TableCell className="font-mono text-muted-foreground">#{pred.id}</TableCell>
                    <TableCell>
                      <Badge variant="destructive" className="bg-destructive/20 text-destructive border-transparent hover:bg-destructive/30">High</Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono font-bold text-destructive">{pred.riskScore.toFixed(1)}</TableCell>
                    <TableCell className="text-right font-mono">{(pred.probability * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-center font-mono">
                      {pred.trueLabel === 1 ? (
                        <span className="text-destructive font-medium">Mule (1)</span>
                      ) : (
                        <span className="text-success font-medium">Normal (0)</span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {pred.isCorrect ? (
                        <Badge variant="outline" className="bg-success/10 text-success border-success/20">Correct</Badge>
                      ) : (
                        <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/20">False Positive</Badge>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {highRiskPreds.predictions.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6} className="h-24 text-center text-muted-foreground">
                      No high risk accounts found.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}