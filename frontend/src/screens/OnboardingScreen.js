import React, { useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Dimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '~/hooks/useTheme';
import { SCREENS } from '~/constants';
import Card from '~/components/Card';
import ResponsiveShell from '~/components/ResponsiveShell';
import { triggerLightHaptic } from '~/utils/haptics';

const ONBOARDING_KEY = '@cricket_onboarded';

const SLIDES = [
  {
    id: 'scoring',
    title: 'Live Ball-by-Ball Scoring & Multi-Scorer Control',
    description:
      'Record every run, extra, and wicket with instant over summaries. Invite teammates and approve co-scorers so scoring stays seamless.',
    icon: 'scoreboard-outline',
    previewType: 'scoring',
  },
  {
    id: 'stories',
    title: 'Match Stories, Reels & Real-Time Socket Updates',
    description:
      'Jump straight into live and recent fixtures from the top Stories rail and watch scorecards update ball-by-ball across every device.',
    icon: 'radio-outline',
    previewType: 'stories',
  },
  {
    id: 'social',
    title: 'Cricket Social Feed, Career Profiles & Privacy Controls',
    description:
      'Build your career scorecard across matches, share highlights, follow players, and choose who sees your profile with Private Account controls.',
    icon: 'shield-checkmark-outline',
    previewType: 'social',
  },
];

/**
 * OnboardingScreen — 3-slide flat Instagram-minimal product walkthrough.
 */
function OnboardingScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const scrollRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [containerWidth, setContainerWidth] = useState(() => Dimensions.get('window').width);

  const isLastSlide = activeIndex === SLIDES.length - 1;

  const completeOnboarding = async () => {
    triggerLightHaptic();
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
    } catch (err) {
      console.warn('[Onboarding] Could not persist onboarding state:', err?.message);
    }

    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.reset({
        index: 0,
        routes: [{ name: SCREENS.MAIN_TABS }],
      });
    }
  };

  const goToSlide = (nextIdx) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, nextIdx));
    setActiveIndex(clamped);
    scrollRef.current?.scrollTo({ x: clamped * containerWidth, animated: true });
  };

  const handleNext = () => {
    triggerLightHaptic();
    if (isLastSlide) {
      completeOnboarding();
    } else {
      goToSlide(activeIndex + 1);
    }
  };

  const handleMomentumEnd = (event) => {
    if (!containerWidth) return;
    const offsetX = event.nativeEvent.contentOffset.x;
    const idx = Math.round(offsetX / containerWidth);
    if (idx !== activeIndex && idx >= 0 && idx < SLIDES.length) {
      setActiveIndex(idx);
    }
  };

  const renderSlidePreview = (type) => {
    if (type === 'scoring') {
      return (
        <Card elevated padding="md" style={styles.previewCard}>
          <View style={styles.previewTopRow}>
            <Text style={styles.previewTag}>LIVE SCOREBOARD</Text>
            <View style={styles.previewBadge}>
              <Text style={styles.previewBadgeText}>2 SCORERS</Text>
            </View>
          </View>
          <View style={styles.scoreHeadlineRow}>
            <Text style={styles.scoreTeam}>IND</Text>
            <Text style={styles.scoreDigits}>142/3</Text>
            <Text style={styles.scoreOvers}>16.4 Ov</Text>
          </View>
          <View style={styles.ballRow}>
            {[
              { label: '1', bg: colors.scoreDefault, text: colors.scoreDefaultText },
              { label: '4', bg: colors.scoreFour, text: colors.scoreFourText },
              { label: '0', bg: colors.scoreDefault, text: colors.scoreDefaultText },
              { label: '6', bg: colors.scoreSix, text: colors.scoreSixText },
              { label: 'W', bg: colors.scoreWicket, text: colors.scoreWicketText },
            ].map((b, i) => (
              <View key={i} style={[styles.ballChip, { backgroundColor: b.bg }]}>
                <Text style={[styles.ballChipText, { color: b.text }]}>{b.label}</Text>
              </View>
            ))}
          </View>
        </Card>
      );
    }

    if (type === 'stories') {
      return (
        <Card elevated padding="md" style={styles.previewCard}>
          <View style={styles.storiesPreviewRow}>
            {['STR v ROY', 'GUL v TIT', 'WAR v KIN'].map((label, idx) => (
              <View key={label} style={styles.storyMiniItem}>
                <View
                  style={[
                    styles.storyMiniRing,
                    { borderColor: idx === 0 ? colors.danger : colors.border },
                  ]}
                >
                  <View style={styles.storyMiniInner}>
                    <MaterialCommunityIcons
                      name="cricket"
                      size={20}
                      color={colors.textPrimary}
                    />
                  </View>
                </View>
                <Text style={styles.storyMiniLabel}>{label}</Text>
              </View>
            ))}
          </View>
          <View style={styles.socketRow}>
            <View style={[styles.liveDot, { backgroundColor: colors.danger }]} />
            <Text style={styles.socketText}>16.4 • SIX over long-on — updated live</Text>
          </View>
        </Card>
      );
    }

    return (
      <Card elevated padding="md" style={styles.previewCard}>
        <View style={styles.profilePreviewStats}>
          {[
            { label: 'Matches', value: '24' },
            { label: 'Runs', value: '842' },
            { label: 'Wickets', value: '19' },
          ].map((stat) => (
            <View key={stat.label} style={styles.profileStatCol}>
              <Text style={styles.profileStatVal}>{stat.value}</Text>
              <Text style={styles.profileStatLbl}>{stat.label}</Text>
            </View>
          ))}
        </View>
        <View style={styles.privacyPreviewRow}>
          <Ionicons name="lock-closed-outline" size={16} color={colors.primary} />
          <Text style={styles.privacyPreviewText}>
            Private Account & Follow Request controls
          </Text>
        </View>
      </Card>
    );
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />

      <ResponsiveShell>
        <View
          style={styles.shellInner}
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            if (w > 0 && w !== containerWidth) {
              setContainerWidth(w);
              scrollRef.current?.scrollTo({ x: activeIndex * w, animated: false });
            }
          }}
        >
          {/* Top Bar: Brand + Skip */}
          <View style={styles.topBar}>
            <View style={styles.brandRow}>
              <MaterialCommunityIcons name="cricket" size={22} color={colors.textPrimary} />
              <Text style={styles.brandText}>Cricket</Text>
            </View>

            <TouchableOpacity
              onPress={completeOnboarding}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityRole="button"
              accessibilityLabel="Skip onboarding"
            >
              <Text style={styles.skipText}>Skip</Text>
            </TouchableOpacity>
          </View>

          {/* Horizontal 3-Slide Carousel */}
          <ScrollView
            ref={scrollRef}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={handleMomentumEnd}
            scrollEventThrottle={16}
            style={styles.carousel}
          >
            {SLIDES.map((slide) => (
              <View key={slide.id} style={[styles.slide, { width: containerWidth }]}>
                <View style={styles.iconCircle}>
                  {slide.icon === 'scoreboard-outline' ? (
                    <MaterialCommunityIcons
                      name="scoreboard-outline"
                      size={32}
                      color={colors.primary}
                    />
                  ) : (
                    <Ionicons name={slide.icon} size={32} color={colors.primary} />
                  )}
                </View>

                {renderSlidePreview(slide.previewType)}

                <Text style={styles.slideTitle}>{slide.title}</Text>
                <Text style={styles.slideDesc}>{slide.description}</Text>
              </View>
            ))}
          </ScrollView>

          {/* Bottom Dots + Next / Get Started CTA */}
          <View style={styles.footer}>
            <View style={styles.dotsRow}>
              {SLIDES.map((slide, idx) => {
                const active = idx === activeIndex;
                return (
                  <TouchableOpacity
                    key={slide.id}
                    onPress={() => goToSlide(idx)}
                    hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
                    accessibilityLabel={`Slide ${idx + 1}`}
                  >
                    <View
                      style={[
                        styles.dot,
                        active
                          ? { width: 20, backgroundColor: colors.primary }
                          : { width: 7, backgroundColor: colors.border },
                      ]}
                    />
                  </TouchableOpacity>
                );
              })}
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={handleNext}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel={isLastSlide ? 'Get Started' : 'Next'}
            >
              <Text style={styles.primaryBtnText}>
                {isLastSlide ? 'Get Started' : 'Next'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ResponsiveShell>
    </View>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    shellInner: {
      flex: 1,
    },
    topBar: {
      paddingTop: Math.max(insets.top, 12),
      paddingHorizontal: 20,
      paddingBottom: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    brandText: {
      fontSize: 19,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    skipText: {
      fontSize: 15,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    carousel: {
      flex: 1,
    },
    slide: {
      flex: 1,
      justifyContent: 'center',
      alignItems: 'center',
      paddingHorizontal: 28,
    },
    iconCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: colors.primaryContainer,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 22,
    },
    previewCard: {
      width: '100%',
      maxWidth: 340,
      marginBottom: 28,
    },
    previewTopRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: 12,
    },
    previewTag: {
      fontSize: 11,
      fontWeight: '700',
      color: colors.danger,
      letterSpacing: 0.4,
    },
    previewBadge: {
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 6,
      backgroundColor: colors.chipBg,
    },
    previewBadgeText: {
      fontSize: 10.5,
      fontWeight: '700',
      color: colors.textSecondary,
    },
    scoreHeadlineRow: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: 8,
      marginBottom: 14,
    },
    scoreTeam: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    scoreDigits: {
      fontSize: 28,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.5,
    },
    scoreOvers: {
      fontSize: 13.5,
      color: colors.textSecondary,
    },
    ballRow: {
      flexDirection: 'row',
      gap: 8,
    },
    ballChip: {
      width: 32,
      height: 32,
      borderRadius: 8,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ballChipText: {
      fontSize: 13,
      fontWeight: '700',
    },
    storiesPreviewRow: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginBottom: 14,
    },
    storyMiniItem: {
      alignItems: 'center',
      gap: 6,
    },
    storyMiniRing: {
      width: 52,
      height: 52,
      borderRadius: 26,
      borderWidth: 2,
      padding: 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyMiniInner: {
      flex: 1,
      width: '100%',
      borderRadius: 22,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    storyMiniLabel: {
      fontSize: 11,
      fontWeight: '600',
      color: colors.textSecondary,
    },
    socketRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    liveDot: {
      width: 7,
      height: 7,
      borderRadius: 4,
    },
    socketText: {
      fontSize: 12.5,
      color: colors.textPrimary,
      fontWeight: '500',
    },
    profilePreviewStats: {
      flexDirection: 'row',
      justifyContent: 'space-around',
      marginBottom: 14,
    },
    profileStatCol: {
      alignItems: 'center',
    },
    profileStatVal: {
      fontSize: 20,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    profileStatLbl: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    privacyPreviewRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingTop: 10,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    privacyPreviewText: {
      fontSize: 12.5,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    slideTitle: {
      fontSize: 22,
      fontWeight: '700',
      color: colors.textPrimary,
      textAlign: 'center',
      letterSpacing: -0.3,
      marginBottom: 12,
      maxWidth: 340,
    },
    slideDesc: {
      fontSize: 14.5,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 21,
      maxWidth: 330,
    },
    footer: {
      paddingHorizontal: 24,
      paddingTop: 12,
      paddingBottom: Math.max(insets.bottom, 24),
      gap: 20,
    },
    dotsRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
    },
    dot: {
      height: 7,
      borderRadius: 4,
    },
    primaryBtn: {
      height: 46,
      borderRadius: 8,
      backgroundColor: '#0095F6',
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: {
      fontSize: 15,
      fontWeight: '600',
      color: '#FFFFFF',
    },
  });
}

export default OnboardingScreen;
