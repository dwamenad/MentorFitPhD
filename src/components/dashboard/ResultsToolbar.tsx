import {emptyIndexFilters,indexFilters,type IndexFilters} from '@/lib/index-filters';
import { useRef, useState } from 'react';
import { Dialog, DialogContent, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import type { Professor } from '@/types';
import { Search, SlidersHorizontal } from 'lucide-react';

import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export type SortMode = 'overall' | 'topic' | 'methods' | 'name';
export type SourceFilter = 'all' | 'discovery' | 'manual';

type Filters = Record<'alignment' | 'country' | 'method' | 'department' | 'funding', string>;

export function ResultsToolbar({
  required,onApply,disabled,hideInput, professors, filters, onFilters, onClear,
  search,
  sourceFilter,
  sortMode,
  onSearchChange,
  onSourceFilterChange,
  onSortModeChange,
}: {
  required?:IndexFilters; onApply?:(filters?:IndexFilters)=>void; disabled?:boolean;
  hideInput?:boolean; professors: Professor[];
  filters: Filters;
  onFilters: (filters: Filters) => void;
  onClear: () => void;
  search: string;
  sourceFilter: SourceFilter;
  sortMode: SortMode;
  onSearchChange: (value: string) => void;
  onSourceFilterChange: (value: SourceFilter) => void;
  onSortModeChange: (value: SortMode) => void;
}) {
  const heading=useRef<HTMLHeadingElement>(null);
  const [open, setOpen] = useState(false);
  const [draft,setDraft]=useState(emptyIndexFilters);
  const count = Object.values(required??{}).filter(Boolean).length + Number(sourceFilter !== 'all') + Object.values(filters).filter(Boolean).length;
  const choices = (items: Array<string | undefined>) =>
    [...new Set(items.filter((item): item is string => !!item && !/^(unknown|not established|not verified)/i.test(item)))].sort();
  const fields: [keyof Filters, string, string[]][] = [

    ['country', 'Country', choices(professors.map(p => p.country))],
    ['department', 'Department', choices(professors.filter(p=>!p.directory?.grant).map(p => p.department))],
    ['method', 'Published method', choices(professors.flatMap(p => p.publications.flatMap(paper => paper.methods)))],
  ];
  return (
    <div className="flex items-end gap-2">
      {!hideInput && <div className="min-w-0 flex-1"><SearchInput search={search} onSearchChange={onSearchChange} /></div>}
      <Dialog open={open} onOpenChange={setOpen}>
        <Button variant="outline" className="h-10" disabled={disabled} onClick={() => {setDraft(required??emptyIndexFilters);setOpen(true)}}><SlidersHorizontal />More filters{count ? ` (${count})` : ''}</Button>
        <DialogContent initialFocus={()=>{
          // Preserve focus if someone starts typing while the drawer opens.
          const title=heading.current;
          return title?.closest('[role="dialog"]')?.contains(document.activeElement)?false:title;
        }} className="left-auto right-0 h-dvh max-h-dvh translate-x-0 auto-rows-min grid-cols-1 overflow-y-auto rounded-none p-4 sm:p-6 sm:max-w-md">
          <DialogTitle ref={heading} tabIndex={-1}>Filter and sort results</DialogTitle>
          <DialogDescription>{onApply?'Search all indexed matches before pagination. Use a word or phrase from the listing.':'Narrow the current list by source or department.'}</DialogDescription>
          {onApply && <fieldset className="grid min-w-0 gap-3">
            {(['institution','department','method'] as const).map(key=><label key={key} className="grid gap-1 text-sm">
              {{institution:'Institution',department:'Department or field',method:'Required method keyword'}[key]}
              <Input maxLength={100} value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}
                placeholder={{institution:'Temple University',department:'Psychology',method:'fMRI'}[key]}/>
            </label>)}
            <label className="grid gap-1 text-sm">Evidence source
              <select className="min-h-11 rounded-lg border bg-card px-2" value={draft.evidence??''}
                onChange={e=>setDraft({...draft,projects:false,evidence:e.target.value as IndexFilters['evidence'] || undefined})}>
                <option value="">All sources</option>
                <option value="faculty">University faculty listings</option>
                <option value="authors">OpenAlex candidates</option>
              </select>
            </label>
            <p className="text-xs text-muted-foreground">OpenAlex affiliations do not verify appointments. Topic results use paper titles and semantic matches supported by title or abstract terms. Name searches also include authors without indexed papers.</p>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.projects}
              onChange={e=>setDraft({...draft,evidence:undefined,projects:e.target.checked})}/>US project investigators only</label>
            <p className="text-xs text-muted-foreground">Projects show award evidence only. They do not confirm doctoral supervision or student funding.</p>
          </fieldset>}
          {onApply && <p className="text-sm font-semibold">Display options for this list</p>}
          <SourceSelect value={sourceFilter} onValueChange={onSourceFilterChange} />

          {!onApply && fields.map(([key, label, values]) => !(hideInput && ['country','method'].includes(key)) && (values.length || filters[key]) ? (
            <label key={key} className="grid gap-1 text-sm">{label}
              <select className="h-11 w-full min-w-0 rounded-lg border bg-card px-3" value={filters[key]}
                onChange={e => onFilters({ ...filters, [key]: e.target.value })}>
                <option value="">Any in these results</option>
                {values.map(value => <option key={value}>{value}</option>)}
              </select>
            </label>
          ) : null)}
          {!onApply && (filters.funding || professors.some(p => p.fundingEvidence?.activeProjectCount || p.awardRecords?.some(s=>s.awards.length))) && (
            <label className="flex gap-2"><input type="checkbox" checked={!!filters.funding} onChange={e => onFilters({ ...filters, funding: e.target.checked ? 'matched' : '' })} />Documented NIH or NSF award</label>
          )}
          <SortSelect value={sortMode} onValueChange={onSortModeChange} />
          <div className="sticky bottom-0 flex flex-wrap gap-2 bg-popover py-2">
            <Button variant="outline" onClick={()=>{onClear();setOpen(false)}}>Reset filters</Button>
            <Button onClick={() => {const next=indexFilters(draft);if(JSON.stringify(next)!==JSON.stringify(required))onApply?.(next);setOpen(false)}}>Show results</Button>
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

function SortSelect({ value, onValueChange }: { value: SortMode; onValueChange: (value: SortMode) => void }) {
  return <ToolbarSelect label="Sort" value={value} onValueChange={(next) => onValueChange(next as SortMode)} options={[
    { value: 'overall', label: 'Best match' },

    { value: 'topic', label: 'Topic fit' },
    { value: 'methods', label: 'Methods fit' },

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
