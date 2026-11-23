import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import { CoverArt } from '@/covers/cover-art';
import type { NotebookSummary } from '@/db/types';
import { usePreferences } from '@/hooks/use-preferences';
import { colors } from '@/theme';

type Props = {
  notebook: NotebookSummary;
  width: number;
  selecting: boolean;
  selected: boolean;
  /** Hide the page count / date line (the shelf shows covers only). */
  compact?: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

export function NotebookCover({ notebook, width, selecting, selected, compact, onPress, onLongPress }: Props) {
  const { prefs } = usePreferences();
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${notebook.title}, ${notebook.page_count} sayfa`}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({ width, gap: 8, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <View style={{ borderRadius: 16, outlineColor: colors.tint, outlineWidth: selected ? 3 : 0, outlineOffset: 3 }}>
        <CoverArt data={notebook} width={width} tags={prefs.tags}>
          {selecting ? (
            <View style={{ position: 'absolute', right: 10, bottom: 10 }}>
              <SymbolView name={selected ? 'checkmark.circle.fill' : 'circle'} tintColor="#ffffff" size={28} />
            </View>
          ) : null}
        </CoverArt>
      </View>
      {compact ? null : (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontVariant: ['tabular-nums'] }}>
          {notebook.page_count} sayfa ·{' '}
          {new Date(notebook.updated_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}
        </Text>
      )}
    </Pressable>
  );
}
