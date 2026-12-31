# FriendsBar — Project Guide

## Session workflow

- Read this file and `PROGRESS.md` before starting work.
- Keep this file current with permanent architecture, behavior, build procedures, and coding conventions.
- Before ending every session, update `PROGRESS.md` with completed work, checks and their results, outstanding tasks, decisions, and the file/symbol locations needed to resume.
- Distinguish source-confirmed facts from suspected defects and device-tested behavior. A successful build does not verify Steam UI integration.

## Purpose and repository map

FriendsBar is a Decky Loader plugin for Steam Deck Gaming Mode. It inserts online Steam friends into the native top-bar flex row, after the flexible search/title area and before the status controls, with presence stripes and optional count-only display.

| Location | Responsibility |
| --- | --- |
| `src/index.tsx` | Frontend runtime, injected CSS/DOM, presence sources, Steam integration, settings panel, plugin entry point |
| `src/topBarLayout.ts` | Cross-realm DOM checks, native row/slot discovery, available-width calculation, avatar capacity |
| `tests/topBarLayout.test.mjs` | Node regression tests for avatar/overflow sizing |
| `scripts/verify-deck-layout.mjs` | Live Steam Deck CEF fixtures and installed-runtime layout checks over an SSH-forwarded CDP connection |
| `main.py` | Minimal Decky backend; logs `_main` and `_unload`, exposes no application RPC methods |
| `plugin.json` | Decky manifest, API version 2, no flags |
| `package.json`, `package-lock.json` | npm scripts, frontend dependencies, release version and dependency lock |
| `rollup.config.js` | `@decky/rollup` configuration |
| `tsconfig.json` | Strict TypeScript, React JSX, ESNext target/modules, incremental output in `dist` |
| `README.md` | User-facing overview, API-key setup, ZIP installation, latest-release summary |
| `RELEASE_NOTES_TEMPLATE.md` | Release-description template |
| `PROGRESS.md` | Current status and session handoff |
| `assets/` | Screenshots referenced by README/release notes |
| `dist/` | Generated frontend bundle, source map, TypeScript build metadata |
| `release/FriendsBar/`, root `FriendsBar-build-*.zip` | Local staging and historical installable artifacts; ignored by Git |

The project uses React, `@decky/api`, `@decky/ui`, and `react-icons`. There is no separate application server, database, stylesheet, or CI configuration in the tracked tree. Steam/Decky supplies the runtime environment.

## Runtime architecture

### Startup, refresh, and teardown

- A module-level `FriendsBarRuntime` singleton owns all mutable runtime state.
- The default `definePlugin` callback starts it, registers `FriendsBarGlobalMount` through `routerHook.addGlobalComponent`, and exposes `FriendsBarPanel` as Decky content.
- The global component renders nothing; its effect provides a preferred document. The actual bar is imperative DOM, not a React-rendered avatar list.
- `start()` injects styles, creates/mounts the root, starts a body `MutationObserver`, and starts an immediate refresh. `ResizeObserver` monitors the mounted row and its native children.
- Presence refresh runs every **60 seconds**. A separate **2-second** interval remounts/repositions the bar and refreshes route/game visibility.
- `refresh()` checks visibility, mounts, loads friends, renders, and publishes state. A `refreshing` guard drops ordinary overlapping refresh requests.
- `forceRefresh()` clears store/DOM/webpack cache state. If already refreshing, it queues one extra refresh through `forceRefreshQueued`; otherwise it starts immediately.
- `subscribe()` immediately sends the current state and returns an unsubscribe callback. `useFriendsBarState` connects it to the React settings panel.
- `onDismount()` removes the global component and calls `stop()`, which clears intervals/coalesced mount work, disconnects mutation/resize observers, removes root/styles, clears caches, and resets most diagnostic state. In-flight asynchronous work is not cancelled; see `PROGRESS.md`.

### Document selection and mounting

`getTargetDocument()` prefers:

1. Steam's main/focused browser window document from `Router.WindowStore` or `SteamUIStore`.
2. The preferred document supplied by the global component.
3. An already selected target document.
4. `window.top.document`, then the local document.

`getCandidateWindows()` includes the main window, target document window, local/top windows, and up to eight immediate frames per added window. This supports Steam's multi-window UI.

`ensureMounted()` delegates to `findTopBarSlot()` in `src/topBarLayout.ts`:

