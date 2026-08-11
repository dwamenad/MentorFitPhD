# MentorFit Design System

## Product Positioning

MentorFit should feel like a premium academic decision workspace, not a chatbot, social directory, or generic dashboard. The interface is built around three product questions:

- Who fits my current research profile best?
- Why does this score exist?
- What should I verify before outreach?

Scoring remains deterministic. Fit score, evidence confidence, identity confidence, source confidence, display band, and score audit should stay visible near the decision point.

## Visual Tokens

The active token source is `src/index.css`, with supporting TypeScript helpers in `src/lib/design-tokens.ts`.

- Background: near-black carbon in dark mode, pale academic green-gray in light mode.
- Accent: library brass for primary action and verified evidence.
- Secondary accent: sage for score-gradient contrast and supporting evidence states.
- Warning: copper for source gaps, manual URL uncertainty, and outreach caveats.
- Success: green for verified or high-confidence states.
- Destructive: rose for removal and error states.

Use `mf-panel`, `mf-panel-strong`, and `mf-subpanel` for the glass-like workspace layers. Use `mf-kicker` and `mf-muted-kicker` for section labels.

## Typography

- Primary UI font: IBM Plex Sans.
- Display font: IBM Plex Serif for major page and section headings.
- Mono font: JetBrains Mono for technical labels when needed.
- Headings should be direct and product-specific.
- Avoid oversized type inside cards, sidebars, dialogs, and dense decision surfaces.

## Components

Shared primitives:

- `MetricCard`: compact score/status tile with optional meter.
- `EvidenceMeter`: horizontal score/confidence visualization.
- `StatusPill`: tone-coded state badge.
- `SectionLabel`: consistent uppercase section label.

Primary surfaces:

- Landing uses `/mentorfit-workspace-concept.png` as the product preview.
- Onboarding uses a two-column setup workspace with a live profile review rail.
- Dashboard uses a left context rail, central ranked pool, and large-screen evidence dossier.
- Professor cards separate overall score, fit score, and evidence confidence.
- Score audit keeps the weighted table while adding summary meters.
- Manual evaluation makes source type, fit, and expected limitations explicit before adding a professor.
- Comparison highlights per-dimension winners but keeps the detailed table for export/review logic.
- Build Status uses readiness cards and category rows that match the dashboard visual language.

## State Rules

- High confidence: green, used when score or evidence is at least 82.
- Moderate confidence: teal, used from 62 to 81.
- Review needed: amber, used below 62 or when manual/fetched evidence is limited.
- Neutral: muted surface, used for empty or inactive states.

Never imply that advising quality is directly measured. Use "advising evidence" or "public advising signal" rather than mentorship quality claims.

## Motion

Motion should be short and functional:

- View transitions can fade or shift slightly.
- Cards may lift by 1px on hover.
- Score/audit panels should not animate in a way that reflows dense content unpredictably.
- Reduced-motion users receive near-zero animation duration through the global media query.

## Accessibility

- Keep visible text labels on consequential actions such as shortlist, compare, evaluate, download, and build status.
- Keep keyboard focus rings from the shared button/input primitives.
- Do not rely on color alone for warnings: include caveat text and warning icons.
- Maintain text contrast on the concept-image landing hero by using a dark overlay.
- Preserve the e2e-visible labels used by product flows: Build your profile, Build Profile, Ranked researchers, Why this score?, Evaluate Professor, Preview evaluation, Add evaluated professor to ranking pool, Open compare view, and Download report.

## Figma Handoff Notes

Use the generated concept image in `.codex-artifacts/mentorfit-ui-overhaul-concept-2026-06-30.png` as visual direction, not a strict layout spec. The implemented structure intentionally adapts that concept to the existing React workflows and test selectors.
