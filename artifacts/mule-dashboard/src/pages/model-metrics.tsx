import { useGetModelMetrics, useGetMlStatus, useGetConfusionMatrix, useGetPrCurve, useGetCalibrationCurve, getGetModelMetricsQueryKey, getGetConfusionMatrixQueryKey, getGetPrCurveQueryKey, getGetCalibrationCurveQueryKey } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { LoadingDashboard, ErrorState, PipelineNotReady } from "@/components/ui/loading-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer, Legend } from "recharts";

export default function ModelMetrics() {
  const { data: status } = useGetMlStatus();
  const isReady = status?.status === "completed";

  const { data: metrics, isLoading: isMetricsLoading, error: metricsError, refetch: refetchMetrics } = useGetModelMetrics({
    query: { enabled: isReady, queryKey: getGetModelMetricsQueryKey() }
  });

  const { data: confusionMatrix } = useGetConfusionMatrix({
    query: { enabled: isReady, queryKey: getGetConfusionMatrixQueryKey() }
  });

  const { data: prCurve } = useGetPrCurve({
    query: { enabled: isReady, queryKey: getGetPrCurveQueryKey() }
  });

  const { data: calibrationCurve } = useGetCalibrationCurve({
    query: { enabled: isReady, queryKey: getGetCalibrationCurveQueryKey() }
  });

  if (status?.status !== "completed" && status?.status !== "running" && !metrics) {
    return <PipelineNotReady refresh={() => window.location.reload()} />;
  }

  if (isMetricsLoading) return <LoadingDashboard />;
  if (metricsError) return <ErrorState retry={refetchMetrics} />;
  if (!metrics) return null;

  return (
    <div className="flex flex-col gap-6 animate-in fade-in-50 duration-500 pb-8">
      <Card className="border-border/50 bg-background/50">
        <CardHeader>
          <CardTitle>Model Comparison</CardTitle>
          <CardDescription>
            Trained on {metrics.trainSize.toLocaleString()} samples, evaluated on {metrics.testSize.toLocaleString()} samples.
            Selection criteria: {metrics.selectionCriteria}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Model</TableHead>
                  <TableHead className="text-right">F1 Score</TableHead>
                  <TableHead className="text-right">PR-AUC</TableHead>
                  <TableHead className="text-right">ROC-AUC</TableHead>
                  <TableHead className="text-right">Precision</TableHead>
                  <TableHead className="text-right">Recall</TableHead>
                  <TableHead className="text-right">Accuracy</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.models.map((model) => (
                  <TableRow key={model.modelName} className={model.isBest ? "bg-primary/5" : ""}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {model.modelName}
                        {model.isBest && <Badge variant="default" className="text-[10px] h-5 px-1.5">Selected</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-right font-mono">{(model.f1 * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono">{(model.prAuc * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono">{(model.rocAuc * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono">{(model.precision * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono">{(model.recall * 100).toFixed(2)}%</TableCell>
                    <TableCell className="text-right font-mono">{(model.accuracy * 100).toFixed(2)}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-border/50 bg-background/50">
          <CardHeader>
            <CardTitle>Precision-Recall Curve</CardTitle>
            <CardDescription>Evaluating model performance on imbalanced data</CardDescription>
          </CardHeader>
          <CardContent>
            {prCurve ? (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="recall" 
                      type="number" 
                      domain={[0, 1]} 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => v.toFixed(1)}
                    />
                    <YAxis 
                      domain={[0, 1]} 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => v.toFixed(1)}
                    />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                      labelFormatter={(v) => `Recall: ${Number(v).toFixed(3)}`}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    {prCurve.curves.map((curve, idx) => (
                      <Line 
                        key={curve.modelName}
                        data={curve.points}
                        type="stepAfter"
                        dataKey="precision"
                        name={`${curve.modelName} (AUC=${curve.auc.toFixed(2)})`}
                        stroke={`hsl(var(--chart-${(idx % 5) + 1}))`}
                        strokeWidth={curve.isBest ? 3 : 1.5}
                        dot={false}
                        activeDot={{ r: 4 }}
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">Loading chart...</div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-background/50">
          <CardHeader>
            <CardTitle>Calibration Curve</CardTitle>
            <CardDescription>{calibrationCurve?.modelName || 'Model'} probability reliability</CardDescription>
          </CardHeader>
          <CardContent>
            {calibrationCurve ? (
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="meanPredicted" 
                      type="number" 
                      domain={[0, 1]} 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => v.toFixed(1)}
                    />
                    <YAxis 
                      dataKey="fractionPositive" 
                      domain={[0, 1]} 
                      stroke="hsl(var(--muted-foreground))" 
                      fontSize={12}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => v.toFixed(1)}
                    />
                    <RechartsTooltip 
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderColor: 'hsl(var(--border))' }}
                      itemStyle={{ color: 'hsl(var(--foreground))' }}
                      formatter={(val: number) => val.toFixed(3)}
                    />
                    <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                    <Line 
                      data={calibrationCurve.uncalibrated}
                      type="monotone"
                      dataKey="fractionPositive"
                      name="Uncalibrated"
                      stroke="hsl(var(--muted-foreground))"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={{ r: 3 }}
                    />
                    <Line 
                      data={calibrationCurve.calibrated}
                      type="monotone"
                      dataKey="fractionPositive"
                      name={`Calibrated (${calibrationCurve.calibrationMethod})`}
                      stroke="hsl(var(--primary))"
                      strokeWidth={2}
                      dot={{ r: 4 }}
                    />
                    <Line 
                      data={[{meanPredicted: 0, fractionPositive: 0}, {meanPredicted: 1, fractionPositive: 1}]}
                      type="linear"
                      dataKey="fractionPositive"
                      name="Perfect Calibration"
                      stroke="hsl(var(--border))"
                      strokeWidth={1}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[300px] flex items-center justify-center text-sm text-muted-foreground">Loading chart...</div>
            )}
          </CardContent>
        </Card>

        <Card className="border-border/50 bg-background/50 md:col-span-2">
          <CardHeader>
            <CardTitle>Confusion Matrix</CardTitle>
            <CardDescription>{confusionMatrix?.modelName || 'Model'} evaluation on test set</CardDescription>
          </CardHeader>
          <CardContent>
            {confusionMatrix ? (
              <div className="flex items-center justify-center">
                <div className="grid grid-cols-[auto_1fr_1fr] grid-rows-[auto_1fr_1fr] gap-1 text-center w-full max-w-[500px]">
                  {/* Headers */}
                  <div className="col-start-2 row-start-1 text-sm font-medium text-muted-foreground pb-2">Predicted Normal (0)</div>
                  <div className="col-start-3 row-start-1 text-sm font-medium text-muted-foreground pb-2">Predicted Mule (1)</div>
                  
                  <div className="col-start-1 row-start-2 text-sm font-medium text-muted-foreground pr-4 flex items-center justify-end" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Actual Normal (0)</div>
                  <div className="col-start-1 row-start-3 text-sm font-medium text-muted-foreground pr-4 flex items-center justify-end" style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}>Actual Mule (1)</div>

                  {/* Cells */}
                  <div className="col-start-2 row-start-2 bg-card border border-border/50 rounded-lg p-6 flex flex-col items-center justify-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-success/10 opacity-50 group-hover:opacity-100 transition-opacity" />
                    <span className="text-3xl font-mono font-bold relative z-10">{confusionMatrix.trueNegative.toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground relative z-10 mt-1">True Negative</span>
                  </div>
                  <div className="col-start-3 row-start-2 bg-card border border-border/50 rounded-lg p-6 flex flex-col items-center justify-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-destructive/10 opacity-50 group-hover:opacity-100 transition-opacity" />
                    <span className="text-3xl font-mono font-bold relative z-10">{confusionMatrix.falsePositive.toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground relative z-10 mt-1">False Positive</span>
                  </div>
                  <div className="col-start-2 row-start-3 bg-card border border-border/50 rounded-lg p-6 flex flex-col items-center justify-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-destructive/10 opacity-50 group-hover:opacity-100 transition-opacity" />
                    <span className="text-3xl font-mono font-bold relative z-10">{confusionMatrix.falseNegative.toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground relative z-10 mt-1">False Negative</span>
                  </div>
                  <div className="col-start-3 row-start-3 bg-card border border-border/50 rounded-lg p-6 flex flex-col items-center justify-center relative overflow-hidden group">
                    <div className="absolute inset-0 bg-success/10 opacity-50 group-hover:opacity-100 transition-opacity" />
                    <span className="text-3xl font-mono font-bold relative z-10 text-success">{confusionMatrix.truePositive.toLocaleString()}</span>
                    <span className="text-xs text-muted-foreground relative z-10 mt-1">True Positive</span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="h-[200px] flex items-center justify-center text-sm text-muted-foreground">Loading matrix...</div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}