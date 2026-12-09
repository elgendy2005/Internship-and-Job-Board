import { STORIES, TOTAL_STORY_POINTS, type JourneyData } from '@ijb/shared';
import { ActSection } from '@/components/story/act';
import { StoryFrame } from '@/components/story/frame';
import { Rise, Source } from '@/components/story/ui';
import { RequestPath, Projects } from '@/components/story/viz/architecture';
import { Backlog, Estimation } from '@/components/story/viz/backlog';
import { AiUse, ChapterTimeline, Lessons, Retrospective, RunTerminal, StillOpen, UserFeedback } from '@/components/story/viz/closing';
import { EpicFlow, Opening, ScatteredToBoard, Users, type Milestone } from '@/components/story/viz/opening';
import { PullRequestFlow, SprintLoop, SprintNotes } from '@/components/story/viz/process';
import { CiPipeline, Coverage, GherkinReplay, TestPyramid } from '@/components/story/viz/quality';
import { DeadlineClock, DuplicateDemo, Enforcement, StateMachine } from '@/components/story/viz/rules';
import { AbdelazizMoment, AlaaMoment, AmrMoment, ElbarazanyMoment, ElGendyMoment, MemberMoment, PullRequestRail } from '@/components/story/viz/team';
import { getJourney } from '@/lib/data';
import { ACTS, BEYOND_MVP, PROBLEM, SUMMARY, VISION } from '@/story/doc';
import { evidence, latestRun, memberHistory, prByNumber, pullRequests } from '@/story/evidence';

export const dynamic = 'force-dynamic';

const act = (id: string) => {
  const i = ACTS.findIndex((a) => a.id === id);
  return { act: ACTS[i]!, n: i + 1 };
};

/** Calendar day of an ISO instant in Cairo, e.g. "9 Dec 2026". */
const cairoDay = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Cairo',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));

async function loadJourney(): Promise<JourneyData | null> {
  try {
    return await getJourney();
  } catch {
    return null; // the story still renders from the documentation and the repository
  }
}

