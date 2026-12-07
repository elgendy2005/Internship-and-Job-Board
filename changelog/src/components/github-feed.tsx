import { getRecentCommits } from '@/lib/github';
import { Reveal } from './motion';

export async function GitHubFeed() {
  const feed = await getRecentCommits(10);
  return (
    <section id="live-activity" aria-labelledby="gh-title" className="border-t border-line pt-16 pb-24">
      <Reveal>
        <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-teal">Live from GitHub</div>
        <h2 id="gh-title" className="mt-4 font-display text-4xl sm:text-5xl">
          Latest commits
        </h2>
      </Reveal>
      {feed && feed.commits.length ? (
        <Reveal className="mt-10">
          <p className="mb-4 text-sm text-muted">
            Pulled from <span className="font-mono">{feed.repo}</span> and refreshed hourly.
          </p>
          <ol className="divide-y divide-line rounded-2xl border border-line">
            {feed.commits.map((c) => (
              <li key={c.sha}>
                <a href={c.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 px-5 py-3.5 hover:bg-ink-2">
                  <span className="font-mono text-xs text-amber">{c.sha}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{c.message}</span>
                  <span className="hidden shrink-0 text-xs text-faint sm:inline">
                    {c.author} · {c.date ? new Date(c.date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : ''}
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </Reveal>
      ) : (
        <Reveal className="mt-8 max-w-2xl text-muted">
          Live activity is unavailable right now. The repository may be private, not yet configured (<span className="font-mono">GITHUB_REPO</span>), or GitHub
          could not be reached. Nothing is shown rather than anything invented.
        </Reveal>
      )}
    </section>
  );
}
