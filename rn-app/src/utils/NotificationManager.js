import { NativeModules, Platform } from 'react-native';

// Safely extract the module
const { NotificationModule } = NativeModules || {};

/**
 * NotificationManager handles the logic for interacting with the 
 * Android Notification Listener.
 * Note: This is currently only supported on Android.
 */
export const NotificationManager = {
  /**
   * Checks if the Notification Listener permission is granted.
   * @returns {Promise<boolean>}
   */
  isPermissionGranted: async () => {
    if (Platform.OS === 'android' && NotificationModule) { // Added NotificationModule check
      try {
        return await NotificationModule.isPermissionGranted();
      } catch (e) {
        console.error('Error checking notification permission:', e);
        return false;
      }
    }
    return false; // Unsupported on iOS or module not loaded
  },

  /**
   * Opens the system settings to request Notification Listener permission.
   * Useful for onboarding or "Permissions Required" screens.
   */
  requestPermission: async () => {
    if (Platform.OS === 'android' && NotificationModule) { // Added NotificationModule check
      try {
        await NotificationModule.openSettings();
      } catch (e) {
        console.error('Error opening settings:', e);
      }
    }
  },

  /**
   * Fetches the latest notifications.
   * @returns {Promise<Array>}
   */
  getLatestNotifications: async () => {
    if (Platform.OS === 'android' && NotificationModule) { // Added NotificationModule check
      try {
        const data = await NotificationModule.getLatestNotifications();
        // Data will be parsed here once the Native Module is fully mapped
        return data || [];
      } catch (e) {
        console.error('Error fetching notifications:', e);
        return [];
      }
    }
    return []; // Unsupported on iOS or module not loaded
  }
};
