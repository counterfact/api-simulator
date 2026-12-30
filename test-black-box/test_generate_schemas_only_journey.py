"""Steps for generating only the schema types of a contract."""

from pytest_bdd import given, scenario, then, when


from support.generation import openapi_document, write_portfolio, written_files


@scenario(
    "features/generate_schemas_only.feature",
    "Generate schemas for a configured portfolio",
)
def test_generate_schemas_for_configured_portfolio():
    """Bind the configured schema-only journey to its steps."""


@scenario(
    "features/generate_schemas_only.feature",
    "Reject conflicting or incomplete schema-only commands",
)
def test_reject_conflicting_or_incomplete_commands():
    """Bind the rejected schema-only journey to its steps."""


@scenario(
    "features/generate_schemas_only.feature",
    "Reject a quoted boolean schema setting",
)
def test_reject_quoted_schema_setting():
    """Bind the invalid YAML setting journey to its steps."""


@given(
    "a configured portfolio with grouped and versioned specs that also enables serving"
)
def configured_portfolio(journey):
    specs = write_portfolio(journey)

    journey.output = journey.project / "schemas"
    journey.config_path = journey.write_json(
        "counterfact.json",
        {
            "spec": specs,
            "destination": str(journey.output),
            "generate": True,
            "buildCache": True,
            "serve": True,
        },
    )


@when("I generate only the schemas")
def generate_only_schemas(journey):
    result = journey.run_cli(
        "--config",
        journey.config_path,
        "--generate-schemas-only",
        "--no-update-check",
    )
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"


@then("only the schema types are written beside their group and version")
def only_schemas_are_written(journey):
    assert written_files(journey.output) == [
        "billing/Invoice.ts",
        "catalog/v1/Item.ts",
        "catalog/v2/Item.ts",
    ]


@then("the config file's serving options are reported as ignored")
def serving_options_are_reported(journey):
    stderr = journey.command_results["cli"].stderr
    assert "Ignoring config file options" in stderr
    assert "serve" in stderr
    assert "Generated 3 schema files" in journey.command_results["cli"].stdout


@given("a single contract with schemas")
def single_contract(journey):
    journey.spec_path = journey.write_json(
        "openapi.json", openapi_document("single", "Widget")
    )
    journey.output = journey.project / "widgets"


@when("I combine the schema-only flag with serving")
def combine_with_serving(journey):
    journey.command_results["conflict"] = journey.run_cli(
        journey.spec_path,
        journey.output,
        "--generate-schemas-only",
        "--serve",
        "--no-update-check",
        name="conflict",
    )


@then("the command fails and writes nothing")
def conflict_fails(journey):
    result = journey.command_results["conflict"]
    assert result.returncode == 1
    assert "cannot be combined with --serve" in result.stderr
    assert written_files(journey.output) == []


@when("I omit the destination")
def omit_destination(journey):
    journey.run_cli(
        journey.spec_path,
        "--generate-schemas-only",
        "--no-update-check",
        name="no-destination",
    )


@then("the command requires a destination and writes nothing")
def destination_is_required(journey):
    result = journey.command_results["no-destination"]
    assert result.returncode == 1
    assert "requires a destination directory" in result.stderr
    assert written_files(journey.project / "types") == []
    assert not (journey.project / "Widget.ts").exists()


@when("I generate schemas with ignore-nullable set to the string false")
def generate_with_quoted_boolean(journey):
    config = journey.write_text("counterfact.yaml", 'ignore-nullable: "false"\n')
    journey.run_cli(
        journey.spec_path,
        journey.output,
        "--config",
        config,
        "--generate-schemas-only",
        "--no-update-check",
    )


@then("the command identifies the invalid setting and writes nothing")
def reports_invalid_schema_setting(journey):
    result = journey.command_results["cli"]
    assert result.returncode == 1, f"{result.stdout}\n{result.stderr}"
    assert "--ignore-nullable must be a boolean" in result.stderr
    assert written_files(journey.output) == []
