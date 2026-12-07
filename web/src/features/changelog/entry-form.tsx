'use client';

import { CHANGELOG_CATEGORIES, LABELS, STORIES, WORK_STATUSES, type ChangelogCategory, type WorkStatus } from '@ijb/shared';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input, Label, NativeSelect, Textarea } from '@/components/ui/input';
import { createEntryAction, updateEntryAction } from './actions';

export interface EntryFormValues {
  slug: string;
  chapter: number;
  title: string;
  tagline: string;
  date: string;
  dateIsVerified: boolean;
  sprint: number;
  category: ChangelogCategory;
  summary: string;
  problem: string;
  implementation: string;
  technical: string;
  collaboration: string;
  testing: string;
  storyIds: string[];
  workStatus: WorkStatus;
  links: { kind: 'pr' | 'commit' | 'doc' | 'other'; label: string; url: string }[];
}

const LONG_FIELDS: { key: keyof EntryFormValues; label: string; hint: string }[] = [
  { key: 'problem', label: 'The problem', hint: 'What was missing or broken, and why it mattered.' },
  { key: 'implementation', label: 'What we built', hint: 'The change from the user’s point of view.' },
  { key: 'technical', label: 'How it works', hint: 'Technical decisions and implementation details.' },
  { key: 'collaboration', label: 'Collaboration', hint: 'Planning, reviews and pairing. Only include what can be verified.' },
  { key: 'testing', label: 'How it was tested', hint: 'Tests, scenarios and evidence. Do not claim results that were not run.' },
];

export function EntryForm({ id, initial }: { id?: string; initial: EntryFormValues }) {
  const router = useRouter();
  const [v, setV] = useState<EntryFormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [pending, start] = useTransition();
  const set = <K extends keyof EntryFormValues>(k: K, value: EntryFormValues[K]) => setV((prev) => ({ ...prev, [k]: value }));
  const err = (k: string) => errors[k]?.[0];

  return (
    <form
      className="flex flex-col gap-6"
      data-testid="entry-form"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = id ? await updateEntryAction(id, v) : await createEntryAction(v);
          if (!r.ok) {
            setErrors(r.fieldErrors ?? {});
            toast.error(r.error);
            return;
          }
          setErrors({});
          toast.success(id ? 'Entry saved' : 'Draft created');
          if (!id && 'id' in r) router.push(`/owner/changelog/${r.id}`);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-6">
        <div className="flex flex-col gap-1.5 sm:col-span-4">
          <Label htmlFor="title">Title</Label>
          <Input id="title" value={v.title} onChange={(e) => set('title', e.target.value)} aria-invalid={!!err('title')} />
          {err('title') ? <p className="text-[13px] text-destructive">{err('title')}</p> : null}
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="slug">Slug</Label>
          <Input id="slug" value={v.slug} onChange={(e) => set('slug', e.target.value)} aria-invalid={!!err('slug')} placeholder="google-oauth" />
          {err('slug') ? <p className="text-[13px] text-destructive">{err('slug')}</p> : null}
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-6">
          <Label htmlFor="tagline">Tagline</Label>
          <Input id="tagline" value={v.tagline} onChange={(e) => set('tagline', e.target.value)} placeholder="“Giving every user a secure identity.”" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="chapter">Chapter</Label>
          <Input id="chapter" type="number" min={0} max={99} value={v.chapter} onChange={(e) => set('chapter', Number(e.target.value))} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="sprint">Sprint</Label>
          <Input id="sprint" type="number" min={0} max={10} value={v.sprint} onChange={(e) => set('sprint', Number(e.target.value))} />
        </div>
        <div className="flex flex-col gap-1.5 sm:col-span-2">
          <Label htmlFor="date">Date</Label>
          <Input id="date" type="date" value={v.date} onChange={(e) => set('date', e.target.value)} aria-invalid={!!err('date')} />
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <input type="checkbox" checked={v.dateIsVerified} onChange={(e) => set('dateIsVerified', e.target.checked)} /> Date is backed by evidence (commit, dated document)
          </label>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="category">Category</Label>
          <NativeSelect id="category" value={v.category} onChange={(e) => set('category', e.target.value as ChangelogCategory)}>
            {CHANGELOG_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="workStatus">Work status</Label>
          <NativeSelect id="workStatus" value={v.workStatus} onChange={(e) => set('workStatus', e.target.value as WorkStatus)}>
            {WORK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {LABELS.workStatus[s]}
              </option>
            ))}
          </NativeSelect>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="summary">Summary</Label>
        <Textarea id="summary" rows={3} value={v.summary} onChange={(e) => set('summary', e.target.value)} aria-invalid={!!err('summary')} maxLength={600} />
        {err('summary') ? <p className="text-[13px] text-destructive">{err('summary')}</p> : null}
      </div>

      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Related user stories</legend>
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {STORIES.map((s) => (
            <label key={s.id} className="flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-[13px]">
              <input
                type="checkbox"
                checked={v.storyIds.includes(s.id)}
                onChange={(e) => set('storyIds', e.target.checked ? [...v.storyIds, s.id] : v.storyIds.filter((x) => x !== s.id))}
              />
              <span className="font-mono text-xs text-primary">{s.id}</span>
              <span className="truncate">{s.title}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {LONG_FIELDS.map((f) => (
        <div key={f.key} className="flex flex-col gap-1.5">
          <Label htmlFor={f.key}>{f.label}</Label>
          <Textarea id={f.key} rows={4} value={v[f.key] as string} onChange={(e) => set(f.key, e.target.value as never)} />
          <p className="text-xs text-muted-foreground">{f.hint}</p>
        </div>
      ))}

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-[13px] font-medium">Evidence links (PRs, commits, documents)</legend>
        <p className="text-xs text-muted-foreground">Only add links that exist. Never invent PR or commit references.</p>
        {v.links.map((l, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[120px_1fr_2fr_auto]">
            <NativeSelect aria-label="Kind" value={l.kind} onChange={(e) => set('links', v.links.map((x, j) => (j === i ? { ...x, kind: e.target.value as typeof l.kind } : x)))}>
              <option value="pr">PR</option>
              <option value="commit">Commit</option>
              <option value="doc">Document</option>
              <option value="other">Other</option>
            </NativeSelect>
            <Input aria-label="Label" value={l.label} placeholder="Label" onChange={(e) => set('links', v.links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <Input aria-label="URL" value={l.url} placeholder="https://github.com/…" onChange={(e) => set('links', v.links.map((x, j) => (j === i ? { ...x, url: e.target.value } : x)))} />
            <Button type="button" variant="ghost" size="icon" aria-label="Remove link" onClick={() => set('links', v.links.filter((_, j) => j !== i))}>
              <Trash2 />
            </Button>
          </div>
        ))}
        {Object.entries(errors)
          .filter(([k]) => k.startsWith('links'))
          .map(([k, m]) => (
            <p key={k} className="text-[13px] text-destructive">
              {m[0]}
            </p>
          ))}
        <div>
          <Button type="button" variant="outline" size="sm" onClick={() => set('links', [...v.links, { kind: 'pr', label: '', url: '' }])}>
            <Plus /> Add link
          </Button>
        </div>
      </fieldset>

      <div className="flex justify-end border-t pt-5">
        <Button type="submit" disabled={pending} data-testid="save-entry">
          {pending ? <Loader2 className="animate-spin" /> : null} {id ? 'Save entry' : 'Create draft'}
        </Button>
      </div>
    </form>
  );
}
