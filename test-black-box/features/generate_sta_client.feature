Feature: Generate a standalone class-based SDK

  Scenario: Generate a configured class client
    Given a configured class client and OpenAPI spec
    When I run sta-client-generator with the config
    Then only standalone class client files are written

  Scenario: Reject a versioned class client portfolio
    Given a configured class client and OpenAPI spec
    And one of the configured specs declares a version
    When I run sta-client-generator with the config
    Then the generator rejects the versioned portfolio before writing files

  Scenario: Reject a portfolio with an unreadable OpenAPI document
    Given a configured class client and OpenAPI spec
    And one of the configured documents is missing
    When I run sta-client-generator with the config
    Then generation fails before writing files for the first spec

  Scenario Outline: Report retired class client CLI flags before simulator startup
    Given a configured class client and OpenAPI spec
    When I run counterfact with the retired flag "<flag>"
    Then counterfact directs me to the standalone generator without starting

    Examples:
      | flag                        |
      | --generate-plugins          |
      | --generate-client-only      |
      | --generate-http-client-only |
      | --generate-http-client      |

  Scenario Outline: Report retired class client config before simulator startup
    Given a configured class client and OpenAPI spec
    When I run counterfact with the retired config key "<key>"
    Then counterfact directs me to the standalone generator without starting

    Examples:
      | key                      |
      | plugins                  |
      | generatePlugins          |
      | generateClientOnly       |
      | generate-http-client     |
      | generate-http-client-only |
      | moduleNameIndex          |
      | moduleNameFirstTag       |
      | moduleClassSuffix        |
      | apiClassName             |
      | unwrapResponseData       |
      | typePrefix               |
      | typeSuffix               |

  Scenario: Explain how to replace a retired schema type prefix
    Given a configured class client and OpenAPI spec
    When I run counterfact with the retired flag "--type-prefix=Dto"
    Then counterfact directs me to the standalone generator without starting
    And counterfact suggests TypeScript import aliases

  Scenario Outline: Report retired nested class client config before simulator startup
    Given a configured class client and OpenAPI spec
    When I run counterfact with the retired nested generation key "<key>"
    Then counterfact directs me to the standalone generator without starting

    Examples:
      | key                |
      | httpClient         |
      | moduleNameFirstTag |
      | module-name-index  |
