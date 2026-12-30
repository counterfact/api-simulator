"""OpenAPI fixtures for the generation CLI journeys."""


def openapi_document(title: str, schema_name: str) -> dict:
    return {
        "openapi": "3.0.3",
        "info": {"title": title, "version": "1.0.0"},
        "paths": {
            "/things": {
                "get": {
                    "responses": {
                        "200": {
                            "description": "ok",
                            "content": {
                                "application/json": {
                                    "schema": {
                                        "$ref": f"#/components/schemas/{schema_name}"
                                    }
                                }
                            },
                        }
                    }
                }
            }
        },
        "components": {
            "schemas": {
                schema_name: {
                    "type": "object",
                    "required": ["id"],
                    "properties": {"id": {"type": "string"}},
                }
            }
        },
    }


def written_files(root):
    if not root.exists():
        return []
    return sorted(
        path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file()
    )


def write_portfolio(journey):
    definitions = [
        ("invoices", "Invoice", {"group": "billing"}),
        ("items-v1", "Item", {"group": "catalog", "version": "v1"}),
        ("items-v2", "Item", {"group": "catalog", "version": "v2"}),
    ]
    specs = []
    for name, schema_name, options in definitions:
        source = journey.write_json(
            f"contracts/{name}.json", openapi_document(name, schema_name)
        )
        specs.append({"source": str(source), **options})

    return specs
