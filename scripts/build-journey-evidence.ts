/**
 * Builds the evidence the Development Journey visualises, straight from the repository:
 *
 *   - every Gherkin feature in features/ (scenarios, steps and Examples tables), and
 *   - the git history of main plus the archived coursework branch, summarised per team member,
 *   - content/pull-requests.json (merged PRs and reviews, from the GitHub API), and
 *   - content/test-results.json (real test runs with their date).
 *
 *   npm run journey:evidence     → changelog/src/story/generated/evidence.json
 *
 * The output is committed, so the journey never shows a number that was typed in by hand.
 * Commits that change no files are skipped. Emails are used only to map authors to team members
 * and are never written to the output.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const OUT = path.resolve('changelog/src/story/generated/evidence.json');
const REFS = ['main', 'origin/archive/main-before-ijb'];

// ---- Gherkin --------------------------------------------------------------------------------

interface Scenario {
  name: string;
  outline: boolean;
  steps: string[];
  examples: { header: string[]; rows: string[][] } | null;
  runs: number;
}
interface Feature {
  file: string;
  name: string;
  tags: string[];
  description: string[];
  background: string[];
  scenarios: Scenario[];
  runs: number;
}

function parseFeature(file: string): Feature {
  const lines = readFileSync(path.join('features', file), 'utf8').split(/\r?\n/);
  const feature: Feature = { file, name: '', tags: [], description: [], background: [], scenarios: [], runs: 0 };
  let mode: 'head' | 'background' | 'scenario' | 'examples' = 'head';
  let current: Scenario | null = null;
  const cells = (l: string) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('@')) {
      if (!feature.name) feature.tags.push(...line.split(/\s+/).map((t) => t.slice(1)));
      continue;
    }
    if (line.startsWith('Feature:')) {
      feature.name = line.slice(8).trim();
      continue;
    }
    if (line.startsWith('Background:')) {
      mode = 'background';
      continue;
    }
    const sc = /^(Scenario Outline|Scenario):\s*(.*)$/.exec(line);
    if (sc) {
      current = { name: sc[2]!, outline: sc[1] === 'Scenario Outline', steps: [], examples: null, runs: 1 };
      feature.scenarios.push(current);
      mode = 'scenario';
      continue;
    }
    if (line.startsWith('Examples:')) {
      mode = 'examples';
      continue;
    }
    if (mode === 'examples' && current && line.startsWith('|')) {
      if (!current.examples) current.examples = { header: cells(line), rows: [] };
      else current.examples.rows.push(cells(line));
      continue;
    }
    if (/^(Given|When|Then|And|But)\b/.test(line)) {
      if (mode === 'background') feature.background.push(line);
      else if (current) current.steps.push(line);
      continue;
    }
    if (mode === 'head' && feature.name) feature.description.push(line);
  }
  for (const s of feature.scenarios) s.runs = s.outline ? (s.examples?.rows.length ?? 0) : 1;
  feature.runs = feature.scenarios.reduce((n, s) => n + s.runs, 0);
  return feature;
}

const features = readdirSync('features')
  .filter((f) => f.endsWith('.feature'))
  .sort()
  .map(parseFeature);

// ---- Git ------------------------------------------------------------------------------------

/** Git author name (lower case) → team member slug in content/team.json. */
const AUTHORS: Record<string, string> = {
  'ahmed elgendy': 'ahmed-elgendy',
  elgendy2005: 'ahmed-elgendy',
  ahmedelbrazany1: 'ahmed-elbarazany',
  'ahmed elbarazany': 'ahmed-elbarazany',
  'abdelaziz2005-star': 'abdelaziz-amir',
  'abdelaziz amir': 'abdelaziz-amir',
  'mohamed alaa': 'mohamed-alaa',
  'mohamedalaaeldin195-lgtm': 'mohamed-alaa',
  'mohamed amr': 'mohamed-amr',
  'mohamed851-bot': 'mohamed-amr',
};

