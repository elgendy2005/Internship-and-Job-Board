/**
 * The product backlog (from docs/requirements/stories.md and Jira project IJB).
 * Titles, epics and story points match the team's backlog. Completion status is NOT
 * stored here: the changelog derives it from published entries that reference each story.
 */
export interface Story {
  id: string;
  title: string;
  epic: string;
  points: number;
  mvp: boolean;
  plannedSprint: number;
}

export const EPICS = [
  'Access Platform',
  'Publish Internship',
  'Review & Approve',
  'Discover & Apply',
  'Manage Applications',
] as const;

export const STORIES: readonly Story[] = [
  { id: 'IJB-5', title: 'User Registration & Login', epic: 'Access Platform', points: 5, mvp: true, plannedSprint: 1 },
  { id: 'IJB-6', title: 'Create Internship Posting', epic: 'Publish Internship', points: 5, mvp: true, plannedSprint: 1 },
  { id: 'IJB-7', title: 'Set Internship Requirements & Deadline', epic: 'Publish Internship', points: 3, mvp: true, plannedSprint: 1 },
  { id: 'IJB-11', title: 'Review Pending Internship Postings', epic: 'Review & Approve', points: 3, mvp: true, plannedSprint: 1 },
  { id: 'IJB-15', title: 'Approve or Reject Internship Postings', epic: 'Review & Approve', points: 5, mvp: true, plannedSprint: 1 },
  { id: 'IJB-8', title: 'View Approved Internships', epic: 'Discover & Apply', points: 3, mvp: true, plannedSprint: 2 },
  { id: 'IJB-10', title: 'View Internship Details', epic: 'Discover & Apply', points: 2, mvp: true, plannedSprint: 2 },
  { id: 'IJB-19', title: 'Apply for Internship Using CV Link', epic: 'Discover & Apply', points: 5, mvp: true, plannedSprint: 2 },
  { id: 'IJB-20', title: 'Prevent Duplicate Applications', epic: 'Discover & Apply', points: 3, mvp: true, plannedSprint: 2 },
  { id: 'IJB-21', title: 'Enforce Internship Application Deadline', epic: 'Discover & Apply', points: 3, mvp: true, plannedSprint: 2 },
  { id: 'IJB-22', title: 'Track My Applications', epic: 'Manage Applications', points: 5, mvp: true, plannedSprint: 3 },
  { id: 'IJB-23', title: 'Recruiter Views Applicants', epic: 'Manage Applications', points: 3, mvp: true, plannedSprint: 3 },
  { id: 'IJB-24', title: 'Update Application Status', epic: 'Manage Applications', points: 5, mvp: true, plannedSprint: 3 },
  { id: 'IJB-25', title: 'Validate Application Status Transitions', epic: 'Manage Applications', points: 5, mvp: true, plannedSprint: 3 },
  { id: 'IJB-9', title: 'Search & Filter Internships', epic: 'Discover & Apply', points: 5, mvp: false, plannedSprint: 4 },
];

export const TOTAL_STORY_POINTS = STORIES.reduce((sum, s) => sum + s.points, 0);

export function storyById(id: string): Story | undefined {
  return STORIES.find((s) => s.id === id);
}

export const JIRA_BASE_URL = 'https://modagemy.atlassian.net/browse/';
