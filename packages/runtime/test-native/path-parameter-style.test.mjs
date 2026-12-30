import { once } from "node:events";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { usingTemporaryFiles } from "using-temporary-files";
import { ContextRegistry } from "../dist/server/context-registry.js";
import { ModuleLoader } from "../dist/server/module-loader.js";
import { Registry } from "../dist/server/registry.js";

async function addUnderscoreRoutes($) {
  await $.add("package.json", '{ "type": "module" }');
  await $.add(
    "pets/mine.js",
    'export function GET() { return { body: "mine" }; }',
  );
  await $.add(
    "pets/_petId_.js",
    'export function GET() { return { body: "pet" }; }',
  );
  await $.add(
    "pets/_petId_/toys/_toyId_.js",
    'export function GET() { return { body: "toy" }; }',
  );
}

function underscoreLoader(
  $,
  registry,
  contextRegistry = new ContextRegistry(),
) {
  return new ModuleLoader(
    $.path("."),
    registry,
    contextRegistry,
    undefined,
    undefined,
    undefined,
    undefined,
    "underscore",
  );
}

describe("a module loader with the underscore path parameter style", () => {
  it("registers underscore-wrapped file names as path parameters", async () => {
    await usingTemporaryFiles(async ($) => {
      await addUnderscoreRoutes($);
      const registry = new Registry();
      await underscoreLoader($, registry).load();

      const pet = registry.handler("/pets/abc-123", "GET");
      assert.equal(pet.matchedPath, "/pets/{petId}");
      assert.deepEqual(pet.path, { petId: "abc-123" });
      assert.equal(pet.module.GET().body, "pet");

      const toy = registry.handler("/pets/abc/toys/t9", "GET");
      assert.equal(toy.matchedPath, "/pets/{petId}/toys/{toyId}");
      assert.deepEqual(toy.path, { petId: "abc", toyId: "t9" });

      // Literal segments still take precedence over parameters.
      assert.equal(
        registry.handler("/pets/mine", "GET").module.GET().body,
        "mine",
      );
    });
  });

  it("registers contexts and middleware under brace-style route paths", async () => {
    const middleware = new Map();
    class MiddlewareRegistry extends Registry {
      addMiddleware(url, callback) {
        middleware.set(url, callback());
      }
    }
    await usingTemporaryFiles(async ($) => {
      await addUnderscoreRoutes($);
      await $.add("_.context.js", 'export class Context { name = "root" }');
      await $.add(
        "pets/_petId_/_.context.js",
        'export class Context { name = "pet" }',
      );
      await $.add(
        "pets/_petId_/_.middleware.js",
        'export function middleware() { return "pet"; }',
      );
      const contextRegistry = new ContextRegistry();
      await underscoreLoader(
        $,
        new MiddlewareRegistry(),
        contextRegistry,
      ).load();

      assert.equal(contextRegistry.find("/pets/{petId}").name, "pet");
      assert.equal(contextRegistry.find("/pets/{petId}/toys").name, "pet");
      assert.equal(contextRegistry.find("/pets/mine").name, "root");
      assert.equal(middleware.get("/pets/{petId}"), "pet");
    });
  });

  it("falls back to the parent context when a parameter context is deleted", async (t) => {
    await usingTemporaryFiles(async ($) => {
      await addUnderscoreRoutes($);
      await $.add("_.context.js", 'export class Context { name = "root" }');
      await $.add(
        "pets/_petId_/_.context.js",
        'export class Context { name = "pet" }',
      );
      const contextRegistry = new ContextRegistry();
      const loader = underscoreLoader($, new Registry(), contextRegistry);
      await loader.load();
      t.after(() => loader.stopWatching());
      await loader.watch();
      assert.equal(contextRegistry.find("/pets/{petId}").name, "pet");

      const removed = once(loader, "remove");
      await $.remove("pets/_petId_/_.context.js");
      await removed;

      assert.equal(contextRegistry.find("/pets/{petId}").name, "root");
      await loader.stopWatching();
    });
  });

  it("unregisters a parameter route when its file is deleted", async (t) => {
    await usingTemporaryFiles(async ($) => {
      await addUnderscoreRoutes($);
      const registry = new Registry();
      const loader = underscoreLoader($, registry);
      await loader.load();
      t.after(() => loader.stopWatching());
      await loader.watch();
      assert.equal(registry.exists("GET", "/pets/abc"), true);

      const removed = once(loader, "remove");
      await $.remove("pets/_petId_.js");
      await removed;

      assert.equal(registry.exists("GET", "/pets/abc"), false);
      assert.equal(registry.exists("GET", "/pets/mine"), true);
      await loader.stopWatching();
    });
  });
});

describe("a module loader with the default braces path parameter style", () => {
  it("treats underscore-wrapped file names as literal segments", async () => {
    await usingTemporaryFiles(async ($) => {
      await addUnderscoreRoutes($);
      const registry = new Registry();
      await new ModuleLoader($.path("."), registry).load();

      assert.equal(registry.exists("GET", "/pets/_petId_"), true);
      assert.equal(registry.exists("GET", "/pets/abc"), false);
    });
  });
});
