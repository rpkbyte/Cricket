/**
 * Color palette for the Cricket app
 * Modern Instagram (2025/2026) flat minimal design tokens
 * Pure Light (#FFFFFF) and OLED Dark (#000000) — zero neon glow, zero glassmorphism
 */

const tokens = {
  // Primary & Social Accent Tokens
  igBlue: '#0095F6',
  igBlueLight: '#4CB5F9',
  igBlueDark: '#0074CC',
  igRed: '#ED4956',
  igRedLight: '#FF6B78',
  igGreen: '#1A7F37',
  igGreenDark: '#34C759',
  igAmber: '#FCAF45',

  // Story Ring Gradient (exact Instagram triad)
  storyRing: ['#FCAF45', '#FD1D1D', '#833AB4'],

  // Light Mode Neutrals
  lightBg: '#FFFFFF',
  lightElevated: '#FAFAFA',
  lightChip: '#EFEFEF',
  lightBorder: '#DBDBDB',
  lightTextPrimary: '#000000',
  lightTextSecondary: '#737373',
  lightTextTertiary: '#8E8E8E',
  lightTextDisabled: '#A8A8A8',

  // OLED Dark Mode Neutrals
  darkBg: '#000000',
  darkElevated: '#121212',
  darkChip: '#262626',
  darkBorder: '#262626',
  darkTextPrimary: '#FFFFFF',
  darkTextSecondary: '#A8A8A8',
  darkTextTertiary: '#737373',
  darkTextDisabled: '#555555',

  white: '#FFFFFF',
  black: '#000000',
};

export const lightColors = {
  // Backgrounds & Surfaces
  background: tokens.lightBg,
  surface: tokens.lightBg,
  surfaceElevated: tokens.lightElevated,
  surfaceVariant: tokens.lightChip,
  card: tokens.lightBg,
  sheetBg: tokens.lightBg,

  // Legacy surface keys mapped cleanly to flat surfaces (zero glass/blur)
  glassBg: tokens.lightBg,
  glassBorder: tokens.lightBorder,
  neonGlow: 'transparent',

  // Story Gradient
  storyRing: tokens.storyRing,
  gradientStart: tokens.storyRing[0],
  gradientMid: tokens.storyRing[1],
  gradientEnd: tokens.storyRing[2],

  // Brand & Actions
  primary: tokens.igBlue,
  primaryLight: tokens.igBlueLight,
  primaryDark: tokens.igBlueDark,
  primaryContainer: '#E7F3FF',

  accent: tokens.igBlue,
  accentLight: tokens.igBlueLight,
  accentDark: tokens.igBlueDark,
  accentContainer: tokens.lightChip,

  // Semantic Feedback
  like: tokens.igRed,
  danger: tokens.igRed,
  dangerLight: tokens.igRedLight,
  dangerContainer: 'rgba(237, 73, 86, 0.08)',
  success: tokens.igGreen,
  warning: '#D97706',

  // Text
  textPrimary: tokens.lightTextPrimary,
  textSecondary: tokens.lightTextSecondary,
  textTertiary: tokens.lightTextTertiary,
  textDisabled: tokens.lightTextDisabled,
  textOnPrimary: tokens.white,
  textOnDanger: tokens.white,
  textOnAccent: tokens.white,

  // Hairlines & Borders (0.5px Instagram structural dividers)
  border: tokens.lightBorder,
  divider: tokens.lightBorder,
  hairline: tokens.lightBorder,

  // Chips & Pills
  chipBg: tokens.lightChip,
  chipText: tokens.lightTextPrimary,
  chipActiveBg: tokens.lightTextPrimary,
  chipActiveText: tokens.white,

  // Score Buttons (flat, high-contrast, zero glow)
  scoreDefault: tokens.lightChip,
  scoreDefaultText: tokens.lightTextPrimary,
  scoreFour: '#E8F8EF',
  scoreFourText: tokens.igGreen,
  scoreSix: '#FFF4E5',
  scoreSixText: '#B45309',
  scoreWicket: '#FDECEE',
  scoreWicketText: tokens.igRed,
  scoreExtra: tokens.lightElevated,
  scoreExtraText: tokens.lightTextSecondary,

  // Status bar & Overlays
  statusBar: 'dark',
  shadowColor: 'transparent',
  overlay: 'rgba(0, 0, 0, 0.45)',

  // Tab Bar (Flat 49px Instagram bar)
  tabBarBg: tokens.lightBg,
  tabBarBorder: tokens.lightBorder,
  tabIconActive: tokens.lightTextPrimary,
  tabIconInactive: tokens.lightTextSecondary,
};

