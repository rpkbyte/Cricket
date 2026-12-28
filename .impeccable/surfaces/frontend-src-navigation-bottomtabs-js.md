---
version: 1
slug: "frontend-src-navigation-bottomtabs-js"
primary_target: "frontend/src/navigation/BottomTabs.js"
related_targets: ["frontend/src/screens/HomeScreen.js","frontend/src/screens/HistoryScreen.js","frontend/src/screens/LiveMatchScreen.js","frontend/src/screens/QuickMatchScreen.js","frontend/src/screens/ProfileScreen.js","frontend/src/screens/NotificationScreen.js"]
---

# Surface Brief: Cricket Social & Live Scoring App

## Scope & Mode
- Visitor mode: `Operate` (live scoring, match creation, toss, exploration, social engagement, and profile tracking on React Native / Expo mobile + web preview).
- Scope: Full `frontend/` redesign + supporting `backend/` social endpoints.

## Audience & Task
- Local/street cricket players, match creators, scorers, and spectators tracking live balls, tossing coins, discovering public matches, and reacting/commenting/bookmarking matches.
- Constraints: Pure JavaScript, `StyleSheet.create()`, `~/` imports, preserve all Socket.IO, Google Sign-In, FCM/Expo notification, toss, and ball-by-ball scoring flows.

## Direction contract
- THESIS: Replace decorative neon-glass cards and floating pill navigation with Instagram's zero-chrome, edge-to-edge editorial feed and vertical live-stream grammar so cricket scores, ball timelines, and social reactions read with instant muscle-memory clarity in direct sunlight or night play.
- OWN-WORLD: Exact modern Instagram (2025/2026) light (`#FFFFFF` ground, `#FAFAFA` elevated, `#EFEFEF` chips, `#DBDBDB` 0.5px hairlines) and OLED dark (`#000000` ground, `#121212` elevated, `#262626` chips/hairlines), `#0095F6` primary action blue, `#ED4956` like/wicket red, `#FCAF45 -> #FD1D1D -> #833AB4` live story gradient, system sans type with tight tabular counts and zero box shadows or blur cards.
- STORY: Opening the app reveals live matches immediately as gradient-ring Stories at the top and edge-to-edge match posts below; tapping a Story opens a segmented full-screen match story viewer, tapping Explore searches players and 3:4 match tiles, tapping Create steps cleanly into Match Setup -> Toss, tapping Live opens a vertical Reels-style live stream with a 1-tap switch into full Scoring/Scorecard controls, and Profile exposes career totals, Achievements highlights, and played/saved match grids.
- FIRST VIEWPORT: 44px Instagram top header (wordmark left; `+`, Heart notification badge, Live/Theme actions right) above a 102px horizontal Live Stories rail with gradient rings, followed by a 0.5px hairline divider and the first edge-to-edge 4:5 match card (32px avatar header, live score visual, Like/Comment/Share/Bookmark bar, caption, timestamp) above the 49px flat 5-tab bar.
- FORM: Pinned Modern Instagram 2025/2026 Mobile Shell (user-pinned direction overriding default roll; grounded candidate #1 / brief-pinned; seed: 8ac4ff28).
- FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance.