1. Locate Decky's mapped `SearchAndTitleContainer`, or an input under Steam's `.FlexGrowUniversalSearch`.
2. Walk to a visible horizontal flex row with native controls, promoting the search node to a direct child. Insert immediately after that search/title child and before the native controls.
3. For compact headers without a search field, accept a top-row flex container with at least three native controls and an SVG, inserting before its first control.
4. If no suitable row exists, hide; never attach a fixed-position overlay to the body.

Steam controls include `role="link"` as well as `role="button"`. DOM nodes come from another window: use `isHTMLElement()`/tag names, not local-realm `instanceof`, for mounting, sizing, and rendered-node reuse. Reinsert only when the parent or next sibling actually changes.

Root/style identifiers are `friendsbar-root` and `friendsbar-style`; the global registration is `friendsbar-global-mount`. Mutation/resize notifications coalesce into a 16 ms timeout. **Do not schedule remounting with SharedJSContext's `requestAnimationFrame`: its invisible window can stop delivering frames.** Observers use the target document's constructors and rebind the mutation observer when the target document changes.

The root is an in-flow `flex: 0 0 auto` item with 8 px side margins, no translation, and clipped overflow. Icon size is measured from nearby top-right avatars/buttons and clamped to 28–48 px. Overflow is slightly smaller and border-box sized; activity stripes scale with icon size.

`availableFriendsWidth()` reserves native sibling widths/margins/gaps and at least 160 px for search/title. `visibleFriendLimit()` fits up to 10 avatars plus any required overflow slot into the remaining budget. A narrow row uses a count button; if even that cannot fit, it hides. `lastFriends` enables immediate local rerender on layout changes without refetching presence.

### Active presence-loading pipeline

Read `loadOnlineFriends()` before changing data acquisition. It tries the following sources in order and returns the **first nonempty result**, rather than merging all sources:

1. **Web API key** (`fetchWebApiKeyOnlineFriends`): resolve current Steam ID, fetch `ISteamUser/GetFriendList`, then `GetPlayerSummaries` in batches of 100. Try alternate endpoint version spellings. Requires a saved API key.
2. **OAuth** (`fetchOAuthOnlineFriends`): use `ISteamUserOAuth/GetFriendList` and `GetUserSummaries`, also batching 100 IDs. Try token-bearing URLs first when a readable `steamLoginSecure` cookie supplies a token, then tokenless URLs.
3. **Community HTML** (`fetchPlayerListOnlineFriends`): fetch three PlayerList variants, up to eight profile-friends pages with alternate URLs, and `/my/friends/`. Parse `.friend_block_v2`/`.friend_block`, collect IDs, names, avatars, and status signals, and deduplicate by Steam ID.

`resolveCurrentSteamId()` checks known current-user globals across candidate windows and readable login cookies. Steam IDs remain strings; short account IDs are converted with `BigInt` and base `76561197960265728`.

`fetchText()` tries browser `fetch` and then Decky's `fetchNoCors`, with credentials and no-cache headers. Failed HTTP responses/exceptions become `null`. `fetchJson()` adds `_friendsbar_ts` and parses JSON. There is currently no explicit timeout on these active network calls.

API summaries include only `personastate > 0`; states 3/4 mean idle, and a truthy `gameid` means in-game. HTML uses classes, attributes, and English status text. `preferPresence()` resolves HTML duplicates by preferring in-game, then idle, then richer avatar/game information.

`FriendPresence` is the render model: `steamId`, `personaName`, `avatarUrl`, `inGame`, `idle`, optional `gameName`. Sorting is in-game active → in-game idle → online active → online idle, then case-insensitive persona name.

### Retained but inactive discovery code

The following methods exist but are not called by the active pipeline:

- `fetchWebpackStoreOnlineFriends`
- `fetchDeckUIDomOnlineFriends`
- `fetchReactTreeOnlineFriends`
- `fetchSteamClientOnlineFriends`
- `fetchSPTabOnlineFriends` / `getSPFriendExtractionCode`
- `fetchWindowStoreOnlineFriends`
- `scanOnlineFriendsFromObjectGraph`

They include bounded graph traversal, permissive Steam record parsing, and older alternate presence-discovery strategies. Their supporting DOM cache (120 seconds), webpack cache (5 minutes), and SP extraction timeout (7 seconds) do **not** describe the active friend-fetching path.

Likewise, `isStoreContextActive()` is not called. Its 5-second cache check does not throttle `refreshRouteVisibility()`. `setQuickAccessVisible()` has no caller, and its stored flag is not used for visibility.

