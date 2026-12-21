import { useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Professor } from '@/types';
import { Search, SlidersHorizontal } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type SortMode = 'overall' | 'confidence' | 'topic' | 'methods' | 'activity' | 'name';
export type SourceFilter = 'all' | 'discovery' | 'manual';
export type ConfidenceFilter = 'all' | 'high' | 'moderate' | 'review';

type Filters = Record<'alignment' | 'country' | 'method' | 'department' | 'funding', string>;

export function ResultsToolbar({
  professors, filters, onFilters, onClear,
  search,
  sourceFilter,
  confidenceFilter,
  sortMode,
  onSearchChange,
  onSourceFilterChange,
  onConfidenceFilterChange,
  onSortModeChange,
}: {
  professors: Professor[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onClear: () => void;
  search: string;
  sourceFilter: SourceFilter;
  confidenceFilter: ConfidenceFilter;
  sortMode: SortMode;
  onSearchChange: (value: string) => void;
  onSourceFilterChange: (value: SourceFilter) => void;
  onConfidenceFilterChange: (value: ConfidenceFilter) => void;
  onSortModeChange: (value: SortMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const count = Number(sourceFilter !== 'all') + Number(confidenceFilter !== 'all') + Object.values(filters).filter(Boolean).length;
  const choices = (items: Array<string | undefined>) =>
    [...new Set(items.filter((item): item is string => !!item && !/^(unknown|not established|not verified)/i.test(item)))].sort();
  const fields: [keyof Filters, string, string[]][] = [
    ['alignment', 'Alignment group', ['Topic match', 'Methods match', 'Exploratory']],
    ['country', 'Country', choices(professors.map(p => p.country))],
    ['department', 'Department', choices(professors.map(p => p.department))],
    ['method', 'Published method', choices(professors.flatMap(p => p.publications.flatMap(paper => paper.methods)))],
  ];
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1"><SearchInput search={search} onSearchChange={onSearchChange} /></div>
      <Dialog open={open} onOpenChange={setOpen}>
        <Button variant="outline" className="h-10" onClick={() => setOpen(true)}><SlidersHorizontal />Filters{count ? ` (${count})` : ''}</Button>
        <DialogContent className="left-auto right-0 h-dvh max-h-dvh translate-x-0 auto-rows-min grid-cols-1 overflow-y-auto rounded-none p-6 sm:max-w-md">
          <DialogTitle>Filters and sort</DialogTitle>
          <DialogDescription>Only the loaded researchers are filtered. Edit your profile to search beyond this pool.</DialogDescription>
          <SourceSelect value={sourceFilter} onValueChange={onSourceFilterChange} />
          <ConfidenceSelect value={confidenceFilter} onValueChange={onConfidenceFilterChange} />
          {fields.map(([key, label, values]) => values.length || filters[key] ? (
            <label key={key} className="grid gap-1 text-sm">{label}
              <select className="h-11 w-full min-w-0 rounded-lg border bg-card px-3" value={filters[key]}
                onChange={e => onFilters({ ...filters, [key]: e.target.value })}>
                <option value="">Any in these results</option>
                {values.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
          ) : null)}
          {(filters.funding || professors.some(p => p.fundingEvidence?.activeProjectCount || p.awardRecords?.some(s=>s.awards.length))) && (
            <label className="flex gap-2"><input type="checkbox" checked={!!filters.funding} onChange={e => onFilters({ ...filters, funding: e.target.checked ? 'matched' : '' })} />Documented NIH or NSF award</label>
          )}
          <SortSelect value={sortMode} onValueChange={onSortModeChange} />
          <div className="sticky bottom-0 flex gap-2 bg-popover py-2">
            <Button variant="outline" onClick={onClear}>Reset filters</Button>
            <Button onClick={() => setOpen(false)}>Show results</Button>
          </div>
        </DialogContent>
      </Dialog>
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
        placeholder="Filter these results"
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
          <SelectValue>{options.find(item => item.value === value)?.label}</SelectValue>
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
