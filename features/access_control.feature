@security @IJB-5 @IJB-23
Feature: Access control and tenant isolation
  Roles come only from trusted server-side data, and each company sees only its own applicants.

  Scenario: A recruiter cannot see another company's applicants
    Given an application currently in status "APPLIED"
    And a recruiter from a different company
    When that recruiter lists applicants for the internship
    Then the request fails with "NOT_FOUND"

  Scenario: An unverified email on a recruiter allowlist does not grant the recruiter role
    Given the company "Acme Robotics" authorizes the email "hr@acme.test"
    When someone signs in with Google as "hr@acme.test" without a verified email
    Then they are signed in with the role "STUDENT"

  Scenario: A verified email on a recruiter allowlist grants the recruiter role
    Given the company "Acme Robotics" authorizes the email "hr@acme.test"
    When someone signs in with Google as "hr@acme.test" with a verified email
    Then they are signed in with the role "RECRUITER"
