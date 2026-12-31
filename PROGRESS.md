# FriendsBar — Development Handoff

## Current snapshot

- Last updated: **2026-12-31**.
- Current release: **v1.0.5**, tag/release `v1.0.5` at commit `bf1d03078c3fbd99720d5c53265ef8339f1d92d0` on `origin/main`, at `https://github.com/BrenticusMaximus/FriendsBar/releases/tag/v1.0.5`.
- Release asset: `FriendsBar-build-2026-12-31-141919-EST.zip` (512 KiB), SHA-256 `26ecfe67394bc5f082c3ad3399a12688ec3ef8e7519f9b8464875bcadc1b6f65`.
- GitHub `main` had one newer user-authored README change (Discord support link); it was preserved during integration.
- This session includes the layout fix, regression tests, Deck verification, documentation, version metadata, release package, and publication. No known release blockers.

## Completed work

### Native top-bar layout fix (v1.0.5)

- Diagnosed the live Deck: old FriendsBar was mounted on `document.body` with `position: fixed`; button-only geometry also missed Steam controls using `role="link"`.
- Added `src/topBarLayout.ts`:
  - Cross-window safe `isHTMLElement` using `node.namespaceURI` instead of local-realm `instanceof`.
  - `findTopBarSlot`: resolves the mapped search container or `.FlexGrowUniversalSearch input`, walks to the visible native horizontal flex row, promotes the search child, and inserts after it before native status controls. Compact headers without search have a separate native row path. No header means hidden, never an overlay.
  - `availableFriendsWidth` reserves native siblings/margins/gaps and at least 160 px for search/title.
  - `visibleFriendLimit` fits up to 10 avatars plus any required overflow slot; count-only or hidden when needed.
- Updated `src/index.tsx`:
  - Root is an in-flow flex item with `flex: 0 0 auto`, side margins, clipped overflow, and no transform translation.
  - Removed fixed fallback mounting, old geometry/remount helpers, and manual X/Y offset controls/accessors. Legacy offset keys are ignored but left untouched.
  - Mutation and Resize observers coalesce into a 16 ms timeout (not animation frames); observers use the target document's constructors, rebind on target document changes, and disconnect on teardown.
  - Layout changes rerender cached `lastFriends`; hidden contexts still receive updated content.
  - Automatic count-only opens chat and does not overwrite the user's tap preference; user toggle uses cached friends without refetching.
  - `displayedCount` reports layout-limited visible avatars (zero hidden/count-only).
- Added Node budget tests in `tests/topBarLayout.test.mjs` and Deck CEF fixture/live tests in `scripts/verify-deck-layout.mjs`.
- Added npm `test` and `test:deck` scripts; bumped `package.json` and `package-lock.json` to 1.0.5.

### Documentation and release

- Updated `README.md` with v1.0.5 behavior, feature/settings reference, preserved Discord link, and a current screenshot.
- Added `assets/friendsbar-1.0.5.png`, captured from the live Deck after the fix.
- Updated `RELEASE_NOTES_TEMPLATE.md` and `plugin.json` publish description.
- Built commit, tag `v1.0.5`, release notes, and installable ZIP (top-level `FriendsBar/` containing `dist/`, `main.py`, `package.json`, `plugin.json`, `README.md`).
- Published GitHub release with the ZIP asset and updated `main`; see snapshot for URL/hash.
- Updated `AGENTS.md` with the permanent layout architecture, live Deck workflow, and automatic-layout coding constraints.

## Verification

| Check | Result |
| --- | --- |
| `npm test` | Passed: 3 layout-budget tests |
| `npm run build` | Passed: Rollup generated `dist/index.js` and source map |
| `./node_modules/.bin/tsc --noEmit --incremental false` | Passed with no diagnostics |
| `npm run test:deck` | Passed on live Steam Deck with final 1.0.5 deployment |
| Release ZIP listing/contents | Verified version 1.0.5, updated manifest/README, expected nine entries, no extra files |
| GitHub release publication | Published and asset verified; see snapshot |
| Automated runtime tests | Node tests plus authorized live CEF script; no CI workflow |

### Live Deck details (2026-12-31)

