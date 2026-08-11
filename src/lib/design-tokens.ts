export type MentorTone = 'strong' | 'steady' | 'review' | 'neutral';

export const mentorFitDesignTokens = {
  colors: {
    ink: '#050706',
    surface: '#0b1110',
    brass: '#d9bd73',
    sage: '#91a8a0',
    copper: '#c98557',
    green: '#8fc79a',
    rose: '#dd8a81',
  },
  typography: {
    display: 'IBM Plex Serif',
    body: 'IBM Plex Sans',
    mono: 'JetBrains Mono',
  },
  rhythm: {
    panelRadius: 24,
    cardRadius: 18,
    controlRadius: 12,
  },
} as const;

export const mentorToneClasses: Record<
  MentorTone,
  {
    border: string;
    surface: string;
    text: string;
    fill: string;
  }
> = {
  strong: {
    border: 'border-success/25',
    surface: 'bg-success/10',
    text: 'text-success',
    fill: 'mf-green-fill',
  },
  steady: {
    border: 'border-accent/25',
    surface: 'bg-accent/10',
    text: 'text-accent',
    fill: 'mf-score-fill',
  },
  review: {
    border: 'border-amber-500/30',
    surface: 'bg-amber-500/10',
    text: 'text-amber-600 dark:text-amber-300',
    fill: 'mf-amber-fill',
  },
  neutral: {
    border: 'border-border',
    surface: 'bg-muted/35',
    text: 'text-muted-foreground',
    fill: 'bg-muted-foreground/50',
  },
};

export function scoreToTone(value: number): MentorTone {
  if (value >= 82) {
    return 'strong';
  }

  if (value >= 62) {
    return 'steady';
  }

  return 'review';
}

export function confidenceToTone(value: number): MentorTone {
  if (value >= 82) {
    return 'strong';
  }

  if (value >= 62) {
    return 'steady';
  }

  return 'review';
}

export function clampPercent(value: number) {
  return Math.max(0, Math.min(100, Math.round(value)));
}
