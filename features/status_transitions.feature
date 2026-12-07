@IJB-24 @IJB-25
Feature: Validate application status transitions
  As a recruiter
  I want invalid status changes to be blocked
  So that every application follows the hiring workflow

  Scenario Outline: Moving an application from <from> to <to> is <result>
    Given an application currently in status "<from>"
    When the recruiter of the company changes its status to "<to>"
    Then the change is <result>
    And the application status is "<final>"

    Examples:
      | from        | to          | result   | final       |
      | APPLIED     | SHORTLISTED | accepted | SHORTLISTED |
      | SHORTLISTED | INTERVIEW   | accepted | INTERVIEW   |
      | INTERVIEW   | OFFER       | accepted | OFFER       |
      | APPLIED     | REJECTED    | accepted | REJECTED    |
      | INTERVIEW   | REJECTED    | accepted | REJECTED    |
      | APPLIED     | OFFER       | rejected | APPLIED     |
      | INTERVIEW   | APPLIED     | rejected | INTERVIEW   |
      | REJECTED    | SHORTLISTED | rejected | REJECTED    |
      | OFFER       | REJECTED    | rejected | OFFER       |
