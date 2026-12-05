import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { FlatList, Pressable, Text, View } from 'react-native';

import type { SearchHit } from '@/db/search';
import { colors } from '@/theme';
import { searchTokens, fold } from '@/utils/fold';

// Bolds every query token inside the snippet.
function Highlighted({ text, query }: { text: string; query: string }) {
  const tokens = searchTokens(query);
  const folded = fold(text);
  const marks = new Array<boolean>(text.length).fill(false);
  for (const t of tokens) {
    let i = folded.indexOf(t);
    while (i >= 0) {
      for (let k = i; k < i + t.length; k++) marks[k] = true;
      i = folded.indexOf(t, i + t.length);
    }
  }
  const parts: { s: string; on: boolean }[] = [];
  for (let i = 0; i < text.length; i++) {
    const last = parts[parts.length - 1];
    if (last && last.on === marks[i]) last.s += text[i];
    else parts.push({ s: text[i], on: marks[i] });
  }
  return (
    <Text style={{ color: colors.secondaryLabel, fontSize: 15, lineHeight: 21 }} numberOfLines={2}>
      {parts.map((p, i) => (
        <Text key={i} style={p.on ? { color: colors.label, fontWeight: '700' } : undefined}>
          {p.s}
        </Text>
      ))}
    </Text>
  );
}

export function SearchResults({
  query,
  hits,
  onOpen,
}: {
  query: string;
  hits: SearchHit[];
  /** Opens the hit (the library checks the notebook lock first). */
  onOpen?: (hit: SearchHit) => void;
}) {
  return (
    <FlatList
      data={hits}
      keyExtractor={(h, i) => `${h.kind}-${h.pageId ?? h.notebookId}-${i}`}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: 24, gap: 10 }}
      ListEmptyComponent={
        <View style={{ alignItems: 'center', paddingTop: 80, gap: 8 }}>
          <Text style={{ color: colors.label, fontSize: 18, fontWeight: '600' }}>Sonuç yok</Text>
          <Text style={{ color: colors.secondaryLabel, fontSize: 15, textAlign: 'center', maxWidth: 420 }}>
            El yazısı notlar, yazdıktan birkaç saniye sonra aranabilir hâle gelir.
          </Text>
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          onPress={() =>
            onOpen
              ? onOpen(item)
              : router.push({
                  pathname: '/notebook/[id]',
                  params: { id: item.notebookId, page: item.pageNumber ? String(item.pageNumber) : undefined },
                })
          }
          style={({ pressed }) => ({
            flexDirection: 'row',
            gap: 14,
            padding: 16,
            borderRadius: 14,
            borderCurve: 'continuous',
            backgroundColor: colors.surface,
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <SymbolView
            name={item.kind === 'notebook' ? 'book.closed' : 'doc.text'}
            size={22}
            tintColor={colors.secondaryLabel}
          />
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={{ color: colors.label, fontSize: 16, fontWeight: '600' }} numberOfLines={1}>
              {item.notebookTitle}
              {item.pageNumber ? (
                <Text style={{ color: colors.secondaryLabel, fontWeight: '400' }}>  ·  Sayfa {item.pageNumber}</Text>
              ) : null}
            </Text>
            <Highlighted text={item.snippet} query={query} />
          </View>
        </Pressable>
      )}
    />
  );
}
