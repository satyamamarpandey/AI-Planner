import { Alert, Platform } from 'react-native';

/** Cross-platform confirm dialog (window.confirm on web). */
export function confirmAction(title: string, message: string, onOk: () => void, okLabel = 'OK', cancelLabel = 'Cancel') {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.confirm(`${title}\n\n${message}`)) onOk();
    return;
  }
  Alert.alert(title, message, [
    { text: cancelLabel, style: 'cancel' },
    { text: okLabel, style: 'destructive', onPress: onOk },
  ]);
}
