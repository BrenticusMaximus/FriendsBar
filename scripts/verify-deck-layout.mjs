// Run against Steam CEF through an authenticated localhost SSH tunnel.
// Uses Node 22+ built-in WebSocket. Never reads credentials or friend identities.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const endpoint = process.env.FRIENDSBAR_CDP_URL || "http://127.0.0.1:18048";
const targets = await (await fetch(`${endpoint}/json`)).json();
const target = targets.find((entry) => entry.title === "Steam Big Picture Mode");
assert.ok(target, "Steam Big Picture Mode CEF target must be available");
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = reject;
});
let id = 0;
const pending = new Map();
ws.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  const request = pending.get(message.id);
  if (!request) return;
  pending.delete(message.id);
  clearTimeout(request.timer);
  if (message.error) request.reject(new Error(message.error.message));
  else request.resolve(message.result);
};
const evaluate = async (expression) => {
  const result = await new Promise((resolve, reject) => {
    const requestId = ++id;
    const timer = setTimeout(() => {
      pending.delete(requestId);
      reject(new Error("CEF evaluation timed out"));
    }, 15000);
    pending.set(requestId, { resolve, reject, timer });
    ws.send(JSON.stringify({
      id: requestId, method: "Runtime.evaluate",
      params: { expression, returnByValue: true, awaitPromise: true },
    }));
  });
  assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
  return result.result.value;
};

try {
  const source = readFileSync(new URL("../src/topBarLayout.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  });
  const fixtures = await evaluate(`(() => {
    const exports = {};
    ${outputText}
    const check = (value, message) => { if (!value) throw new Error(message); };
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;top:0;left:0;width:854px;height:100px;opacity:0;pointer-events:none";
    document.body.append(frame);
    try {
      const doc = frame.contentDocument;
      doc.body.style.margin = "0";
      doc.body.innerHTML = '<div id="row" style="display:flex;align-items:center;height:40px;width:854px">' +
        '<div id="search" style="flex:1;min-width:80px"><input></div>' +
        '<div role="link" style="flex:0 0 40px;height:40px"><svg width="18" height="18"></svg></div>' +
        '<div role="button" style="flex:0 0 40px;height:40px"><svg width="18" height="18"></svg></div>' +
        '<div role="link" style="flex:0 0 40px;height:40px"><svg width="18" height="18"></svg></div></div>';
      const row = doc.getElementById("row");
      const root = doc.createElement("div");
      root.style.cssText = "flex:0 0 300px;height:32px;margin:0 8px";
      check(!(row instanceof HTMLElement), "fixture must exercise a different DOM realm");
      check(exports.isHTMLElement(row), "cross-realm HTML detection");
      const slot = exports.findTopBarSlot(doc, root, "#search input");
      check(slot?.row === row, "nested search resolves to native row");
      check(slot.search.id === "search", "search is promoted to direct child");
      check(slot.before === row.children[1], "mount after search, before native controls");
      row.insertBefore(root, slot.before);
      const again = exports.findTopBarSlot(doc, root, "#search input");
      check(root.nextElementSibling === again.before, "repeat mount needs no DOM move");
      const budget = exports.availableFriendsWidth(again, root);
      check(Math.abs(budget - 558) < 1, "reserve search, native controls and margins: " + budget);
      row.remove();
      check(exports.findTopBarSlot(doc, root, "#search input") === null, "absent header has no overlay fallback");
      return {crossRealm:true,nestedSearch:true,linkRoles:true,stableSlot:true,widthBudget:true,absentHeader:true};
    } finally { frame.remove(); }
  })()`);
  console.log("Deck CEF layout fixtures:", fixtures);

  const live = await evaluate(`(async () => {
    const check = (value, message) => { if (!value) throw new Error(message); };
    const frames = async (count = 30) => {
      for (let n = 0; n < count; n++) await new Promise(requestAnimationFrame);
    };
    const root = document.getElementById("friendsbar-root");
    check(root?.children.length, "load FriendsBar with online friends before testing");
    const row = root.parentElement;
    check(getComputedStyle(row).display === "flex", "native flex parent");
    check(getComputedStyle(root).position === "relative", "in-flow position");
    check(getComputedStyle(root).transform === "none", "no offset transform");
    const snapshot = () => {
      const r = root.getBoundingClientRect();
      const native = [...row.children].filter(el => el !== root && el.getBoundingClientRect().width > 0);
      const overlaps = native.filter(el => {
        const b = el.getBoundingClientRect();
        return r.width > 0 && r.left < b.right - 0.5 && r.right > b.left + 0.5 &&
          r.top < b.bottom - 0.5 && r.bottom > b.top + 0.5;
      }).length;
      const clipped = [...root.children].filter(el => !el.classList.contains("friendsbar-leave-ghost"))
        .some(el => { const b = el.getBoundingClientRect(); return b.left < r.left - 0.5 || b.right > r.right + 0.5; });
      return {rowWidth:row.getBoundingClientRect().width,width:r.width,visible:getComputedStyle(root).display !== "none",
        avatars:root.querySelectorAll(".friendsbar-friend:not(.friendsbar-leave-ghost)").length,
        overflow:root.querySelector(".friendsbar-overflow")?.textContent || null,overlaps,clipped};
    };
    const originalStyle = row.getAttribute("style");
    const results = {};
    let moves = 0;
    const observer = new MutationObserver(records => {
      moves += records.filter(r => [...r.addedNodes,...r.removedNodes].includes(root)).length;
    });
    try {
      await frames();
      results.normal = snapshot();
      check(results.normal.visible && results.normal.overlaps === 0 && !results.normal.clipped, "normal layout overlaps or clips");
      observer.observe(row, {childList:true});
      await frames(45);
      observer.disconnect();
      check(moves === 0, "idle remount loop");
      results.idleRootMoves = moves;
      for (const width of [640, 580, 500]) {
        row.style.setProperty("width", width + "px", "important");
        row.style.setProperty("max-width", width + "px", "important");
        await frames();
        results[width] = snapshot();
        check(results[width].overlaps === 0 && !results[width].clipped, "narrow layout overlaps at " + width);
      }
      check(results[580].avatars === 0, "tight layout should use count-only: " + JSON.stringify(results));
      check(results[500].visible === false, "no-space layout should hide");
    } finally {
      observer.disconnect();
      if (originalStyle === null) row.removeAttribute("style");
      else row.setAttribute("style", originalStyle);
      await frames();
    }
    results.restored = snapshot();
    check(results.restored.visible && results.restored.overlaps === 0, "layout did not recover");
    root.remove();
    await frames();
    check(root.parentElement === row, "root did not remount after removal");
    check(document.querySelectorAll("#friendsbar-root").length === 1, "duplicate root");
    results.remount = snapshot();
    check(results.remount.overlaps === 0, "remount overlap");
    return results;
  })()`);
  console.log("Live Deck runtime:", JSON.stringify(live, null, 2));
} finally {
  ws.close();
}
