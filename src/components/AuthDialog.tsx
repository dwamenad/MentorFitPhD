import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { useEffect, useState } from 'react';
import { Loader2, Mail, UserRound } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type AuthMode = 'signup' | 'login';

export function AuthDialog({
  initialMode,
  open,
  onClose,
  onLogin,
  onSignup,
  googleOAuthEnabled,
}: {
  initialMode: AuthMode;
  open: boolean;
  onClose: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onSignup: (name: string, email: string, password: string) => Promise<void>;
  googleOAuthEnabled: boolean;
}) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [failure, setFailure] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword('');
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setFailure('');
    if (!email.trim() || !password.trim() || (mode === 'signup' && !name.trim())) {
      setFailure('Complete all required fields first.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await onLogin(email, password);
      } else {
        await onSignup(name, email, password);
      }

      setName('');
      setEmail('');
      setPassword('');
      onClose();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : 'Unable to finish authentication.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={value => { if (!value) onClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[90dvh] grid-cols-1 overflow-y-auto border-none p-0 sm:max-w-md">
      <div className="w-full max-w-md rounded-xl bg-card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-accent">
              Account
            </p>
            <DialogTitle className="mt-2 text-2xl font-bold">
              {mode === 'signup' ? 'Create your MentorFit account' : 'Sign in to MentorFit'}
            </DialogTitle>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Accounts sync your shortlist, comparison set, and discovered researcher pool across sessions.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-muted/60 p-1">
          <button
            type="button"
            aria-pressed={mode === 'signup'}
            onClick={() => { setFailure(''); setMode('signup'); }}
            className={`rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${mode === 'signup' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
          >
            Create Account
          </button>
          <button
            type="button"
            aria-pressed={mode === 'login'}
            onClick={() => { setFailure(''); setMode('login'); }}
            className={`rounded-lg px-2 py-2 text-sm font-semibold transition-colors ${mode === 'login' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground'}`}
          >
            Sign In
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={event => { event.preventDefault(); void handleSubmit(); }}>
          {mode === 'signup' ? (
            <div className="space-y-2">
              <label htmlFor="auth-name" className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Name</label>
              <div className="relative">
                <UserRound className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input id="auth-name" required autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} className="pl-9 h-10" placeholder="Alex Chen" />
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <label htmlFor="auth-email" className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Email</label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="auth-email" required autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} className="pl-9 h-10" placeholder="you@example.com" type="email" />
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="auth-password" className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Password</label>
            <Input id="auth-password" required autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} className="h-10" placeholder={mode === 'signup' ? 'At least 8 characters' : 'Your password'} type="password" />
          </div>
          {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
          <Button type="submit" className="h-10 w-full font-semibold" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="size-4 animate-spin" /> : null}
            {mode === 'signup' ? 'Create Account' : 'Sign In'}
          </Button>

        </form>
        {googleOAuthEnabled && <Button
            variant="outline"
            className="mt-3 h-10 w-full font-semibold"
            disabled={isSubmitting}
            onClick={() => window.location.assign('/auth/google/start')}
          >
            Continue with Google
          </Button>}
      </div>
      </DialogContent>
    </Dialog>
  );
}
