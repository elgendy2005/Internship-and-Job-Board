/**
 * Typed access to the generated evidence (npm run journey:evidence): Gherkin features, git history
 * per team member, merged pull requests and recorded test runs. Nothing here is typed in by hand.
 */
import raw from './generated/evidence.json';

export interface GherkinScenario {
  name: string;
  outline: boolean;
  steps: string[];
  examples: { header: string[]; rows: string[][] } | null;
  runs: number;
}
export interface GherkinFeature {
  file: string;
  name: string;
  tags: string[];
  description: string[];
  background: string[];
  scenarios: GherkinScenario[];
  runs: number;
}
export type Area = 'platform' | 'tests' | 'docs' | 'devops' | 'coursework';
export interface MemberCommit {
  hash: string;
  date: string;
  subject: string;
  files: number;
  insertions: number;
  deletions: number;
  areas: Area[];
}
export interface MemberHistory {
  slug: string;
  name: string;
  commits: number;
  firstDate: string | null;
  lastDate: string | null;
  byArea: Record<Area, number>;
  byDay: Record<string, number>;
  commitList: MemberCommit[];
}
export interface PullRequest {
  number: number;
  title: string;
  branch: string;
  author: string;
  createdAt: string;
  mergedAt: string;
  url: string;
  body: string;
  commits: { hash: string; subject: string; date: string }[];
  reviews: {
    reviewer: string;
    state: string;
    submittedAt: string;
    body: string;
  }[];
}
export interface TestRun {
  date: string;
  commit: string;
  where: string;
  vitest?: {
    files: number;
    tests: number;
    passed: number;
    unit: number;
    integration: number;
    api: number;
  };
  bdd?: { scenarios: number; steps: number; passed: number };
  coverage?: {
    scope: string;
    statements: number;
    branches: number;
    functions: number;
    lines: number;
    target: number;
  };
  e2e?: { tests: number; passed: number; note: string };
}

interface Evidence {
  generatedFrom: { refs: string[]; head: string };
  gherkin: {
    features: GherkinFeature[];
    scenarioRuns: number;
    scenarios: number;
  };
  git: { totalCommits: number; days: string[]; members: MemberHistory[] };
  pullRequests: { _source: string; pullRequests: PullRequest[] };
  testResults: { runs: TestRun[] };
}

export const evidence = raw as unknown as Evidence;

export const features = evidence.gherkin.features;
export const featureByFile = (file: string) => features.find((f) => f.file === file);
export const pullRequests = evidence.pullRequests.pullRequests;
export const prByNumber = (n: number) => pullRequests.find((p) => p.number === n);
export const memberHistory = (slug: string) => evidence.git.members.find((m) => m.slug === slug);

/** The most recent recorded value of each kind of test run. */
export function latestRun<K extends 'vitest' | 'bdd' | 'coverage' | 'e2e'>(kind: K): (TestRun & Required<Pick<TestRun, K>>) | undefined {
  return evidence.testResults.runs.filter((r) => r[kind]).sort((a, b) => b.date.localeCompare(a.date))[0] as (TestRun & Required<Pick<TestRun, K>>) | undefined;
}

export const MEMBER_NAMES: Record<string, string> = Object.fromEntries(evidence.git.members.map((m) => [m.slug, m.name]));
