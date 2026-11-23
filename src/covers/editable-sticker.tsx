import { Alert } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import type { CoverSticker } from '@/db/types';
import { stickerAspect } from '@/stickers/catalog';
import { StickerView } from '@/stickers/sticker-view';

type Props = {
  sticker: CoverSticker;
  width: number;
  height: number;
  onChange: (s: CoverSticker) => void;
  onRemove: () => void;
};

/** A cover sticker in the editor: drag, pinch to resize, twist to rotate, long-press to remove. */
export function EditableCoverSticker({ sticker, width, height, onChange, onRemove }: Props) {
  const x = useSharedValue(sticker.x);
  const y = useSharedValue(sticker.y);
  const size = useSharedValue(sticker.size);
  const rot = useSharedValue(sticker.rotation);
  const start = useSharedValue({ x: 0, y: 0, size: 0, rot: 0 });
  const aspect = stickerAspect(sticker.sticker);
  const base = sticker.size * width; // rendered size; live changes are a scale transform

  const commit = () => onChange({ ...sticker, x: x.value, y: y.value, size: size.value, rotation: rot.value });
  const snap = () => {
    'worklet';
    start.value = { x: x.value, y: y.value, size: size.value, rot: rot.value };
  };

  const pan = Gesture.Pan()
    .onBegin(snap)
    .onUpdate((e) => {
      x.value = Math.min(1, Math.max(0, start.value.x + e.translationX / width));
      y.value = Math.min(1, Math.max(0, start.value.y + e.translationY / height));
    })
    .onEnd(() => scheduleOnRN(commit));
  const pinch = Gesture.Pinch()
    .onBegin(snap)
    .onUpdate((e) => {
      size.value = Math.min(0.9, Math.max(0.08, start.value.size * e.scale));
    })
    .onEnd(() => scheduleOnRN(commit));
  const twist = Gesture.Rotation()
    .onBegin(snap)
    .onUpdate((e) => {
      rot.value = start.value.rot + (e.rotation * 180) / Math.PI;
    })
    .onEnd(() => scheduleOnRN(commit));
  const confirmRemove = () =>
    Alert.alert('Sticker kaldırılsın mı?', undefined, [
      { text: 'Vazgeç', style: 'cancel' },
      { text: 'Kaldır', style: 'destructive', onPress: onRemove },
    ]);
  const remove = Gesture.LongPress()
    .minDuration(500)
    .onStart(() => {
      scheduleOnRN(confirmRemove);
    });

  const style = useAnimatedStyle(() => ({
    position: 'absolute',
    left: x.value * width - base / 2,
    top: y.value * height - (base * aspect) / 2,
    transform: [{ rotate: `${rot.value}deg` }, { scale: size.value / sticker.size }],
  }));

  return (
    <GestureDetector gesture={Gesture.Simultaneous(pan, pinch, twist, remove)}>
      <Animated.View style={style} hitSlop={8}>
        <StickerView id={sticker.sticker} width={base} height={base * aspect} />
      </Animated.View>
    </GestureDetector>
  );
}
