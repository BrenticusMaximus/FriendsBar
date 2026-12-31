# FriendsBar

<a href='https://ko-fi.com/U6U516PSAI' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://storage.ko-fi.com/cdn/kofi5.png?v=6' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>

FriendsBar is a Decky Loader plugin that shows your online Steam friends in the Steam Deck top bar, alongside the search area and native status icons.

<a href="https://discord.gg/Smh4K5Ad">For support, suggestions, etc. please visit my Discord</a>.

![FriendsBar screenshot](assets/friendsbar-1.0.5.png)

## Features

- Displays online friends in the top bar with avatar + activity stripe:
  - Green solid: online and in-game
  - Green dotted: in-game and idle
  - Blue solid: online (not in-game)
  - Blue dotted: online idle (not in-game)
- Sits in the native top-bar row with the search, notification, Wi-Fi, battery, and account controls, without covering them.
- Uses available space automatically: shows up to 10 avatars followed by `+N` overflow, switches to a total online count when the row is tight, and hides when there is no room.
- Refreshes automatically every 60 seconds, with a manual `Force update now` button.
- Uses your Steam Web API key for reliable status details, with built-in fallbacks when no key is configured.
- Tap a friend's avatar to open their chat. Optionally, tap to toggle between friend icons and a total online count instead.
- Stays hidden during active game sessions, including while Steam toast notifications are visible.
- Optional hiding in the Steam Store or on game pages.

## Latest Update (v1.0.5)

- Fix: Friend avatars now occupy space in the native top-bar row instead of floating over the search bar or settings and notification icons.
- Adapts to available width with avatar, overflow, count-only, and hidden states.
- Manual X/Y offset controls have been removed because placement is automatic. Previously saved offsets are ignored.
- Improves handling of Steam windows and prevents repeated top-bar remounting.

## Setup

1. Open FriendsBar in Decky.
2. Select `Edit API key`.
3. Enter your Steam Web API key and save.
4. Get your key at: `https://steamcommunity.com/dev/apikey`

An API key is recommended for consistent results. Without one, FriendsBar can fall back to Steam OAuth or community friend pages.

## Settings

- `Edit API key` — add, replace, or clear your Steam Web API key.
- `Show FriendsBar globally` — enable or disable the top-bar display.
- `Hide while in Steam Store` — hide FriendsBar while browsing the store.
- `Hide while on game page` — hide FriendsBar on game details pages.
- `Tap toggles between online friend icons or online friend count` — use taps to switch display mode instead of opening chat.
- `Force update now` — refresh friends immediately.

Settings and your API key are stored locally on the Steam Deck.

## Installation

1. Download the latest ZIP release from the repository releases page.
2. Transfer the ZIP file to your Steam Deck.
3. Open Decky settings on Steam Deck.
4. Go to `Developer`.
5. Select `Install Plugin from ZIP file`.

Releases page:

- `https://github.com/BrenticusMaximus/FriendsBar/releases`

<a href='https://ko-fi.com/U6U516PSAI' target='_blank'><img height='36' style='border:0px;height:36px;' src='https://storage.ko-fi.com/cdn/kofi5.png?v=6' border='0' alt='Buy Me a Coffee at ko-fi.com' /></a>
