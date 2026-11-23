import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Block } from '@/db/types';
import { colors, PAGE_HEIGHT, PAGE_WIDTH } from '@/theme';

type Props = {
  block: Block;
  scale: number;
  selected: boolean;
  /** Keep the aspect ratio while resizing (images). */
  keepAspect?: boolean;
  onSelect: () => void;
  onChangeFrame: (frame: { x: number; y: number; w: number; h: number }) => void;
  onDelete: () => void;
  children: ReactNode;
};

const MIN = 60;

/** Positions a block on the page; when selected it can be dragged, resized and deleted. */
export function BlockFrame({ block, scale, selected, keepAspect, onSelect, onChangeFrame, onDelete, children }: Props) {
  const x = useSharedValue(block.x);
  const y = useSharedValue(block.y);
  const w = useSharedValue(block.w);
  const h = useSharedValue(block.h);
  const start = useSharedValue({ x: 0, y: 0, w: 0, h: 0 });

  const commit = () => onChangeFrame({ x: x.value, y: y.value, w: w.value, h: h.value });

  // Gesture translation is in window points; the page is scaled, so divide.
  const move = Gesture.Pan()
    .onBegin(() => {
      start.value = { x: x.value, y: y.value, w: w.value, h: h.value };
    })
    .onUpdate((e) => {
      x.value = Math.min(Math.max(0, start.value.x + e.translationX / scale), PAGE_WIDTH - w.value);
      y.value = Math.min(Math.max(0, start.value.y + e.translationY / scale), PAGE_HEIGHT - 40);
    })
    .onEnd(() => {
      scheduleOnRN(commit);
    });

  const resize = Gesture.Pan()
    .onBegin(() => {
      start.value = { x: x.value, y: y.value, w: w.value, h: h.value };
    })
    .onUpdate((e) => {
      const nw = Math.min(Math.max(MIN, start.value.w + e.translationX / scale), PAGE_WIDTH - x.value);
      w.value = nw;
      h.value = keepAspect
        ? (start.value.h * nw) / start.value.w
        : Math.max(MIN / 2, start.value.h + e.translationY / scale);
    })
    .onEnd(() => {
      scheduleOnRN(commit);
    });

  const style = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x.value,
    top: y.value,
    width: w.value,
    height: keepAspect ? h.value : undefined,
    minHeight: keepAspect ? undefined : h.value,
  }));

  return (
    <Animated.View style={style}>
        <Pressable onPress={onSelect} disabled={selected} style={{ flex: 1 }}>
          {children}
        </Pressable>
        {selected ? (
          <>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                inset: -4,
                borderWidth: 2,
                borderColor: colors.tint,
                borderRadius: 6,
              }}
            />
            <Pressable
              onPress={onDelete}
              hitSlop={12}
              accessibilityLabel="Sil"
              style={{
                position: 'absolute',
                top: -16,
                left: -16,
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: '#ff3b30',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SymbolView name="xmark" size={13} weight="bold" tintColor="#fff" />
            </Pressable>
            <GestureDetector gesture={move}>
              <View
                hitSlop={12}
                accessibilityLabel="Taşı"
                style={{
                  position: 'absolute',
                  top: -30,
                  alignSelf: 'center',
                  paddingHorizontal: 14,
                  paddingVertical: 4,
                  borderRadius: 12,
                  backgroundColor: colors.tint,
                }}
              >
                <SymbolView name="arrow.up.and.down.and.arrow.left.and.right" size={14} tintColor="#fff" />
              </View>
            </GestureDetector>
            <GestureDetector gesture={resize}>
              <View
                hitSlop={14}
                accessibilityLabel="Boyutlandır"
                style={{
                  position: 'absolute',
                  right: -14,
                  bottom: -14,
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  backgroundColor: '#fff',
                  borderWidth: 2,
                  borderColor: colors.tint,
                }}
              />
            </GestureDetector>
          </>
        ) : null}
    </Animated.View>
  );
}
