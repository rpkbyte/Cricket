import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  StatusBar,
  Animated,
  TextInput,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import Header from '~/components/Header';
import Avatar from '~/components/Avatar';
import ResponsiveShell from '~/components/ResponsiveShell';
import { showAlert } from '~/utils/dialog';
import { matchApi, playerApi } from '~/services/api';
import { SCREENS } from '~/constants';
import { selectIsLoggedIn } from '~/store/authSlice';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

const MATCH_FORMATS = [
  { id: 'T10', label: 'T10', overs: 10 },
  { id: 'T20', label: 'T20', overs: 20 },
  { id: 'ODI', label: 'ODI', overs: 50 },
  { id: 'custom', label: 'Custom', overs: 5 },
];

const INITIAL_CONFIG = {
  format: 'T20',
  overs: '20',
  maxPlayers: '11',
  isPublic: true,
};

const INITIAL_TEAMS = {
  teamA: { name: 'Team A', players: [] },
  teamB: { name: 'Team B', players: [] },
};

/**
 * QuickMatchScreen (Tab 3 — Create +)
 * Stepped Instagram creation header (Cancel | New Match / Team Setup | Next / Share in #0095F6)
 */
function QuickMatchScreen() {
  const { colors, isDark } = useTheme();
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const styles = useMemo(() => createStyles(colors), [colors]);

  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);

  const [config, setConfig] = useState(INITIAL_CONFIG);
  const [teams, setTeams] = useState(INITIAL_TEAMS);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [activeTeam, setActiveTeam] = useState('teamA');

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      fadeAnim.stopAnimation();
    };
  }, [fadeAnim]);

  const validateStep1 = () => {
    const oversText = String(config.overs || '').trim();
    const maxPlayersText = String(config.maxPlayers || '').trim();
    const oversNum = Number(oversText);
    const maxPlayersNum = Number(maxPlayersText);

    if (!oversText || !Number.isInteger(oversNum) || oversNum < 1 || oversNum > 100) {
      showAlert('Invalid Overs', 'Enter a whole number of overs between 1 and 100.');
      return null;
    }

    if (!maxPlayersText || !Number.isInteger(maxPlayersNum) || maxPlayersNum < 1 || maxPlayersNum > 15) {
      showAlert('Invalid Players per Team', 'Enter a whole number between 1 and 15.');
      return null;
    }

    return { oversNum, maxPlayersNum };
  };

  const resetForm = () => {
    setStep(1);
    setConfig(INITIAL_CONFIG);
    setTeams(INITIAL_TEAMS);
    setSearchQuery('');
    setSearchResults([]);
    setActiveTeam('teamA');
    fadeAnim.setValue(1);
  };

  const handleCancel = () => {
    if (step === 2) {
      prevStep();
      return;
    }
    resetForm();
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate(SCREENS.HOME);
    }
  };

  const nextStep = () => {
    if (!validateStep1()) return;
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(({ finished }) => {
      if (!isMountedRef.current || !finished) return;
      setStep(2);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    });
  };

  const prevStep = useCallback(() => {
    Animated.timing(fadeAnim, {
      toValue: 0,
      duration: 150,
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(({ finished }) => {
      if (!isMountedRef.current || !finished) return;
      setStep(1);
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 150,
        useNativeDriver: USE_NATIVE_DRIVER,
      }).start();
    });
  }, [fadeAnim]);

  useEffect(() => {
    if (Platform.OS !== 'android' || step !== 2 || !isFocused) {
      return undefined;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      prevStep();
      return true;
    });

    return () => {
      subscription.remove();
    };
  }, [step, isFocused, prevStep]);

  const handleSearch = async (query) => {
    setSearchQuery(query);
    const trimmed = query.trim();
    if (trimmed.length < 3) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    try {
      const response = await playerApi.searchPlayers(trimmed);
      if (isMountedRef.current && response.success) {
        setSearchResults(response.data || []);
      }
    } catch (error) {
      console.error('Search error:', error);
    } finally {
      if (isMountedRef.current) {
        setSearching(false);
      }
    }
  };

  const addPlayer = (team, player) => {
    const currentPlayers = teams[team].players;
    const maxPlayersNum = parseInt(config.maxPlayers, 10) || 11;
    if (currentPlayers.length >= maxPlayersNum) {
      showAlert('Max Players Reached', `This match allows only ${maxPlayersNum} players per team.`);
      return;
    }

    const rawName = (player.displayName || player.name || '').trim();
    if (!player._id && !rawName) {
      showAlert('Invalid Name', 'Please enter a valid player name.');
      return;
    }

    const playerId = player._id || player.id;
    const normalizedKey = playerId || rawName.toLowerCase();
    const exists = currentPlayers.find(
      (p) => (p._id || p.id || (p.displayName || p.name || '').trim().toLowerCase()) === normalizedKey
    );
    if (exists) {
      showAlert('Duplicate Player', 'This player is already in the team.');
      return;
    }

    const playerToAdd = player._id ? player : { ...player, name: rawName };

    setTeams((prev) => ({
      ...prev,
      [team]: {
        ...prev[team],
        players: [...prev[team].players, playerToAdd],
      },
    }));
    setSearchQuery('');
    setSearchResults([]);
  };

  const handleAddGuest = () => {
    const trimmedName = searchQuery.trim();
    if (!trimmedName) {
      showAlert('Invalid Name', 'Please enter a guest player name.');
      return;
    }
    addPlayer(activeTeam, { name: trimmedName });
  };

  const removePlayer = (team, identifier) => {
    setTeams((prev) => ({
      ...prev,
      [team]: {
        ...prev[team],
        players: prev[team].players.filter((p) => (p._id || p.id || p.name) !== identifier),
      },
    }));
  };

  const createMatch = async () => {
    if (!isLoggedIn) {
      showAlert('Sign in required', 'Sign in on the Profile tab before creating a match.');
      return;
    }
    const validated = validateStep1();
    if (!validated) return;
    const { oversNum, maxPlayersNum } = validated;

    const teamAName = teams.teamA.name.trim();
    const teamBName = teams.teamB.name.trim();
    if (!teamAName || !teamBName) {
      showAlert('Validation Error', 'Team names cannot be empty.');
      return;
    }

    const minPlayers = maxPlayersNum === 1 ? 1 : 2;
    if (teams.teamA.players.length < minPlayers || teams.teamB.players.length < minPlayers) {
      showAlert(
        'Validation Error',
        `Each team must have at least ${minPlayers} player${minPlayers > 1 ? 's' : ''}.`
      );
      return;
    }

    if (teams.teamA.players.length > maxPlayersNum || teams.teamB.players.length > maxPlayersNum) {
      showAlert(
        'Validation Error',
        `Each team cannot exceed ${maxPlayersNum} player${maxPlayersNum > 1 ? 's' : ''}.`
      );
      return;
    }

    setLoading(true);
    try {
      const matchData = {
        matchId: `MATCH-${Math.floor(1000 + Math.random() * 9000)}`,
        format: config.format,
        overs: oversNum,
        maxPlayers: maxPlayersNum,
        isPublic: config.isPublic,
        teams: [
          {
            name: teamAName,
            players: teams.teamA.players.map((p) => ({
              playerId: p._id || null,
              nameSnapshot: (p.displayName || p.name || '').trim(),
            })),
          },
          {
            name: teamBName,
            players: teams.teamB.players.map((p) => ({
              playerId: p._id || null,
              nameSnapshot: (p.displayName || p.name || '').trim(),
            })),
          },
        ],
        players: [
          ...teams.teamA.players
            .filter((p) => p._id)
            .map((p) => ({
              playerId: p.userId?._id || p.userId || p._id,
              name: p.displayName || p.name,
              status: 'pending',
            })),
          ...teams.teamB.players
            .filter((p) => p._id)
            .map((p) => ({
              playerId: p.userId?._id || p.userId || p._id,
              name: p.displayName || p.name,
              status: 'pending',
            })),
        ],
      };

      const response = await matchApi.createMatch(matchData);
      if (response.success) {
        const createdMatchId = response.data?.matchId;
        resetForm();
        navigation.navigate(SCREENS.TOSS, { matchId: createdMatchId });
      } else {
        showAlert('Error', response.message || 'Failed to create match');
      }
    } catch (error) {
      console.error('Create match error:', error);
      showAlert('Error', error?.message || 'An unexpected error occurred');
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  };

  return (
    <ResponsiveShell maxWidth={620}>
      <View style={styles.screen}>
        <StatusBar
          barStyle={isDark ? 'light-content' : 'dark-content'}
          backgroundColor={colors.background}
        />

        {/* Instagram Stepped Create Header: Cancel | Title | Next/Share */}
        <Header
          title={step === 1 ? 'New match' : 'Team setup'}
          leftComponent={
            <TouchableOpacity
              onPress={handleCancel}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel={step === 1 ? 'Cancel' : 'Back to match details'}
            >
              <Text style={styles.headerCancelText}>{step === 1 ? 'Cancel' : 'Back'}</Text>
            </TouchableOpacity>
          }
          rightComponent={
            step === 1 ? (
              <TouchableOpacity
                onPress={nextStep}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Next step"
              >
                <Text style={styles.headerActionText}>Next</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={createMatch}
                disabled={loading}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                accessibilityRole="button"
                accessibilityLabel="Create match"
                accessibilityState={{ disabled: loading }}
              >
                {loading ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Text style={styles.headerActionText}>Share</Text>
                )}
              </TouchableOpacity>
            )
          }
        />

        {/* Step progress hairline */}
        <View style={styles.stepBarTrack}>
          <View style={[styles.stepBarFill, { width: step === 1 ? '50%' : '100%' }]} />
        </View>

        {/* Non-blocking Auth Pre-Gate Banner */}
        {!isLoggedIn && (
          <View style={styles.authBanner} accessibilityRole="alert">
            <View style={styles.authBannerLeft}>
              <Ionicons name="lock-closed-outline" size={18} color={colors.primary} />
              <Text style={styles.authBannerText}>Sign in to create and save matches</Text>
            </View>
            <TouchableOpacity
              style={styles.authBannerBtn}
              onPress={() => navigation.navigate(SCREENS.PROFILE)}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Sign in"
            >
              <Text style={styles.authBannerBtnText}>Sign in</Text>
            </TouchableOpacity>
          </View>
        )}

        <Animated.View style={[styles.body, { opacity: fadeAnim }]}>
          {step === 1 ? (
            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
              <View style={styles.sectionBlock}>
                <Text style={styles.sectionTitle}>Format</Text>
                <View style={styles.formatRow}>
                  {MATCH_FORMATS.map((f) => {
                    const active = config.format === f.id;
                    return (
                      <TouchableOpacity
                        key={f.id}
                        style={[styles.formatPill, active && { backgroundColor: colors.chipActiveBg }]}
                        onPress={() => setConfig({ ...config, format: f.id, overs: f.overs.toString() })}
                        accessibilityRole="button"
                        accessibilityLabel={`${f.label} format`}
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.formatPillText, active && { color: colors.chipActiveText }]}>
                          {f.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.formRow}>
                <Text style={styles.rowLabel}>Overs</Text>
                <TextInput
                  nativeID="create-overs"
                  accessibilityLabel="Overs"
                  style={styles.rowInput}
                  value={config.overs}
                  onChangeText={(v) => setConfig({ ...config, overs: v })}
                  keyboardType="numeric"
                  placeholder="20"
                  placeholderTextColor={colors.textTertiary}
                />
              </View>

              <View style={styles.formRow}>
                <Text style={styles.rowLabel}>Players per team</Text>
                <TextInput
                  nativeID="create-max-players"
                  accessibilityLabel="Players per team"
                  style={styles.rowInput}
                  value={config.maxPlayers}
                  onChangeText={(v) => setConfig({ ...config, maxPlayers: v })}
                  keyboardType="numeric"
                  placeholder="11"
                  placeholderTextColor={colors.textTertiary}
                />
              </View>

              <View style={styles.formRow}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <Text style={styles.rowLabel}>Public match</Text>
                  <Text style={styles.rowSublabel}>Visible on Home feed, Explore, and Live center</Text>
                </View>
                <Switch
                  value={config.isPublic}
                  onValueChange={(v) => setConfig({ ...config, isPublic: v })}
                  trackColor={{ false: colors.chipBg, true: colors.primary }}
                  thumbColor="#FFFFFF"
                  accessibilityLabel="Public match"
                />
              </View>

              <View style={styles.ctaWrap}>
                <TouchableOpacity
                  style={styles.primaryBtn}
                  onPress={nextStep}
                  activeOpacity={0.85}
                  accessibilityRole="button"
                  accessibilityLabel="Next: Team Setup"
                >
                  <Text style={styles.primaryBtnText}>Next: Team Setup</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          ) : (
            <KeyboardAvoidingView
              behavior={Platform.OS === 'ios' ? 'padding' : undefined}
              style={{ flex: 1 }}
              keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
            >
              <ScrollView
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={styles.scrollContent}
              >
                {/* Instagram sub-tabs for Team A / Team B */}
                <View style={styles.teamTabsRow}>
                  {['teamA', 'teamB'].map((key) => {
                    const active = activeTeam === key;
                    const label = teams[key].name || (key === 'teamA' ? 'Team A' : 'Team B');
                    return (
                      <TouchableOpacity
                        key={key}
                        style={[styles.teamTab, active && styles.teamTabActive]}
                        onPress={() => setActiveTeam(key)}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${label}`}
                        accessibilityState={{ selected: active }}
                      >
                        <Text style={[styles.teamTabText, active && styles.teamTabTextActive]} numberOfLines={1}>
                          {label} ({teams[key].players.length})
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <View style={styles.formRow}>
                  <Text style={styles.rowLabel}>Team name</Text>
                  <TextInput
                    nativeID="create-team-name"
                    accessibilityLabel="Team name"
                    style={styles.rowInput}
                    value={teams[activeTeam].name}
                    onChangeText={(v) =>
                      setTeams({ ...teams, [activeTeam]: { ...teams[activeTeam], name: v } })
                    }
                    placeholder="Enter team name"
                    placeholderTextColor={colors.textTertiary}
                  />
                </View>

                {/* Player Search Bar */}
                <View style={styles.searchSection}>
                  <Text style={styles.sectionTitle}>Add players</Text>
                  <View style={styles.searchBar}>
                    <Ionicons name="search" size={18} color={colors.textSecondary} />
                    <TextInput
                      nativeID="create-player-search"
                      accessibilityLabel="Search players"
                      style={styles.searchInput}
                      value={searchQuery}
                      onChangeText={handleSearch}
                      placeholder="Search registered player or type guest name..."
                      placeholderTextColor={colors.textSecondary}
                    />
                    {searchQuery.trim().length > 0 && (
                      <TouchableOpacity
                        style={styles.addGuestBtn}
                        onPress={handleAddGuest}
                        accessibilityRole="button"
                        accessibilityLabel="Add guest player"
                      >
                        <Text style={styles.addGuestText}>Add Guest</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                  {searching && <ActivityIndicator size="small" color={colors.primary} style={{ marginTop: 10 }} />}
                </View>

                {/* Registered Search Results */}
                {searchResults.length > 0 && (
                  <View style={styles.resultsList}>
                    {searchResults.map((player) => (
                      <TouchableOpacity
                        key={player._id}
                        style={styles.resultRow}
                        onPress={() => addPlayer(activeTeam, player)}
                        accessibilityRole="button"
                        accessibilityLabel={`Add ${player.displayName}`}
                      >
                        <Avatar uri={player.userId?.avatar} name={player.displayName} size={38} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.resultName}>{player.displayName}</Text>
                          <Text style={styles.resultMeta}>{player.role || 'Player'}</Text>
                        </View>
                        <Ionicons name="add-circle" size={24} color={colors.primary} />
                      </TouchableOpacity>
                    ))}
                  </View>
                )}

                {/* Current Roster List */}
                <View style={styles.rosterSection}>
                  <Text style={styles.rosterHeading}>
                    Selected Squad ({teams[activeTeam].players.length}/{config.maxPlayers})
                  </Text>
                  {teams[activeTeam].players.length === 0 ? (
                    <Text style={styles.rosterEmpty}>
                      Add at least {Number(config.maxPlayers) === 1 ? '1 player' : '2 players'} to this team.
                    </Text>
                  ) : (
                    teams[activeTeam].players.map((p, index) => {
                      const playerName = p.displayName || p.name;
                      return (
                        <View key={p._id || p.id || `${p.name}-${index}`} style={styles.rosterRow}>
                          <Avatar uri={p.userId?.avatar} name={playerName} size={34} />
                          <Text style={styles.rosterName}>{playerName}</Text>
                          {p._id ? (
                            <Ionicons name="checkmark-circle" size={16} color={colors.primary} />
                          ) : (
                            <Text style={styles.guestTag}>Guest</Text>
                          )}
                          <TouchableOpacity
                            onPress={() => removePlayer(activeTeam, p._id || p.id || p.name)}
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove ${playerName}`}
                          >
                            <Ionicons name="close" size={20} color={colors.textSecondary} />
                          </TouchableOpacity>
                        </View>
                      );
                    })
                  )}
                </View>

                <View style={styles.ctaWrap}>
                  <TouchableOpacity
                    style={[styles.primaryBtn, loading && { opacity: 0.6 }]}
                    onPress={createMatch}
                    disabled={loading}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel="Create Match and Go to Toss"
                    accessibilityState={{ disabled: loading }}
                  >
                    {loading ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Create Match & Go to Toss</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </ScrollView>
            </KeyboardAvoidingView>
          )}
        </Animated.View>
      </View>
    </ResponsiveShell>
  );
}

