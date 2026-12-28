# Product

<!-- impeccable:product-schema 1 -->

## Platform

adaptive

## Users

- Street, gully, and club cricket players, match creators, scorers, and spectators on mobile (iOS and Android, plus Expo Web for visual verification).
- Players and spectators follow live matches ball-by-ball, explore public/recent matches, check career stats, and handle match/scorer invitations.

## Product Purpose

Real-time local cricket scoring, live match tracking, toss orchestration, and social cricket engagement (likes, comments, bookmarks, follower graph, and player profiles) wrapped in an instant-recognition mobile feed and live-stream workflow.

## Positioning

Combines live multi-scorer ball-by-ball cricket scoring and Socket.IO match sync with an interactive social match feed, live match stories, vertical live Reels stream, and player career profiles backed by MongoDB.

## Operating Context

- Expo (React Native 0.81 / React 19) JavaScript codebase in `frontend/` using Redux Toolkit, React Navigation v7 (bottom tabs + stack), Axios, and Socket.IO client.
- Node.js / Express 5 / Mongoose 9 / Socket.IO backend in `backend/` with Firebase/Expo push notifications and Google OAuth JWT auth.
- Users use the app on-field in bright sunlight (pure `#FFFFFF` light mode) and indoors/night matches (pure `#000000` OLED dark mode).

## Capabilities and Constraints

- Pure JavaScript in `frontend/` (`StyleSheet.create()`, `~/` path alias to `src/`, functional components and hooks).
- Must preserve all existing match creation, player search/guest add, toss coin flip, live ball-by-ball scoring (runs, wides, no-balls, wickets, fielder/out-player selection, striker/non-striker/bowler picker, break, 2nd innings), Socket.IO real-time updates, Google Sign-In, and actionable notifications.
- Full-stack social features (Likes, Comments, Bookmarks, Followers/Following, Editable Profile Bio/Role) are persisted in MongoDB via `backend/` endpoints and reflected live in `frontend/`.
- Tab 4 (`LiveTab`) delivers a vertical full-screen Reels-style live match stream with right-side action rail AND a 1-tap toggle to full interactive Scoring / Spectator scoreboard views.

## Brand Commitments

- **Pinned Aesthetic Direction (User-specified):** Exact modern Instagram (2025/2026) flat minimal design pattern — pure `#FFFFFF` light mode and `#000000` OLED dark mode, `#FAFAFA` / `#121212` elevated surfaces, `#EFEFEF` / `#262626` chips & secondary buttons, `#0095F6` primary CTA blue, `#ED4956` like/alert red, `#FCAF45 -> #FD1D1D -> #833AB4` story ring gradient, `0.5px` hairline dividers (`#DBDBDB` / `#262626`), zero neon glow, zero glassmorphism/blur cards, zero pill floating tab bars.

## Evidence on Hand

- Existing match, user, player profile, performance, activity, and notification collections in `backend/src/models/`.
- Existing React Native screens and Redux slices in `frontend/src/`.

## Product Principles

- Keep live scoring speed and clarity uncompromised — scorers reach ball controls and player replacement modals in one tap from the Live Center.
- Social engagement enriches real matches without inventing fake match statistics or hiding real match state.
- Every primary surface strictly honors Light (`#FFFFFF`) and OLED Dark (`#000000`) contrast, 44pt+ touch targets, and hairline structural separation.
