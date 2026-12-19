Feature: Generate a typed Fetch client
  The fluent client generator writes clients for configured specifications and versions.

  Scenario: Generate a Fetch client for a configured portfolio
    Given a portfolio with grouped and versioned specs in a client config
    When I run the fluent client generator
    Then only the client entry points, validators and referenced schemas are generated

  Scenario: Reject a simulator-only setting in a client config
    Given a single OpenAPI contract
    When I run the fluent generator with a simulator-only serving setting
    Then the fluent generator rejects the simulator setting before writing files

  Scenario: Direct users of the old Fetch CLI flag to the independent generator
    Given a single OpenAPI contract
    When I run the simulator with its former standalone Fetch flag
    Then the simulator directs me to the fluent generator before starting

  Scenario Outline: Report retired Fetch configuration before simulator startup
    Given a single OpenAPI contract
    When I run the simulator with the retired config key "<key>"
    Then the simulator directs me to the fluent generator before starting

    Examples:
      | key             |
      | generateClient  |
      | generate-client |
