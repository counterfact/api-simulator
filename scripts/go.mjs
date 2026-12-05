import { fileURLToPath } from "node:url";

// eslint-disable-next-line import/no-unresolved -- Vite exposes its Node API through package exports.
import { createServer } from "vite";

import { runCli } from "../packages/counterfact/dist/cli/run.js";
import { initializePlayground } from "./initialize-playground.mjs";

const playground = new URL("../playground/", import.meta.url);
const root = fileURLToPath(playground);

await runCli(process.argv, async (port) => {
  await initializePlayground(playground);
  const server = await createServer({
    configFile: false,
    root,
    server: {
      host: "127.0.0.1",
      proxy: {
        "^/api(?:/|\\?|$)": {
          target: `http://127.0.0.1:${port}`,
          rewrite: (path) => path.replace(/^\/api\/?/u, "/"),
        },
      },
    },
  });
  await server.listen();
  process.stdout.write("Browser playground\n");
  server.printUrls();
});
