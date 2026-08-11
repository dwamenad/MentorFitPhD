import type { ReactNode } from 'react';

import { clampPercent, mentorToneClasses, type MentorTone } from '@/lib/design-tokens';
import { cn } from '@/lib/utils';

export function MetricCard({
  label,
  value,
  detail,
  icon,
  tone = 'neutral',
  barValue,
  className,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  icon?: ReactNode;
  tone?: MentorTone;
  barValue?: number;
  className?: string;
}) {
  const toneClasses = mentorToneClasses[tone];
  const valueIsLongText = typeof value === 'string' && value.length > 10;

  return (
    <div className={cn('mf-subpanel rounded-2xl p-4', toneClasses.border, toneClasses.surface, className)}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="mf-muted-kicker">{label}</p>
          <div
            className={cn(
              'mt-2 font-bold',
              valueIsLongText ? 'break-words text-lg leading-tight' : 'text-2xl leading-none',
              toneClasses.text,
            )}
          >
            {value}
          </div>
        </div>
        {icon ? (
          <div className={cn('flex size-9 items-center justify-center rounded-xl border', toneClasses.border, toneClasses.surface, toneClasses.text)}>
            {icon}
          </div>
        ) : null}
      </div>
      {typeof barValue === 'number' ? <EvidenceMeter value={barValue} tone={tone} className="mt-4" /> : null}
      {detail ? <div className="mt-3 text-xs leading-relaxed text-muted-foreground">{detail}</div> : null}
    </div>
  );
}

export function StatusPill({
  children,
  tone = 'neutral',
  className,
}: {
  children: ReactNode;
  tone?: MentorTone;
  className?: string;
}) {
  const toneClasses = mentorToneClasses[tone];

  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold',
        toneClasses.border,
        toneClasses.surface,
        toneClasses.text,
        className,
      )}
    >
      {children}
    </span>
  );
}

export function EvidenceMeter({
  value,
  tone = 'steady',
  className,
}: {
  value: number;
  tone?: MentorTone;
  className?: string;
}) {
  const width = clampPercent(value);
  const toneClasses = mentorToneClasses[tone];

  return (
    <div className={cn('mf-score-track', className)} aria-hidden="true">
      <div className={cn('h-full rounded-full', toneClasses.fill)} style={{ width: `${width}%` }} />
    </div>
  );
}

export function SectionLabel({
  children,
  muted = false,
  className,
}: {
  children: ReactNode;
  muted?: boolean;
  className?: string;
}) {
  return <p className={cn(muted ? 'mf-muted-kicker' : 'mf-kicker', className)}>{children}</p>;
}
