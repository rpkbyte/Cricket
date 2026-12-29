import {
  triggerLightHaptic,
  triggerMediumHaptic,
  triggerSuccessHaptic,
  triggerErrorHaptic,
} from '~/utils/haptics';

/**
 * Play feedback for key match events using cross-platform safe haptics
 * without external network audio requests.
 * @param {'four'|'six'|'wicket'|string} type
 * @returns {Promise<void>}
 */
export const playSound = async (type) => {
  try {
    if (type === 'four') {
      triggerMediumHaptic();
    } else if (type === 'six') {
      triggerSuccessHaptic();
    } else if (type === 'wicket') {
      triggerErrorHaptic();
    } else if (type) {
      triggerLightHaptic();
    }
  } catch (err) {
    // Non-fatal feedback error
  }
};

/**
 * Safe cleanup stub preserved for existing callers.
 * @returns {Promise<void>}
 */
export const unloadSounds = async () => {};
