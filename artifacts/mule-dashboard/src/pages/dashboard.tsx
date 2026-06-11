import { useGetDashboardOverview, useGetMlStatus, useGetRiskDistribution, getGetDashboardOverviewQueryKey, getGetRiskDistributionQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LoadingDashboard, ErrorState, PipelineNotReady } from "@/components/ui/loading-state";
import { AlertCircle, CheckCircle2, ShieldAlert, Activity, Users } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

export default function Dashboard() {
  const { data: status } = useGetMlStatus();
  const isReady = status?.status === "completed";
  
  const { data, isLoading, error, refetch } = useGetDashboardOverview({
    query: {
      enabled: isReady,
      queryKey: getGetDashboardOverviewQueryKey()
    }
  });

  const { data: riskData } = useGetRiskDistribution({
    query: {
      enabled: isReady,
      queryKey: getGetRiskDistributionQueryKey()
    }
  });

  if (status?.status !== "completed" && status?.status !== "running" && !data) {
    return <PipelineNotReady refresh={() => window.location.reload()} />;
  }

  if (isLoading) return <LoadingDashboard />;
  if (error) return <ErrorState retry={refetch} />;
  if (!data) return null;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500 pb-8">
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-border/50 bg-background/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Accounts Monitored</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono">{data.totalAccounts.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Dataset instances
            </p>
          </CardContent>
        </Card>
        <Card className="border-destructive/20 bg-background/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">High Risk Accounts</CardTitle>
            <ShieldAlert className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-destructive">{data.highRiskCount.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Requires immediate review
            </p>
          </CardContent>
        </Card>
        <Card className="border-warning/20 bg-background/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Medium Risk Accounts</CardTitle>
            <AlertCircle className="h-4 w-4 text-warning" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-warning">{data.mediumRiskCount.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Enhanced due diligence
            </p>
          </CardContent>
        </Card>
        <Card className="border-success/20 bg-background/50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Low Risk Accounts</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-success" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold font-mono text-success">{data.lowRiskCount.toLocaleString()}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Standard monitoring
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card className="col-span-2 border-border/50 bg-background/50">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Risk Score Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {riskData ? (
              <div className="h-[250px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={riskData.histogram}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="range" 
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis 
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(value) => `${value}`}
                    />
                    <Tooltip 
                      cursor={{ fill: 'hsl(var(--muted)/0.5)' }}
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                    />
                    <Bar dataKey="count" fill="hsl(var(--chart-1))" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-sm text-muted-foreground">
                Loading chart...
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-background/50 flex flex-col">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Model Status</CardTitle>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between">
            <div className="space-y-4">
              <div className="flex flex-col gap-1 p-3 rounded-lg bg-card border">
                <span className="text-xs text-muted-foreground">Active Model</span>
                <span className="font-mono text-base font-medium">{data.bestModelName}</span>
              </div>
              <div className="flex gap-4">
                <div className="flex-1 flex flex-col gap-1 p-3 rounded-lg bg-card border">
                  <span className="text-xs text-muted-foreground">F1 Score</span>
                  <span className="font-mono text-base font-medium text-primary">{(data.bestModelF1 * 100).toFixed(1)}%</span>
                </div>
                <div className="flex-1 flex flex-col gap-1 p-3 rounded-lg bg-card border">
                  <span className="text-xs text-muted-foreground">PR-AUC</span>
                  <span className="font-mono text-base font-medium text-primary">{(data.bestModelPrAuc * 100).toFixed(1)}%</span>
                </div>
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-sm py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Class Imbalance</span>
                  <span className="font-mono font-medium">1:{data.classImbalanceRatio.toFixed(0)}</span>
                </div>
                <div className="flex items-center justify-between text-sm py-1 border-b border-border/50">
                  <span className="text-muted-foreground">Features Selected</span>
                  <span className="font-mono font-medium">{data.selectedFeatures} / {data.totalFeatures}</span>
                </div>
                <div className="flex items-center gap-2 text-sm pt-2 text-muted-foreground">
                  <Activity className="h-4 w-4" />
                  Status: {data.modelStatus}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
