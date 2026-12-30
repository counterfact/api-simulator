"""Drive the shipped standalone class client executable and exercise migration diagnostics."""

import json

import pytest
from pytest_bdd import given, parsers, scenarios, then, when

from support.journey import JourneyWorld, REPO_ROOT


STA_BIN = REPO_ROOT / "packages" / "sta-client-generator" / "bin" / "sta-client-generator.js"

scenarios("features/generate_sta_client.feature")


@pytest.fixture
def journey():
    world = JourneyWorld.create()
    try:
        yield world
    finally:
        world.cleanup()


@given("a configured class client and OpenAPI spec")
def configured_class_client(journey):
    journey.spec_path = journey.write_json("openapi.json", {
        "openapi": "3.1.0",
        "info": {"title": "Pets", "version": "1"},
        "paths": {"/pets": {"get": {
            "operationId": "listPets",
            "responses": {"200": {
                "description": "OK",
                "content": {"application/json": {
                    "schema": {"$ref": "#/components/schemas/Pet"},
                }},
            }},
        }}},
        "components": {"schemas": {
            "Pet": {"type": "object", "properties": {"name": {"type": "string"}}},
        }},
    })
    journey.config_path = journey.write_json("config/sdk.yaml", {
        "spec": [
            {"source": str(journey.spec_path), "group": "store"},
            {"source": str(journey.spec_path), "group": "catalog/pets"},
        ],
        "destination": str(journey.output),
        "moduleClassSuffix": "Client",
        "preferInterfaces": True,
    })


@given("one of the configured specs declares a version")
def add_versioned_spec(journey):
    config = json.loads(journey.config_path.read_text())
    config["spec"][-1]["version"] = "v1"
    journey.config_path.write_text(json.dumps(config), encoding="utf-8")


@given("one of the configured documents is missing")
def remove_document_source(journey):
    config = json.loads(journey.config_path.read_text())
    config["spec"][-1]["source"] = "./missing.json"
    journey.config_path.write_text(json.dumps(config), encoding="utf-8")


@when("I run sta-client-generator with the config")
def run_sta_client_generator(journey):
    journey.run_cli("--config", journey.config_path, name="sdk", executable=STA_BIN)


@when(parsers.parse('I run counterfact with the retired flag "{flag}"'))
def run_retired_flag(journey, flag):
    journey.run_cli(journey.spec_path, journey.output, flag)


@when(parsers.parse('I run counterfact with the retired config key "{key}"'))
def run_retired_config(journey, key):
    config = journey.write_json("counterfact.yaml", {
        "spec": str(journey.spec_path),
        "destination": str(journey.output),
        key: True,
    })
    journey.run_cli("--config", config)


@when(parsers.parse('I run counterfact with the retired nested generation key "{key}"'))
def run_retired_nested_config(journey, key):
    config = journey.write_json("counterfact.yaml", {
        "spec": str(journey.spec_path),
        "destination": str(journey.output),
        "generate": {key: True},
    })
    journey.run_cli("--config", config)


@then("only standalone class client files are written")
def assert_class_client(journey):
    result = journey.command_results["sdk"]
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"
    assert "Generated STA-compatible SDK (8 files)" in result.stdout
    assert sorted(path.relative_to(journey.output).as_posix()
                  for path in journey.output.rglob("*") if path.is_file()) == [
        f"{group}/{filename}"
        for group in ("catalog/pets", "store")
        for filename in ("clients/PetsClient.ts", "clients/index.ts", "http-client.ts", "types/Pet.ts")
    ]
    assert "export class PetsClient" in (journey.output / "store/clients/PetsClient.ts").read_text()
    assert "export interface Pet" in (journey.output / "store/types/Pet.ts").read_text()


@then("the generator rejects the versioned portfolio before writing files")
def assert_version_rejected(journey):
    result = journey.command_results["sdk"]
    assert result.returncode == 1
    assert "does not support versioned APIs" in result.stderr
    assert not journey.output.exists()


@then("generation fails before writing files for the first spec")
def assert_preflight_rejected(journey):
    result = journey.command_results["sdk"]
    assert result.returncode == 1
    assert "missing.json" in result.stderr
    assert not journey.output.exists()


@then("counterfact directs me to the standalone generator without starting")
def assert_migration_message(journey):
    result = journey.command_results["cli"]
    assert result.returncode == 1
    assert "npx @counterfact/sta-client-generator openapi.yaml ./sdk" in result.stderr
    assert "Mock server" not in result.stdout
    assert not journey.output.exists()


@then("counterfact suggests TypeScript import aliases")
def assert_type_alias_suggestion(journey):
    result = journey.command_results["cli"]
    assert "Use TypeScript import aliases" in result.stderr
