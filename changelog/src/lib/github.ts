import 'server-only';

export interface CommitItem {
  sha: string;
  message: string;
  author: string;
  avatar: string | null;
  date: string;
  url: string;
}

/**
 * Real activity from the team's GitHub repository (GITHUB_REPO), revalidated hourly.
 * Returns null when the repository is not configured or GitHub is unreachable. Never fabricated.
 */
export async function getRecentCommits(limit = 12): Promise<{ repo: string; commits: CommitItem[] } | null> {
  const repo = process.env.GITHUB_REPO;
  if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) return null;
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/commits?per_page=${Math.min(limit, 30)}`, {
      headers: {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'ijb-changelog',
        ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
      },
      next: { revalidate: 3600 },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{
      sha: string;
      html_url: string;
      commit: { message: string; author: { name: string; date: string } | null };
      author: { login: string; avatar_url: string } | null;
    }>;
    return {
      repo,
      commits: data.map((c) => ({
        sha: c.sha.slice(0, 7),
        message: c.commit.message.split('\n')[0]!.slice(0, 140),
        author: c.author?.login ?? c.commit.author?.name ?? 'unknown',
        avatar: c.author?.avatar_url ?? null,
        date: c.commit.author?.date ?? '',
        url: c.html_url,
      })),
    };
  } catch {
    return null;
  }
}