function createStyles(colors) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    headerCancelText: {
      fontSize: 15,
      color: colors.textPrimary,
      fontWeight: '400',
    },
    headerActionText: {
      fontSize: 15,
      color: colors.primary,
      fontWeight: '700',
    },
    stepBarTrack: {
      height: 2,
      backgroundColor: colors.chipBg,
      width: '100%',
    },
    stepBarFill: {
      height: 2,
      backgroundColor: colors.primary,
    },
    authBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      paddingVertical: 10,
      backgroundColor: colors.surfaceElevated,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
      gap: 10,
    },
    authBannerLeft: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    authBannerText: {
      flex: 1,
      fontSize: 13,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    authBannerBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      height: 30,
      borderRadius: 7,
      alignItems: 'center',
      justifyContent: 'center',
    },
    authBannerBtnText: {
      color: '#FFFFFF',
      fontSize: 12.5,
      fontWeight: '600',
    },
    body: {
      flex: 1,
    },
    scrollContent: {
      paddingBottom: 40,
    },
    sectionBlock: {
      paddingHorizontal: 16,
      paddingVertical: 16,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    sectionTitle: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
      marginBottom: 10,
    },
    formatRow: {
      flexDirection: 'row',
      gap: 8,
    },
    formatPill: {
      flex: 1,
      height: 36,
      borderRadius: 8,
      backgroundColor: colors.chipBg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    formatPillText: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.chipText,
    },
    formRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 16,
      minHeight: 54,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    rowLabel: {
      fontSize: 14.5,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    rowSublabel: {
      fontSize: 12,
      color: colors.textSecondary,
      marginTop: 2,
    },
    rowInput: {
      minWidth: 110,
      textAlign: 'right',
      fontSize: 14.5,
      fontWeight: '600',
      color: colors.textPrimary,
      paddingVertical: 8,
    },
    ctaWrap: {
      paddingHorizontal: 16,
      paddingTop: 24,
    },
    primaryBtn: {
      height: 44,
      borderRadius: 8,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    primaryBtnText: {
      color: '#FFFFFF',
      fontSize: 14.5,
      fontWeight: '600',
    },
    teamTabsRow: {
      flexDirection: 'row',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    teamTab: {
      flex: 1,
      height: 44,
      alignItems: 'center',
      justifyContent: 'center',
      borderBottomWidth: 1.5,
      borderBottomColor: 'transparent',
    },
    teamTabActive: {
      borderBottomColor: colors.textPrimary,
    },
    teamTabText: {
      fontSize: 14,
      fontWeight: '500',
      color: colors.textSecondary,
    },
    teamTabTextActive: {
      color: colors.textPrimary,
      fontWeight: '700',
    },
    searchSection: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    searchBar: {
      height: 38,
      borderRadius: 10,
      backgroundColor: colors.chipBg,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 10,
      gap: 8,
    },
    searchInput: {
      flex: 1,
      fontSize: 14,
      color: colors.textPrimary,
      paddingVertical: 0,
    },
    addGuestBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      height: 26,
      borderRadius: 6,
      alignItems: 'center',
      justifyContent: 'center',
    },
    addGuestText: {
      color: '#FFFFFF',
      fontSize: 12,
      fontWeight: '600',
    },
    resultsList: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    resultRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 16,
      paddingVertical: 10,
      gap: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    resultName: {
      fontSize: 14,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    resultMeta: {
      fontSize: 12,
      color: colors.textSecondary,
    },
    rosterSection: {
      paddingHorizontal: 16,
      paddingTop: 14,
    },
    rosterHeading: {
      fontSize: 13.5,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 10,
    },
    rosterEmpty: {
      fontSize: 13.5,
      color: colors.textTertiary,
      paddingVertical: 12,
    },
    rosterRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingVertical: 8,
      gap: 10,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    rosterName: {
      flex: 1,
      fontSize: 14,
      fontWeight: '500',
      color: colors.textPrimary,
    },
    guestTag: {
      fontSize: 11.5,
      color: colors.textSecondary,
      backgroundColor: colors.chipBg,
      paddingHorizontal: 8,
      paddingVertical: 2,
      borderRadius: 6,
    },
  });
}

export default QuickMatchScreen;
