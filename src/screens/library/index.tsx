import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, Pressable, Text, useWindowDimensions, View } from 'react-native';

import { NotebookCover } from '@/components/notebook-cover';
import { deleteNotebook, listNotebooks } from '@/db/notebooks';
import { search, type SearchHit } from '@/db/search';
import type { NotebookSummary } from '@/db/types';
import { pickAndRestoreBackup, shareBackup } from '@/storage/backup-files';
import { deleteImages } from '@/storage/images';
import { colors } from '@/theme';
import { SearchResults } from './search-results';

function HeaderButton({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} hitSlop={10} accessibilityLabel={label} style={{ paddingHorizontal: 6 }}>
      <SymbolView name={icon} size={22} tintColor={colors.tint} />
    </Pressable>
  );
}

export function Library() {
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  const [notebooks, setNotebooks] = useState<NotebookSummary[] | null>(null);
  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);

  const load = useCallback(async () => {
    setNotebooks(await listNotebooks(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  useEffect(() => {
    let alive = true;
    const q = query.trim();
    if (!q) return;
    const t = setTimeout(async () => {
      const result = await search(db, q);
      if (alive) setHits(result);
    }, 120);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [db, query]);

  const exitSelect = () => {
    setSelecting(false);
    setSelected([]);
  };

  const toggle = (id: string) =>
    setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const confirmDelete = () => {
    const count = selected.length;
    Alert.alert(`${count} defter silinsin mi?`, 'Bu defterlerdeki tüm sayfalar ve fotoğraflar silinir.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          for (const id of selected) deleteImages(await deleteNotebook(db, id));
          exitSelect();
          load();
        },
      },
    ]);
  };

  const openMenu = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Yedekle', 'Yedekten geri yükle', 'Vazgeç'], cancelButtonIndex: 2, destructiveButtonIndex: 1 },
      async (i) => {
        try {
          if (i === 0) await shareBackup(db);
          if (i === 1) {
            Alert.alert('Yedekten geri yüklensin mi?', 'Şu anki tüm defterlerin yerini yedekteki defterler alır.', [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Geri yükle',
                style: 'destructive',
                onPress: async () => {
                  try {
                    if (await pickAndRestoreBackup(db)) load();
                  } catch (e) {
                    Alert.alert('Geri yüklenemedi', (e as Error).message);
                  }
                },
              },
            ]);
          }
        } catch (e) {
          Alert.alert('Yedek alınamadı', (e as Error).message);
        }
      },
    );
  };

  const gap = 28;
  const padding = 32;
  const columns = Math.max(2, Math.floor((width - padding * 2 + gap) / (180 + gap)));
  const coverWidth = Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);

  return (
    <>
      <Stack.Screen
        options={{
          headerSearchBarOptions: {
            placeholder: 'Notlarında ara',
            onChangeText: (e) => setQuery(e.nativeEvent.text),
            onCancelButtonPress: () => setQuery(''),
            hideWhenScrolling: false,
          },
          headerLeft: () =>
            selecting ? null : <HeaderButton icon="ellipsis.circle" label="Yedekleme" onPress={openMenu} />,
          headerRight: () =>
            selecting ? (
              <Pressable onPress={exitSelect} hitSlop={10}>
                <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600' }}>Bitti</Text>
              </Pressable>
            ) : (
              <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <Pressable onPress={() => setSelecting(true)} hitSlop={10}>
                  <Text style={{ color: colors.tint, fontSize: 17 }}>Seç</Text>
                </Pressable>
                <HeaderButton icon="plus" label="Yeni defter" onPress={() => router.push('/cover')} />
              </View>
            ),
        }}
      />
      {query.trim() ? (
        <SearchResults query={query} hits={hits} />
      ) : (
        <FlatList
          key={columns}
          data={notebooks ?? []}
          numColumns={columns}
          keyExtractor={(n) => n.id}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.background }}
          contentContainerStyle={{ padding, gap: 36, paddingBottom: selecting ? 120 : 48 }}
          columnWrapperStyle={{ gap }}
          ListEmptyComponent={
            notebooks === null ? undefined : (
              <View style={{ alignItems: 'center', gap: 12, paddingTop: 120 }}>
                <SymbolView name="book.closed" size={48} tintColor={colors.tertiaryLabel} />
                <Text style={{ color: colors.label, fontSize: 20, fontWeight: '600' }}>Henüz defter yok</Text>
                <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>Sağ üstteki + ile ilk defterini oluştur.</Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <NotebookCover
              notebook={item}
              width={coverWidth}
              selecting={selecting}
              selected={selected.includes(item.id)}
              onPress={() => (selecting ? toggle(item.id) : router.push(`/notebook/${item.id}`))}
              onLongPress={() =>
                selecting ? toggle(item.id) : router.push({ pathname: '/cover', params: { id: item.id } })
              }
            />
          )}
        />
      )}
      {selecting ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            flexDirection: 'row',
            justifyContent: 'center',
            gap: 16,
            padding: 20,
            paddingBottom: 36,
            backgroundColor: colors.surface,
            borderTopWidth: 0.5,
            borderTopColor: colors.separator,
          }}
        >
          <BarButton
            label={`Birleştir${selected.length >= 2 ? ` (${selected.length})` : ''}`}
            icon="square.stack.3d.down.right"
            disabled={selected.length < 2}
            onPress={() => {
              router.push({ pathname: '/merge', params: { ids: selected.join(',') } });
              exitSelect();
            }}
          />
          <BarButton label="Sil" icon="trash" destructive disabled={selected.length === 0} onPress={confirmDelete} />
        </View>
      ) : null}
    </>
  );
}

function BarButton(props: { label: string; icon: SFSymbol; disabled?: boolean; destructive?: boolean; onPress: () => void }) {
  const tint = props.destructive ? colors.destructive : colors.tint;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        paddingVertical: 12,
        paddingHorizontal: 20,
        borderRadius: 12,
        borderCurve: 'continuous',
        backgroundColor: colors.fill,
        opacity: props.disabled ? 0.4 : pressed ? 0.7 : 1,
      })}
    >
      <SymbolView name={props.icon} size={18} tintColor={tint} />
      <Text style={{ color: tint, fontSize: 16, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}
