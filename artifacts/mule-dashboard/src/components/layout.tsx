import { Link, useLocation } from "wouter";
import { Activity, ShieldAlert, FileText, Database, Network, PieChart, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { ReactNode } from "react";
import { MlPipelineStatus } from "./ui/ml-pipeline-status";

interface LayoutProps {
  children: ReactNode;
}

const navItems = [
  { href: "/", label: "Dashboard", icon: Activity },
  { href: "/model-metrics", label: "Model Metrics", icon: PieChart },
  { href: "/explainability", label: "Explainability", icon: Network },
  { href: "/risk-intelligence", label: "Risk Intelligence", icon: ShieldAlert },
  { href: "/predictions", label: "Predictions", icon: FileText },
];

export default function Layout({ children }: LayoutProps) {
  const [location] = useLocation();

  const SidebarContent = () => (
    <div className="flex h-full flex-col">
      <div className="flex h-14 items-center border-b px-4 lg:h-[60px] lg:px-6">
        <Link href="/" className="flex items-center gap-2 font-semibold text-primary">
          <Database className="h-5 w-5" />
          <span className="tracking-tight">MULE<span className="text-muted-foreground">GUARD</span></span>
        </Link>
      </div>
      <ScrollArea className="flex-1 py-4">
        <nav className="grid gap-1 px-2 text-sm font-medium">
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 transition-all hover:text-primary ${
                  isActive
                    ? "bg-muted text-primary"
                    : "text-muted-foreground"
                }`}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
      </ScrollArea>
    </div>
  );

  return (
    <div className="grid min-h-screen w-full md:grid-cols-[220px_1fr] lg:grid-cols-[280px_1fr] bg-background">
      <div className="hidden border-r bg-card/50 md:block">
        <SidebarContent />
      </div>
      <div className="flex flex-col flex-1 min-w-0">
        <header className="flex h-14 items-center gap-4 border-b bg-card/50 px-4 lg:h-[60px] lg:px-6">
          <Sheet>
            <SheetTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                className="shrink-0 md:hidden"
              >
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle navigation menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[280px] sm:w-[350px] p-0">
              <SidebarContent />
            </SheetContent>
          </Sheet>
          <div className="flex flex-1 items-center gap-4 justify-between">
            <h1 className="text-lg font-semibold tracking-tight text-foreground md:text-xl">
              {navItems.find((item) => item.href === location)?.label || "Mule Account Classification"}
            </h1>
            <div className="text-xs font-mono text-muted-foreground bg-muted px-2 py-1 rounded">
              BOI_DATASET_V1.3
            </div>
          </div>
        </header>
        <main className="flex flex-1 flex-col gap-4 p-4 lg:gap-6 lg:p-6 overflow-hidden">
          <MlPipelineStatus />
          {children}
        </main>
      </div>
    </div>
  );
}
