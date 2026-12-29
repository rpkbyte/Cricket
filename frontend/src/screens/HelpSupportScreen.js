import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  Modal,
  StyleSheet,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { useTheme } from '~/hooks/useTheme';
import { ENV } from '~/constants';
import { selectIsLoggedIn, selectUser } from '~/store/authSlice';
import { moderationApi } from '~/services/api';
import Header from '~/components/Header';
import Card from '~/components/Card';
import Input from '~/components/Input';
import Button from '~/components/Button';
import ResponsiveShell from '~/components/ResponsiveShell';
import { showToast } from '~/components/Toast';
import { showAlert } from '~/utils/dialog';
import { triggerLightHaptic } from '~/utils/haptics';

const FAQ_ITEMS = [
  {
    id: 'live-scoring',
    question: 'How live scoring works',
    answer:
      'Create a match from the Create tab by selecting overs, players per team, and inviting registered players or guests. Once you complete the coin toss and assign the opening striker, non-striker, and bowler, tap each ball outcome (0–6, WD, NB, LB, B, W). Every delivery broadcasts in real time over WebSockets to spectators.',
  },
  {
    id: 'request-scorer',
    question: 'How to request scorer access',
    answer:
      'Open any live or waiting match and tap the ••• options menu or the Scorers button inside the Live Match screen. Select "Request to Score Match" to notify the match creator. Once approved, scoring controls unlock on your screen.',
  },
  {
    id: 'multi-scorer',
    question: 'How multi-scorer approval works',
    answer:
      'Match creators can approve multiple teammates as co-scorers from Notifications or the Scorers sheet. All approved scorers stay synchronized on the same ball timeline so you can hand off scoring duties between overs or innings without conflicts.',
  },
  {
    id: 'privacy-deletion',
    question: 'Privacy & account deletion',
    answer:
      'Open Settings → Privacy & Security to switch your profile to Private Account so only approved followers can view your full career stats and follow you directly. You can also manage blocked users there, or permanently erase your account anytime via Settings → Delete Account.',
  },
];

const SUPPORT_TOPICS = ['General Help', 'Bug Report', 'Feature Request', 'Safety'];

const LEGAL_DOCS = {
  privacy: {
    title: 'Privacy Policy',
    updated: 'Effective 2026',
    sections: [
      {
        heading: '1. Google Sign-In & Account Identity',
        body: 'Cricket uses Google Sign-In to verify your identity. We receive and store your Google account identifier, name, email address, and profile avatar. Passwords are never collected or stored on our servers.',
      },
      {
        heading: '2. Match, Performance & Social Data',
        body: 'When you create, score, or participate in matches, we store team rosters, ball-by-ball deliveries, career runs and wickets, comments, likes, bookmarks, and follow relationships to power live scoreboards and career profiles.',
      },
      {
        heading: '3. Public & Private Visibility',
        body: 'Public matches appear in the Home feed and Explore tabs. Switching on Private Account in Privacy & Security requires your explicit approval for new followers and hides full career stats from non-followers.',
      },
      {
        heading: '4. User Reporting, Blocking & Account Deletion',
        body: 'You can report inappropriate matches, comments, or users for moderator review, block users from interacting with your profile, or permanently delete your account and personal profile data from Settings → Delete Account.',
      },
    ],
  },
  terms: {
    title: 'Terms of Use',
    updated: 'Effective 2026',
    sections: [
      {
        heading: '1. Community & Fair Play',
        body: 'Cricket is built for local, club, and pickup cricket communities. You agree to score matches accurately, respect fellow players, and avoid posting abusive comments, impersonating other players, or creating spam matches.',
      },
      {
        heading: '2. User Content & Moderation',
        body: 'You retain responsibility for your profile name, display name, bio, avatar, and match comments. Moderators and admins may review user-submitted reports and remove violating content or restrict accounts to protect the community.',
      },
      {
        heading: '3. Service Availability & Account Control',
        body: 'Live socket scoring requires an active internet connection. You may sign out or permanently delete your account at any time from Settings.',
      },
    ],
  },
};

/**
 * HelpSupportScreen — Expandable FAQs, Legal docs, and Support feedback form.
 */
function HelpSupportScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const isLoggedIn = useSelector(selectIsLoggedIn);
  const currentUser = useSelector(selectUser);

  const styles = useMemo(() => createStyles(colors, insets), [colors, insets]);

  const [expandedFaqId, setExpandedFaqId] = useState(FAQ_ITEMS[0].id);
  const [legalModalKey, setLegalModalKey] = useState(null); // 'privacy' | 'terms' | null

  const [topic, setTopic] = useState('General Help');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const activeLegalDoc = legalModalKey ? LEGAL_DOCS[legalModalKey] : null;

  const toggleFaq = (id) => {
    triggerLightHaptic();
    setExpandedFaqId((prev) => (prev === id ? null : id));
  };

  const handleSubmitSupport = async () => {
    const cleanSubject = subject.trim();
    const cleanMessage = message.trim();

    if (!cleanSubject) {
      showAlert('Subject required', 'Please enter a brief subject for your message.');
      return;
    }
    if (cleanMessage.length < 10) {
      showAlert('Details required', 'Please describe your issue or feedback (at least 10 characters).');
      return;
    }

    if (!isLoggedIn) {
      showAlert('Sign in required', 'Please sign in on the Profile tab to submit a support request.');
      return;
    }

    triggerLightHaptic();
    setSubmitting(true);
    try {
      await moderationApi.reportContent({
        targetType: 'support',
        targetId: currentUser?._id || 'support',
        reason: 'other',
        details: `[${topic}] [${cleanSubject}] ${cleanMessage}`,
      });
      setSubject('');
      setMessage('');
      showToast('Support message submitted', 'success');
    } catch (err) {
      showAlert('Submission failed', err?.message || 'Could not send your message. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.screen}>
      <StatusBar
        barStyle={isDark ? 'light-content' : 'dark-content'}
        backgroundColor={colors.background}
      />
      <Header title="Help & Support" showBack alignLeft />

      <ResponsiveShell>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* FAQs */}
            <Text style={styles.sectionTitle}>Frequently Asked Questions</Text>
            <Card padding="none" style={styles.sectionCard}>
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = expandedFaqId === item.id;
                return (
                  <View key={item.id} style={idx > 0 ? styles.rowBorder : undefined}>
                    <TouchableOpacity
                      style={styles.faqHeader}
                      onPress={() => toggleFaq(item.id)}
                      activeOpacity={0.7}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                    >
                      <Text style={styles.faqQuestion}>{item.question}</Text>
                      <Ionicons
                        name={isOpen ? 'chevron-up' : 'chevron-down'}
                        size={18}
                        color={colors.textSecondary}
                      />
                    </TouchableOpacity>
                    {isOpen && (
                      <View style={styles.faqBody}>
                        <Text style={styles.faqAnswer}>{item.answer}</Text>
                      </View>
                    )}
                  </View>
                );
              })}
            </Card>

            {/* Legal */}
            <Text style={styles.sectionTitle}>Legal</Text>
            <Card padding="none" style={styles.sectionCard}>
              <TouchableOpacity
                style={styles.legalRow}
                onPress={() => {
                  triggerLightHaptic();
                  setLegalModalKey('privacy');
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="document-text-outline" size={20} color={colors.textPrimary} />
                <View style={styles.legalMeta}>
                  <Text style={styles.legalTitle}>Privacy Policy</Text>
                  <Text style={styles.legalSub}>Google Sign-In, match data & visibility controls</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </TouchableOpacity>

              <View style={styles.legalDivider} />

              <TouchableOpacity
                style={styles.legalRow}
                onPress={() => {
                  triggerLightHaptic();
                  setLegalModalKey('terms');
                }}
                activeOpacity={0.7}
              >
                <Ionicons name="shield-outline" size={20} color={colors.textPrimary} />
                <View style={styles.legalMeta}>
                  <Text style={styles.legalTitle}>Terms of Use</Text>
                  <Text style={styles.legalSub}>Fair scoring rules, reporting & account standards</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            </Card>

            {/* Contact Support / Submit Feedback */}
            <Text style={styles.sectionTitle}>Contact Support / Submit Feedback</Text>
            <Card padding="md" style={styles.sectionCard}>
              <Text style={styles.topicLabel}>Topic</Text>
              <View style={styles.topicWrap}>
                {SUPPORT_TOPICS.map((item) => {
                  const selected = topic === item;
                  return (
                    <TouchableOpacity
                      key={item}
                      style={[
                        styles.topicChip,
                        selected ? styles.topicChipActive : styles.topicChipInactive,
                      ]}
                      onPress={() => {
                        triggerLightHaptic();
                        setTopic(item);
                      }}
                      activeOpacity={0.75}
                    >
                      <Text
                        style={[
                          styles.topicChipText,
                          { color: selected ? colors.chipActiveText : colors.chipText },
                        ]}
                      >
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Input
                label="Subject"
                value={subject}
                onChangeText={setSubject}
                placeholder="Brief summary of your question or feedback"
                maxLength={100}
                nativeID="support-subject"
                accessibilityLabel="Support subject"
              />

              <Input
                label="Message"
                value={message}
                onChangeText={setMessage}
                placeholder="Tell us what happened, match ID if relevant, or what we can improve..."
                multiline
                maxLength={500}
                inputStyle={styles.messageInput}
                nativeID="support-message"
                accessibilityLabel="Support message"
                hint={`${message.length}/500`}
              />

              <Button
                title="Submit Feedback"
                onPress={handleSubmitSupport}
                loading={submitting}
                disabled={submitting}
              />
            </Card>

            <Text style={styles.versionFooter}>Cricket v{ENV.APP_VERSION}</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </ResponsiveShell>

      {/* Legal Document Modal */}
      <Modal
        visible={Boolean(activeLegalDoc)}
        animationType="slide"
        onRequestClose={() => setLegalModalKey(null)}
      >
        <View style={styles.modalScreen}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalHeaderTitle}>{activeLegalDoc?.title}</Text>
            <TouchableOpacity
              onPress={() => setLegalModalKey(null)}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              accessibilityLabel="Close legal document"
            >
              <Ionicons name="close" size={24} color={colors.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalContent}
          >
            <Text style={styles.legalUpdated}>{activeLegalDoc?.updated}</Text>
            {activeLegalDoc?.sections.map((sec) => (
              <View key={sec.heading} style={styles.legalClause}>
                <Text style={styles.legalClauseHeading}>{sec.heading}</Text>
                <Text style={styles.legalClauseBody}>{sec.body}</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors, insets) {
  return StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    scrollContent: {
      padding: 16,
      paddingBottom: 40,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
      marginLeft: 4,
    },
    sectionCard: {
      marginBottom: 22,
    },
    rowBorder: {
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: colors.hairline,
    },
    faqHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingVertical: 14,
      gap: 12,
    },
    faqQuestion: {
      flex: 1,
      fontSize: 14.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    faqBody: {
      paddingHorizontal: 14,
      paddingBottom: 14,
    },
    faqAnswer: {
      fontSize: 13.5,
      color: colors.textSecondary,
      lineHeight: 20,
    },
    legalRow: {
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: 14,
      paddingVertical: 14,
      gap: 12,
    },
    legalDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.hairline,
      marginLeft: 46,
    },
    legalMeta: {
      flex: 1,
    },
    legalTitle: {
      fontSize: 14.5,
      fontWeight: '600',
      color: colors.textPrimary,
    },
    legalSub: {
      fontSize: 12.5,
      color: colors.textSecondary,
      marginTop: 2,
    },
    topicLabel: {
      fontSize: 13,
      fontWeight: '600',
      color: colors.textSecondary,
      marginBottom: 8,
    },
    topicWrap: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginBottom: 16,
    },
    topicChip: {
      paddingHorizontal: 12,
      paddingVertical: 7,
      borderRadius: 8,
    },
    topicChipActive: {
      backgroundColor: colors.chipActiveBg,
    },
    topicChipInactive: {
      backgroundColor: colors.chipBg,
    },
    topicChipText: {
      fontSize: 13,
      fontWeight: '600',
    },
    messageInput: {
      minHeight: 96,
      textAlignVertical: 'top',
    },
    versionFooter: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.textTertiary,
      marginTop: 4,
    },
    modalScreen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    modalHeader: {
      paddingTop: insets.top,
      minHeight: insets.top + 48,
      paddingHorizontal: 16,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    modalHeaderTitle: {
      fontSize: 17,
      fontWeight: '700',
      color: colors.textPrimary,
    },
    modalContent: {
      padding: 20,
      paddingBottom: 48,
      maxWidth: 680,
      width: '100%',
      alignSelf: 'center',
    },
    legalUpdated: {
      fontSize: 12.5,
      color: colors.textTertiary,
      marginBottom: 16,
    },
    legalClause: {
      marginBottom: 20,
    },
    legalClauseHeading: {
      fontSize: 15,
      fontWeight: '700',
      color: colors.textPrimary,
      marginBottom: 6,
    },
    legalClauseBody: {
      fontSize: 14,
      color: colors.textSecondary,
      lineHeight: 21,
    },
  });
}

export default HelpSupportScreen;