Do not silently enable or delete these routines while making unrelated changes. Confirm intended compatibility and behavior first. `executeInTab` **is** used by the active store visibility probes.

### Rendering and interaction

- Show up to **10 avatars**, constrained by the row's available width, followed by a noninteractive `+N` overflow element.
- Green stripe = in-game; blue = otherwise online. Solid = active; dotted = idle.
- Buttons have name/status/game tooltips and avatar alt text; broken images fall back to an embedded SVG.
- `renderWithAnimation()` reuses nodes keyed by `data-fb-key`, animates entering/moving nodes, and creates short-lived leaving clones.
- Default avatar tap: `SteamClient.WebChat.ShowFriendChatDialog` → `SteamClient.Overlay.OpenChatDialog` → `Navigation.NavigateToChat`, depending on method availability.
- Optional tap action toggles between avatars and one total-online-count button, using cached friends immediately. Returning to chat tap mode resets count-only mode.
- Automatic space-constrained count mode does not change the stored preference; its button opens chat. More available room automatically restores avatars.
- Empty results hide/clear the bar. Hidden contexts still update rendered data and continue presence polling, so visibility changes do not reveal pre-hide data.

### Visibility

`shouldHideBySettings()` hides during an active game session regardless of user visibility toggles, when globally disabled, or when optional store/game-page hiding applies.

- `refreshRouteVisibility()` combines routes, window state, and tab probes for store detection, then checks running apps.
- Routes come from multiple candidate windows; game pages use patterns such as `/library/app/`, `/library/details/`, `/app/`, and `appid=`.
- Store probes call `executeInTab` in parallel for `SP`, `sp`, `SharedJSContext`, `Steam`, `SteamUI`, `MainMenu`, `GamepadUI`, and `Library`, with a one-second wait limit per probe.
- `detectActiveGameplay()` checks optional SteamClient Apps/appStore methods and Router running-app state. It accepts several ID/collection shapes, bounds traversal, and excludes IDs listed in `RUNNING_APP_EXCLUDED_IDS`.
- In-game suppression is intended to persist even when Steam toast notifications expose top-bar UI.

### Settings and diagnostics

Settings live in frontend `window.localStorage`, not the Python backend. Defaults are normally represented by absent keys; booleans use `"1"`/`"0"`. Storage errors are swallowed.

| Key | Default / meaning |
| --- | --- |
| `friendsbar-steam-web-api-key` | No key; trimmed string, removed when cleared |
| `friendsbar-enabled` | `true` |
| `friendsbar-hide-in-store` | `false` |
| `friendsbar-hide-on-game-page` | `false` |
| `friendsbar-tap-action` | `chat`; alternative `toggle-count` |
| `friendsbar-count-only-mode` | `false` |
| `friendsbar-x-offset`, `friendsbar-y-offset` | Legacy keys, ignored since v1.0.5; existing values are preserved but no longer read/applied |

The settings panel includes API-key edit/save/clear, visibility and tap toggles, an automatic-layout explanation, and force update. Manual offset controls were removed in v1.0.5 because translating an in-flow item would overlap its neighbors. Diagnostics include mount mode, friend counts/source, saved-key summary, refresh time, hidden state, store/game probe results, routes, and error status.

`RuntimeState` has additional fields (`documentSource`, `steamId`, `hasOAuthToken`, `sourceDebug`, `spProbe`) not currently displayed in the panel. `displayedCount` reports the layout-limited avatar count, zero when hidden or in count mode. Mount modes are `none` and `anchored`. “Web API key active” reports key presence, not successful authentication.

## Build and verification

From the repository root:

```sh
npm ci
npm run build
./node_modules/.bin/tsc --noEmit --incremental false
npm test
```

Run `npm ci` when installing dependencies; it replaces `node_modules`. `npm run build` removes/recreates `dist` using Rollup. `npm run watch` rebuilds on changes. Use the committed npm lockfile; there is no committed pnpm lockfile despite peer-dependency settings in `package.json`. No Node version is pinned.

`npm test` uses Node's test runner and TypeScript transpilation for layout-budget regression checks. There is no lint script. `npm run test:deck` uses Node 22+ built-in WebSocket and a live CEF connection (default `http://127.0.0.1:18048`, configurable via `FRIENDSBAR_CDP_URL`). It tests cross-realm/role/nested-search fixtures on the Deck, then temporarily narrows the actual installed bar's row and restores its original styles in `finally`. It requires visible FriendsBar with online friends and currently expects the native controls to have roughly the tested Deck's width. Do not run it during gameplay.

