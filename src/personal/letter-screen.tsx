import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { getSetting, setSetting } from '@/db/settings';
import { usePreferences } from '@/hooks/use-preferences';
import { personal } from './config';

const ENV_W = 420;
const ENV_H = 270;
const PINK = '#ffe3ea';

export async function markSurpriseSeen(db: Parameters<typeof setSetting>[0], key: string) {
  const seen = await getSetting<string[]>(db, 'surprisesSeen', []);
  if (!seen.includes(key)) await setSetting(db, 'surprisesSeen', [...seen, key]);
}

/** The letter from config.ts, coming out of an envelope. */
export function LetterScreen() {
  const db = useSQLiteContext();
  const { prefs } = usePreferences();
  const reduce = useReducedMotion();
  const still = reduce || !prefs.animations;
  const p = useSharedValue(still ? 1 : 0);

  useEffect(() => {
    if (still) return;
    p.value = withDelay(500, withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.cubic) }));
    const t = setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 1300);
    return () => clearTimeout(t);
  }, [p, still]);

  const close = async () => {
    await markSurpriseSeen(db, 'letter');
    router.back();
  };

  // 0–0.35 flap opens · 0.35–0.75 letter rises · 0.6–1 envelope drops away, letter settles.
  const flap = useAnimatedStyle(() => ({
    transform: [{ perspective: 800 }, { rotateX: `${interpolate(p.value, [0, 0.35], [0, 180], 'clamp')}deg` }],
  }));
  const envelope = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.6, 0.95], [1, 0], 'clamp'),
    transform: [{ translateY: interpolate(p.value, [0.6, 1], [0, 260], 'clamp') }],
  }));
  const letter = useAnimatedStyle(() => ({
    opacity: interpolate(p.value, [0.3, 0.4], [0, 1], 'clamp'),
    transform: [
      { translateY: interpolate(p.value, [0.35, 0.75, 1], [140, -120, 0], 'clamp') },
      { scale: interpolate(p.value, [0.75, 1], [0.62, 1], 'clamp') },
    ],
  }));
  const text = useAnimatedStyle(() => ({ opacity: interpolate(p.value, [0.85, 1], [0, 1], 'clamp') }));

  return (
    <View style={{ flex: 1, backgroundColor: PINK, alignItems: 'center', justifyContent: 'center' }}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Envelope back */}
      <Animated.View style={[{ position: 'absolute', width: ENV_W, height: ENV_H, marginTop: 240 }, envelope]}>
        <View style={{ flex: 1, backgroundColor: '#e8587d', borderRadius: 14 }} />
      </Animated.View>

      {/* The letter */}
      <Animated.View
        style={[
          {
            width: 560,
            maxWidth: '90%',
            maxHeight: '78%',
            backgroundColor: '#fffaf2',
            borderRadius: 18,
            borderCurve: 'continuous',
            padding: 36,
            boxShadow: '0 12px 40px rgba(122,31,61,0.25)',
          },
          letter,
        ]}
      >
        <Animated.View style={[{ flexShrink: 1 }, text]}>
          <ScrollView contentContainerStyle={{ gap: 18 }}>
            <Text style={{ fontFamily: 'Noteworthy', fontSize: 30, color: '#b93a63' }}>Sevgili {personal.name},</Text>
            <Text style={{ fontFamily: 'Noteworthy', fontSize: 21, lineHeight: 32, color: '#3a2a30' }}>
              {personal.letter}
            </Text>
            {personal.letterSignature ? (
              <Text style={{ fontFamily: 'Noteworthy', fontSize: 22, color: '#b93a63', textAlign: 'right' }}>
                {personal.letterSignature}
              </Text>
            ) : null}
          </ScrollView>
          <Pressable
            onPress={close}
            style={({ pressed }) => ({
              alignSelf: 'center',
              marginTop: 22,
              paddingVertical: 12,
              paddingHorizontal: 28,
              borderRadius: 22,
              backgroundColor: '#e8587d',
              opacity: pressed ? 0.8 : 1,
            })}
          >
            <Text style={{ color: '#fff', fontSize: 17, fontWeight: '700' }}>Kapat ♥</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>

      {/* Envelope front pocket and flap */}
      <Animated.View
        pointerEvents="none"
        style={[{ position: 'absolute', width: ENV_W, height: ENV_H, marginTop: 240 }, envelope]}
      >
        <Svg width={ENV_W} height={ENV_H} style={{ position: 'absolute' }}>
          <Path
            d={`M0 ${ENV_H * 0.28} L${ENV_W / 2} ${ENV_H * 0.68} L${ENV_W} ${ENV_H * 0.28} V${ENV_H - 14} Q${ENV_W} ${ENV_H} ${ENV_W - 14} ${ENV_H} H14 Q0 ${ENV_H} 0 ${ENV_H - 14} Z`}
            fill="#d9557c"
          />
          <Path
            d={`M0 ${ENV_H} L${ENV_W / 2} ${ENV_H * 0.55} L${ENV_W} ${ENV_H}`}
            fill="none"
            stroke="#c2416a"
            strokeWidth={2}
          />
        </Svg>
        <Animated.View
          style={[{ position: 'absolute', top: 0, width: ENV_W, height: ENV_H * 0.6, transformOrigin: 'top' }, flap]}
        >
          <Svg width={ENV_W} height={ENV_H * 0.6}>
            <Path d={`M0 0 H${ENV_W} L${ENV_W / 2} ${ENV_H * 0.58} Z`} fill="#c2416a" />
          </Svg>
          <Text style={{ position: 'absolute', alignSelf: 'center', top: ENV_H * 0.3, fontSize: 34 }}>💌</Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}
