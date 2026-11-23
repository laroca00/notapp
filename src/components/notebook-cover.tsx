import { SymbolView } from 'expo-symbols';
import { Pressable, Text, View } from 'react-native';

import type { NotebookSummary } from '@/db/types';
import { colors } from '@/theme';

type Props = {
  notebook: NotebookSummary;
  width: number;
  selecting: boolean;
  selected: boolean;
  onPress: () => void;
  onLongPress: () => void;
};

export function NotebookCover({ notebook, width, selecting, selected, onPress, onLongPress }: Props) {
  const height = Math.round(width * 1.3);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityLabel={`${notebook.title}, ${notebook.page_count} sayfa`}
      accessibilityState={{ selected }}
      style={({ pressed }) => ({ width, gap: 8, opacity: pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
    >
      <View
        style={{
          width,
          height,
          backgroundColor: notebook.cover_color,
          borderRadius: 14,
          borderCurve: 'continuous',
          borderTopLeftRadius: 4,
          borderBottomLeftRadius: 4,
          padding: 18,
          paddingLeft: 26,
          justifyContent: 'space-between',
          boxShadow: '0 6px 16px rgba(0,0,0,0.18)',
          outlineColor: colors.tint,
          outlineWidth: selected ? 3 : 0,
          outlineOffset: 3,
        }}
      >
        {/* spine */}
        <View style={{ position: 'absolute', left: 8, top: 0, bottom: 0, width: 2, backgroundColor: 'rgba(255,255,255,0.18)' }} />
        <View style={{ gap: 8 }}>
          <Text numberOfLines={3} style={{ color: '#fff', fontSize: 20, fontWeight: '700', lineHeight: 24 }}>
            {notebook.title}
          </Text>
          {notebook.cover_text ? (
            <Text numberOfLines={6} style={{ color: 'rgba(255,255,255,0.82)', fontSize: 14, lineHeight: 19 }}>
              {notebook.cover_text}
            </Text>
          ) : null}
        </View>
        {selecting ? (
          <View style={{ alignSelf: 'flex-end' }}>
            <SymbolView
              name={selected ? 'checkmark.circle.fill' : 'circle'}
              tintColor="#ffffff"
              size={28}
            />
          </View>
        ) : null}
      </View>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontVariant: ['tabular-nums'] }}>
        {notebook.page_count} sayfa · {new Date(notebook.updated_at).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })}
      </Text>
    </Pressable>
  );
}
