import { router, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { mergeNotebooks } from '@/db/merge';
import { listNotebooks } from '@/db/notebooks';
import type { NotebookSummary } from '@/db/types';
import { colors } from '@/theme';

export default function MergeRoute() {
  const db = useSQLiteContext();
  const { ids } = useLocalSearchParams<{ ids: string }>();
  const [items, setItems] = useState<NotebookSummary[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const wanted = (ids ?? '').split(',').filter(Boolean);
    listNotebooks(db).then((all) => {
      // Keep the order the user selected them in; that is the order pages are appended.
      const picked = wanted.map((id) => all.find((n) => n.id === id)).filter((n): n is NotebookSummary => !!n);
      setItems(picked);
      setTarget(picked[0]?.id ?? null);
    });
  }, [db, ids]);

  const merge = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const sources = items.map((n) => n.id).filter((id) => id !== target);
      await mergeNotebooks(db, target, sources);
      router.dismissTo(`/notebook/${target}`);
    } catch (e) {
      setBusy(false);
      Alert.alert('Birleştirilemedi', (e as Error).message);
    }
  };

  const targetNb = items.find((n) => n.id === target);
  const total = items.reduce((s, n) => s + n.page_count, 0);

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, gap: 16 }}
    >
      <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }}>
        Hangi defter kalsın? Diğerlerinin sayfaları seçtiğin sırayla onun sonuna eklenir ve boşalan defterler kaldırılır.
      </Text>
      <View style={{ backgroundColor: colors.surface, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' }}>
        {items.map((n, i) => (
          <Pressable
            key={n.id}
            onPress={() => setTarget(n.id)}
            accessibilityState={{ selected: n.id === target }}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 16,
              borderTopWidth: i === 0 ? 0 : 0.5,
              borderTopColor: colors.separator,
              opacity: pressed ? 0.6 : 1,
            })}
          >
            <View style={{ width: 28, height: 36, borderRadius: 4, backgroundColor: n.cover_color }} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.label, fontSize: 17 }} numberOfLines={1}>
                {n.title}
              </Text>
              <Text style={{ color: colors.secondaryLabel, fontSize: 13 }}>{n.page_count} sayfa</Text>
            </View>
            {n.id === target ? <SymbolView name="checkmark" size={20} tintColor={colors.tint} /> : null}
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={merge}
        testID="merge-confirm"
        disabled={busy || !target || items.length < 2}
        style={({ pressed }) => ({
          backgroundColor: colors.tint,
          padding: 16,
          borderRadius: 14,
          borderCurve: 'continuous',
          alignItems: 'center',
          opacity: busy ? 0.5 : pressed ? 0.8 : 1,
        })}
      >
        <Text style={{ color: '#fff', fontSize: 17, fontWeight: '600' }}>
          {targetNb ? `“${targetNb.title}” içinde birleştir · ${total} sayfa` : 'Birleştir'}
        </Text>
      </Pressable>
    </ScrollView>
  );
}