- Deck reachable at LAN IP `192.168.0.249` (previous `.241` expired); a user-authorized SSH master/socket and CEF remote-debugging tunnel are required.
- Steam remote debugging at `http://127.0.0.1:18048/json`; visible UI target is `Steam Big Picture Mode`, loader/runtime/storage target is `SharedJSContext`.
- Backed up previous installed plugin to `/home/deck/FriendsBar-backups/2026-12-31-v1.0.5/` before deploying `dist/`.
- Deployed final 1.0.5 bundle/metadata, reloaded only FriendsBar via `DeckyPluginLoader.importPlugin` preserving its existing load type; loader reported `version: "1.0.5"`, dismount present.
- Layout fixture results on Deck: cross-realm, nested search, `role="link"`, stable slot, width budget, absent-header hidden behavior all passed.
- Live row test at 854 px: 7 online avatars fit in 260 px native slot, zero overlaps, zero clipped children, zero idle root moves, visible/restored after temporary narrowing, one remount after root removal.
- Simulated narrow widths: 640 px → 2 avatars + `+5`; 580 px → count-only `7`; 500 px → hidden. All restored to 7 avatars at 854 px.
- Hit-testing at 1280×800: every native control (search, update, notifications, Wi-Fi, battery, account) hit its own element and none hit FriendsBar; every friend button was independently clickable.
- Earlier in the task at 854×534 with 8 online friends: all 8 fit; the configured icon/count toggle collapsed to `8` and restored all avatars; original user tap/count settings were restored.
- Visual screenshot after final layout is committed at `assets/friendsbar-1.0.5.png`.
- The release ZIP itself was inspected locally; the identical built `dist` artifacts and source metadata were deployed and exercised on the Deck. Decky GUI ZIP installation was not repeated.

## Existing work before v1.0.5

- `ba83d4d`, v1.0.4: hide during active gameplay, including Steam toast notifications; show 10 avatars before overflow; update docs.
- `fd01d0b`, v1.0.2: offset reset controls and range updates (now superseded by automatic layout).
- `48118e6`: manual force refresh and status-bar styling updates.
- `2710006`: README project description and Discord support link (preserved in 1.0.5).

## Known facts and maintenance gaps

1. **Tests/docs available but no CI or lint config.** `npm test` and `npm run test:deck` exist; Deck test needs a live user-authorized tunnel and visible online friends.
2. **Inactive discovery code still occupies much of `src/index.tsx`.** Webpack, React-tree, DOM, SteamClient, SP-tab, window-store, and broad object-graph friend loaders remain uncalled. `isStoreContextActive()` and `setQuickAccessVisible()` are also unused. Retain until an intentional compatibility/cleanup decision.
3. **Failure versus legitimate zero friends is not distinguished.** `fetchText`/`fetchJson` often map network/HTTP/parse failures to empty results; empty preferred sources fall through. UI can say “running” with zero friends without a useful auth/network error.
4. **Status labels are limited.** `hasWebApiKey` indicates storage presence, not authentication. `displayedCount` is now accurate for the avatar layout (zero hidden/count-only).
5. **Unused store-cache helper.** The 5-second `isStoreContextActive()` guard is not used by the active 2-second `refreshRouteVisibility()` path, which still probes all candidate tabs.
6. **Node version not pinned.** Deck script uses Node 22+ built-in WebSocket; tested with Node 25 locally.
7. **Offsets deprecated, not migrated/deleted.** Existing `friendsbar-x-offset`/`friendsbar-y-offset` values remain in storage but are ignored. No user-facing slider remains.

## Potential defects to reproduce before fixing

These are source-review findings unless noted; none block v1.0.5 layout behavior.

