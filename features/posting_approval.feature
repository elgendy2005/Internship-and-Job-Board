@IJB-11 @IJB-15 @IJB-8
Feature: Career Office approval controls what students can see
  As a Career Office reviewer
  I want to approve or reject pending postings
  So that only approved opportunities are published

  Background:
    Given a recruiter has submitted the internship "Embedded Systems Intern"

  Scenario: A pending posting is hidden from students
    Then students cannot find "Embedded Systems Intern"

  Scenario: Approving a posting publishes it
    When the Career Office approves "Embedded Systems Intern"
    Then students can find "Embedded Systems Intern"

  Scenario: Rejecting without a reason is not allowed
    When the Career Office rejects "Embedded Systems Intern" with reason ""
    Then the review is refused
    And "Embedded Systems Intern" is still pending

  Scenario: Rejecting with a reason keeps the posting hidden and informs the recruiter
    When the Career Office rejects "Embedded Systems Intern" with reason "Please add the weekly hours and stipend."
    Then students cannot find "Embedded Systems Intern"
    And the recruiter sees the rejection reason "Please add the weekly hours and stipend."