export const darkColors = {
  // Backgrounds & Surfaces (True OLED Black)
  background: tokens.darkBg,
  surface: tokens.darkBg,
  surfaceElevated: tokens.darkElevated,
  surfaceVariant: tokens.darkChip,
  card: tokens.darkBg,
  sheetBg: tokens.darkElevated,

  // Legacy surface keys mapped cleanly to flat surfaces
  glassBg: tokens.darkElevated,
  glassBorder: tokens.darkBorder,
  neonGlow: 'transparent',

  // Story Gradient
  storyRing: tokens.storyRing,
  gradientStart: tokens.storyRing[0],
  gradientMid: tokens.storyRing[1],
  gradientEnd: tokens.storyRing[2],

  // Brand & Actions
  primary: tokens.igBlue,
  primaryLight: tokens.igBlueLight,
  primaryDark: tokens.igBlueDark,
  primaryContainer: 'rgba(0, 149, 246, 0.16)',

  accent: tokens.igBlue,
  accentLight: tokens.igBlueLight,
  accentDark: tokens.igBlueDark,
  accentContainer: tokens.darkChip,

  // Semantic Feedback
  like: tokens.igRed,
  danger: tokens.igRed,
  dangerLight: tokens.igRedLight,
  dangerContainer: 'rgba(237, 73, 86, 0.16)',
  success: tokens.igGreenDark,
  warning: tokens.igAmber,

  // Text
  textPrimary: tokens.darkTextPrimary,
  textSecondary: tokens.darkTextSecondary,
  textTertiary: tokens.darkTextTertiary,
  textDisabled: tokens.darkTextDisabled,
  textOnPrimary: tokens.white,
  textOnDanger: tokens.white,
  textOnAccent: tokens.white,

  // Hairlines & Borders (0.5px Instagram structural dividers)
  border: tokens.darkBorder,
  divider: tokens.darkBorder,
  hairline: tokens.darkBorder,

  // Chips & Pills
  chipBg: tokens.darkChip,
  chipText: tokens.darkTextPrimary,
  chipActiveBg: tokens.white,
  chipActiveText: tokens.black,

  // Score Buttons (flat, crisp contrast, zero glow)
  scoreDefault: tokens.darkChip,
  scoreDefaultText: tokens.darkTextPrimary,
  scoreFour: 'rgba(52, 199, 89, 0.16)',
  scoreFourText: tokens.igGreenDark,
  scoreSix: 'rgba(252, 175, 69, 0.18)',
  scoreSixText: tokens.igAmber,
  scoreWicket: 'rgba(237, 73, 86, 0.18)',
  scoreWicketText: tokens.igRed,
  scoreExtra: tokens.darkElevated,
  scoreExtraText: tokens.darkTextSecondary,

  // Status bar & Overlays
  statusBar: 'light',
  shadowColor: 'transparent',
  overlay: 'rgba(0, 0, 0, 0.72)',

  // Tab Bar (Flat 49px Instagram OLED bar)
  tabBarBg: tokens.darkBg,
  tabBarBorder: tokens.darkBorder,
  tabIconActive: tokens.darkTextPrimary,
  tabIconInactive: tokens.darkTextSecondary,
};