export default async function JourneyPage() {
  const journey = await loadJourney();
  const entries = (journey?.entries ?? []).filter((e) => e.category !== 'release' || e.workStatus !== 'planned');
  const team = journey?.team ?? [];
  const roleOf = (slug: string) =>
    team
      .find((m) => m.slug === slug)
      ?.roles.map((r) => (r.fromSprint ? `${r.role} (from Sprint ${r.fromSprint})` : r.role))
      .join(' · ') ?? 'Developer';

  const vitest = latestRun('vitest');
  const bdd = latestRun('bdd');
  const sprint0 = memberHistory('ahmed-elgendy')?.byDay['2026-11-26'] ?? 0;
  const built = memberHistory('ahmed-elbarazany')?.byDay['2026-12-07'] ?? 0;
  const pr = (n: number) => prByNumber(n);

  const milestones: Milestone[] = [
    {
      date: '13 Nov 2026',
      label: 'Backlog estimated',
      detail: `${STORIES.length} stories, ${TOTAL_STORY_POINTS} story points, IJB-10 as the 2-point reference.`,
    },
    {
      date: '26 Nov 2026',
      label: 'Sprint 0 and weekly labs',
      detail: `${sprint0} commits: the first skeleton, CI, Docker, Lab 6 and Week 5 (PRs #1, #2).`,
    },
    {
      date: '7 Dec 2026',
      label: 'The platform is built',
      detail: `${built} commits: the NestJS API, the web app, this journey and the tests.`,
    },
    ...(pr(3)
      ? [
          {
            date: cairoDay(pr(3)!.mergedAt),
            label: 'CI fixed, labs restored',
            detail: 'PR #3, reviewed by two teammates.',
          },
        ]
      : []),
    ...(pr(7)
      ? [
          {
            date: cairoDay(pr(7)!.mergedAt),
            label: 'Team stories merged',
            detail: 'PRs #5, #6 and #7: IJB-19, IJB-20 and IJB-6, each reviewed.',
          },
        ]
      : []),
  ];

  const figures = [
    {
      label: 'Team members',
      value: team.length || evidence.git.members.length,
    },
    { label: 'User stories', value: STORIES.length },
    { label: 'Story points', value: TOTAL_STORY_POINTS },
    {
      label: 'Gherkin scenarios',
      value: evidence.gherkin.scenarioRuns,
      note: bdd ? `all passed · ${bdd.date}` : undefined,
    },
    {
      label: 'Automated tests',
      value: vitest?.vitest.tests ?? 0,
      note: vitest ? `Vitest · ${vitest.date}` : undefined,
    },
    { label: 'Merged pull requests', value: pullRequests.length },
  ];

  return (
    <StoryFrame acts={ACTS}>
      {/* 01 · Opening */}
      <section id="start" data-act className="relative">
        <Opening
          summary={SUMMARY}
          team={(team.length ? team : evidence.git.members).map((m) => ({
            name: m.name,
            role: 'roles' in m ? (m.roles[0]?.role ?? 'Developer') : 'Developer',
          }))}
          milestones={milestones}
          figures={figures}
        />
      </section>

      <ActSection {...act('problem')} title="Openings were everywhere. Applications were nowhere." lead={PROBLEM}>
        <ScatteredToBoard />
        <Rise className="mt-10 max-w-3xl">
          <p className="meta">Product vision</p>
          <p className="mt-2 text-[17px] leading-relaxed text-pretty">{VISION}</p>
        </Rise>
        <Users />
        <Source>Documentation §2 · docs/project/vision.md</Source>
      </ActSection>

      <ActSection
        {...act('scope')}
        title="Four epics, one journey for an internship."
        lead="The project brief defines four MVP epics. Together they move one internship from a company to a student’s offer."
      >
        <EpicFlow />
        <Rise className="mt-8 text-[14px] text-muted">{BEYOND_MVP}</Rise>
        <Source>Documentation §3.1, §3.3</Source>
      </ActSection>

      <ActSection
        {...act('rule')}
        title="The key rule, enforced in code and proven by scenarios."
        lead="Applications close at the end of the deadline day, a student can apply only once per posting, and a status only moves forward. Every demo below uses the real rule functions from the shared package and the real values from the feature files."
      >
        <div className="mt-12 grid gap-6 lg:grid-cols-2">
          <DeadlineClock />
          <DuplicateDemo />
          <StateMachine />
        </div>
        <Enforcement />
        <Source>Documentation §3.2, §7</Source>
      </ActSection>

      <ActSection
        {...act('backlog')}
        title="Fifteen stories on one map."
        lead="Stories were grouped into the five activities of the story map. Everything above the dashed line is the MVP."
      >
        <Backlog />
      </ActSection>

      <ActSection
        {...act('estimation')}
        title="Sized against one reference story."
        lead="Relative estimation on the Fibonacci scale, then a forecast that spreads the MVP over three Sprints."
      >
        <Estimation />
      </ActSection>

      <ActSection {...act('process')} title="One loop, five Sprints." lead="Each Sprint had a goal, a review and a retrospective. Scroll to move through them.">
        <SprintLoop />
        <SprintNotes />
      </ActSection>

      <ActSection
        {...act('dod')}
        title="Nothing is done until it passes the gate."
        lead="Every story is developed on its own branch and reaches main only through a reviewed pull request. Here is one real pull request making that trip."
      >
        <div className="mt-12">
          <PullRequestFlow number={5} />
        </div>
      </ActSection>

      <ActSection
        {...act('architecture')}
        title="Three deployable projects and one contract."
        lead="Follow a single application request through the system. Each step is one layer from the documentation."
      >
        <RequestPath />
        <Projects />
      </ActSection>

      <ActSection
        {...act('build')}
        title="Built chapter by chapter."
        lead="The published chapters of this journey, in order. Each one has the story, the technical details, the tests and the screenshots."
      >
        <ChapterTimeline entries={entries} />
      </ActSection>

      <ActSection
        {...act('quality')}
        title="Tested at every level."
        lead="From strict types to a browser driving the full hiring journey. The numbers are from the latest recorded run, with its date."
      >
        <TestPyramid />
        <GherkinReplay />
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Coverage />
          <CiPipeline />
        </div>
      </ActSection>

      <ActSection
        {...act('feedback')}
        title="Three users, four new stories."
        lead="On 9 December three people tried the deployed MVP on their own. What they found went straight into the backlog."
      >
        <UserFeedback />
      </ActSection>

      <ActSection
        {...act('team')}
        title="Five people, their own work."
        lead="Each moment is built from the member’s commits, pull requests and reviews, next to what the project documentation says they contributed."
      >
        <PullRequestRail />
        <div className="mt-6">
          <MemberMoment slug="ahmed-elgendy" role={roleOf('ahmed-elgendy')}>
            <ElGendyMoment />
          </MemberMoment>
          <MemberMoment slug="ahmed-elbarazany" role={roleOf('ahmed-elbarazany')}>
            <ElbarazanyMoment />
          </MemberMoment>
          <MemberMoment slug="abdelaziz-amir" role={roleOf('abdelaziz-amir')}>
            <AbdelazizMoment />
          </MemberMoment>
          <MemberMoment slug="mohamed-alaa" role={roleOf('mohamed-alaa')}>
            <AlaaMoment />
          </MemberMoment>
          <MemberMoment slug="mohamed-amr" role={roleOf('mohamed-amr')}>
            <AmrMoment />
          </MemberMoment>
        </div>
        <Source>Documentation §10 · git history (npm run journey:evidence) · content/pull-requests.json</Source>
      </ActSection>

      <ActSection {...act('run')} title="Run it, ship it, roll it back." lead="Node.js 22 LTS and npm are all that is needed locally; Docker Compose starts the whole stack.">
        <RunTerminal />
      </ActSection>

      <ActSection {...act('ai')} title="AI as a tool, never as an excuse." lead="Where AI helped, and the rules that kept every change explainable.">
        <AiUse />
      </ActSection>

      <ActSection {...act('lessons')} title="What we would keep, and what we would change." lead="From the Sprint 4 retrospective section of the documentation.">
        <Retrospective />
        <Lessons />
        <StillOpen />
      </ActSection>
    </StoryFrame>
  );
}
