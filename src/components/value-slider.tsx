import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { colors } from '@/theme';

type Props = {
  value: number;
  min: number;
  max: number;
  step?: number;
  width: number;
  /** Track fill color. */
  color?: string;
  onChange: (value: number) => void;
  accessibilityLabel?: string;
};

const THUMB = 26;

/**
 * A continuous slider that follows the finger (or Pencil) 1:1. It starts from
 * `value`; give it a new `key` when the value changes from outside.
 */
export function ValueSlider({ value, min, max, step = 0.5, width, color, onChange, accessibilityLabel }: Props) {
  const span = max - min || 1;
  const track = width - THUMB;
  const pos = useSharedValue((value - min) / span);

  const emit = (f: number) => {
    const raw = min + f * span;
    onChange(Math.round(raw / step) * step);
  };

  const pan = Gesture.Pan()
    .minDistance(0)
    .onBegin((e) => {
      const f = Math.min(1, Math.max(0, (e.x - THUMB / 2) / track));
      pos.value = f;
      scheduleOnRN(emit, f);
    })
    .onUpdate((e) => {
      const f = Math.min(1, Math.max(0, (e.x - THUMB / 2) / track));
      pos.value = f;
      scheduleOnRN(emit, f);
    });

  const fill = useAnimatedStyle(() => ({ width: THUMB / 2 + pos.value * track }));
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: pos.value * track }] }));

  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={accessibilityLabel}
        accessibilityValue={{ min, max, now: Math.round(value * 10) / 10 }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => {
          const d = (e.nativeEvent.actionName === 'increment' ? 1 : -1) * Math.max(step, span / 20);
          onChange(Math.min(max, Math.max(min, value + d)));
        }}
        style={{ width, height: 36, justifyContent: 'center' }}
      >
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.fill, marginHorizontal: THUMB / 2 - 3 }} />
        <Animated.View
          style={[{ position: 'absolute', left: THUMB / 2 - 3, height: 6, borderRadius: 3, backgroundColor: color ?? (colors.tint as string) }, fill]}
        />
        <Animated.View
          style={[
            {
              position: 'absolute',
              left: 0,
              width: THUMB,
              height: THUMB,
              borderRadius: THUMB / 2,
              backgroundColor: '#fff',
              boxShadow: '0 1px 4px rgba(0,0,0,0.3)',
            },
            thumb,
          ]}
        />
      </View>
    </GestureDetector>
  );
}
