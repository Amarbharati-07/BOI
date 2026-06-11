import { useGetMlStatus, getGetMlStatusQueryKey } from "@workspace/api-client-react";
import { Card, CardContent } from "@/components/ui/card";
import { AlertTriangle, CheckCircle, Clock, Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

export function MlPipelineStatus() {
  const { data: status, isLoading } = useGetMlStatus({
    query: {
      queryKey: getGetMlStatusQueryKey(),
      refetchInterval: (query) => {
        if (!query.state.data) return 10000;
        return query.state.data.status === "running" ? 5000 : false;
      }
    }
  });

  const queryClient = useQueryClient();

  useEffect(() => {
    if (status?.status === "completed") {
      // Invalidate everything to refresh the app
      queryClient.invalidateQueries();
    }
  }, [status?.status, queryClient]);

  if (isLoading || !status) {
    return (
      <Card className="border-border/50 bg-background/50 backdrop-blur">
        <CardContent className="flex items-center gap-4 p-4 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          Checking ML pipeline status...
        </CardContent>
      </Card>
    );
  }

  if (status.status === "running") {
    return (
      <Card className="border-primary/20 bg-primary/5">
        <CardContent className="flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2 text-primary font-medium">
              <Loader2 className="h-4 w-4 animate-spin" />
              ML Pipeline Training in Progress
            </div>
            <span className="text-muted-foreground">{status.progress}%</span>
          </div>
          <Progress value={status.progress} className="h-2" />
          <p className="text-xs text-muted-foreground">{status.message}</p>
        </CardContent>
      </Card>
    );
  }

  if (status.status === "error") {
    return (
      <Card className="border-destructive/20 bg-destructive/5">
        <CardContent className="flex items-center gap-3 p-4 text-sm">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <div className="flex flex-col">
            <span className="text-destructive font-medium">Pipeline Error</span>
            <span className="text-muted-foreground">{status.message}</span>
          </div>
        </CardContent>
      </Card>
    );
  }

  return null;
}
