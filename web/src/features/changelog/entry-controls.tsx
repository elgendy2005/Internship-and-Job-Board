'use client';

import type { PublishState } from '@ijb/shared';
import { Archive, Loader2, Send, Undo2, UserCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { setContributorsAction, setPublishStateAction, updateTeamMemberAction } from './actions';

export function PublishControls({ id, state, imageCount }: { id: string; state: PublishState; imageCount: number }) {
  const router = useRouter();
  const go = async (s: PublishState) => {
    const r = await setPublishStateAction(id, s);
    if (r.ok) toast.success(r.message);
    else toast.error(r.error);
    router.refresh();
  };
  return (
    <div className="flex flex-wrap gap-2">
      {state !== 'published' ? (
        <ConfirmDialog
          trigger={
            <Button data-testid="publish-entry">
              <Send /> Publish
            </Button>
          }
          title="Publish this entry?"
          description={`It becomes public on the Development Journey site, with its ${imageCount} screenshot(s) downloadable. Check that the dates, contributors and screenshots are accurate and show no private data.`}
          confirmLabel="Publish"
          onConfirm={() => go('published')}
        />
      ) : (
        <Button variant="outline" onClick={() => go('draft')}>
          <Undo2 /> Unpublish
        </Button>
      )}
      {state !== 'archived' ? (
        <ConfirmDialog
          trigger={
            <Button variant="outline">
              <Archive /> Archive
            </Button>
          }
          title="Archive this entry?"
          description="It is hidden from the public site but kept for the record."
          confirmLabel="Archive"
          onConfirm={() => go('archived')}
        />
      ) : null}
    </div>
  );
}

export function ContributorsEditor({
  id,
  members,
  initial,
}: {
  id: string;
  members: { id: string; name: string; roles: { role: string; fromSprint: number }[] }[];
  initial: { memberId: string; contribution: string }[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(() => new Map(initial.map((c) => [c.memberId, c.contribution])));
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-3" data-testid="contributors-editor">
      <p className="text-xs text-muted-foreground">
        Attribute work only when you have evidence (commits, PRs, Jira assignments). Each attribution records you as the verifier.
      </p>
      <ul className="flex flex-col gap-2">
        {members.map((m) => {
          const checked = selected.has(m.id);
          return (
            <li key={m.id} className="rounded-lg border p-2.5">
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => {
                    const next = new Map(selected);
                    if (e.target.checked) next.set(m.id, '');
                    else next.delete(m.id);
                    setSelected(next);
                  }}
                />
                <span className="font-medium">{m.name}</span>
                <span className="text-xs text-muted-foreground">{m.roles.at(-1)?.role}</span>
              </label>
              {checked ? (
                <Input
                  className="mt-2"
                  aria-label={`${m.name} contribution`}
                  placeholder="What they did (e.g. implemented the review screen, PR #12)"
                  value={selected.get(m.id) ?? ''}
                  onChange={(e) => setSelected(new Map(selected).set(m.id, e.target.value))}
                  maxLength={300}
                />
              ) : null}
            </li>
          );
        })}
      </ul>
      <div>
        <Button
          variant="outline"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await setContributorsAction(id, [...selected.entries()].map(([memberId, contribution]) => ({ memberId, contribution })));
              if (r.ok) toast.success(r.message);
              else toast.error(r.error);
              router.refresh();
            })
          }
        >
          {pending ? <Loader2 className="animate-spin" /> : <UserCheck />} Save verified contributors
        </Button>
      </div>
    </div>
  );
}

export function TeamMemberForm({ member }: { member: { id: string; name: string; githubUsername: string | null; roles: { role: string; fromSprint: number }[] } }) {
  const router = useRouter();
  const [name, setName] = useState(member.name);
  const [github, setGithub] = useState(member.githubUsername ?? '');
  const [roles, setRoles] = useState(member.roles);
  const [pending, start] = useTransition();
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await updateTeamMemberAction(member.id, { name, githubUsername: github, roles });
          if (r.ok) toast.success(r.message);
          else toast.error(r.error);
          router.refresh();
        });
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        <Input aria-label="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <Input aria-label="GitHub username" placeholder="GitHub username" value={github} onChange={(e) => setGithub(e.target.value)} />
      </div>
      {roles.map((r, i) => (
        <div key={i} className="grid grid-cols-[1fr_120px_auto] gap-2">
          <Input aria-label="Role" value={r.role} onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)))} />
          <Input aria-label="From sprint" type="number" min={0} max={10} value={r.fromSprint} onChange={(e) => setRoles(roles.map((x, j) => (j === i ? { ...x, fromSprint: Number(e.target.value) } : x)))} />
          <Button type="button" variant="ghost" size="sm" disabled={roles.length === 1} onClick={() => setRoles(roles.filter((_, j) => j !== i))}>
            Remove
          </Button>
        </div>
      ))}
      <div className="flex justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={() => setRoles([...roles, { role: '', fromSprint: 3 }])}>
          + Add role change (e.g. rotation at Sprint 3)
        </Button>
        <Button type="submit" size="sm" disabled={pending}>
          Save
        </Button>
      </div>
    </form>
  );
}
