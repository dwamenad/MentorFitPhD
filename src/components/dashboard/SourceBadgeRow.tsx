import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ProvenanceBadge } from '@/lib/provenance';

export function SourceBadgeRow({
  badges,
  className,
}: {
  badges: ProvenanceBadge[];
  className?: string;
}) {
  if (badges.length === 0) {
    return null;
  }

  return (
    <div className={cn('flex flex-wrap gap-2', className)}>
      {badges.map((badge) => (
        <Badge
          key={badge.label}
          variant="outline"
          className={badgeClassName(badge.tone)}
          data-testid={`provenance-badge-${badge.label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
        >
          {badge.label}
        </Badge>
      ))}
    </div>
  );
}

function badgeClassName(tone: ProvenanceBadge['tone']) {
  if (tone === 'success') {
    return 'border-success/25 bg-success/10 text-success';
  }

  if (tone === 'warning') {
    return 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300';
  }

  if (tone === 'muted') {
    return 'border-border bg-muted/40 text-muted-foreground';
  }

  return 'border-accent/20 bg-accent/10 text-accent';
}
