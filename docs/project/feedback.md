# User Feedback: Sprint 3–4

**Date:** 9 December 2026
**Build tested:** the deployed MVP at https://set312.ecus.dev, with invented test data
**Method:** each user got the link and one task, used the site on their own, and then told us in their own words what worked and what did not. We wrote their answers down and turned the findings into backlog stories.

## Who tested and what they said

| User | Task | What worked | What did not / suggestion |
|---|---|---|---|
| Ali | Find a remote internship related to Python | Filters were easy. "Remote" cut the list from 6 to 2. Adding Python as a skill found the Machine Learning Research Intern at Nile Analytics | Some results were internships that had already closed. Suggested an **"Open only"** filter |
| Omar | Read an internship's details and start applying | Duration, deadline and responsibilities were clear. "Sign in to apply" went to Google sign-in without problems | Compensation showed **"Not specified"**, so he could not tell if it was paid. During sign-in he could no longer see **which internship he was applying to** |
| Mohamed | Understand how a company posts internships (Recruiters section) | The four-step explanation was clear. Liked that the Career Office reviews postings first | Did not know **how to get his company email authorised** by the Owner. Suggested a contact link or a **"Request access"** button |

## Findings turned into stories

| Finding | Story | Points | Sprint | Status |
|---|---|---:|---|---|
| Closed internships appear in search results (Ali) | IJB-26: "Open only" filter on the internship search | 3 | Sprint 4 | To do |
| Applicant loses track of the internship during sign-in (Omar) | IJB-27: show the internship title on the sign-in page when coming from "Sign in to apply" | 2 | Sprint 4 | To do |
| New recruiters don't know how to get access (Mohamed) | IJB-28: "Request access" link with clear instructions in the Recruiters section | 2 | Backlog | To do |
| Compensation "Not specified" is unclear (Omar) | IJB-29: recruiters state paid or unpaid; the details page shows it clearly | 2 | Backlog | To do |

### Acceptance criteria

**IJB-26: "Open only" filter**
- Given internships whose deadline has passed or that the recruiter closed, when I tick "Open only", then only internships I can still apply to are shown.
- When "Open only" is not ticked, the results are the same as before.
- The filter is kept in the page URL, so it survives a refresh and can be shared.

**IJB-27: Internship title on the sign-in page**
- Given I clicked "Sign in to apply" on an internship, when the sign-in page opens, then it shows "Sign in to apply for <internship title>".
- After I sign in, I return to that internship's page.
- If the link points to an internship that does not exist or is not approved, the sign-in page shows its normal text.

**IJB-28: Request access for recruiters**
- The Recruiters section on the home page has a "Request access" link.
- The link explains what to send (company name, work email) and where to send it.

**IJB-29: Paid or unpaid**
- When creating a posting, the recruiter must choose Paid or Unpaid (amount optional).
- The details page shows "Paid" or "Unpaid" instead of "Not specified".

## What we learned
- **Search works well,** but students expect results they can still apply to.
- **Applying should keep its context:** the user should always know which internship they are applying for.
- **Recruiter onboarding** is the least clear part of the product for a new visitor.