| Concern | Evidence / investigation entry point |
| --- | --- |
| Stalled/overlapping async work | Active `fetchText()` calls and `detectActiveGameplay()` method awaits have no explicit timeout. `refresh()` guards friend-refresh overlap; interval-driven `refreshRouteVisibility()` has no equivalent guard. |
| Late work after unload/restart | `stop()` does not abort outstanding refreshes or reset `refreshing`/`forceRefreshQueued`/`lastUpdated`. One post-load `running` guard was added before rendering; other late visibility/render paths need lifecycle review. |
| Stale error-state content | Hidden refreshes now update content, and error hides without clearing old children. A later interval can briefly display old avatars while it checks visibility/fetches before the next error. |
| Multi-document transitions | Target constructors/observer rebind and cross-realm checks improved; still verify real Steam window switches or overlays. |
| Leaving animation geometry | `renderWithAnimation()` removes leaving nodes before `spawnLeavingGhost()` measures them; detached bounds may be zero. Reproduce removal animation separately. |
| Broad visibility heuristics | Store/window/tab probes and game detection accept multiple shapes across windows; could misclassify stale contexts. Reproduce against current Steam before narrowing. |
| Narrow-layout assumptions | Live checks simulate widths on the default row/theme. Check other Steam themes, font scaling, overflow text `+N` width, and changing native-control counts (voice chat/update badges) when relevant. |

Resolved in v1.0.5: body fixed-overlay fallback, `role="link"` omission, observer remount loop, nested anchor insertion, `SharedJSContext` animation-frame dependency during header remount, manual offsets being able to cover native controls.

## Recommended next steps

1. Read this file and `AGENTS.md`, then inspect `git status` and latest `origin/main` before editing.
2. Treat any next feature/bug as user-directed; do not expand into cleanup/refactor automatically.
3. Optional reliability follow-up: add bounded request timeouts and lifecycle cancellation, then reproduce stalled-network/unload behavior on Deck.
4. Optional cleanup: decide whether inactive friend loaders and offset storage keys should be removed after compatibility review.
5. For future releases: increment version metadata, update `RELEASE_NOTES_TEMPLATE.md`, run build/typecheck/tests, deploy and test on Deck, stage fresh ZIP, push main/tag, publish GitHub release.

## Decisions and constraints to carry forward

- Use `AGENTS.md` for permanent architecture/coding facts and this file for current status/handoff. Update both at session end.
- Keep FriendsBar in native flex-row layout; never restore translated/fixed placement over Steam controls.
- Use target document constructors and coalesced timers, not `requestAnimationFrame`, for cross-window observer remount work.
- Distinguish verified Deck behavior from source-review hypotheses and build-only checks.
- Never store SSH/Deck passwords or API/OAuth credentials in repository files or command output. Use a user-authorized SSH master for repeat Deck access.
- Preserve ignored historical ZIPs and local staging unless cleanup requested. Release ZIPs are GitHub assets, not tracked Git files.
- Preserve existing gameplay-hide, source ordering, presence semantics, and display limit unless intentionally changing requirements.

## Navigation for the next session

Core runtime symbols are in `src/index.tsx`; layout helpers are in `src/topBarLayout.ts`.

- Lifecycle/settings: `FriendsBarRuntime`, `start`, `stop`, `forceRefresh`, storage accessors.
- Mounting/styles/observers: `getTargetDocument`, `ensureStyle`, `startObservers`, `scheduleMount`, `observeLayout`, `ensureMounted`; external helpers `findTopBarSlot`, `availableFriendsWidth`, `visibleFriendLimit`, `isHTMLElement`.
- Visibility: `refreshRouteVisibility`, `shouldHideBySettings`, `detectActiveGameplay`, `runStoreTabProbe`.
- Rendering: `renderFriends`, `renderedFriendCount`, `updateDisplayedCount`, `renderWithAnimation`, `spawnLeavingGhost`, `openFriendChat`.
- Active data: `loadOnlineFriends`, `fetchWebApiKeyOnlineFriends`, `fetchOAuthOnlineFriends`, `fetchPlayerListOnlineFriends`, `fetchText`.
- Normalization: `normalizeSteamId`, `preferPresence`, `sortFriends`, `statusRank`.
- React/Decky integration: `FriendsBarGlobalMount`, `useFriendsBarState`, `FriendsBarPanel`, default `definePlugin`.
- Tests: `tests/topBarLayout.test.mjs`; `scripts/verify-deck-layout.mjs`.
- User/release docs: `README.md`, `RELEASE_NOTES_TEMPLATE.md`, `plugin.json`, `assets/friendsbar-1.0.5.png`, `release/RELEASE_NOTES.md` (ignored staging), root `FriendsBar-build-*-EST.zip` (ignored historical assets).
