import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

type Props = {
  size: number;
  /** Shackle lifted (unlocked). Animates when it changes. */
  open?: boolean;
  animated?: boolean;
};

/** A die-cut padlock sticker with a heart keyhole, shown on locked notebooks. */
export function LockSticker({ size, open = false, animated = true }: Props) {
  const lift = useSharedValue(open ? 1 : 0);

  useEffect(() => {
    lift.value = animated ? withSpring(open ? 1 : 0, { damping: 9, stiffness: 160 }) : open ? 1 : 0;
  }, [open, animated, lift]);

  const shackle = useAnimatedStyle(() => ({
    transform: [
      { translateY: -lift.value * size * 0.16 },
      { translateX: lift.value * size * 0.05 },
      { rotate: `${lift.value * -18}deg` },
    ],
  }));
  const body = useAnimatedStyle(() => ({ transform: [{ scale: 1 + Math.sin(lift.value * Math.PI) * 0.06 }] }));

  return (
    <View style={{ width: size, height: size * 1.15 }}>
      <Animated.View style={[{ position: 'absolute', left: 0, top: 0, width: size, height: size * 0.62, transformOrigin: '70% 100%' }, shackle]}>
        <Svg width={size} height={size * 0.62} viewBox="0 0 100 62">
          {/* White die-cut edge, then the metal shackle. */}
          <Path d="M28 62 L28 36 C28 14 40 4 50 4 C60 4 72 14 72 36 L72 62" stroke="#ffffff" strokeWidth={22} fill="none" strokeLinecap="round" />
          <Path d="M28 62 L28 36 C28 14 40 4 50 4 C60 4 72 14 72 36 L72 62" stroke="#b8bcc6" strokeWidth={11} fill="none" strokeLinecap="round" />
          <Path d="M31 58 L31 36 C31 18 41 8 50 8" stroke="#e6e9ef" strokeWidth={3} fill="none" strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <Animated.View style={[{ position: 'absolute', left: 0, top: size * 0.4, width: size, height: size * 0.75 }, body]}>
        <Svg width={size} height={size * 0.75} viewBox="0 0 100 75">
          <Defs>
            <LinearGradient id="lockBody" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#f7c873" />
              <Stop offset="1" stopColor="#d9963b" />
            </LinearGradient>
          </Defs>
          <Rect x={6} y={3} width={88} height={69} rx={16} fill="#ffffff" />
          <Rect x={12} y={8} width={76} height={59} rx={12} fill="url(#lockBody)" />
          <Rect x={16} y={11} width={68} height={6} rx={3} fill="rgba(255,255,255,0.45)" />
          {/* Heart keyhole */}
          <Path d="M50 52 C40 44 36 40 36 34 C36 29 40 26 44 26 C47 26 49 28 50 30 C51 28 53 26 56 26 C60 26 64 29 64 34 C64 40 60 44 50 52 Z" fill="#a34a5f" />
          <Circle cx={45} cy={32} r={2.2} fill="rgba(255,255,255,0.6)" />
        </Svg>
      </Animated.View>
    </View>
  );
}