For source changes, run build, typecheck, relevant tests, then exercise affected behavior on a Steam Deck. Useful manual coverage:

- Initial load, reload/unload, navigation/remount, absent header, native row placement, window/theme width changes.
- Valid/cleared/invalid API key, offline network, zero/one/more-than-ten online friends.
- All four presence styles, sorting, avatar fallback, overflow, chat/count taps.
- Settings persistence, legacy offsets being ignored, force refresh during an existing refresh.
- Store/game-page toggles, launch/playing/exit, and in-game Steam toast notifications.

The build is not a standalone browser application and does not provide a local development server.

### Authorized live Deck workflow

- Establish SSH from the local LAN using the user's current address. If password authentication is needed, have the user enter it in an interactive terminal; never put it in commands/files. The current connection details and backup location belong in `PROGRESS.md`.
- A user-opened SSH master (`ssh -M -S SOCKET ... -L 127.0.0.1:18048:127.0.0.1:8080 deck@IP`) allows subsequent `ssh -S SOCKET` and `scp -o ControlPath=SOCKET` without handling the password.
- With Steam remote debugging enabled, `http://127.0.0.1:18048/json` lists CEF targets. `Steam Big Picture Mode` owns the visible DOM; `SharedJSContext` runs Decky's loader and FriendsBar runtime/storage.
- Back up `/home/deck/homebrew/plugins/FriendsBar/` before copying a build. Deploy `dist/index.js`/source map and matching package/README metadata. Check file ownership rather than assuming sudo access.
- On the inspected Decky v4 runtime, reload only FriendsBar in SharedJSContext via `DeckyPluginLoader.importPlugin("FriendsBar", version, existingPlugin.loadType)`. Preserve the existing load type. This unloads the old frontend first; a whole-Decky service restart is unnecessary.
- Do not read/output auth tokens, friend identities, or credentials when inspecting the runtime. Layout checks only need geometry, class/role information, and counts.

## Packaging and releases

The inspected historical ZIP uses a top-level `FriendsBar/` folder containing `dist/`, `main.py`, `package.json`, `plugin.json`, and `README.md`. There is no checked-in packaging/deployment script. Release archives use the local-time pattern `FriendsBar-build-YYYY-MM-DD-HHMMSS-EST.zip`; build fresh and stage deliberately because ignored `release/` files may be stale. ZIPs are GitHub release assets, not tracked repository files.

Install through Decky Settings → Developer → Install Plugin from ZIP file. The README links to `https://github.com/BrenticusMaximus/FriendsBar/releases`; the repository is `BrenticusMaximus/FriendsBar` on `main`. The release body follows `RELEASE_NOTES_TEMPLATE.md`, with the public screenshot URL pointing at `assets/` on `main`.

For a release, synchronize package/lockfile version metadata and user-facing release notes. Do not edit compiled output as the source of a fix. Preserve historical ZIPs and staging files unless cleanup is requested.

## Coding rules

- Match the existing two-space indentation, double quotes, semicolons, TypeScript types, and React function-component style.
- Keep change scope focused; the monolithic frontend is current architecture, not a requirement to add new functionality to unrelated regions.
- Keep Steam-internal compatibility access guarded and fallback-aware. Prefer typed internal models; isolate unavoidable `any` at Steam/Decky boundaries.
- Preserve string/BigInt Steam ID handling; never coerce 64-bit Steam IDs to JavaScript `Number`.
- Respect document ownership when creating/querying DOM and cross-window behavior when checking element types. Keep FriendsBar in native layout flow; never restore translated/fixed placement over Steam controls.
- Keep DOM mutations idempotent and avoid observer-triggered mutation loops. Pair added intervals, observers, registrations, listeners, and asynchronous work with lifecycle cleanup.
- Preserve bounded probing/traversal. New async probes should have bounded waits and avoid overlapping/unbounded work.
- Preserve storage keys/defaults unless explicitly migrating them.
- Do not log or commit API keys, OAuth tokens, cookies, or credential-bearing request URLs. Diagnostics should expose availability/counts rather than secrets.
- Preserve current gameplay-hide behavior, source ordering, display limit, and presence semantics unless the requested change intentionally revises them.
- Keep developer internals here and session status in `PROGRESS.md`; keep `README.md` focused on users.
