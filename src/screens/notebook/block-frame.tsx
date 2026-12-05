import { SymbolView } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, ZoomIn } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { Block } from '@/db/types';
import { colors, PAGE_WIDTH } from '@/theme';

export type Frame = { x: number; y: number; w: number; h: number; rotation: number };

type Props = {
  block: Block;
  scale: number;
  /** Height of the page in drawing units (pages come in several sizes). */
  pageHeight: number;
  selected: boolean;
  /** Locked blocks can be selected (to unlock them) but not moved, resized or deleted. */
  locked?: boolean;
  /** Keep the aspect ratio while resizing (photos, stickers). */
  keepAspect?: boolean;
  /**
   * Stickers, tape and photos: drag anywhere on the block, pinch to resize,
   * twist to rotate. Text blocks keep a grip so dragging doesn't fight typing.
   */
  free?: boolean;
  onSelect: () => void;
  onChangeFrame: (frame: Frame) => void;
  onDelete: () => void;
  /** Extra options (photo frame…) shown as a button next to delete. */
  onMenu?: () => void;
  /**
   * Content drawn at a fixed size (emoji, tape) is scaled live while the block
   * is resized, then re-rendered at the new size once the gesture ends.
   */
  scaleContent?: boolean;
  /** Pop in with a little spring (a sticker that was just added). */
  pop?: boolean;
  children: ReactNode;
};

const MIN = 40;
const HANDLE = 28;

