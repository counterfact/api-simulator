Feature: Generate code with an external plugin

  Scenario: Generate a configured class client
    Given a configured class client plugin and OpenAPI spec
    When I run generation plugins
    Then only standalone class client files are written

  Scenario: Reject a versioned class client portfolio
    Given a configured class client plugin and OpenAPI spec
    And one of the configured specs declares a version
    When I run generation plugins
    Then the plugin rejects the versioned portfolio before generating files
