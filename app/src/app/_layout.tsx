import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Loading } from '../components/ui';
import { AuthProvider, useAuth } from '../lib/auth';
import { colors } from '../lib/theme';

function Gate() {
  const { ready, userId, profile, resetInProgress } = useAuth();
  if (!ready || (userId && !profile && !resetInProgress)) {
    return <View style={{ flex: 1, backgroundColor: colors.ground, justifyContent: 'center' }}><Loading /></View>;
  }
  const signedIn = !!userId && !!profile && !resetInProgress;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* Open to everyone, signed in or not (linked from sign-up, the website and the app stores). */}
      <Stack.Screen name="privacy" />
      <Stack.Screen name="terms" />
    </Stack>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      document.documentElement.dir = 'rtl';
      document.documentElement.lang = 'ar';
      document.title = 'بيدر';
      // The real website keeps working offline after the first visit (public/sw.js). Not in the trial build.
      if (!process.env.EXPO_PUBLIC_WEB_RESET_PATH && 'serviceWorker' in navigator && location.protocol === 'https:') {
        navigator.serviceWorker.register('/sw.js').catch(() => {});
      }
    }
  }, []);
  const webDir = Platform.OS === 'web' ? ({ dir: 'rtl' } as object) : {};
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <View style={{ flex: 1 }} {...webDir}>
          <StatusBar style="dark" />
          <Gate />
        </View>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
