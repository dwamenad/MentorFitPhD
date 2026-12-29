
import { useState, useRef } from 'react';
import { UsageControls } from './UsageControls';
import { ArrowUpRight } from 'lucide-react';
import { Brand } from './Brand';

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
    <div className="mf-shell home min-h-screen">
      <header className="mast">
        <Brand/>
        <nav aria-label="Main">
          <a href="#fields">Explore fields</a>
          <button type="button" aria-haspopup="dialog" onClick={showGuide}>How it works</button>
          <button onClick={onOpenPricing}>Plans</button>
        </nav>
        <div className="account">
          {authUser && <span className="max-w-24 truncate">{authUser.name}</span>}
          {!authUser && authConfig.accountsEnabled !== false && <Button variant="ghost" onClick={onOpenAuth}>Sign in</Button>}
          {authUser && <Button variant="ghost" onClick={onSignOut}>Sign out</Button>}
          <ThemeToggle className="theme-switch"/>
          <button className="action" onClick={onStart}>{hasSavedProfile?'Workspace':'Get started'} <ArrowUpRight size={16}/></button>
        </div>
      </header>
      <main>
        <div className="intro">
          <h1>Find your PhD advisor</h1>
          <p>Discover researchers, explore their work, and compare your best matches.</p>
        </div>
        <QuickAdvisorSearch guideOpen={guideOpen} onGuideChange={setGuideOpen} guideButton={guideButton} hasSavedProfile={hasSavedProfile} onAdvisor={authConfig.facultyIndex?onAdvisor:undefined} onSearch={onQuickSearch} onAdvanced={onStart} />
        <section className="walkthrough">
          <h2>From a topic to a shortlist</h2>
          <button type="button" aria-haspopup="dialog" onClick={showGuide}>See an example search <ArrowUpRight size={18}/></button>
        </section>
        <footer className="mx-auto max-w-7xl px-5 py-6 text-sm text-muted-foreground md:px-10">
          <p>Guest work stays in this browser. Searches go to MentorFit and academic sources. Leave out private details. Reset your workspace before leaving a shared device.</p>
          <button className="min-h-11 underline" onClick={onOpenBuildStatus}>Service status</button>
          <nav aria-label="About MentorFit" className="flex flex-wrap gap-x-5 underline">
            <a className="py-3" href="/privacy/">Privacy</a>
            <a className="py-3" href="/terms/">Terms</a>
            <a className="py-3" href="/methodology/">Methodology</a>
          </nav>
          <UsageControls />
        </footer>
      </main>
    </div>
  );
}
