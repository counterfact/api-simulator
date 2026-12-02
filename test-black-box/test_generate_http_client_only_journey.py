"""Steps for generating only a standalone API client."""

from pytest_bdd import given, parsers, scenario, then, when


def openapi_document(title: str, resource: str, schema_names: list[str]) -> dict:
    return {
        "openapi": "3.0.3",
        "info": {"title": title, "version": "1.0.0"},
        "paths": {
            f"/{resource}": {
                "get": {
                    "operationId": f"list_{resource}",
                    "responses": {
                        "200": {
                            "description": "ok",
                            "content": {
                                "application/json": {
                                    "schema": {
                                        "$ref": f"#/components/schemas/{schema_names[0]}"
                                    }
                                }
                            },
                        }
                    },
                }
            }
        },
        "components": {
            "schemas": {
                name: {
                    "type": "object",
                    "required": ["id"],
                    "properties": {"id": {"type": "string"}},
                }
                for name in schema_names
            }
        },
    }


def written_files(root):
    if not root.exists():
        return []
    return sorted(
        path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file()
    )


@scenario(
    "features/generate_http_client_only.feature",
    "Generate standalone clients for a configured portfolio",
)
def test_generate_clients_for_configured_portfolio():
    """Bind the configured client-only journey to its steps."""


@scenario(
    "features/generate_http_client_only.feature",
    "Reject conflicting or unsupported client-only commands",
)
def test_reject_conflicting_or_unsupported_client_commands():
    """Bind the rejected client-only journey to its steps."""


@given("a configured portfolio of grouped specs that also enables serving")
def configured_portfolio(journey):
    definitions = [
        ("billing", "invoices", ["Invoice", "Payment"]),
        ("catalog", "items", ["Item"]),
    ]
    specs = []
    for group, resource, schema_names in definitions:
        source = journey.write_json(
            f"contracts/{group}.json",
            openapi_document(group, resource, schema_names),
        )
        specs.append({"source": str(source), "group": group})

    journey.output = journey.project / "api"
    journey.config_path = journey.write_json(
        "counterfact.json",
        {
            "spec": specs,
            "destination": str(journey.output),
            "generateHttpClientOnly": True,
            "serve": True,
            "watch": True,
        },
    )


@when("I generate only the clients")
def generate_only_clients(journey):
    result = journey.run_cli("--config", journey.config_path, "--no-update-check")
    assert result.returncode == 0, f"{result.stdout}\n{result.stderr}"


@then("only a standalone client is written for each group")
def only_clients_are_written(journey):
    assert written_files(journey.output) == [
        "billing/clients/Invoices.ts",
        "billing/clients/index.ts",
        "billing/http-client.ts",
        "billing/types/Invoice.ts",
        "billing/types/Payment.ts",
        "catalog/clients/Items.ts",
        "catalog/clients/index.ts",
        "catalog/http-client.ts",
        "catalog/types/Item.ts",
    ]
    module = (journey.output / "billing/clients/Invoices.ts").read_text()
    assert "../types/index.js" not in module
    assert 'import type { Invoice } from "../types/Invoice.js";' in module
    assert "this.http.request<Invoice, unknown>" in module
    index = (journey.output / "billing/clients/index.ts").read_text()
    assert 'export * from "../http-client.js";' in index


@then("each schema has its own type file, named as in the contract")
def schema_types_are_split(journey):
    assert "export type Invoice = {" in (
        journey.output / "billing/types/Invoice.ts"
    ).read_text()
    assert "export type Payment = {" in (
        journey.output / "billing/types/Payment.ts"
    ).read_text()


@then("the config file's serving options are reported as ignored for the client")
def serving_options_are_reported(journey):
    result = journey.command_results["cli"]
    assert "Ignoring config file options" in result.stderr
    assert "serve" in result.stderr
    assert "watch" in result.stderr
    assert "Generated a standalone HTTP client" in result.stdout


@given("a single contract for a client")
def single_contract(journey):
    journey.spec_path = journey.write_json(
        "openapi.json", openapi_document("single", "widgets", ["Widget"])
    )
    journey.output = journey.project / "widgets"


@when("I combine the client-only flag with serving")
def combine_with_serving(journey):
    journey.run_cli(
        journey.spec_path,
        journey.output,
        "--generate-http-client-only",
        "--serve",
        "--no-update-check",
        name="rejected",
    )


@when("I generate only the client for a versioned spec")
def versioned_spec(journey):
    journey.config_path = journey.write_json(
        "versioned.json",
        {
            "spec": [
                {"source": str(journey.spec_path), "group": "w", "version": "v1"}
            ],
            "destination": str(journey.output),
        },
    )
    journey.run_cli(
        "--config",
        journey.config_path,
        "--generate-http-client-only",
        "--no-update-check",
        name="rejected",
    )


@then(
    parsers.parse(
        'the client-only command fails with "{message}" and writes nothing'
    )
)
def client_only_fails(journey, message):
    result = journey.command_results["rejected"]
    assert result.returncode == 1
    assert message in result.stderr
    assert written_files(journey.output) == []
