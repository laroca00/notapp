import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useState } from 'react';
import { Alert, FlatList, Pressable, Text, View } from 'react-native';

import { deleteNotebook, deletePage, listTrash, purgeTrash, restoreNotebook, restorePage, type TrashItem } from '@/db/notebooks';
import { deleteImages } from '@/storage/images';
import { colors } from '@/theme';

export const TRASH_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

export function Trash() {
  const db = useSQLiteContext();
  const [items, setItems] = useState<TrashItem[] | null>(null);
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => setItems(await listTrash(db)), [db]);

  useEffect(() => {
    let alive = true;
    listTrash(db).then((list) => alive && setItems(list));
    return () => {
      alive = false;
    };
  }, [db]);

  const restore = async (item: TrashItem) => {
    if (item.kind === 'notebook') await restoreNotebook(db, item.id);
    else await restorePage(db, item.id);
    load();
  };

  const remove = (item: TrashItem) => {
    Alert.alert('Kalıcı olarak silinsin mi?', 'Bu işlem geri alınamaz.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          deleteImages(item.kind === 'notebook' ? await deleteNotebook(db, item.id) : await deletePage(db, item.id));
          load();
        },
      },
    ]);
  };

  const empty = () => {
    Alert.alert('Çöp kutusu boşaltılsın mı?', 'Buradaki her şey kalıcı olarak silinir.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Boşalt',
        style: 'destructive',
        onPress: async () => {
          deleteImages(await purgeTrash(db, 0));
          load();
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Çöp kutusu',
          headerLeft: () =>
            items?.length ? (
              <Pressable onPress={empty} hitSlop={10}>
                <Text style={{ color: colors.destructive, fontSize: 17 }}>Boşalt</Text>
              </Pressable>
            ) : undefined,
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600' }}>Bitti</Text>
            </Pressable>
          ),
        }}
      />
      <FlatList
        data={items ?? []}
        keyExtractor={(i) => `${i.kind}-${i.id}`}
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 20, gap: 10 }}
        ListHeaderComponent={
          <Text style={{ color: colors.secondaryLabel, fontSize: 13, marginBottom: 6 }}>
            Silinen defterler ve sayfalar {TRASH_DAYS} gün burada kalır, sonra kendiliğinden silinir.
          </Text>
        }
        ListEmptyComponent={
          items ? (
            <View style={{ alignItems: 'center', gap: 10, paddingTop: 80 }}>
              <SymbolView name="trash" size={44} tintColor={colors.tertiaryLabel} />
              <Text style={{ color: colors.label, fontSize: 18, fontWeight: '600' }}>Çöp kutusu boş</Text>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const left = Math.max(0, TRASH_DAYS - Math.floor((now - item.deletedAt) / DAY));
          return (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: colors.surface }}>
              <SymbolView name={item.kind === 'notebook' ? 'book.closed' : 'doc'} size={24} tintColor={colors.tint} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={1} style={{ color: colors.label, fontSize: 16, fontWeight: '600' }}>
                  {item.kind === 'notebook' ? item.title : `${item.notebookTitle} · sayfa`}
                </Text>
                <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 13 }}>
                  {item.kind === 'notebook' ? `${item.pageCount} sayfa` : item.preview || 'El yazısı / çizim'} · {left} gün kaldı
                </Text>
              </View>
              <Pressable onPress={() => restore(item)} hitSlop={6} style={{ paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.fill }}>
                <Text style={{ color: colors.tint, fontSize: 15, fontWeight: '600' }}>Geri getir</Text>
              </Pressable>
              <Pressable onPress={() => remove(item)} hitSlop={6} accessibilityLabel="Kalıcı sil" style={{ padding: 8 }}>
                <SymbolView name="trash" size={18} tintColor={colors.destructive} />
              </Pressable>
            </View>
          );
        }}
      />
    </>
  );
}
