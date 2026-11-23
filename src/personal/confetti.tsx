import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

const COLORS = ['#ff6b8b', '#ffc93c', '#9ad0a4', '#8ab6f9', '#c39bd3', '#ffd1dc', '#ff9f68'];

type Piece = {
  x: number;
  drift: number;
  delay: number;
  duration: number;
  size: number;
  color: string;
  spin: number;
  round: boolean;
};

/** Paper confetti falling once across the screen. */
export function Confetti({ count = 80 }: { count?: number }) {
  const { width, height } = useWindowDimensions();
  // Random layout is decided once, when the confetti appears.
  const [pieces] = useState<Piece[]>(() =>
    Array.from({ length: count }, (_, i) => ({
      x: Math.random() * width,
      drift: (Math.random() - 0.5) * 160,
      delay: Math.random() * 900,
      duration: 2600 + Math.random() * 1800,
      size: 7 + Math.random() * 8,
      color: COLORS[i % COLORS.length],
      spin: (Math.random() - 0.5) * 1080,
      round: Math.random() < 0.3,
    })),
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      {pieces.map((p, i) => (
        <ConfettiPiece key={i} piece={p} fall={height + 60} />
      ))}
    </View>
  );
}

function ConfettiPiece({ piece, fall }: { piece: Piece; fall: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(piece.delay, withTiming(1, { duration: piece.duration, easing: Easing.in(Easing.quad) }));
  }, [piece, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: piece.x + piece.drift * t.value },
      { translateY: -40 + fall * t.value },
      { rotate: `${piece.spin * t.value}deg` },
      { rotateX: `${piece.spin * 0.7 * t.value}deg` },
    ],
    opacity: t.value > 0.92 ? (1 - t.value) / 0.08 : 1,
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          left: 0,
          top: 0,
          width: piece.size,
          height: piece.round ? piece.size : piece.size * 0.45,
          borderRadius: piece.round ? piece.size / 2 : 1,
          backgroundColor: piece.color,
        },
        style,
      ]}
    />
  );
}
