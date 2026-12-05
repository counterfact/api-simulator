import nodePath from "node:path";

import type { GenerationPlugin } from "@counterfact/generator/experimental";

import { generateClient } from "./client-generator.js";
import { resolveOptions } from "./options.js";

/** Generates the standalone class-based client for each loaded specification. */
const generate: GenerationPlugin = async (inputs, rawOptions) => {
  const options = resolveOptions(rawOptions);
  const destinations = new Set<string>();
  for (const { version, destination } of inputs) {
    if (version.trim() !== "") {
      throw new Error(
        "The standalone HTTP client does not support versioned APIs.",
      );
    }
    const key = nodePath.resolve(destination).toLowerCase();
    if (destinations.has(key)) {
      throw new Error(
        `Each standalone HTTP client needs a distinct destination: ${destination}.`,
      );
    }
    destinations.add(key);
  }

  let count = 0;
  for (const { specification, destination } of inputs) {
    count += (await generateClient(specification, destination, options)).length;
  }
  return count;
};

export default generate;
