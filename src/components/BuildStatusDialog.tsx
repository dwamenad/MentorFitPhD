import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { AlertTriangle, CheckCircle2, FileText, Search, ShieldCheck, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { SectionLabel, StatusPill } from '@/components/ui/metric-card';

const capabilityItems = [
  {
    icon: Search,
    label: 'Advisor discovery',
    detail: 'Search by topic, then review research alignment, evidence quality and recruiting.',
    status: 'Available',
    tone: 'strong' as const,
  },
  {
    icon: Users,
    label: 'Shortlist and compare',
    detail: 'Save advisors, compare candidates side by side, and keep context for outreach decisions.',
    status: 'Available',
    tone: 'strong' as const,
  },
  {
    icon: FileText,
    label: 'Report export',
    detail: 'Download a shareable advisor-fit report for review before outreach.',
    status: 'Available',
    tone: 'strong' as const,
  },
  {
    icon: ShieldCheck,
    label: 'Account sync',
    detail: 'Sign in to keep shortlist, comparison, and discovery state across sessions.',
    status: 'Available',
    tone: 'strong' as const,
  },
  {
    icon: AlertTriangle,
    label: 'Source coverage',
    detail: 'Academic records and faculty pages vary by field, institution, and public availability. Verify important fit signals before outreach.',
    status: 'Source-dependent',
    tone: 'review' as const,
  },
];

export function BuildStatusDialog({
  open,
  accountsEnabled,
  onClose,
}: {
  open: boolean;
  accountsEnabled: boolean;
  onClose: () => void;
}) {
  if (!open) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={value => { if (!value) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] grid-cols-1 overflow-y-auto border-none p-0 sm:max-w-4xl">
      <div className="mf-panel-strong w-full max-w-4xl rounded-xl">
        <div className="flex items-start justify-between gap-4 border-b border-border p-4 sm:p-6">
          <div>
            <SectionLabel>Service Status</SectionLabel>
            <DialogTitle className="mt-2 text-2xl font-semibold sm:text-3xl">Workspace features</DialogTitle>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              These labels describe feature availability. They do not monitor live outages.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <div className="p-4 sm:p-6">
          <div className="grid gap-4 md:grid-cols-2">
            {capabilityItems.map((item) => {
              const Icon = item.icon;
              const local = !accountsEnabled && item.label === 'Account sync';

              return (
                <section key={item.label} className="mf-subpanel rounded-xl p-4">
                  <div className="flex flex-col items-start gap-2">
                    <div className="flex items-start gap-3">
                      <Icon className="mt-0.5 size-5 shrink-0 text-accent" />
                      <div>
                        <h3 className="font-bold">{item.label}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{local ? 'Your work stays in this browser. Sign-in and billing are unavailable here.' : item.detail}</p>
                      </div>
                    </div>
                    <StatusPill tone={local ? 'review' : item.tone}>{local ? 'Local only' : item.status}</StatusPill>
                  </div>
                </section>
              );
            })}
          </div>

          <div className="mt-5 rounded-2xl border border-border bg-background/35 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
              <p className="text-sm leading-relaxed text-muted-foreground">
                MentorFit is decision support, not a substitute for reviewing faculty pages, recent publications, program requirements, and direct advisor expectations.
              </p>
            </div>
          </div>
        </div>
      </div>
      </DialogContent>
    </Dialog>
  );
}
