import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActionSheetIOS, Alert, FlatList, Pressable, ScrollView, Text, useWindowDimensions, View, type ListViewToken } from 'react-native';
import { recognizeImageText, type PencilActionEvent, type PencilCanvasHandle } from 'notebook-native';

import { movePage } from '@/db/merge';
import { addBlock, appendPage, deletePage, getNotebook, listBlocks, listNotebooks, listPages, updateBlock } from '@/db/notebooks';
import type { Notebook, Page } from '@/db/types';
import { usePens } from '@/hooks/use-pens';
import { deleteImages, importImage, imageUri } from '@/storage/images';
import { colors, PAGE_HEIGHT, PAGE_WIDTH } from '@/theme';
import { AiPanel } from './ai-panel';
import { PageView, type Mode } from './page-view';
import { PenEditor } from './pen-editor';
import { PenToolbar } from './pen-toolbar';

const AI_WIDTH = 380;
const PAGE_GAP = 28;
const TOOLBAR_SPACE = 76;

export function NotebookScreen({ id, initialPage }: { id: string; initialPage?: number }) {
  const db = useSQLiteContext();
  const { width } = useWindowDimensions();
  // The iOS 26 navigation bar floats over the content; keep our toolbar and panel below it.
  const headerHeight = useHeaderHeight();
  const [notebook, setNotebook] = useState<Notebook | null>(null);
  const [pages, setPages] = useState<Page[] | null>(null);
  const [mode, setMode] = useState<Mode>('draw');
  const [aiOpen, setAiOpen] = useState(false);
  const [editingPen, setEditingPen] = useState<number | null>(null);
  const [blocksVersion, setBlocksVersion] = useState(0);
  const { pens, active, select, swapToPrevious, updatePen, canvasTool } = usePens();

  const drawings = useRef(new Map<string, string>());
  const canvases = useRef(new Map<string, PencilCanvasHandle>());
  const currentPage = useRef<Page | null>(null);
  const appending = useRef(false);
  const list = useRef<FlatList<Page>>(null);

  const load = useCallback(async () => {
    const [nb, ps] = await Promise.all([getNotebook(db, id), listPages(db, id)]);
    setNotebook(nb);
    setPages(ps);
    const cur = currentPage.current;
    if (!cur || !ps.some((p) => p.id === cur.id)) currentPage.current = ps[0] ?? null;
  }, [db, id]);

  useEffect(() => {
    let alive = true;
    Promise.all([getNotebook(db, id), listPages(db, id)]).then(([nb, ps]) => {
      if (!alive) return;
      setNotebook(nb);
      setPages(ps);
      currentPage.current = ps[Math.max(0, (initialPage ?? 1) - 1)] ?? ps[0] ?? null;
    });
    return () => {
      alive = false;
    };
  }, [db, id, initialPage]);

  const available = width - (aiOpen ? AI_WIDTH : 0) - 48;
  const scale = Math.min(1.4, available / PAGE_WIDTH);
  const rowHeight = PAGE_HEIGHT * scale + PAGE_GAP;

  const addPage = useCallback(async () => {
    if (appending.current) return;
    appending.current = true;
    try {
      const page = await appendPage(db, id);
      setPages((ps) => (ps ? [...ps, page] : [page]));
    } finally {
      appending.current = false;
    }
  }, [db, id]);

  // Writing near the bottom of the last page opens the next one, so the notebook never runs out.
  const onNearBottom = useCallback(
    (pageId: string) => {
      setPages((ps) => {
        if (ps && ps[ps.length - 1]?.id === pageId) addPage();
        return ps;
      });
    },
    [addPage],
  );

  const onDrawingSaved = useCallback((pageId: string, drawing: string) => {
    drawings.current.set(pageId, drawing);
  }, []);

  const onPencilAction = useCallback(
    (_e: PencilActionEvent) => {
      swapToPrevious();
      setMode('draw');
    },
    [swapToPrevious],
  );

  const registerCanvas = useCallback((pageId: string, handle: PencilCanvasHandle | null) => {
    if (handle) canvases.current.set(pageId, handle);
    else canvases.current.delete(pageId);
  }, []);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const first = viewableItems.find((v) => v.isViewable);
    if (first?.item) currentPage.current = first.item as Page;
  }, []);

  const withCurrentCanvas = (fn: (c: PencilCanvasHandle) => void) => {
    const page = currentPage.current;
    const c = page && canvases.current.get(page.id);
    if (c) fn(c);
  };

  const getPageContext = useCallback(async () => {
    const page = currentPage.current;
    if (!page || !pages) return null;
    const fresh = await db.getFirstAsync<{ ocr_text: string }>('SELECT ocr_text FROM pages WHERE id = ?', [page.id]);
    const blocks = await listBlocks(db, page.id);
    const text = [...blocks.map((b) => (b.type === 'text' ? b.content : b.ocr_text)), fresh?.ocr_text ?? '']
      .map((t) => t.trim())
      .filter(Boolean)
      .join('\n');
    const number = pages.findIndex((p) => p.id === page.id) + 1;
    return { number, text };
  }, [db, pages]);

  const addImage = () => {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Fotoğraf arşivi', 'Fotoğraf çek', 'Vazgeç'], cancelButtonIndex: 2 },
      async (i) => {
        if (i === 2) return;
        const page = currentPage.current;
        if (!page) return;
        try {
          let result: ImagePicker.ImagePickerResult;
          if (i === 1) {
            const perm = await ImagePicker.requestCameraPermissionsAsync();
            if (!perm.granted) {
              Alert.alert('Kamera izni yok', 'Ayarlar › Defter bölümünden kameraya izin verebilirsin.');
              return;
            }
            result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
          } else {
            result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
          }
          const asset = result.assets?.[0];
          if (result.canceled || !asset) return;
          const name = await importImage(asset.uri);
          const w = 420;
          const h = asset.width && asset.height ? Math.round((w * asset.height) / asset.width) : 300;
          const block = await addBlock(db, {
            pageId: page.id,
            type: 'image',
            x: (PAGE_WIDTH - w) / 2,
            y: 120,
            w,
            h: Math.min(h, PAGE_HEIGHT - 160),
            content: name,
          });
          setBlocksVersion((v) => v + 1);
          setMode('type');
          // Text inside the photo becomes searchable too.
          recognizeImageText(imageUri(name))
            .then((text) => (text ? updateBlock(db, block.id, { ocr_text: text }) : undefined))
            .catch(() => {});
        } catch (e) {
          Alert.alert('Fotoğraf eklenemedi', (e as Error).message);
        }
      },
    );
  };

  const pageMenu = useCallback(
    (page: Page) => {
      ActionSheetIOS.showActionSheetWithOptions(
        { options: ['Başka deftere taşı', 'Sayfayı sil', 'Vazgeç'], cancelButtonIndex: 2, destructiveButtonIndex: 1 },
        async (i) => {
          if (i === 0) {
            const others = (await listNotebooks(db)).filter((n) => n.id !== id);
            if (others.length === 0) {
              Alert.alert('Başka defter yok', 'Önce taşınacak bir defter oluştur.');
              return;
            }
            ActionSheetIOS.showActionSheetWithOptions(
              { title: 'Hangi deftere?', options: [...others.map((n) => n.title), 'Vazgeç'], cancelButtonIndex: others.length },
              async (j) => {
                if (j >= others.length) return;
                await movePage(db, page.id, others[j].id);
                if (pages && pages.length === 1) await appendPage(db, id); // never leave a notebook empty
                load();
              },
            );
          }
          if (i === 1) {
            Alert.alert('Sayfa silinsin mi?', 'Bu sayfadaki yazılar ve fotoğraflar silinir.', [
              { text: 'Vazgeç', style: 'cancel' },
              {
                text: 'Sil',
                style: 'destructive',
                onPress: async () => {
                  deleteImages(await deletePage(db, page.id));
                  drawings.current.delete(page.id);
                  if (pages && pages.length === 1) await appendPage(db, id);
                  load();
                },
              },
            ]);
          }
        },
      );
    },
    [db, id, load, pages],
  );

  const initialIndex = Math.max(0, Math.min((initialPage ?? 1) - 1, (pages?.length ?? 1) - 1));

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          title: notebook?.title ?? '',
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
              <Pressable
                onPress={() => router.push({ pathname: '/cover', params: { id } })}
                hitSlop={10}
                accessibilityLabel="Kapağı düzenle"
              >
                <SymbolView name="book.closed" size={22} tintColor={colors.tint} />
              </Pressable>
              <Pressable onPress={() => setAiOpen((o) => !o)} hitSlop={10} accessibilityLabel="Yapay zekâya sor">
                <SymbolView name={aiOpen ? 'sparkles.rectangle.stack.fill' : 'sparkles'} size={22} tintColor={colors.tint} />
              </Pressable>
            </View>
          ),
        }}
      />
      <View style={{ flex: 1 }}>
        {pages ? (
          <FlatList
            ref={list}
            data={pages}
            keyExtractor={(p) => p.id}
            extraData={`${scale}-${mode}-${blocksVersion}-${canvasTool.kind}-${canvasTool.color}-${canvasTool.width}`}
            contentInsetAdjustmentBehavior="automatic"
            contentContainerStyle={{ paddingTop: TOOLBAR_SPACE, paddingBottom: 80 }}
            getItemLayout={(_, index) => ({ length: rowHeight, offset: rowHeight * index, index })}
            initialScrollIndex={initialIndex}
            windowSize={3}
            initialNumToRender={2}
            maxToRenderPerBatch={2}
            removeClippedSubviews={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onViewableItemsChanged={onViewable}
            viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
            renderItem={({ item, index }) => (
              <View style={{ height: rowHeight }}>
                <PageView
                  page={item}
                  pageNumber={index + 1}
                  scale={scale}
                  mode={mode}
                  tool={canvasTool}
                  drawing={drawings.current.get(item.id) ?? null}
                  blocksVersion={blocksVersion}
                  onDrawingSaved={onDrawingSaved}
                  onNearBottom={onNearBottom}
                  onPencilAction={onPencilAction}
                  onPageMenu={pageMenu}
                  registerCanvas={registerCanvas}
                />
              </View>
            )}
            ListFooterComponent={
              <Pressable
                onPress={addPage}
                style={({ pressed }) => ({
                  alignSelf: 'center',
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  paddingVertical: 14,
                  paddingHorizontal: 22,
                  borderRadius: 14,
                  borderCurve: 'continuous',
                  backgroundColor: colors.surface,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <SymbolView name="plus" size={18} tintColor={colors.tint} />
                <Text style={{ color: colors.tint, fontSize: 16, fontWeight: '600' }}>Yeni sayfa</Text>
              </Pressable>
            }
          />
        ) : null}

        <View pointerEvents="box-none" style={{ position: 'absolute', top: headerHeight, left: 0, right: 0, paddingTop: 8 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingHorizontal: 12, paddingBottom: 18 }}
          >
            <PenToolbar
              pens={pens}
              active={active}
              mode={mode}
              onSelect={select}
              onEditPen={setEditingPen}
              onMode={setMode}
              onUndo={() => withCurrentCanvas((c) => c.undo())}
              onRedo={() => withCurrentCanvas((c) => c.redo())}
              onAddImage={addImage}
            />
          </ScrollView>
        </View>
      </View>

      {aiOpen ? <AiPanel topInset={headerHeight} notebookId={id} getPageContext={getPageContext} onClose={() => setAiOpen(false)} /> : null}

      <PenEditor
        pen={editingPen === null ? null : pens[editingPen]}
        onChange={(pen) => editingPen !== null && updatePen(editingPen, pen)}
        onClose={() => setEditingPen(null)}
      />
    </View>
  );
}
