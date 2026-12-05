"""Drive configured plugins through the shipped CLI."""

import json

import pytest
from pytest_bdd import given, scenario, then, when

from support.journey import JourneyWorld, REPO_ROOT


@pytest.fixture
def journey():
    # Resolve the workspace's installed npm packages from an isolated project.
    world = JourneyWorld.create(parent=REPO_ROOT / "node_modules")
    try:
        yield world
    finally:
        world.cleanup()


@scenario("features/generate_plugins.feature", "Generate a configured class client")
def test_generate_class_client():
    """Bind standalone plugin generation steps."""


@scenario("features/generate_plugins.feature", "Reject a versioned class client portfolio")
def test_reject_versioned_class_client():
    """Bind versioned portfolio rejection steps."""


@given("a configured class client plugin and OpenAPI spec")
def configured_class_client(journey):
    spec = journey.write_json("openapi.json", {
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
    journey.config_path = journey.write_json("config/counterfact.yaml", {
        "spec": [{"source": str(spec), "group": "store"}],
        "destination": str(journey.output),
        "serve": True,
        "plugins": [{
            "module": "@counterfact/swagger-typescript-api-adapter",
            "options": {"moduleClassSuffix": "Client"},
        }],
    })


@given("one of the configured specs declares a version")
def add_versioned_spec(journey):
    config = json.loads(journey.config_path.read_text())
    config["spec"].append({**config["spec"][0], "group": "preview", "version": "v1"})
    journey.config_path.write_text(json.dumps(config), encoding="utf-8")


@when("I run generation plugins")
def run_generation_plugins(journey):
    journey.run_cli("--config", journey.config_path, "--generate-plugins", name="plugins")


@then("only standalone class client files are written")
def assert_class_client(journey):
    result = journey.command_results["plugins"]
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"
    assert "Generated plugin output (4 files)" in result.stdout
    assert "Ignoring config file options" in result.stderr
    assert sorted(path.relative_to(journey.output).as_posix()
                  for path in journey.output.rglob("*") if path.is_file()) == [
        "store/clients/PetsClient.ts",
        "store/clients/index.ts",
        "store/http-client.ts",
        "store/types/Pet.ts",
    ]
    assert "export class PetsClient" in (journey.output / "store/clients/PetsClient.ts").read_text()


@then("the plugin rejects the versioned portfolio before generating files")
def assert_version_rejected(journey):
    result = journey.command_results["plugins"]
    assert result.returncode == 1
    assert "does not support versioned APIs" in result.stderr
    assert not journey.output.exists()
