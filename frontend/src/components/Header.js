import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '~/hooks/useTheme';
import NotificationIcon from './NotificationIcon';

/**
 * Header — Flat Instagram-style top bar with 0.5px bottom hairline.
 */
function Header({
  title,
  showBack = false,
  onBack,
  leftComponent,
  rightComponent,
  showNotification = false,
  alignLeft = false,
  showHairline = true,
  transparent = false,
  style,
  titleStyle,
}) {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const styles = React.useMemo(
    () => createStyles(colors, insets, transparent, showHairline, alignLeft),
    [colors, insets, transparent, showHairline, alignLeft]
  );

  const handleBack = React.useCallback(() => {
    if (onBack) {
      onBack();
    } else if (navigation?.canGoBack?.()) {
      navigation.goBack();
    }
  }, [onBack, navigation]);

  return (
    <View style={[styles.container, style]}>
      {alignLeft ? (
        <>
          <View style={styles.leftAlignedGroup}>
            {showBack && (
              <TouchableOpacity
                style={styles.backBtnLeft}
                onPress={handleBack}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                activeOpacity={0.6}
                accessibilityRole="button"
                accessibilityLabel="Go back"
              >
                <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
              </TouchableOpacity>
            )}
            {leftComponent}
            {title ? (
              <Text style={[styles.titleLeft, titleStyle]} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
          </View>
          <View style={styles.rightGroup}>
            {rightComponent || (showNotification ? <NotificationIcon /> : null)}
          </View>
        </>
      ) : (
        <>
          <View style={styles.side}>
            {leftComponent ||
              (showBack && (
                <TouchableOpacity
                  style={styles.iconBtn}
                  onPress={handleBack}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  activeOpacity={0.6}
                  accessibilityRole="button"
                  accessibilityLabel="Go back"
                >
                  <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
                </TouchableOpacity>
              ))}
          </View>

          <Text style={[styles.titleCenter, titleStyle]} numberOfLines={1}>
            {title}
          </Text>

          <View style={[styles.side, styles.sideRight]}>
            {rightComponent || (showNotification ? <NotificationIcon /> : null)}
          </View>
        </>
      )}
    </View>
  );
}

function createStyles(colors, insets, transparent, showHairline, alignLeft) {
  return StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: insets.top,
      minHeight: insets.top + 46,
      paddingHorizontal: 14,
      backgroundColor: transparent ? 'transparent' : colors.background,
      borderBottomWidth: transparent || !showHairline ? 0 : StyleSheet.hairlineWidth,
      borderBottomColor: colors.hairline,
    },
    leftAlignedGroup: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    backBtnLeft: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      marginLeft: -8,
    },
    titleLeft: {
      fontSize: 21,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.4,
    },
    rightGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
    },
    side: {
      minWidth: 64,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'flex-start',
    },
    sideRight: {
      justifyContent: 'flex-end',
    },
    iconBtn: {
      width: 40,
      height: 40,
      alignItems: 'flex-start',
      justifyContent: 'center',
    },
    titleCenter: {
      flex: 1,
      textAlign: 'center',
      fontSize: 16,
      fontWeight: '700',
      color: colors.textPrimary,
      letterSpacing: -0.2,
    },
  });
}

export default Header;
