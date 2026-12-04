import { Platform, Vibration } from 'react-native';

export function triggerLightHaptic() {
  try {
    if (Platform.OS === 'android') {
      Vibration.vibrate(12);
    } else {
      Vibration.vibrate(10);
    }
  } catch {
    // Ignore if device/simulator does not support vibration
  }
}
