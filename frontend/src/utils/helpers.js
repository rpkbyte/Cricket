/**
 * Utility helper functions for the Cricket app
 */

/**
 * Format a number to always show 2 digits (e.g., 5 -> "05")
 * @param {number} num
 * @returns {string}
 */
export const padNumber = (num) => String(num).padStart(2, '0');

/**
 * Format overs short display without suffix (e.g., 15 -> "2.3") for table columns
 * @param {number} balls - total balls bowled
 * @returns {string}
 */
export const formatOversShort = (balls) => {
  const safeBalls = Math.max(0, Number(balls) || 0);
  const overs = Math.floor(safeBalls / 6);
  const remainingBalls = safeBalls % 6;
  return `${overs}.${remainingBalls}`;
};

/**
 * Format overs display (e.g., 15 -> "2.3 Ov")
 * @param {number} balls - total balls bowled
 * @returns {string}
 */
export const formatOvers = (balls) => {
  return `${formatOversShort(balls)} Ov`;
};

/**
 * Calculate run rate
 * @param {number} runs
 * @param {number} balls
 * @returns {string} formatted run rate
 */
export const calculateRunRate = (runs, balls) => {
  if (balls === 0) return '0.00';
  const overs = balls / 6;
  return (runs / overs).toFixed(2);
};

/**
 * Calculate required run rate
 * @param {number} target
 * @param {number} currentRuns
 * @param {number} ballsRemaining
 * @returns {string}
 */
export const calculateRequiredRunRate = (target, currentRuns, ballsRemaining) => {
  if (ballsRemaining <= 0) return '0.00';
  const runsNeeded = target - currentRuns;
  const oversRemaining = ballsRemaining / 6;
  return (runsNeeded / oversRemaining).toFixed(2);
};

/**
 * Get match result string
 * @param {object} match
 * @returns {string}
 */
export const getMatchResult = (match) => {
  if (!match || !match.result) return '';
  return match.result;
};

/**
 * Truncate text with ellipsis
 * @param {string} text
 * @param {number} maxLength
 * @returns {string}
 */
export const truncateText = (text, maxLength = 20) => {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return `${text.substring(0, maxLength)}...`;
};

/**
 * Check if a delivery is a legal ball (not wide/no-ball)
 * @param {string|number} delivery
 * @returns {boolean}
 */
export const isLegalDelivery = (delivery) => {
  return delivery !== 'WD' && delivery !== 'NB';
};

/**
 * Format an ISO timestamp into Instagram-style compact relative time ("5m", "2h", "3d").
 * @param {string|number|Date} dateInput
 * @param {boolean} verbose
 * @returns {string}
 */
export const formatRelativeTime = (dateInput, verbose = false) => {
  if (!dateInput) return '';
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));

  if (diffSec < 60) return verbose ? 'Just now' : 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return verbose ? `${diffMin} minutes ago` : `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return verbose ? `${diffHr} hour${diffHr === 1 ? '' : 's'} ago` : `${diffHr}h`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 7) return verbose ? `${diffDays} day${diffDays === 1 ? '' : 's'} ago` : `${diffDays}d`;
  const diffWeeks = Math.floor(diffDays / 7);
  if (diffWeeks < 52) return verbose ? `${diffWeeks}w ago` : `${diffWeeks}w`;
  return new Date(ts).toLocaleDateString();
};

/**
 * Format compact numbers (1240 -> "1.2K")
 * @param {number} num
 * @returns {string}
 */
export const formatCompactCount = (num) => {
  const n = Number(num) || 0;
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, '')}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}K`;
  return String(n);
};

/**
 * Derive clean Instagram-style handle from user or display name
 * @param {string} name
 * @returns {string}
 */
export const toHandle = (name) => {
  if (!name) return 'cricketer';
  return String(name)
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_|_$/g, '') || 'cricketer';
};
