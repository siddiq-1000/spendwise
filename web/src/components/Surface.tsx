import type { ReactNode } from "react";
import { ArrowRight, Database, FileSearch, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function SectionCard({ title, subtitle, action, children, className }: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className={cn("surface-card", className)}>
      <CardHeader className="surface-card-header">
        <div><CardTitle className="surface-title">{title}</CardTitle>{subtitle && <p className="surface-subtitle">{subtitle}</p>}</div>
        {action}
      </CardHeader>
      <CardContent className="surface-card-content">{children}</CardContent>
    </Card>
  );
}

export function EmptyState({ title, description, action, icon = "records" }: {
  title: string;
  description: string;
  action?: ReactNode;
  icon?: "records" | "search" | "budget";
}) {
  const Icon = icon === "search" ? FileSearch : icon === "budget" ? RefreshCw : Database;
  return (
    <div className="empty-state">
      <span className="empty-state-icon"><Icon size={20} strokeWidth={1.6} /></span>
      <h3>{title}</h3><p>{description}</p>{action}
    </div>
  );
}

export function PageError({ title, description, retry }: { title: string; description: string; retry?: () => void }) {
  return (
    <div className="page-error" role="alert"><span className="page-error-mark">!</span><div><strong>{title}</strong><p>{description}</p></div>{retry && <Button variant="outline" size="sm" onClick={retry}>Try again<ArrowRight size={14} /></Button>}</div>
  );
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return <div className="loading-cards" aria-label="Loading"><Skeleton className="loading-heading" />{Array.from({ length: count }, (_, index) => <Skeleton key={index} className="loading-card" />)}</div>;
}

export function SectionLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link to={to} className="section-link">{children}<ArrowRight size={14} /></Link>;
}
