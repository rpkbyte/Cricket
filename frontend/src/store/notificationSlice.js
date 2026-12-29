import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { notificationApi } from '~/services/api';

const initialState = {
  notifications: [],
  unreadCount: 0,
  isLoading: false,
  error: null,
};

export const fetchNotificationsThunk = createAsyncThunk(
  'notifications/fetch',
  async (_, { rejectWithValue }) => {
    try {
      const res = await notificationApi.getNotifications();
      return res.data;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to fetch notifications');
    }
  }
);

export const markNotificationReadThunk = createAsyncThunk(
  'notifications/markRead',
  async (id, { rejectWithValue }) => {
    try {
      await notificationApi.markRead(id);
      return id;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to mark notification as read');
    }
  }
);

export const markAllNotificationsReadThunk = createAsyncThunk(
  'notifications/markAllRead',
  async (_, { rejectWithValue }) => {
    try {
      await notificationApi.markAllRead();
      return true;
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to mark all notifications as read');
    }
  }
);

export const handleNotificationActionThunk = createAsyncThunk(
  'notifications/handleAction',
  async ({ id, action }, { rejectWithValue }) => {
    try {
      const res = await notificationApi.handleAction(id, action);
      return { id, notification: res.data.notification };
    } catch (err) {
      return rejectWithValue(err.message || 'Failed to process notification action');
    }
  }
);

const notificationSlice = createSlice({
  name: 'notifications',
  initialState,
  reducers: {
    addNotification: (state, action) => {
      const notification = action.payload;
      if (!notification) return;
      if (
        notification._id &&
        state.notifications.some((n) => n._id === notification._id)
      ) {
        return;
      }
      state.notifications.unshift(notification);
      if (!notification.read) {
        state.unreadCount += 1;
      }
    },
    clearNotifications: () => initialState,
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchNotificationsThunk.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchNotificationsThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        state.notifications = action.payload?.notifications || [];
        state.unreadCount = state.notifications.filter((n) => !n.read).length;
      })
      .addCase(fetchNotificationsThunk.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload;
      })
      .addCase(markNotificationReadThunk.fulfilled, (state, action) => {
        const index = state.notifications.findIndex((n) => n._id === action.payload);
        if (index !== -1 && !state.notifications[index].read) {
          state.notifications[index].read = true;
          state.unreadCount = Math.max(0, state.unreadCount - 1);
        }
      })
      .addCase(markAllNotificationsReadThunk.fulfilled, (state) => {
        state.notifications = state.notifications.map((n) => ({ ...n, read: true }));
        state.unreadCount = 0;
      })
      .addCase(handleNotificationActionThunk.fulfilled, (state, action) => {
        const index = state.notifications.findIndex((n) => n._id === action.payload.id);
        if (index !== -1) {
          const prev = state.notifications[index];
          const updated = action.payload.notification;
          if (!prev.read && updated?.read) {
            state.unreadCount = Math.max(0, state.unreadCount - 1);
          }
          state.notifications[index] = updated;
        }
      });
  },
});

export const { addNotification, clearNotifications } = notificationSlice.actions;
export default notificationSlice.reducer;