type Area = 'platform' | 'tests' | 'docs' | 'devops' | 'coursework';
function areaOf(file: string): Area {
  if (/^(lab6|week5)\//.test(file) || /^docs\/(lab6|week5)\//.test(file)) return 'coursework';
  if (/^(tests|features)\//.test(file) || /\.test\.ts$/.test(file)) return 'tests';
  if (/(^|\/)Dockerfile$|^docker-compose|^\.github\/|^\.dockerignore/.test(file)) return 'devops';
  if (/^docs\/|\.md$|^content\//.test(file)) return 'docs';
  return 'platform';
}

const existingRefs = REFS.filter((r) => {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', r], { stdio: 'ignore' });
    return true;
  } catch {
    console.warn(`! ref ${r} not found, skipped`);
    return false;
  }
});

const SEP = '\x1f';
const log = execFileSync('git', ['log', ...existingRefs, '--no-merges', '--date=iso-strict', `--format=@@${['%h', '%an', '%ad', '%s'].join(SEP)}`, '--numstat'], {
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});

interface Commit {
  hash: string;
  member: string | null;
  author: string;
  date: string;
  subject: string;
  files: number;
  insertions: number;
  deletions: number;
  areas: Area[];
}

const commits: Commit[] = [];
for (const block of log.split('@@').filter(Boolean)) {
  const [head = '', ...rest] = block.split('\n');
  const [hash = '', author = '', date = '', subject = ''] = head.split(SEP);
  const stats = rest.filter((l) => /^(\d+|-)\t(\d+|-)\t/.test(l));
  if (!stats.length) continue; // empty commit: nothing to show
  let insertions = 0;
  let deletions = 0;
  const areas = new Set<Area>();
  for (const s of stats) {
    const [a, d, file = ''] = s.split('\t');
    insertions += Number(a) || 0;
    deletions += Number(d) || 0;
    areas.add(areaOf(file.replace(/^.*=> /, '').replace(/[{}]/g, '')));
  }
  commits.push({ hash, member: AUTHORS[author.toLowerCase()] ?? null, author, date: date.slice(0, 10), subject, files: stats.length, insertions, deletions, areas: [...areas] });
}
commits.sort((a, b) => a.date.localeCompare(b.date) || a.hash.localeCompare(b.hash));

const team = JSON.parse(readFileSync('content/team.json', 'utf8')) as { members: { slug: string; name: string }[] };
const members = team.members.map((m) => {
  const mine = commits.filter((c) => c.member === m.slug);
  const byArea: Record<Area, number> = { platform: 0, tests: 0, docs: 0, devops: 0, coursework: 0 };
  const byDay: Record<string, number> = {};
  for (const c of mine) {
    for (const a of c.areas) byArea[a]++;
    byDay[c.date] = (byDay[c.date] ?? 0) + 1;
  }
  return {
    slug: m.slug,
    name: m.name,
    commits: mine.length,
    insertions: mine.reduce((n, c) => n + c.insertions, 0),
    deletions: mine.reduce((n, c) => n + c.deletions, 0),
    firstDate: mine[0]?.date ?? null,
    lastDate: mine.at(-1)?.date ?? null,
    byArea,
    byDay,
    commitList: mine.map(({ hash, date, subject, files, insertions, deletions, areas }) => ({ hash, date, subject, files, insertions, deletions, areas })),
  };
});

const unmapped = [...new Set(commits.filter((c) => !c.member).map((c) => c.author))];
if (unmapped.length) console.warn(`! unmapped git authors: ${unmapped.join(', ')}`);

const days = [...new Set(commits.map((c) => c.date))].sort();

// Hand-recorded facts with their own sources: merged pull requests (GitHub API) and real test runs.
const pullRequests = JSON.parse(readFileSync('content/pull-requests.json', 'utf8'));
const testResults = JSON.parse(readFileSync('content/test-results.json', 'utf8'));

const evidence = {
  generatedFrom: { refs: existingRefs, head: execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim() },
  gherkin: { features, scenarioRuns: features.reduce((n, f) => n + f.runs, 0), scenarios: features.reduce((n, f) => n + f.scenarios.length, 0) },
  git: { totalCommits: commits.length, days, members },
  pullRequests,
  testResults,
};

mkdirSync(path.dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(evidence, null, 2)}\n`);
console.log(
  `✔ ${features.length} features, ${evidence.gherkin.scenarioRuns} scenario runs; ${commits.length} commits over ${days.length} days → ${path.relative(process.cwd(), OUT)}`,
);
