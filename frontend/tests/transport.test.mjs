import test from "node:test";
import assert from "node:assert/strict";
import { identify, Writer } from "../src/transport.ts";

test("only the latest unsent preferences are stored, in order around edits", async (t) => {
  const posts = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/session") return Response.json({ csrf: "test" });
    const body = JSON.parse(options.body);
    posts.push(body);
    return Response.json({ revision: body.revision + 1 });
  });
  await identify();
  const writer = new Writer(5, () => {}, assert.fail);
  writer.preferences({ query: "stale" });
  writer.preferences({ query: "first" });
  const saved = writer.send([{ action: "edit" }]);
  writer.preferences({ query: "last", theme: "light" });
  writer.preferences({ query: "last", theme: "dark" });
  const next = writer.send([{ action: "order" }]);
  assert.equal(await saved, true);
  assert.equal(await next, true);
  assert.deepEqual(
    posts.map((p) => p.revision),
    [5, 6, 7, 8],
  );
  assert.deepEqual(
    posts.map((p) => p.commands[0]),
    [
      { action: "prefs", fields: { query: "first" } },
      { action: "edit" },
      { action: "prefs", fields: { query: "last", theme: "dark" } },
      { action: "order" },
    ],
  );
  assert.equal(writer.pending, false);
});

test("an interrupted preference save retries its original ID and payload", async (t) => {
  const posts = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    if (path === "/api/session") return Response.json({ csrf: "test" });
    posts.push(JSON.parse(options.body));
    if (posts.length === 1) return new Response(null, { status: 503 });
    return Response.json({ revision: posts.at(-1).revision + 1 });
  });
  await identify();
  const failed = Promise.withResolvers();
  const writer = new Writer(0, () => {}, failed.resolve);
  writer.preferences({ query: "old" });
  assert.equal(await failed.promise, 503);
  writer.preferences({ query: "new" });
  const done = writer.send([{ action: "edit" }]);
  writer.retry();
  assert.equal(await done, true);
  assert.deepEqual(posts[0], posts[1]);
  assert.equal(posts[1].commands[0].fields.query, "old");
  assert.equal(posts[2].commands[0].fields.query, "new");
  assert.equal(writer.pending, false);
});