/** Positions a block on the page; when selected it can be moved, resized, rotated and deleted. */
export function BlockFrame(props: Props) {
  const {
    block,
    scale,
    pageHeight,
    selected,
    locked,
    keepAspect,
    free,
    onSelect,
    onChangeFrame,
    onDelete,
    onMenu,
    scaleContent,
    pop,
    children,
  } = props;
  const x = useSharedValue(block.x);
  const y = useSharedValue(block.y);
  const w = useSharedValue(block.w);
  const h = useSharedValue(block.h);
  const rot = useSharedValue(block.rotation ?? 0);
  const start = useSharedValue({ x: 0, y: 0, w: 0, h: 0, rot: 0 });


  const commit = () => onChangeFrame({ x: x.value, y: y.value, w: w.value, h: h.value, rotation: rot.value });

  const snapshot = () => {
    'worklet';
    start.value = { x: x.value, y: y.value, w: w.value, h: h.value, rot: rot.value };
  };

  // Gesture translation is in window points; the page is scaled, so divide.
  const move = Gesture.Pan()
    .onBegin(snapshot)
    .onUpdate((e) => {
      // Decorations may hang off the edge a little; text stays on the page.
      const slackX = free ? w.value / 2 : 0;
      const slackY = free ? h.value / 2 : 0;
      x.value = Math.min(Math.max(-slackX, start.value.x + e.translationX / scale), PAGE_WIDTH - w.value + slackX);
      y.value = Math.min(Math.max(-slackY, start.value.y + e.translationY / scale), pageHeight - (free ? slackY : 40));
    })
    .onEnd(() => scheduleOnRN(commit));

  const resizeTo = (nw: number, nh: number) => {
    'worklet';
    // Resize around the center so pinching feels anchored under the fingers.
    x.value = start.value.x + (start.value.w - nw) / 2;
    y.value = start.value.y + (start.value.h - nh) / 2;
    w.value = nw;
    h.value = nh;
  };

  const pinch = Gesture.Pinch()
    .onBegin(snapshot)
    .onUpdate((e) => {
      const nw = Math.min(Math.max(MIN, start.value.w * e.scale), PAGE_WIDTH * 1.2);
      resizeTo(nw, (start.value.h * nw) / start.value.w);
    })
    .onEnd(() => scheduleOnRN(commit));

  const twist = Gesture.Rotation()
    .onBegin(snapshot)
    .onUpdate((e) => {
      const deg = start.value.rot + (e.rotation * 180) / Math.PI;
      rot.value = Math.abs(deg % 360) < 3 ? 0 : deg; // snap straight
    })
    .onEnd(() => scheduleOnRN(commit));

  const body = Gesture.Simultaneous(move, pinch, twist);

  // Bottom-right handle: resize (keeps aspect for photos/stickers).
  const resize = Gesture.Pan()
    .onBegin(snapshot)
    .onUpdate((e) => {
      const nw = Math.min(Math.max(MIN, start.value.w + e.translationX / scale), PAGE_WIDTH * 1.2);
      w.value = nw;
      h.value = keepAspect
        ? (start.value.h * nw) / start.value.w
        : Math.max(MIN / 2, start.value.h + e.translationY / scale);
    })
    .onEnd(() => scheduleOnRN(commit));

  // Top-right handle: one-finger (or Pencil) rotation around the block center.
  const spin = Gesture.Pan()
    .onBegin(snapshot)
    .onUpdate((e) => {
      const ox = start.value.w / 2 + HANDLE / 2;
      const oy = -(start.value.h / 2 + HANDLE / 2);
      const r0 = (start.value.rot * Math.PI) / 180;
      // Handle position relative to the center, in page units, after the drag.
      const vx = ox * Math.cos(r0) - oy * Math.sin(r0) + e.translationX / scale;
      const vy = ox * Math.sin(r0) + oy * Math.cos(r0) + e.translationY / scale;
      const deg = ((Math.atan2(vy, vx) - Math.atan2(oy, ox)) * 180) / Math.PI;
      rot.value = Math.abs(deg % 360) < 3 ? 0 : deg;
    })
    .onEnd(() => scheduleOnRN(commit));

  const style = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x.value,
    top: y.value,
    width: w.value,
    height: free || keepAspect ? h.value : undefined,
    minHeight: free || keepAspect ? undefined : h.value,
    transform: [{ rotate: `${rot.value}deg` }],
  }));

  // block.w/h are the size the children were last rendered at.
  const baseW = block.w;
  const baseH = block.h;
  const contentStyle = useAnimatedStyle(() => ({
    width: baseW,
    height: baseH,
    transformOrigin: 'top left',
    transform: [{ scaleX: w.value / baseW }, { scaleY: h.value / baseH }],
  }));

  const content = (
    <Pressable onPress={onSelect} disabled={selected} style={{ flex: 1 }}>
      {scaleContent ? <Animated.View style={contentStyle}>{children}</Animated.View> : children}
    </Pressable>
  );

  return (
    <Animated.View style={style}>
      {/* The pop scales this inner layer so it doesn't fight the block's rotation. */}
      <Animated.View style={{ flex: 1 }} entering={pop ? ZoomIn.springify().damping(12).stiffness(200) : undefined}>
        {selected && free && !locked ? (
          <GestureDetector gesture={body}>
            <View style={{ flex: 1 }}>{content}</View>
          </GestureDetector>
        ) : (
          content
        )}
        {selected ? (
          <>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                inset: -5,
                borderWidth: 2,
                borderColor: locked ? '#c99a2e' : colors.tint,
                borderRadius: 8,
                borderStyle: free || locked ? 'dashed' : 'solid',
              }}
            />
            <View style={{ position: 'absolute', top: -18, left: -18, flexDirection: 'row', gap: 8 }}>
              {locked ? (
                <Handle icon="lock.fill" color="#c99a2e" label="Kilitli" onPress={onMenu ?? (() => {})} />
              ) : (
                <Handle icon="xmark" color="#ff3b30" label="Sil" onPress={onDelete} />
              )}
              {onMenu ? (
                <Handle icon="ellipsis" color={colors.tint as string} label="Seçenekler" onPress={onMenu} />
              ) : null}
            </View>
            {free || locked ? null : (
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
            )}
            {free && !locked ? (
              <GestureDetector gesture={spin}>
                <View
                  hitSlop={12}
                  accessibilityLabel="Döndür"
                  style={{
                    position: 'absolute',
                    top: -HANDLE,
                    right: -HANDLE,
                    width: HANDLE,
                    height: HANDLE,
                    borderRadius: HANDLE / 2,
                    backgroundColor: '#fff',
                    borderWidth: 2,
                    borderColor: colors.tint,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SymbolView name="arrow.clockwise" size={13} weight="bold" tintColor={colors.tint} />
                </View>
              </GestureDetector>
            ) : null}
            {locked ? null : (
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
            )}
          </>
        ) : null}
      </Animated.View>
    </Animated.View>
  );
}

function Handle({
  icon,
  color,
  label,
  onPress,
}: {
  icon: 'xmark' | 'ellipsis' | 'lock.fill';
  color: string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={10}
      accessibilityLabel={label}
      style={{
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <SymbolView name={icon} size={13} weight="bold" tintColor="#fff" />
    </Pressable>
  );
}
