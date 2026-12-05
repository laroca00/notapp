import { router, Stack, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

import { NotebookCover } from '@/components/notebook-cover';
import { notebookTags } from '@/covers/cover-style';
import { listNotebooks, trashNotebook } from '@/db/notebooks';
import { search, type SearchHit } from '@/db/search';
import type { NotebookSummary } from '@/db/types';
import { usePreferences } from '@/hooks/use-preferences';
import { getSetting } from '@/db/settings';
import { personal } from '@/personal/config';
import { greeting } from '@/personal/greeting';
import { pendingSurprise } from '@/personal/surprises';
import { UnlockSheet } from '@/lock/lock-sheets';
import { colors } from '@/theme';
import { SearchResults } from './search-results';
import { ShelfView } from './shelf';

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
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const { prefs } = usePreferences();
  const surpriseChecked = useRef(false);
  // A locked notebook waiting for Face ID / PIN, and where to go once it opens.
  const [unlocking, setUnlocking] = useState<{ title: string; id: string; page?: number } | null>(null);

  const goTo = (id: string, page?: number) =>
    router.push({ pathname: '/notebook/[id]', params: { id, page: page ? String(page) : undefined } });

  /** Opens a notebook, asking for Face ID / PIN first when it is locked. */
  const open = (nb: { id: string; title: string; locked?: number }, page?: number) => {
    if (nb.locked) setUnlocking({ title: nb.title, id: nb.id, page });
    else goTo(nb.id, page);
  };

  const openHit = (hit: SearchHit) => {
    const nb = notebooks?.find((n) => n.id === hit.notebookId);
    open(nb ?? { id: hit.notebookId, title: hit.notebookTitle }, hit.pageNumber ?? undefined);
  };

  const load = useCallback(async () => {
    setNotebooks(await listNotebooks(db));
  }, [db]);

  useFocusEffect(
    useCallback(() => {
      load();
      setNow(new Date()); // keep the greeting in step with the time of day
      // Once per launch: the letter from config.ts, or a birthday / anniversary celebration.
      if (!surpriseChecked.current) {
        surpriseChecked.current = true;
        getSetting<string[]>(db, 'surprisesSeen', []).then((seen) => {
          const s = pendingSurprise(new Date(), personal, seen);
          if (s?.kind === 'letter') router.push('/letter');
          if (s?.kind === 'celebrate') {
            router.push({ pathname: '/celebrate', params: { key: s.key, message: s.message, emoji: s.emoji } });
          }
        });
      }
    }, [db, load]),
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
    Alert.alert(`${count} defter çöp kutusuna taşınsın mı?`, '30 gün içinde Ayarlar › Çöp kutusu bölümünden geri getirebilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Çöpe at',
        style: 'destructive',
        onPress: async () => {
          for (const id of selected) await trashNotebook(db, id);
          exitSelect();
          load();
        },
      },
    ]);
  };

  const usedTags = prefs.tags.filter((t) => notebooks?.some((n) => notebookTags(n).includes(t.name)));
  const activeFilter = tagFilter && usedTags.some((t) => t.name === tagFilter) ? tagFilter : null;
  const shown = (notebooks ?? []).filter((n) => !activeFilter || notebookTags(n).includes(activeFilter));

  const openNotebook = (item: NotebookSummary) => (selecting ? toggle(item.id) : open(item));
  const editCover = (item: NotebookSummary) =>
    selecting ? toggle(item.id) : router.push({ pathname: '/cover', params: { id: item.id } });

  const tagChips = usedTags.length ? (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: prefs.libraryView === 'shelf' ? 40 : 0, paddingBottom: 8 }}
    >
      {[{ name: 'Tümü', color: colors.tint as string }, ...usedTags].map((t) => {
        const on = t.name === 'Tümü' ? !activeFilter : activeFilter === t.name;
        return (
          <Pressable
            key={t.name}
            onPress={() => setTagFilter(t.name === 'Tümü' ? null : t.name)}
            accessibilityState={{ selected: on }}
            style={{
              paddingHorizontal: 14,
              paddingVertical: 7,
              borderRadius: 16,
              backgroundColor: on ? t.color : colors.surface,
              borderWidth: 1.5,
              borderColor: t.color,
            }}
          >
            <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14, fontWeight: '600' }}>{t.name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  ) : undefined;

  const emptyState =
    notebooks === null ? undefined : (
      <View style={{ alignItems: 'center', gap: 12, paddingTop: 120 }}>
        <SymbolView name="book.closed" size={48} tintColor={colors.tertiaryLabel} />
        <Text style={{ color: colors.label, fontSize: 20, fontWeight: '600' }}>Henüz defter yok</Text>
        <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>Sağ üstteki + ile ilk defterini oluştur.</Text>
      </View>
    );

  const gap = 28;
  const padding = 32;
  const columns = Math.max(2, Math.floor((width - padding * 2 + gap) / (180 + gap)));
  const coverWidth = Math.floor((width - padding * 2 - gap * (columns - 1)) / columns);

  return (
    <>
      <Stack.Screen
        options={{
          title: prefs.greeting ? greeting(now) : 'Defterler',
          headerSearchBarOptions: {
            placeholder: 'Notlarında ara',
            onChangeText: (e) => setQuery(e.nativeEvent.text),
            onCancelButtonPress: () => setQuery(''),
            hideWhenScrolling: false,
          },
          headerLeft: () =>
            selecting ? null : <HeaderButton icon="gearshape" label="Ayarlar" onPress={() => router.push('/settings')} />,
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
        <SearchResults query={query} hits={hits} onOpen={openHit} />
      ) : prefs.libraryView === 'shelf' ? (
        <ShelfView
          notebooks={shown}
          width={width}
          bottomInset={selecting ? 120 : 48}
          header={tagChips}
          empty={emptyState}
          renderCover={(item, w, tilt) => (
            <View style={{ transform: [{ rotate: `${tilt}deg` }] }}>
              <NotebookCover
                notebook={item}
                width={w}
                compact
                selecting={selecting}
                selected={selected.includes(item.id)}
                onPress={() => openNotebook(item)}
                onLongPress={() => editCover(item)}
              />
            </View>
          )}
        />
      ) : (
        <FlatList
          key={columns}
          data={shown}
          numColumns={columns}
          keyExtractor={(n) => n.id}
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.background }}
          contentContainerStyle={{ padding, gap: 36, paddingBottom: selecting ? 120 : 48 }}
          columnWrapperStyle={{ gap }}
          ListHeaderComponent={tagChips}
          ListEmptyComponent={emptyState}
          renderItem={({ item }) => (
            <NotebookCover
              notebook={item}
              width={coverWidth}
              selecting={selecting}
              selected={selected.includes(item.id)}
              onPress={() => openNotebook(item)}
              onLongPress={() => editCover(item)}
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
          <BarButton label="Çöpe at" icon="trash" destructive disabled={selected.length === 0} onPress={confirmDelete} />
        </View>
      ) : null}
      <UnlockSheet
        title={unlocking?.title ?? null}
        onCancel={() => setUnlocking(null)}
        onUnlocked={() => {
          const target = unlocking;
          setUnlocking(null);
          if (target) goTo(target.id, target.page);
        }}
      />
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
