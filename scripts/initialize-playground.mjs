import { mkdir, writeFile } from "node:fs/promises";
/* eslint-disable security/detect-non-literal-fs-filename -- starter files have fixed names under the local playground directory. */

const starterFiles = {
  "index.html": `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Counterfact playground</title>
  </head>
  <body>
    <main>
      <h1>Counterfact playground</h1>
      <p>Edit <code>playground/main.ts</code> to try a generated client.</p>
      <output id="result"></output>
    </main>
    <script type="module" src="/main.ts"></script>
  </body>
</html>
`,
  "main.ts": `const result = document.querySelector("#result");

if (result) {
  result.textContent = "TypeScript is running.";
}
`,
  "tsconfig.json": `{
  "extends": "../tsconfig.base.json",
  "compilerOptions": {
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "noEmit": true,
    "types": []
  },
  "include": ["main.ts"]
}
`,
};

export async function initializePlayground(directory) {
  await mkdir(directory, { recursive: true });
  await Promise.all(
    Object.entries(starterFiles).map(async ([name, contents]) => {
      try {
        await writeFile(new URL(name, directory), contents, { flag: "wx" });
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
    }),
  );
}
