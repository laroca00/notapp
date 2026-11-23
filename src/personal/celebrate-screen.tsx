import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { usePreferences } from '@/hooks/use-preferences';
import { Confetti } from './confetti';
import { markSurpriseSeen } from './letter-screen';

/** Birthday / anniversary / special day: confetti and a message. */
export function CelebrateScreen() {
  const db = useSQLiteContext();
  const { key, message, emoji } = useLocalSearchParams<{ key: string; message: string; emoji: string }>();
  const { prefs } = usePreferences();
  const still = useReducedMotion() || !prefs.animations;

  useEffect(() => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  }, []);

  const close = async () => {
    if (key) await markSurpriseSeen(db, key);
    router.back();
  };

  return (
    <View
      style={{ flex: 1, backgroundColor: 'rgba(255,227,234,0.96)', alignItems: 'center', justifyContent: 'center' }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {still ? null : <Confetti />}
      <Animated.View
        entering={still ? undefined : ZoomIn.springify().damping(14)}
        style={{
          width: 460,
          maxWidth: '88%',
          alignItems: 'center',
          gap: 18,
          padding: 36,
          borderRadius: 28,
          borderCurve: 'continuous',
          backgroundColor: '#fffaf2',
          boxShadow: '0 14px 40px rgba(122,31,61,0.22)',
        }}
      >
        <Text style={{ fontSize: 84 }}>{emoji || '✨'}</Text>
        <Text style={{ fontFamily: 'Noteworthy', fontSize: 30, lineHeight: 40, color: '#b93a63', textAlign: 'center' }}>
          {message}
        </Text>
        <Pressable
          onPress={close}
          style={({ pressed }) => ({
            paddingVertical: 12,
            paddingHorizontal: 30,
            borderRadius: 22,
            backgroundColor: '#e8587d',
            opacity: pressed ? 0.8 : 1,
          })}
        >
          <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>Teşekkürler ♥</Text>
        </Pressable>
      </Animated.View>
    </View>
  );
}
