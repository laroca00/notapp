import { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { CoverArt } from '@/covers/cover-art';
import type { Notebook } from '@/db/types';
import { usePreferences } from '@/hooks/use-preferences';

/**
 * Opening a notebook: its cover sits over the first page, then swings open
 * around the spine. Rendered only when animations are on.
 */
export function CoverOpening({ notebook, width, top }: { notebook: Notebook; width: number; top: number }) {
  const { prefs } = usePreferences();
  const [done, setDone] = useState(false);
  const open = useSharedValue(0);

  useEffect(() => {
    open.value = withDelay(
      120,
      withTiming(1, { duration: 650, easing: Easing.inOut(Easing.cubic) }, (finished) => {
        if (finished) scheduleOnRN(setDone, true);
      }),
    );
  }, [open]);

  const style = useAnimatedStyle(() => ({
    opacity: open.value > 0.85 ? (1 - open.value) / 0.15 : 1,
    transform: [{ perspective: 1600 }, { rotateY: `${-open.value * 110}deg` }],
  }));

  if (done) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top, left: 0, right: 0, alignItems: 'center' }}>
      <Animated.View style={[{ transformOrigin: 'left center' }, style]}>
        <CoverArt data={notebook} width={width} tags={prefs.tags} />
      </Animated.View>
    </View>
  );
}
