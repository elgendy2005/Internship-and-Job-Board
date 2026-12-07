@IJB-21
Feature: Enforce the internship application deadline
  As a recruiter
  I want applications to close at the deadline
  So that late applications are excluded

  Background:
    Given an approved internship whose deadline is "2027-01-15" in the "Africa/Cairo" timezone
    And a signed-in student

  Scenario: Applying on the last minute of the deadline day is accepted
    When the student applies with CV link "https://example.com/cv.pdf" at "2027-01-15T23:59:00+02:00"
    Then the application is created with status "APPLIED"

  Scenario: Applying after the deadline day has ended is rejected
    When the student applies with CV link "https://example.com/cv.pdf" at "2027-01-16T00:00:00+02:00"
    Then the application is rejected with "Applications for this internship are closed."
    And no application exists for that student
