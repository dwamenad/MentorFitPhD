import type React from 'react';
import { motion } from 'motion/react';
import { Activity, ArrowRight, BarChart3, GraduationCap, Scale, Search, ShieldCheck, Sparkles, UserPlus, Users } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { ThemeToggle } from './ThemeToggle';
import type { AuthConfig, AuthUser } from '@/types';

export function Landing({
  onStart,
  hasSavedProfile,
  authUser,
  authConfig,
  onOpenAuth,
  onOpenPricing,
  onOpenBuildStatus,
}: {
  onStart: () => void;
  hasSavedProfile: boolean;
  authUser: AuthUser | null;
  authConfig: AuthConfig;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
}) {
  return (
    <div className="mf-shell min-h-screen">
      <section className="relative min-h-[82vh] overflow-hidden border-b border-border">
        <img
          src="/mentorfit-workspace-concept.png"
          alt="MentorFit decision workspace showing ranked researchers, evidence audit, and comparison panel"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/95 via-black/82 to-black/58" />
        <div className="absolute inset-0 bg-black/35 sm:bg-black/15" />
        <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-background to-transparent" />

        <motion.header
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-3 py-4 sm:px-5 sm:py-5"
        >
          <div className="flex min-w-0 items-center gap-1.5 text-xl font-bold text-white sm:gap-2 sm:text-2xl">
            <GraduationCap className="size-6 shrink-0 text-accent sm:size-8" />
            <span>MentorFit</span>
          </div>
          <div className="flex items-center gap-1 sm:gap-2 lg:gap-3">
            {authUser ? (
              <div className="hidden rounded-full border border-white/10 bg-white/10 px-4 py-2 text-sm text-white md:block">
                {authUser.name} • {authUser.plan.toUpperCase()}
              </div>
            ) : (
              <Button
                variant="outline"
                size="icon"
                onClick={onOpenAuth}
                aria-label="Create account"
                title="Create account"
                className="border-white/15 bg-black/30 text-white hover:bg-white/10 sm:h-8 sm:w-auto sm:px-2.5"
              >
                <UserPlus className="size-4 sm:mr-1.5" />
                <span className="hidden sm:inline">Create Account</span>
              </Button>
            )}
            <Button
              variant="outline"
              size="icon"
              onClick={onOpenPricing}
              aria-label={authConfig.stripeBillingEnabled ? 'View pricing' : 'View plans'}
              title={authConfig.stripeBillingEnabled ? 'View pricing' : 'View plans'}
              className="border-white/15 bg-black/30 text-white hover:bg-white/10 sm:h-8 sm:w-auto sm:px-2.5"
            >
              <Sparkles className="size-4 sm:mr-1.5" />
              <span className="hidden sm:inline">{authConfig.stripeBillingEnabled ? 'Pricing' : 'Plans'}</span>
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onOpenBuildStatus}
              aria-label="Service status"
              title="Service status"
              className="border-white/15 bg-black/30 text-white hover:bg-white/10 lg:h-8 lg:w-auto lg:px-2.5"
            >
              <Activity className="size-4 lg:mr-1.5" />
              <span className="hidden lg:inline">Service Status</span>
            </Button>
            <ThemeToggle className="border-white/15 bg-black/30 text-white hover:bg-white/10" />
          </div>
        </motion.header>

        <main className="relative z-10 mx-auto flex max-w-7xl flex-col items-center justify-end px-5 pb-16 pt-20 text-center md:pb-20">
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08, duration: 0.4 }}
            className="mf-kicker mb-5 text-accent"
          >
            Evidence-backed advisor matching
          </motion.p>
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.14, duration: 0.45 }}
            className="max-w-4xl text-5xl/[1.05] font-bold text-white sm:text-6xl/[1.05] md:text-7xl/[1.05]"
          >
            Choose a PhD advisor with the evidence in view.
          </motion.h1>
          <motion.p
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.22, duration: 0.45 }}
            className="mt-6 max-w-2xl text-base leading-relaxed text-white/85 sm:text-lg md:text-xl"
          >
            Rank researchers against your interests and methods, inspect the source trail behind every score, and compare caveats before outreach.
          </motion.p>
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3, duration: 0.45 }}
            className="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row"
          >
            <Button
              onClick={onStart}
              size="lg"
              className="rounded-xl bg-accent px-8 py-6 text-lg font-bold text-accent-foreground hover:bg-accent/90"
            >
              {hasSavedProfile ? 'Continue workspace' : 'Build your profile'}
              <ArrowRight className="ml-2 size-4" />
            </Button>
            <p className="max-w-xs text-sm leading-relaxed text-white/75">
              Start locally, or create an account to sync shortlist, comparison, and discovery state across sessions.
            </p>
          </motion.div>
        </main>
      </section>

      <div className="mx-auto max-w-6xl px-6 py-16">
        <section className="border-b border-border pb-16">
          <div className="mb-8 max-w-[60ch]">
            <h2 className="text-3xl/[1.35] font-bold md:text-4xl/[1.35]">Evidence first, then the shortlist</h2>
            <p className="mt-4 text-base leading-relaxed text-muted-foreground">
              MentorFit keeps the ranking mechanics visible so students can separate a promising advisor match from a thin or uncertain source trail.
            </p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 md:grid-cols-4">
            <FeatureCard
              index={0}
              icon={<Search className="size-5" />}
              title="Live Discovery"
              desc="Build a ranked advisor pool from OpenAlex, ORCID, Semantic Scholar, and public faculty or lab pages."
            />
            <FeatureCard
              index={1}
              icon={<BarChart3 className="size-5" />}
              title="Fit Scoring"
              desc="Transparent scoring across topic overlap, methods, trajectory, activity, network, and public advising evidence signals."
            />
            <FeatureCard
              index={2}
              icon={<Users className="size-5" />}
              title="Compare & Shortlist"
              desc="Keep a saved longlist and compare professors side-by-side without losing the wider pool."
            />
            <FeatureCard
              index={3}
              icon={<Sparkles className="size-5" />}
              title="Account Sync"
              desc="Persist workspace state, billing status, shortlist, comparisons, and discovery pool when signed in."
            />
          </div>
        </section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.18 }}
          transition={{ duration: 0.4 }}
          className="mt-16"
        >
          <div className="mb-8 max-w-[60ch]">
            <h2 className="text-3xl/[1.35] font-bold md:text-4xl/[1.35]">How the decision flow works</h2>
          </div>
          <div className="grid gap-12 md:grid-cols-3">
            <div>
              <span className="mb-4 block text-xs font-semibold text-accent">Step 01</span>
              <h3 className="mb-4 text-2xl font-bold">Define Interests</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Tell MentorFit what you want to study, how you like to work, and which dimensions matter most to your eventual advisor fit.
              </p>
            </div>
            <div>
              <span className="mb-4 block text-xs font-semibold text-accent">Step 02</span>
              <h3 className="mb-4 text-2xl font-bold">Build the Pool</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                MentorFit discovers researchers from academic sources, then lets you add manual URLs for professors you already know you want to inspect.
              </p>
            </div>
            <div>
              <span className="mb-4 block text-xs font-semibold text-accent">Step 03</span>
              <h3 className="mb-4 text-2xl font-bold">Shortlist & Decide</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Save your top researchers, compare them side-by-side, and export a report before making outreach decisions.
              </p>
            </div>
          </div>
        </motion.section>

        <section className="mt-20 border-y border-border py-14">
          <div className="grid gap-10 md:grid-cols-[0.8fr_1.2fr] md:items-start">
            <div>
              <p className="mf-kicker">Decision boundaries</p>
              <h2 className="mt-4 text-3xl/[1.2] font-bold md:text-4xl/[1.2]">Useful evidence, without false certainty.</h2>
            </div>
            <div className="divide-y divide-border">
              <BoundaryRow icon={<ShieldCheck className="size-5" />} title="Fit and confidence stay separate" description="A promising research match can still carry a thin source trail. MentorFit shows both signals at the decision point." />
              <BoundaryRow icon={<Scale className="size-5" />} title="No admissions prediction" description="Scores organize public evidence; they do not predict admission, lab culture, mentorship quality, or current availability." />
              <BoundaryRow icon={<Users className="size-5" />} title="Human verification remains part of the workflow" description="Every dossier names what to check on an official profile or in recent papers before you contact a lab." />
            </div>
          </div>
        </section>

        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          className="flex flex-col items-start justify-between gap-8 py-16 md:flex-row md:items-center"
        >
          <div className="max-w-2xl">
            <p className="mf-kicker">Start with your questions</p>
            <h2 className="mt-4 text-3xl/[1.2] font-bold md:text-4xl/[1.2]">Build a shortlist you can defend.</h2>
            <p className="mt-3 text-muted-foreground">Create a profile, review the evidence trail, and keep uncertainty visible while you compare.</p>
          </div>
          <Button onClick={onStart} size="lg" className="h-12 rounded-xl px-6 font-semibold">
            {hasSavedProfile ? 'Open saved workspace' : 'Start your profile'}
            <ArrowRight className="ml-2 size-4" />
          </Button>
        </motion.section>
      </div>
    </div>
  );
}

function FeatureCard({ icon, title, desc, index }: { icon: React.ReactNode; title: string; desc: string; index: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.3 }}
      transition={{ delay: index * 0.05, duration: 0.35 }}
      className="border-t border-border pt-5"
    >
      <div className="mb-3 flex items-center gap-3">
        <span className="shrink-0 text-accent">{icon}</span>
        <h3 className="text-lg font-bold">{title}</h3>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">{desc}</p>
    </motion.div>
  );
}

function BoundaryRow({ icon, title, description }: { icon: React.ReactNode; title: string; description: string }) {
  return (
    <div className="grid gap-3 py-5 first:pt-0 sm:grid-cols-[32px_180px_1fr] sm:gap-4">
      <span className="text-accent">{icon}</span>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
    </div>
  );
}
