import { useMemo, useState, useRef, useEffect } from 'react';
import { AlertTriangle, Loader2, Link as LinkIcon, SearchCheck } from 'lucide-react';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { MetricCard, SectionLabel } from '@/components/ui/metric-card';
import { ingestProfessorUrl, type IngestResponse } from '@/lib/api';
import { confidenceToTone, scoreToTone } from '@/lib/design-tokens';
import { getConfidenceMeta, getProvenanceBadges } from '@/lib/provenance';
import type { MatchResult, Professor, StudentProfile } from '@/types';
import { SourceBadgeRow } from './SourceBadgeRow';

type PreviewState = Required<Pick<IngestResponse, 'professor' | 'match'>> & IngestResponse;

export function ManualProfessorDialog({
  professors,
  open,
  studentProfile,
  onClose,
  onAddProfessor,
}: {
  professors: Professor[];
  open: boolean;
  studentProfile: StudentProfile;
  onClose: () => void;
  onAddProfessor: (professor: Professor, match: MatchResult) => void;
}) {
  const [url, setUrl] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewState | null>(null);

  const [failure, setFailure] = useState('');
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);
  const resetPreview = () => {
    pending.current?.abort();
    setIsLoading(false);
    setFailure('');
    setPreview(null);
  };

  const detectedSource = useMemo(() => inferSourceTypeLabel(url), [url]);

  if (!open) {
    return null;
  }

  const handleEvaluate = async () => {
    resetPreview();
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
      if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
    } catch {
      setFailure('Enter a public HTTP or HTTPS profile URL.');
      return;
    }
    parsed.hash = '';
    if (professors.some(p => Object.values(p.urls).includes(parsed.href))) {
      setFailure('This profile is already in your results.');
      return;
    }
    const controller = new AbortController();
    pending.current = controller;
    setIsLoading(true);
    try {
      const payload = await ingestProfessorUrl(parsed.href, studentProfile, controller.signal);
      if (controller.signal.aborted) return;
      if (professors.some(p => p.id === payload.professor.id)) {
        setFailure('This profile is already in your results.');
        return;
      }
      setPreview(payload);
    } catch (error) {
      if (!controller.signal.aborted) setFailure(error instanceof Error ? error.message : 'Unable to evaluate that URL.');
    } finally {
      if (!controller.signal.aborted) setIsLoading(false);
    }
  };

  const handleClose = () => {
    setUrl('');
    resetPreview();
    onClose();
  };

  const confidence = preview ? getConfidenceMeta(preview.match) : null;
  const badges = preview ? getProvenanceBadges(preview.professor) : [];

  return (
    <Dialog open={open} onOpenChange={next => { if (!next) handleClose(); }}>
      <DialogContent showCloseButton={false} className="max-h-[92svh] grid-cols-1 overflow-y-auto [overflow-wrap:anywhere] sm:max-w-4xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <SectionLabel>Manual Evaluation</SectionLabel>
            <DialogTitle className="mt-2 text-3xl font-bold">Evaluate a professor before adding them</DialogTitle>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Paste a public faculty, lab, ORCID, Google Scholar, or personal site URL. MentorFit will show the extracted profile, expected confidence, and visible limitations before it joins your ranking pool.
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={handleClose}>
            Close
          </Button>
        </div>

        <div className="mt-6 grid gap-5 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <div className="mf-subpanel rounded-2xl p-4">
              <SectionLabel muted>Step 1</SectionLabel>
              <div className="relative mt-3">
                <LinkIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={url}
                  aria-label="Public profile URL"
                  onChange={(event) => { resetPreview(); setUrl(event.target.value); }}
                  className="h-11 rounded-xl bg-background/55 pl-9"
                  placeholder="Paste a Google Scholar, ORCID, faculty, lab, or personal website URL"
                />
              </div>
              <p className="mt-3 text-sm text-muted-foreground">
                Detected source type: <span className="font-medium text-foreground">{detectedSource}</span>
              </p>
              {failure && <p role="alert" className="mt-3">{failure} Try a different faculty or lab page.</p>}
              <div className="mt-4 flex flex-wrap gap-3">
                <Button className="h-11 rounded-xl font-semibold" onClick={handleEvaluate} disabled={isLoading}>
                  {isLoading ? <Loader2 className="mr-2 size-4 animate-spin" /> : <SearchCheck className="mr-2 size-4" />}
                  {failure ? 'Retry preview' : 'Preview evaluation'}
                </Button>
                <Button variant="outline" className="h-11 rounded-xl" onClick={handleClose}>
                  Cancel
                </Button>
              </div>
            </div>

            {preview ? (
              <div className="space-y-4 rounded-2xl border border-border bg-background/55 p-4">
                <div>
                  <SectionLabel muted>Step 2</SectionLabel>
                  <h3 className="mt-2 text-xl font-bold">{preview.professor.fullName}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {[preview.professor.institution, preview.professor.department, preview.professor.country].filter(Boolean).join(' • ')}
                  </p>
                </div>

                {preview.professor.publications.length ? <p>{preview.professor.publications.length} publication records. Verify the author and current role before outreach.</p> : <p>Unverified public metadata. Check the source before relying on these claims.</p>}
                <SourceBadgeRow badges={badges} />

                <div className="grid gap-3 md:grid-cols-3">
                  <MetricCard
                    label="Confidence"
                    value={confidence?.label ?? 'Unknown'}
                    detail={confidence?.summary}
                    tone={confidenceToTone(preview.match.evidenceConfidenceScore)}
                    barValue={preview.match.evidenceConfidenceScore}
                  />
                  <MetricCard
                    label="Overall fit"
                    value={preview.professor.publications.length?preview.match.overallScore:'Unknown'}
                    detail={preview.match.explanation}
                    tone={scoreToTone(preview.match.overallScore)}
                    barValue={preview.match.overallScore}
                  />
                  <MetricCard
                    label="Source type"
                    value={preview.professor.sourceType ?? detectedSource}
                    detail={preview.preview?.fetchNote ?? 'Public metadata preview'}
                    tone={preview.professor.sourceFetched === false ? 'review' : 'steady'}
                  />
                </div>

                <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-3">
                  <SectionLabel muted>Expected limitations</SectionLabel>
                  <div className="mt-3 space-y-2">
                    {preview.match.caveats.map((item) => (
                      <div key={item} className="flex items-start gap-3 text-sm leading-relaxed">
                        <AlertTriangle className="mt-0.5 size-4 text-amber-500" />
                        <span>{item}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card/35 p-3">
                  <SectionLabel muted>Extracted source preview</SectionLabel>
                  <p className="mt-2 text-sm text-muted-foreground">{preview.preview?.fetchNote ?? 'No extra source note was returned.'}</p>
                  {preview.preview?.headings?.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                      {preview.preview.headings.slice(0, 4).map((heading) => (
                        <span key={heading} className="rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
                          {heading}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>

                <Button
                  className="h-11 w-full rounded-xl font-semibold"
                  onClick={() => {
                    onAddProfessor(preview.professor, preview.match);
                    handleClose();
                  }}
                >
                  Add evaluated professor to ranking pool
                </Button>
              </div>
            ) : null}
          </div>

          <aside className="mf-subpanel rounded-2xl p-4">
            <SectionLabel muted>What this workflow does</SectionLabel>
            <div className="mt-4 space-y-4 text-sm leading-relaxed text-muted-foreground">
              <p>MentorFit first detects the public source type, then extracts lightweight metadata from the URL and scores the resulting profile with the same deterministic rubric used for discovered researchers.</p>
              <p>This is useful when you already have a professor in mind and want to compare them against the discovered pool before you shortlist them.</p>
              <p>Manual URL profiles can still be strong candidates, but they usually carry more uncertainty than OpenAlex-backed discovery profiles.</p>
            </div>
          </aside>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function inferSourceTypeLabel(value: string) {
  try {
    const url = new URL(value);

    if (url.hostname === 'scholar.google.com') {
      return 'Google Scholar URL';
    }
    if (/^(www\.)?orcid\.org$/.test(url.hostname)) {
      return 'ORCID URL';
    }
    if (/lab|labs|center|centre|group|institute/.test(url.pathname)) {
      return 'Lab page';
    }
    if (/faculty|people|person|staff/.test(url.pathname)) {
      return 'Faculty page';
    }

    return 'Personal or institutional site';
  } catch {
    return 'Unknown until URL is parsed';
  }
}
