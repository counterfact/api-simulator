import { expect, it } from "@jest/globals";

import { HttpClient } from "../src/http-client.js";

it("sends raw binary bytes with the declared media type instead of JSON encoding", async () => {
  const bytes = new Uint8Array([137, 80, 78, 71]);
  const client = new HttpClient({
    baseUrl: "https://example.test",
    customFetch: async (input, init) => {
      const request = new Request(input, init);
      expect(request.headers.get("content-type")).toBe("image/png");
      expect(new Uint8Array(await request.arrayBuffer())).toEqual(bytes);
      return new Response(null, { status: 204 });
    },
  });
  for (const body of [new Blob([bytes]), bytes.buffer]) {
    const response = await client.request({
      method: "PUT",
      path: "/image",
      type: "image/png",
      body,
    });
    expect(response.status).toBe(204);
  }
});
