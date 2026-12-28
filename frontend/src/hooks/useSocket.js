import { useEffect, useRef } from 'react';
import { useDispatch } from 'react-redux';
import {
  connectSocket,
  joinMatch,
  leaveMatch,
  listenToScoreUpdates,
  listenToMatchDeleted,
} from '~/services/socket';
import { setMatchFromSocket } from '~/store/matchSlice';

/**
 * useSocket — hook for Socket.IO connection handling
 *
 * @param {string} matchId - ID of the match to join
 * @param {object} [options] - Optional socket callbacks
 * @param {Function} [options.onMatchDeleted] - Called when the match is deleted
 */
function useSocket(matchId, options = {}) {
  const dispatch = useDispatch();
  const onMatchDeleted = options?.onMatchDeleted;
  const onMatchDeletedRef = useRef(onMatchDeleted);

  useEffect(() => {
    onMatchDeletedRef.current = onMatchDeleted;
  }, [onMatchDeleted]);

  useEffect(() => {
    if (!matchId) return;

    // Ensure singleton socket is connected and join match room
    connectSocket();
    joinMatch(matchId);

    // Listen to updates from socket
    const handleUpdate = (data) => {
      if (data?.matchId && data.matchId !== matchId) return;
      // The socket sends the updated match document
      dispatch(setMatchFromSocket(data));
    };

    const handleDeleted = (data) => {
      if (data?.matchId && data.matchId !== matchId) return;
      if (onMatchDeletedRef.current) {
        onMatchDeletedRef.current(data);
      }
    };

    const unsubscribeScore = listenToScoreUpdates(handleUpdate);
    const unsubscribeDeleted = listenToMatchDeleted(handleDeleted);

    // Cleanup listeners and leave room on unmount or when matchId changes
    return () => {
      unsubscribeScore();
      unsubscribeDeleted();
      leaveMatch(matchId);
    };
  }, [matchId, dispatch]);
}

export { useSocket };
export default useSocket;
