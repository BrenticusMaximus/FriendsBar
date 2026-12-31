import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

const source = readFileSync(new URL("../src/topBarLayout.ts", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 },
});
const { visibleFriendLimit } = await import(
  `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
);

test("all friends fit without reserving unnecessary overflow space", () => {
  assert.equal(visibleFriendLimit(8, 298, 32, 30, 10), 8);
  assert.equal(visibleFriendLimit(8, 297, 32, 30, 10), 7);
});

test("overflow consumes a real slot and ten is an upper limit", () => {
  assert.equal(visibleFriendLimit(20, 410, 32, 30, 10), 10);
  assert.equal(visibleFriendLimit(20, 409, 32, 30, 10), 9);
  assert.equal(visibleFriendLimit(20, 67, 32, 30, 10), 0);
  assert.equal(visibleFriendLimit(20, 68, 32, 30, 10), 1);
  assert.equal(visibleFriendLimit(0, 1000, 32, 30, 10), 0);
});

test("every displayed layout fits its budget across sizes and friend counts", () => {
  for (const size of [28, 32, 40, 48]) {
    for (const total of [0, 1, 8, 10, 11, 100]) {
      for (let available = 0; available < 900; available += 1) {
        const count = visibleFriendLimit(total, available, size, size - 2, 10);
        assert.ok(count >= 0 && count <= Math.min(total, 10));
        if (count > 0) {
          const used = count * size + (count - 1) * 6 +
            (total > count ? 6 + size - 2 : 0);
          assert.ok(used <= available, `${total}/${size}/${available}: ${used}`);
        }
      }
    }
  }
});
