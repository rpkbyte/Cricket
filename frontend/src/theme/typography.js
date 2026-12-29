/**
 * Typography system — Modern Instagram compact system sans scale
 */
export const fontSizes = {
  xs: 11,
  sm: 12,
  base: 14,
  md: 15,
  lg: 16,
  xl: 18,
  '2xl': 22,
  '3xl': 28,
  '4xl': 34,
  '5xl': 40,
  '6xl': 44,
};

export const fontWeights = {
  thin: '100',
  light: '300',
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
  black: '900',
};

export const lineHeights = {
  tight: 1.15,
  snug: 1.3,
  normal: 1.4,
  relaxed: 1.5,
  loose: 1.75,
};

export const letterSpacing = {
  tighter: -0.4,
  tight: -0.2,
  normal: 0,
  wide: 0.15,
};

export const textStyles = {
  displayLarge: {
    fontSize: fontSizes['4xl'],
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes['4xl'] * lineHeights.tight),
    letterSpacing: letterSpacing.tighter,
  },
  displayMedium: {
    fontSize: fontSizes['3xl'],
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes['3xl'] * lineHeights.tight),
    letterSpacing: letterSpacing.tight,
  },
  headlineLarge: {
    fontSize: fontSizes['2xl'],
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes['2xl'] * lineHeights.snug),
    letterSpacing: letterSpacing.tight,
  },
  headlineMedium: {
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes.xl * lineHeights.snug),
  },
  headlineSmall: {
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes.lg * lineHeights.snug),
  },
  titleLarge: {
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
    lineHeight: Math.round(fontSizes.lg * lineHeights.normal),
  },
  titleMedium: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    lineHeight: Math.round(fontSizes.md * lineHeights.normal),
  },
  titleSmall: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.semibold,
    lineHeight: Math.round(fontSizes.base * lineHeights.normal),
  },
  bodyLarge: {
    fontSize: fontSizes.md,
    fontWeight: fontWeights.regular,
    lineHeight: Math.round(fontSizes.md * lineHeights.normal),
  },
  bodyMedium: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.regular,
    lineHeight: Math.round(fontSizes.base * lineHeights.normal),
  },
  bodySmall: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.regular,
    lineHeight: Math.round(fontSizes.sm * lineHeights.normal),
  },
  labelLarge: {
    fontSize: fontSizes.base,
    fontWeight: fontWeights.semibold,
  },
  labelMedium: {
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.medium,
  },
  labelSmall: {
    fontSize: fontSizes.xs,
    fontWeight: fontWeights.regular,
  },
  scoreGiant: {
    fontSize: fontSizes['4xl'],
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes['4xl'] * lineHeights.tight),
    letterSpacing: letterSpacing.tighter,
    fontVariant: ['tabular-nums'],
  },
  scoreLarge: {
    fontSize: fontSizes['3xl'],
    fontWeight: fontWeights.bold,
    lineHeight: Math.round(fontSizes['3xl'] * lineHeights.tight),
    fontVariant: ['tabular-nums'],
  },
  scoreMedium: {
    fontSize: fontSizes.xl,
    fontWeight: fontWeights.bold,
    fontVariant: ['tabular-nums'],
  },
};
