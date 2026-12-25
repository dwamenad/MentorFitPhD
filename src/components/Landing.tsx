
import { useState, useRef } from 'react';
import { UsageControls } from './UsageControls';
import { BookOpen, GraduationCap, Scale, Search } from 'lucide-react';
import { ResearchLandscape } from './ResearchLandscape';
import { Button } from '@/components/ui/button';
import { ThemeToggle } from './ThemeToggle';
import { QuickAdvisorSearch } from './QuickAdvisorSearch';
import type { AuthConfig, AuthUser, StudentProfile } from '@/types';

export function Landing({
  onStart, onSignOut,
  onQuickSearch, onAdvisor,
  hasSavedProfile,
  authUser,
  authConfig,
  onOpenAuth,
  onOpenPricing,
  onOpenBuildStatus,
}: {
  onStart: () => void;
  onSignOut: () => void;
  onAdvisor: import("./FacultyDirectory").AdvisorAction;
  onQuickSearch: (profile: StudentProfile) => void;
  hasSavedProfile: boolean;
  authUser: AuthUser | null;
  authConfig: AuthConfig;
  onOpenAuth: () => void;
  onOpenPricing: () => void;
  onOpenBuildStatus: () => void;
}) {


  const [guideOpen,setGuideOpen]=useState(false);
  const guideButton=useRef<HTMLButtonElement>(null);
  const showGuide=(event:React.MouseEvent<HTMLButtonElement>)=>{
    guideButton.current=event.currentTarget;
    setGuideOpen(true);
  };
  return (
    <div className="mf-shell min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-0 px-3 py-2 max-sm:[&_button]:px-1.5 max-sm:[&_button]:text-xs sm:gap-2 sm:px-5 sm:py-3 md:px-10">
          <div className="mr-auto flex items-center gap-1 font-serif text-base font-semibold sm:gap-2 sm:text-2xl"><GraduationCap className="size-5 text-accent sm:size-6" />MentorFit</div>
          {!authUser && authConfig.accountsEnabled !== false && <Button variant="ghost" onClick={onOpenAuth}>Sign in</Button>}
          {authUser && <Button variant="ghost" onClick={onSignOut}>Sign out</Button>}
          {authUser && <span className="hidden max-w-48 truncate sm:inline">{authUser.name}</span>}
          <Button variant="ghost" onClick={onOpenPricing}>Plans</Button>
          <button type="button" aria-haspopup="dialog" className="min-h-11 p-2 text-sm hover:underline" onClick={showGuide}>How it works</button>
          <ThemeToggle />
        </div>
      </header>
      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-5 px-5 py-6 md:py-9 md:grid-cols-[1.75fr_1fr] md:px-10 lg:py-16">
          <div className="min-w-0">
            <p className="mf-kicker">PhD advisor discovery</p>
            <h1 className="mt-4 text-balance text-[clamp(1.875rem,9.5vw,3.5rem)] md:text-[clamp(2rem,4.5vw,4.6rem)] font-normal leading-[1.05] tracking-tight">Find your future <br/><em className="text-accent">PhD advisor.</em></h1>
            <p className="my-5 max-w-xl text-base text-muted-foreground">Find researchers who publish on your topic, read their papers and compare potential PhD advisors for free. No account required.</p>
            <QuickAdvisorSearch guideOpen={guideOpen} onGuideChange={setGuideOpen} guideButton={guideButton} hasSavedProfile={hasSavedProfile} onAdvisor={authConfig.facultyIndex?onAdvisor:undefined} onSearch={onQuickSearch} onAdvanced={onStart} />
          </div>
          <button type="button" aria-haspopup="dialog" onClick={showGuide} className="group mx-auto w-full max-w-xs rounded-xl md:max-w-none">
            <ResearchLandscape />
            <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-accent/40 px-5 text-sm font-semibold text-accent group-hover:bg-accent group-hover:text-accent-foreground">
              See an example search <span aria-hidden="true">→</span>
            </span>
          </button>
        </section>
        <section id="how" className="border-y border-border bg-secondary/50">
          <div className="mx-auto grid max-w-7xl gap-7 px-5 py-6 md:py-9 md:grid-cols-3 md:px-10">
            <div><Search className="text-accent"/><h2 className="my-2 text-xl">Search public work</h2><p>Find researchers by topic, name, university or department. Compare their papers with your interests.</p></div>
            <div><BookOpen className="text-accent"/><h2 className="my-2 text-xl">Check the evidence</h2><p>Check faculty roles, doctoral supervision and the papers behind each match.</p></div>
            <div><Scale className="text-accent"/><h2 className="my-2 text-xl">Compare your shortlist</h2><p>Review up to four advisors together. Research fit cannot predict mentorship quality or admission.</p></div>
          </div>
        </section>
        <footer className="mx-auto max-w-7xl px-5 py-6 text-sm text-muted-foreground md:px-10">
          <p>Guest work stays in this browser. Searches go to MentorFit and academic sources. Leave out private details. Reset your workspace before leaving a shared device.</p>
          <button className="min-h-11 underline" onClick={onOpenBuildStatus}>Service status</button>
          <UsageControls />
        </footer>
      </main>
    </div>
  );
}
