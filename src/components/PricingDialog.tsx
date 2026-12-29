import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import type { ReactNode } from 'react';
import { CheckCircle2, Loader2, Sparkles } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { AuthConfig, AuthUser } from '@/types';

import { getShortlistLimit, MAX_COMPARISON_SIZE, MAX_SHORTLIST_SIZE } from '@/lib/workspace';

export function PricingDialog({
  open,
  onClose,
  authUser,
  authConfig,
  onOpenAuth,
  onStartCheckout,
  isLoading,
}: {
  open: boolean;
  onClose: () => void;
  authUser: AuthUser | null;
  authConfig: AuthConfig;
  onOpenAuth: () => void;
  onStartCheckout: () => Promise<void>;
  isLoading: boolean;
}) {
  if (!open) {
    return null;
  }

  const accounts = authConfig.accountsEnabled !== false;
  const showPro = accounts && (authConfig.stripeBillingEnabled || authUser?.plan === 'pro');
  const freeLimit = getShortlistLimit(accounts && authUser ? { plan: 'free' } : null);
  return (
    <Dialog open={open} onOpenChange={value => { if (!value) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] grid-cols-1 overflow-y-auto border-none p-0 sm:max-w-4xl">
      <div className="w-full max-w-4xl rounded-xl bg-card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
              Pricing
            </p>
            <DialogTitle className="mt-2 text-2xl font-semibold sm:text-3xl">MentorFit plans</DialogTitle>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <div className={showPro?'mt-4 grid min-w-0 gap-4 lg:grid-cols-2':'mx-auto mt-4 grid max-w-lg gap-4'}>
          <PlanCard
            accent="border-border"
            label={accounts && authUser ? 'Free account' : 'Free guest access'}
            price="$0"
            description={accounts && authUser ? 'Research tools for a free account.' : 'Your workspace is saved in this browser. Clearing site data removes it.'}
            features={[
              'Search public research and read the evidence behind each match',
              `Save up to ${freeLimit} advisors and track applications`,
              `Compare up to ${MAX_COMPARISON_SIZE} advisors at a time`,
              'Export your saved list and reports',
            ]}
            action={
              <Button variant="outline" className="w-full" onClick={onClose}>
                Close plans
              </Button>
            }
          />

          {!showPro ? (
            <div className="space-y-4">
              <p>Paid upgrades are unavailable here. You can use discovery and read the evidence for free.</p>
              {accounts && !authUser && <Button onClick={onOpenAuth}>Sign in or create account</Button>}
            </div>
          ) : <PlanCard
            accent="border-accent/40 shadow-[0_18px_60px_rgba(37,99,235,0.12)]"
            label="Pro"
            price={authConfig.proPriceLabel || 'Confirm price at checkout'}
            description="For signed-in researchers managing a larger list."
            features={[
              `Save up to ${MAX_SHORTLIST_SIZE} advisors`,
              `Compare up to ${MAX_COMPARISON_SIZE} advisors at a time`,
              'Explore the full available discovery pool',
            ]}
            action={
              authUser ? (
                <Button
                  className="w-full font-semibold"
                  onClick={() => void onStartCheckout()}
                  disabled={!authConfig.stripeBillingEnabled || isLoading || authUser.plan === 'pro'}
                >
                  {isLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
                  {authUser.plan === 'pro' ? 'Current Plan' : authConfig.stripeBillingEnabled ? 'Upgrade with Stripe' : 'Stripe Not Configured'}
                </Button>
              ) : (
                <Button className="w-full font-semibold" onClick={onOpenAuth}>
                  Sign in or create account
                </Button>
              )
            }
          />}
        </div>
      </div>
      </DialogContent>
    </Dialog>
  );
}

function PlanCard({
  label,
  price,
  description,
  features,
  action,
  accent,
}: {
  label: string;
  price: string;
  description: string;
  features: string[];
  action: ReactNode;
  accent: string;
}) {
  return (
    <div className={`rounded-xl border bg-background/80 p-4 sm:p-6 ${accent}`}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">{label}</p>
          <h3 className="mt-3 break-words text-2xl font-bold">{price}</h3>
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{description}</p>

      <div className="mt-6 space-y-3">
        {features.map((feature) => (
          <div key={feature} className="flex items-start gap-3 text-sm">
            <CheckCircle2 className="mt-0.5 size-4 text-accent" />
            <span>{feature}</span>
          </div>
        ))}
      </div>

      <div className="mt-8">{action}</div>
    </div>
  );
}
