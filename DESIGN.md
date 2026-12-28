---
name: Cricket Social & Live Scoring
description: Modern Instagram (2025/2026) flat minimal light (#FFFFFF) and OLED dark (#000000) design system for live cricket scoring and social match feeds.
colors:
  light-background: "#FFFFFF"
  light-elevated: "#FAFAFA"
  light-chip: "#EFEFEF"
  light-hairline: "#DBDBDB"
  light-text-primary: "#000000"
  light-text-secondary: "#737373"
  dark-background: "#000000"
  dark-elevated: "#121212"
  dark-chip: "#262626"
  dark-hairline: "#262626"
  dark-text-primary: "#FFFFFF"
  dark-text-secondary: "#A8A8A8"
  primary-blue: "#0095F6"
  like-red: "#ED4956"
  story-amber: "#FCAF45"
  story-crimson: "#FD1D1D"
  story-purple: "#833AB4"
  score-four-green: "#1A7F37"
  score-six-amber: "#B45309"
typography:
  display:
    fontFamily: "System (SF Pro / Roboto)"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.4px"
  headline:
    fontFamily: "System (SF Pro / Roboto)"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.3
    letterSpacing: "-0.2px"
  title:
    fontFamily: "System (SF Pro / Roboto)"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.4
    letterSpacing: "0"
  body:
    fontFamily: "System (SF Pro / Roboto)"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "0"
  label:
    fontFamily: "System (SF Pro / Roboto)"
    fontSize: "12px"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0"
rounded:
  none: "0px"
  xs: "4px"
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
components:
  button-primary:
    backgroundColor: "{colors.primary-blue}"
    textColor: "{colors.light-background}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-secondary:
    backgroundColor: "{colors.light-chip}"
    textColor: "{colors.light-text-primary}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
  button-danger:
    backgroundColor: "{colors.like-red}"
    textColor: "{colors.light-background}"
    rounded: "{rounded.md}"
    padding: "10px 18px"
---

# Design System: Cricket Social & Live Scoring

## Overview

**Creative North Star: "The Matchday Editorial Feed"**

This system adopts the flat, structural minimal language of modern Instagram (2025/2026) for street and club cricket scoring. Instead of decorative neon borders, backdrop blurs, or floating pill bars, structural hierarchy comes from edge-to-edge full-width media, `StyleSheet.hairlineWidth` (`0.5px`) hairline dividers, compact system sans typography, and instant light/dark polarity.

- **Pure Light (`#FFFFFF`)** optimizes outdoor sunlight legibility during daytime gully and turf matches.
- **True OLED Dark (`#000000`)** minimizes eye strain and battery draw during night matches, keeping elevated surfaces (`#121212`) and interactive chips (`#262626`) crisp without shadows.

**Key Characteristics:**
- Zero `BlurView`, zero neon glow, zero drop shadows (`shadowOpacity: 0`, `elevation: 0`).
- Edge-to-edge full-width feed cards separated by `0.5px` hairlines (`#DBDBDB` light / `#262626` dark).
- Tight `1.5px` gutters on 3-column 3:4 match grids in Explore and Profile.

## Colors

### Primary
- **Instagram CTA Blue** (`#0095F6`): Primary buttons (`Next`, `Share`, `Follow`, `Accept`, `Post`, `Start Match`), active progress lines, and key live-center action triggers.
- **Instagram Like / Wicket Red** (`#ED4956`): Active Heart likes, live status dots, wicket scoring keys, free-hit pills, and destructive actions (`Delete Match`, `Log out`).

### Secondary
- **Story Ring Triad** (`#FCAF45` → `#FD1D1D` → `#833AB4`): Used exclusively on circular Story avatar rings (`Avatar.js`) for live and active matches.
- **Cricket Semantic Tints** (`#1A7F37` / `#34C759` for `4` boundaries, `#B45309` / `#FCAF45` for `6` maximums): Used inside flat scoring keys (`ScoreButton.js`) and current-over ball chips.

### Neutral
- **Light Surfaces**: `#FFFFFF` primary canvas, `#FAFAFA` elevated scoreboard media/surfaces, `#EFEFEF` chips and secondary pill buttons, `#DBDBDB` `0.5px` hairline dividers, `#000000` primary ink, `#737373` secondary metadata, `#8E8E8E` timestamps.
- **OLED Dark Surfaces**: `#000000` primary canvas, `#121212` elevated scoreboard media/sheets, `#262626` chips/secondary pills and `0.5px` hairline dividers, `#FFFFFF` primary ink, `#A8A8A8` secondary metadata, `#737373` timestamps.

### Named Rules
**The Zero-Chrome Rule.** Never apply `BlurView`, neon glows, or drop shadows to cards, headers, or tab bars; separate sections solely through `StyleSheet.hairlineWidth` dividers and tonal shifts (`#FFFFFF` ↔ `#FAFAFA` or `#000000` ↔ `#121212`).

## Typography

**Display & Body Font:** Platform System Sans (`SF Pro` on iOS, `Roboto` on Android, system sans stack on Web)

Compact proportions with tight tracking on large score readouts and zero wide-letter-spaced all-caps labels.

### Hierarchy
- **Display** (`700`, `34px`–`52px`, `1.15` line-height, `-0.4px` tracking): Live total runs/wickets in feed cards, Stories, and Reels.
- **Headline** (`700`, `20px`–`23px`, `1.3` line-height): Wordmark (`Cricket`), profile username header, and Toss matchup headlines.
- **Title** (`700`, `16px`, `1.4` line-height): Centered headers (`Edit profile`, `Comments`, `Match Toss`).
- **Body** (`400`–`600`, `13.5px`–`14.5px`, `1.4` line-height): Usernames/handles (`600`), captions (`400`), pill buttons (`600`), and comments.
- **Label** (`500`–`600`, `11.5px`–`12.5px`, `1.3` line-height): Story tray names, relative timestamps (`2h ago`), and over metadata.

## Layout

- **Top Header**: `46px` + top safe-area inset (`Header.js`) with `0.5px` bottom hairline.
- **Bottom Tab Bar**: Flat `49px` + bottom safe-area inset (`BottomTabs.js`) with `0.5px` top hairline and 5 evenly spaced icons (`Home`, `Explore`, `Create`, `Live`, `Profile`).
- **Stories Rail**: `104px` horizontal scroll tray (`66px` gradient-ring circles, `14px` gap).
- **Explore & Profile Grids**: 3-column 3:4 portrait tiles separated by `1.5px` gutters.

## Elevation & Depth

Surfaces are completely flat at rest (`elevation: 0`, `shadowOpacity: 0`). Depth is conveyed strictly through modal dim overlays (`rgba(0,0,0,0.45)` light / `rgba(0,0,0,0.72)` dark) for bottom sheets (`CommentsSheetModal`, `MatchOptionsSheetModal`, `FollowListModal`) and tonal contrast (`#FFFFFF` vs `#FAFAFA`, `#000000` vs `#121212`).

## Shapes

- **Feed Posts & Scoreboards**: `0px` (edge-to-edge full width).
- **Buttons & Category Chips**: `8px` radius (`30px`–`44px` height).
- **Search Inputs**: `10px` radius (`36px`–`38px` height).
- **Bottom Sheets**: `16px` top-left/top-right radius with `36×4px` grabber pill.
- **Avatars, Stories, & Highlights**: `9999px` (true circles).

## Components

### Buttons
- **Shape:** `8px` radius (`borderRadius.md`), zero drop shadow.
- **Primary:** `#0095F6` solid fill with `#FFFFFF` semibold label (`14px`).
- **Secondary:** `#EFEFEF` (light) / `#262626` (dark) solid fill with primary text ink (`Edit profile`, `Share profile`, `Following`).
- **Danger:** `#ED4956` solid fill (`Wicket`, `Delete Match`).

### Chips
- **Style:** `30px` height, `8px` radius, `#EFEFEF` / `#262626` idle state; inverted `#000000` / `#FFFFFF` when active.

### Feed Cards (`MatchFeedCard`)
- **Edge-to-Edge:** `0px` radius, `0.5px` bottom hairline, double-tap animated `#ED4956` heart burst, inline action counts, and relative timestamp.

### Navigation (`BottomTabs`)
- **Flat 5-Tab Bar:** Outline-vs-filled icon states (`home`, `search`, `plus-box`, `movie-play`, circular user `Avatar` with `1.5px` ring when focused), subtle spring bounce and light haptic on tab press.

## Do's and Don'ts

### Do:
- **Do** use `StyleSheet.hairlineWidth` (`0.5px`) dividers (`#DBDBDB` light / `#262626` dark) for structural separation instead of card borders or shadows.
- **Do** preserve both `#FFFFFF` light mode and `#000000` OLED dark mode tokens across every screen and bottom sheet.
- **Do** keep `44pt+` tappable hit areas on icon buttons (`hitSlop`) while keeping compact Instagram visual geometry.

### Don't:
- **Don't** reintroduce `BlurView`, neon hexes (`#00F0FF`, `#BF5AF2`), or floating `borderRadius: 24` cards.
- **Don't** wrap tab bars in floating pills or add glowing `+` circle buttons.
- **Don't** use wide-letter-spaced all-caps eyebrow labels above headings.
