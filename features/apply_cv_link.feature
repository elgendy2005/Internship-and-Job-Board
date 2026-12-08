# Executable version of our Lab 6 Part D scenarios (docs/lab6/project-scenarios.md).
@IJB-19
Feature: Apply for an internship using a CV link
  As a student
  I want to apply with a CV link
  So that the recruiter can review my application

  Background:
    Given an approved internship whose deadline is "2027-01-31" in the "Africa/Cairo" timezone
    And a signed-in student

  Scenario: A safe https CV link creates the application
    When the student applies with CV link "https://example.com/my-cv.pdf" at "2026-12-10T10:00:00+02:00"
    Then the application is created with status "APPLIED"

  Scenario Outline: An unsafe or invalid CV link is rejected (<case>)
    When the student applies with CV link "<cv_link>" at "2026-12-10T10:00:00+02:00"
    Then the application is rejected with "Please correct the highlighted fields."
    And the CV link error is "<reason>"
    And no application exists for that student

    Examples:
      | case               | cv_link                     | reason                                                 |
      | empty link         |                             | Enter a link.                                          |
      | not a link         | not a url                   | Enter a valid link starting with https://              |
      | plain http         | http://example.com/cv.pdf   | Only secure https:// links are accepted.               |
      | javascript link    | javascript:alert(1)         | Only secure https:// links are accepted.               |
      | local address      | https://localhost/cv.pdf    | Links to local or internal addresses are not allowed.  |
      | private network IP | https://192.168.1.5/cv.pdf  | Links to private network addresses are not allowed.    |