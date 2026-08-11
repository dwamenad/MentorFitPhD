import { Search } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type SortMode = 'overall' | 'confidence' | 'topic' | 'methods' | 'activity' | 'name';
export type SourceFilter = 'all' | 'discovery' | 'manual';
export type ConfidenceFilter = 'all' | 'high' | 'moderate' | 'review';

export function ResultsToolbar({
  search,
  sourceFilter,
  confidenceFilter,
  sortMode,
  onSearchChange,
  onSourceFilterChange,
  onConfidenceFilterChange,
  onSortModeChange,
}: {
  search: string;
  sourceFilter: SourceFilter;
  confidenceFilter: ConfidenceFilter;
  sortMode: SortMode;
  onSearchChange: (value: string) => void;
  onSourceFilterChange: (value: SourceFilter) => void;
  onConfidenceFilterChange: (value: ConfidenceFilter) => void;
  onSortModeChange: (value: SortMode) => void;
}) {
  const activeControlCount = Number(sourceFilter !== 'all') + Number(confidenceFilter !== 'all') + Number(sortMode !== 'overall');

  return (
    <div className="border-b border-border pb-5">
      <div className="grid gap-3 lg:grid-cols-[minmax(280px,1fr)_150px_180px_160px]">
        <SearchInput search={search} onSearchChange={onSearchChange} />
        <div className="hidden lg:contents">
          <SourceSelect value={sourceFilter} onValueChange={onSourceFilterChange} />
          <ConfidenceSelect value={confidenceFilter} onValueChange={onConfidenceFilterChange} />
          <SortSelect value={sortMode} onValueChange={onSortModeChange} />
        </div>
      </div>

      <details className="mt-3 rounded-xl border border-border bg-card/40 p-3 lg:hidden">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold">
          <span>Filters and sort</span>
          <span className="text-xs font-medium text-muted-foreground">{activeControlCount > 0 ? `${activeControlCount} active` : 'Optional'}</span>
        </summary>
        <div className="mt-4 grid gap-3 border-t border-border pt-4">
          <SourceSelect value={sourceFilter} onValueChange={onSourceFilterChange} />
          <ConfidenceSelect value={confidenceFilter} onValueChange={onConfidenceFilterChange} />
          <SortSelect value={sortMode} onValueChange={onSortModeChange} />
        </div>
      </details>
    </div>
  );
}

function SearchInput({ search, onSearchChange }: { search: string; onSearchChange: (value: string) => void }) {
  return (
    <div className="relative">
      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={search}
        onChange={(event) => onSearchChange(event.target.value)}
        aria-label="Search researchers"
        className="h-10 rounded-lg border-border bg-card/70 pl-9 placeholder:text-muted-foreground"
        placeholder="Search researcher, institution, keyword, or method"
      />
    </div>
  );
}

function SourceSelect({ value, onValueChange }: { value: SourceFilter; onValueChange: (value: SourceFilter) => void }) {
  return <ToolbarSelect label="Source" value={value} onValueChange={(next) => onValueChange(next as SourceFilter)} options={[
    { value: 'all', label: 'All profiles' },
    { value: 'discovery', label: 'Academic dataset' },
    { value: 'manual', label: 'Manual evaluations' },
  ]} />;
}

function ConfidenceSelect({ value, onValueChange }: { value: ConfidenceFilter; onValueChange: (value: ConfidenceFilter) => void }) {
  return <ToolbarSelect label="Evidence confidence" value={value} onValueChange={(next) => onValueChange(next as ConfidenceFilter)} options={[
    { value: 'all', label: 'Any evidence level' },
    { value: 'high', label: 'High evidence' },
    { value: 'moderate', label: 'Moderate evidence' },
    { value: 'review', label: 'Needs review' },
  ]} />;
}

function SortSelect({ value, onValueChange }: { value: SortMode; onValueChange: (value: SortMode) => void }) {
  return <ToolbarSelect label="Sort" value={value} onValueChange={(next) => onValueChange(next as SortMode)} options={[
    { value: 'overall', label: 'Best match' },
    { value: 'confidence', label: 'Evidence confidence' },
    { value: 'topic', label: 'Topic fit' },
    { value: 'methods', label: 'Methods fit' },
    { value: 'activity', label: 'Activity' },
    { value: 'name', label: 'A to Z' },
  ]} />;
}

function ToolbarSelect({
  label,
  value,
  onValueChange,
  options,
}: {
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <div className="space-y-1">
      <p id={`toolbar-${label.toLowerCase().replace(/\s+/g, '-')}`} className="mf-muted-kicker">{label}</p>
      <Select value={value} onValueChange={onValueChange}>
        <SelectTrigger aria-labelledby={`toolbar-${label.toLowerCase().replace(/\s+/g, '-')}`} className="h-10 w-full rounded-lg border-border bg-card/70">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
