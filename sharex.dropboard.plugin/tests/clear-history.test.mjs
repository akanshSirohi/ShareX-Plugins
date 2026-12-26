import { test } from "node:test";
import assert from "node:assert/strict";
import { clearStoredDrops } from "../app/clear-history.js";

test("clear history deletes binary and legacy images before deleting drop records", async () => {
  const binary = "a".repeat(32);
  const legacy = "b".repeat(32);
  const calls = [];
  await clearStoredDrops({
    sdk: {
      async deleteFile(id) { calls.push(["binary", id]); },
      async deleteJSONFile(id) {
        calls.push(["legacy", id]);
        throw Object.assign(new Error("Already deleted"), { code: "NOT_FOUND" });
      },
    },
    database: {
      delete(collection, filter, callback) {
        calls.push([collection, filter]);
        callback({ status: "success" });
      },
    },
  }, [
    { id: binary, kind: "image", fileId: "stored-file" },
    { id: legacy, kind: "image" },
  ], () => true);
  assert.deepEqual(calls, [
    ["binary", "stored-file"],
    ["legacy", legacy],
    ["drops", `$[?(@.id in ['${binary}','${legacy}'])]`],
  ]);
});
