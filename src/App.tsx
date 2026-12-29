import { Component, lazy, Suspense, useLayoutEffect, useState, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Toaster } from 'sonner';

import { DirectoryWorkspace } from './components/AdvisorActions';
import { Landing } from './components/Landing';

import { Button } from './components/ui/button';
import { useMentorFitApp } from './hooks/useMentorFitApp';

class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full bg-card rounded-xl shadow-xl border border-border p-8 text-center">
          <div className="w-16 h-16 bg-destructive/10 text-destructive rounded-full flex items-center justify-center mx-auto mb-6">
            <AlertCircle className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold mb-4">Application Error</h2>
          <p className="text-muted-foreground mb-8 leading-relaxed">Check your connection and reload. Saved browser data is retained.</p>
          <Button
            onClick={() => window.location.reload()}
            className="w-full bg-primary text-primary-foreground font-bold py-6 rounded-md"
          >
            <RefreshCw className="mr-2 w-4 h-4" /> Reload Application
          </Button>
        </div>
      </div>
    );
  }
}

const WorkspaceFrame = lazy(() => import('./components/WorkspaceFrame'));
const Dashboard = lazy(() => import('./components/Dashboard').then(m => ({ default: m.Dashboard })));
const Onboarding = lazy(() => import('./components/Onboarding').then(m => ({ default: m.Onboarding })));
const BuildStatusDialog = lazy(() => import('./components/BuildStatusDialog').then(m => ({ default: m.BuildStatusDialog })));
const AuthDialog = lazy(() => import('./components/AuthDialog').then(m => ({ default: m.AuthDialog })));
const PricingDialog = lazy(() => import('./components/PricingDialog').then(m => ({ default: m.PricingDialog })));
export default function App() {
  const app = useMentorFitApp();
  const [buildStatusOpen, setBuildStatusOpen] = useState(false);

  // Keep the public HTML visible until the browser has resolved the saved session.
  useLayoutEffect(() => {
    if (!app.isAuthLoading) document.getElementById('public-home')?.remove();
  }, [app.isAuthLoading]);

  if (app.isAuthLoading && document.getElementById('public-home')) return null;
  if (app.isAuthLoading) return <p role="status" className="p-6">Loading workspace…</p>;

  return (
    <ErrorBoundary>
      <DirectoryWorkspace.Provider value={app}>
        <Suspense fallback={<p role="status" className="p-6">Loading workspace…</p>}>
          <div className="min-h-screen bg-background font-sans text-foreground selection:bg-accent/15">
              {app.view === 'landing' ? (
                <div key="landing">
                  <Landing onAdvisor={app.actions.selectAdvisor}
                    onSignOut={app.actions.handleSignOut}
                    onStart={app.actions.handleStart}
                    onQuickSearch={app.actions.handleOnboardingComplete}
                    hasSavedProfile={Boolean(app.studentProfile)}
                    authUser={app.authUser}
                    authConfig={app.authConfig}
                    onOpenAuth={() => app.setAuthDialogOpen(true)}
                    onOpenPricing={() => app.setPricingDialogOpen(true)}
                    onOpenBuildStatus={() => setBuildStatusOpen(true)}
                  />
                </div>
              ) : null}

              {app.view === 'onboarding' ? (
                <WorkspaceFrame onboarding>
                  <Onboarding draftPrefix={app.draftPrefix} onCancel={() => app.actions.setView(app.studentProfile ? 'dashboard' : 'landing')} onComplete={app.actions.handleOnboardingComplete} initialData={app.studentProfile} />
                </WorkspaceFrame>
              ) : null}

              {app.view === 'dashboard' && app.studentProfile ? (
                <WorkspaceFrame key={app.authUser?.id ?? "guest"}>
                  <Dashboard onAdvisor={app.actions.selectAdvisor}
                    onRunProfile={app.actions.handleOnboardingComplete} profileKey={app.draftPrefix+"saved"}
                    facultyIndex={app.authConfig.facultyIndex} brazilIndex={app.authConfig.brazilIndex}
                    accountsEnabled={app.authConfig.accountsEnabled !== false}
                    studentProfile={app.studentProfile}
                    professors={app.professors}
                    setProfessors={app.setProfessors}
                    matches={app.matches}
                    setMatches={app.setMatches}
                    discoveryMeta={app.discoveryMeta}
                    discoveryState={app.discoveryState}
                    shortlistIds={app.shortlistIds}
                    comparisonIds={app.comparisonIds}
                    authUser={app.authUser}
                    isDiscoveringRecommendations={app.isDiscoveringRecommendations}
                    isSyncingWorkspace={app.isSyncingWorkspace}
                    onSetShortlistIds={app.setShortlistIds}
                    onSetComparisonIds={app.setComparisonIds}
                    onToggleShortlist={app.actions.handleToggleShortlist}
                    onToggleComparison={app.actions.handleToggleComparison}
                    onRefreshRecommendations={app.actions.handleRefreshRecommendations}
                    onResetWorkspace={app.actions.handleResetWorkspace}
                    onOpenAuth={() => app.setAuthDialogOpen(true)}
                    onOpenPricing={() => app.setPricingDialogOpen(true)}
                    onOpenBuildStatus={() => setBuildStatusOpen(true)}
                    onSignOut={app.actions.handleSignOut}
                    onDownloadReport={app.actions.handleDownloadReport}
                  />
                </WorkspaceFrame>
              ) : null}

            <Suspense fallback={<p role="status">Loading dialog…</p>}>
              {app.authDialogOpen && <AuthDialog initialMode={app.view === "landing" ? "login" : "signup"}
                open={app.authDialogOpen}
                onClose={() => app.setAuthDialogOpen(false)}
                onLogin={app.actions.handleLogin}
                onSignup={app.actions.handleSignup}
                googleOAuthEnabled={app.authConfig.googleOAuthEnabled}
              />}

              {app.pricingDialogOpen && <PricingDialog
                open={app.pricingDialogOpen}
                onClose={() => app.setPricingDialogOpen(false)}
                authUser={app.authUser}
                authConfig={app.authConfig}
                onOpenAuth={() => {
                  app.setPricingDialogOpen(false);
                  app.setAuthDialogOpen(true);
                }}
                onStartCheckout={app.actions.handleStartCheckout}
                isLoading={app.isStartingCheckout}
              />}

              {buildStatusOpen && <BuildStatusDialog accountsEnabled={app.authConfig.accountsEnabled !== false} open={buildStatusOpen} onClose={() => setBuildStatusOpen(false)} />}
            </Suspense>
            <Toaster position="bottom-right" offset={80} mobileOffset={{ bottom: 120 }} />
          </div>
        </Suspense>
      </DirectoryWorkspace.Provider>
    </ErrorBoundary>
  );
}
