"""Drive the shipped fluent client executable and simulator migration diagnostics."""

from pytest_bdd import given, parsers, scenarios, then, when

from support.generation import openapi_document, write_portfolio, written_files
from support.journey import REPO_ROOT


FLUENT_BIN = (
    REPO_ROOT / "packages" / "fluent-client-generator" / "bin"
    / "fluent-client-generator.js"
)

scenarios("features/generate_client.feature")


@given("a portfolio with grouped and versioned specs in a client config")
def generation_portfolio(journey):
    journey.output = journey.project / "client"
    journey.config_path = journey.write_json("client.json", {
        "spec": write_portfolio(journey),
        "destination": str(journey.output),
    })


@given("a single OpenAPI contract")
def single_contract(journey):
    journey.spec_path = journey.write_json(
        "openapi.json", openapi_document("Widgets", "Widget")
    )


@when("I run the fluent client generator")
def generate_clients(journey):
    result = journey.run_cli(
        "--config", journey.config_path, executable=FLUENT_BIN,
    )
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"
    assert "Generated Fetch client" in result.stdout


@when("I run the fluent generator with a simulator-only serving setting")
def generate_with_serving(journey):
    config_path = journey.write_json("client.json", {
        "spec": str(journey.spec_path),
        "destination": str(journey.output),
        "serve": True,
    })
    journey.run_cli("--config", config_path, executable=FLUENT_BIN)


@then("the fluent generator rejects the simulator setting before writing files")
def reject_serving(journey):
    result = journey.command_results["cli"]
    assert result.returncode == 1, f"{result.stdout}\n{result.stderr}"
    assert "Unknown Fetch client config option: serve" in result.stderr
    assert not journey.output.exists()


@when("I run the simulator with its former standalone Fetch flag")
def retired_fetch_flag(journey):
    journey.run_cli(journey.spec_path, journey.output, "--generate-client")


@when(parsers.parse('I run the simulator with the retired config key "{key}"'))
def retired_fetch_config(journey, key):
    config_path = journey.write_json("counterfact.yaml", {
        "spec": str(journey.spec_path),
        "destination": str(journey.output),
        key: True,
    })
    journey.run_cli("--config", config_path)


@then("the simulator directs me to the fluent generator before starting")
def fluent_migration_message(journey):
    result = journey.command_results["cli"]
    assert result.returncode == 1, f"{result.stdout}\n{result.stderr}"
    assert "npx @counterfact/fluent-client-generator openapi.yaml ./client" in result.stderr
    assert "Mock server" not in result.stdout
    assert not journey.output.exists()


@then("only the client entry points, validators and referenced schemas are generated")
def only_clients_are_written(journey):
    assert written_files(journey.output) == [
        "billing/index.ts",
        "billing/response-validators.ts",
        "billing/types/components/schemas/Invoice.ts",
        "catalog/index.ts",
        "catalog/v1/index.ts",
        "catalog/v1/response-validators.ts",
        "catalog/v1/types/components/schemas/Item.ts",
        "catalog/v2/index.ts",
        "catalog/v2/response-validators.ts",
        "catalog/v2/types/components/schemas/Item.ts",
        "index.ts",
    ]
    for entry in ("billing", "catalog/v1", "catalog/v2"):
        assert "@counterfact/client/fetch" in (
            journey.output / entry / "index.ts"
        ).read_text()
    for entry in ("index.ts", "catalog/index.ts"):
        assert "export const createClient" in (journey.output / entry).read_text()
