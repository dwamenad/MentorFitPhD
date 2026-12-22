import { SearchOptions } from './FacultyDirectory';
import { UsageControls } from './UsageControls';
import { Activity, BookOpen, GraduationCap, Scale, Search } from 'lucide-react';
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

  return (
    <div className="mf-shell min-h-screen">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-4 py-3 md:px-10">
          <div className="mr-auto flex items-center gap-2 font-serif text-2xl font-semibold"><GraduationCap className="text-accent" />MentorFit</div>
          {!authUser && authConfig.accountsEnabled !== false && <Button variant="ghost" onClick={onOpenAuth}>Sign in</Button>}
          {authUser && <Button variant="ghost" onClick={onSignOut}>Sign out</Button>}
          {authUser && <span className="hidden sm:inline">{authUser.name}</span>}
          <Button variant="ghost" onClick={onOpenPricing}>Plans</Button>
          <Button variant="ghost" size="icon" aria-label="Service status" onClick={onOpenBuildStatus}><Activity /></Button>
          <ThemeToggle />
        </div>
      </header>
      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-5 px-5 py-9 md:grid-cols-[1.1fr_1fr] md:px-10 lg:py-16">
          <div className="min-w-0">
            <p className="mf-kicker">PhD advisor discovery</p>
            <h1 className="mt-4 text-[clamp(2.45rem,4.8vw,4.6rem)] font-normal leading-[1.05] tracking-tight">Find advisors who<br/><em className="text-accent">share your questions.</em></h1>
            <p className="my-5 max-w-lg text-base text-muted-foreground">Planning a PhD? Find researchers publishing on your topic, read their papers and compare potential advisors for free.</p>
            {hasSavedProfile && <Button onClick={onStart}>Return to workspace</Button>}
            <QuickAdvisorSearch onAdvisor={authConfig.facultyIndex?onAdvisor:undefined} onSearch={onQuickSearch} onAdvanced={onStart} />
            {authConfig.facultyIndex && <SearchOptions onAdvisor={onAdvisor} brazilIndex={authConfig.brazilIndex} />}
          </div>
          <div className="mx-auto w-full max-w-md md:max-w-none"><ResearchLandscape /></div>
        </section>
        <section className="border-y border-border bg-secondary/50">
          <div className="mx-auto grid max-w-7xl gap-7 px-5 py-9 md:grid-cols-3 md:px-10">
            <div><Search className="text-accent"/><h2 className="my-2 text-xl">Search public work</h2><p>Find researchers by topic, name, university or department. Compare their papers with your interests.</p></div>
            <div><BookOpen className="text-accent"/><h2 className="my-2 text-xl">Check the evidence</h2><p>Check faculty roles, doctoral supervision and the papers behind each match.</p></div>
            <div><Scale className="text-accent"/><h2 className="my-2 text-xl">Compare your shortlist</h2><p>Review up to four advisors together. Research fit cannot predict mentorship quality or admission.</p></div>
          </div>
        </section>
        <footer className="mx-auto max-w-7xl px-5 py-6 text-sm text-muted-foreground md:px-10">
          <p>Guest work stays in this browser. Searches go to MentorFit and academic sources. Leave out private details. Reset your workspace before leaving a shared device.</p>
          <UsageControls />
        </footer>
      </main>
    </div>
  );
}
