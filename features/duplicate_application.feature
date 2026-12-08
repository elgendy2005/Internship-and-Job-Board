@IJB-20
Feature: Prevent duplicate applications
  As a student
  I want a clear message if I already applied
  So that I do not submit the same application twice

  Scenario: A second application to the same internship is rejected
    Given an approved internship whose deadline is "2027-01-31" in the "Africa/Cairo" timezone
    And a signed-in student
    And the student has already applied to the internship
    When the student applies with CV link "https://example.com/cv-v2.pdf" at "2026-12-10T10:00:00+02:00"
    Then the application is rejected with "You have already applied to this internship."
    And exactly 1 application exists for that student and internship

  Scenario: Applying to a different internship is still allowed
    Given an approved internship whose deadline is "2027-01-31" in the "Africa/Cairo" timezone
    And a signed-in student
    And the student has already applied to the internship
    And a second approved internship whose deadline is "2027-02-28"
    When the student applies with CV link "https://example.com/cv.pdf" at "2026-12-10T10:00:00+02:00"
    Then the application is created with status "APPLIED"
    And the student has 2 applications in total