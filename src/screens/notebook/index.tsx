import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ListViewToken,
} from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { recognizeImageText, type PencilActionEvent, type PencilCanvasHandle } from 'notebook-native';

import { movePage } from '@/db/merge';
import {
  addBlock,
  appendPage,
  deletePage,
  getNotebook,
  listBlocks,
  listNotebooks,
  listPages,
  setNotebookPaper,
  setPagePaper,
  updateBlock,
} from '@/db/notebooks';
import type { Notebook, Page } from '@/db/types';
import { usePens } from '@/hooks/use-pens';
import { usePreferences } from '@/hooks/use-preferences';
import { resolvePaper } from '@/paper/paper';
import { PaperPicker, type PaperScope } from '@/paper/paper-picker';
import { deleteImages, importImage, imageUri } from '@/storage/images';
import { resolveSticker } from '@/stickers/catalog';
import { StickerSheet, type StickerPick } from '@/stickers/sticker-sheet';
import { colors, PAGE_HEIGHT, PAGE_WIDTH } from '@/theme';
import { AiPanel } from './ai-panel';
import { PageView, type Mode } from './page-view';
import { CoverOpening } from './cover-opening';
import { framedSize } from './photo-block';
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
  const [stickersOpen, setStickersOpen] = useState(false);
  // A block added from the toolbar (sticker, tape, photo) that its page should select.
  const [focus, setFocus] = useState<{ pageId: string; blockId: string } | null>(null);
  const scrollY = useRef(0);
  const { prefs } = usePreferences();
  const reduceMotion = useReducedMotion();
  const animate = prefs.animations && !reduceMotion;
  // Pages present when the notebook opened; pages added later slide in.
  const [initialIds, setInitialIds] = useState<Set<string> | null>(null);
  const [paperPicker, setPaperPicker] = useState<{ mode: 'change' | 'new'; page: Page | null } | null>(null);
  const paperDefaults = { paper: prefs.defaultPaper, color: prefs.defaultPaperColor };
  const paperOf = (page: Page) => resolvePaper(page, notebook?.paper, paperDefaults);
  const viewportH = useRef(0);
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
      setInitialIds(new Set(ps.map((p) => p.id)));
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
    // Reading order for the assistant: top to bottom, left to right.
    const blocks = (await listBlocks(db, page.id)).sort((a, b) => a.y - b.y || a.x - b.x);
    const text = [...blocks.map((b) => (b.type === 'text' ? b.content : b.ocr_text)), fresh?.ocr_text ?? '']
      .map((t) => t.trim())
      .filter(Boolean)
      .join('\n');
    const number = pages.findIndex((p) => p.id === page.id) + 1;
    return { number, text };
  }, [db, pages]);

  /** Center of the part of `page` that is on screen, in page coordinates. */
  const visibleCenter = (page: Page): { x: number; y: number } => {
    const index = pages?.findIndex((p) => p.id === page.id) ?? 0;
    const pageTop = TOOLBAR_SPACE + Math.max(0, index) * rowHeight;
    const centerInContent = scrollY.current + (headerHeight + viewportH.current) / 2;
    return { x: PAGE_WIDTH / 2, y: (centerInContent - pageTop) / scale };
  };

  /** Adds a block near the middle of the visible part of the current page and selects it. */
  const placeBlock = async (input: {
    type: 'sticker' | 'tape' | 'image';
    content: string;
    w: number;
    h: number;
    rotation?: number;
    ocrText?: string;
    style?: string;
  }) => {
    const page = currentPage.current;
    if (!page) return null;
    const c = visibleCenter(page);
    // A little scatter so several stickers in a row don't stack exactly.
    const jitter = () => (Math.random() - 0.5) * 60;
    const x = Math.min(Math.max(10, c.x - input.w / 2 + jitter()), PAGE_WIDTH - input.w - 10);
    const y = Math.min(Math.max(60, c.y - input.h / 2 + jitter()), PAGE_HEIGHT - input.h - 40);
    const block = await addBlock(db, { pageId: page.id, ...input, x, y });
    setBlocksVersion((v) => v + 1);
    setFocus({ pageId: page.id, blockId: block.id });
    // Forget the focus once it has been adopted, so a page re-mounting later doesn't pop it again.
    setTimeout(() => setFocus((f) => (f?.blockId === block.id ? null : f)), 1500);
    setMode('type');
    return block;
  };

  const addSticker = async (pick: StickerPick) => {
    setStickersOpen(false);
    if (pick.type === 'tape') {
      await placeBlock({
        type: 'tape',
        content: pick.id,
        w: 240,
        h: 40,
        rotation: Math.round((Math.random() - 0.5) * 16),
      });
    } else {
      const w = pick.aspect < 0.6 ? 200 : 130;
      const def = resolveSticker(pick.id);
      await placeBlock({
        type: 'sticker',
        content: pick.id,
        w,
        h: Math.round(w * pick.aspect),
        rotation: Math.round((Math.random() - 0.5) * 14),
        // Label stickers ("Sınav", "Önemli!") make the page findable by that word.
        ocrText: def?.kind === 'label' ? def.text : undefined,
      });
    }
  };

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
              Alert.alert('Kamera izni yok', "Ayarlar › Pelin'in Defteri bölümünden kameraya izin verebilirsin.");
              return;
            }
            result = await ImagePicker.launchCameraAsync({ quality: 0.8 });
          } else {
            result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
          }
          const asset = result.assets?.[0];
          if (result.canceled || !asset) return;
          const name = await importImage(asset.uri);
          let w = 420;
          let h = asset.width && asset.height ? Math.round((w * asset.height) / asset.width) : 300;
          if (h > PAGE_HEIGHT * 0.6) {
            w = Math.round((w * PAGE_HEIGHT * 0.6) / h);
            h = Math.round(PAGE_HEIGHT * 0.6);
          }
          const frame = prefs.photoFrame;
          const size = framedSize(frame, w, h);
          const block = await placeBlock({
            type: 'image',
            content: name,
            ...size,
            // A slight tilt makes framed photos look stuck on, not pasted in.
            rotation: frame === 'none' ? 0 : Math.round((Math.random() - 0.5) * 8),
            style: JSON.stringify({ frame }),
          });
          if (!block) return;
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

  const applyPaper = async (choice: { kind: Page['paper'] & string; color: string; scope: PaperScope }) => {
    const target = paperPicker?.page;
    setPaperPicker(null);
    if (choice.scope === 'new') {
      const page = await appendPage(db, id, choice.kind, choice.color);
      setPages((ps) => (ps ? [...ps, page] : [page]));
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), 250);
    } else if (choice.scope === 'notebook') {
      await setNotebookPaper(db, id, choice.kind, choice.color);
      load();
    } else if (target) {
      await setPagePaper(db, target.id, choice.kind, choice.color);
      setPages(
        (ps) =>
          ps?.map((p) => (p.id === target.id ? { ...p, paper: choice.kind, paper_color: choice.color } : p)) ?? ps,
      );
    }
  };

  const pageMenu = useCallback(
    (page: Page) => {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ['Kâğıdı değiştir', 'Başka deftere taşı', 'Sayfayı sil', 'Vazgeç'],
          cancelButtonIndex: 3,
          destructiveButtonIndex: 2,
        },
        async (choice) => {
          if (choice === 0) {
            setPaperPicker({ mode: 'change', page });
            return;
          }
          const i = choice - 1;
          if (i === 0) {
            const others = (await listNotebooks(db)).filter((n) => n.id !== id);
            if (others.length === 0) {
              Alert.alert('Başka defter yok', 'Önce taşınacak bir defter oluştur.');
              return;
            }
            ActionSheetIOS.showActionSheetWithOptions(
              {
                title: 'Hangi deftere?',
                options: [...others.map((n) => n.title), 'Vazgeç'],
                cancelButtonIndex: others.length,
              },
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
                <SymbolView
                  name={aiOpen ? 'sparkles.rectangle.stack.fill' : 'sparkles'}
                  size={22}
                  tintColor={colors.tint}
                />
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
            extraData={`${scale}-${mode}-${blocksVersion}-${canvasTool.kind}-${canvasTool.color}-${canvasTool.width}-${focus?.blockId}-${notebook?.paper}-${prefs.defaultPaper}-${prefs.defaultPaperColor}`}
            contentInsetAdjustmentBehavior="automatic"
            onScroll={(e) => {
              scrollY.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={64}
            onLayout={(e) => {
              viewportH.current = e.nativeEvent.layout.height;
            }}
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
              <Animated.View
                style={{ height: rowHeight }}
                entering={
                  animate && initialIds && !initialIds.has(item.id) ? FadeInDown.springify().damping(18) : undefined
                }
              >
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
                  focusBlockId={focus?.pageId === item.id ? focus.blockId : null}
                  paperKind={paperOf(item).kind}
                  paperColor={paperOf(item).color}
                />
              </Animated.View>
            )}
            ListFooterComponent={
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 12 }}>
                <Pressable
                  onPress={addPage}
                  style={({ pressed }) => ({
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
                <Pressable
                  onPress={() => setPaperPicker({ mode: 'new', page: null })}
                  style={({ pressed }) => ({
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
                  <SymbolView name="doc.badge.plus" size={18} tintColor={colors.tint} />
                  <Text style={{ color: colors.tint, fontSize: 16, fontWeight: '600' }}>Şablonla ekle</Text>
                </Pressable>
              </View>
            }
          />
        ) : null}

        {animate && notebook && pages && (initialPage ?? 1) === 1 ? (
          <CoverOpening notebook={notebook} width={PAGE_WIDTH * scale} top={headerHeight + TOOLBAR_SPACE} />
        ) : null}

        <View
          pointerEvents="box-none"
          style={{ position: 'absolute', top: headerHeight, left: 0, right: 0, paddingTop: 8 }}
        >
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
              onStickers={() => setStickersOpen(true)}
            />
          </ScrollView>
        </View>
      </View>

      {aiOpen ? (
        <AiPanel
          topInset={headerHeight}
          notebookId={id}
          getPageContext={getPageContext}
          onClose={() => setAiOpen(false)}
        />
      ) : null}

      <PaperPicker
        visible={!!paperPicker}
        mode={paperPicker?.mode ?? 'change'}
        initial={
          paperPicker?.page ? paperOf(paperPicker.page) : { kind: prefs.defaultPaper, color: prefs.defaultPaperColor }
        }
        onDone={applyPaper}
        onClose={() => setPaperPicker(null)}
      />

      <StickerSheet visible={stickersOpen} onPick={addSticker} onClose={() => setStickersOpen(false)} />

      <PenEditor
        pen={editingPen === null ? null : pens[editingPen]}
        onChange={(pen) => editingPen !== null && updatePen(editingPen, pen)}
        onClose={() => setEditingPen(null)}
      />
    </View>
  );
}
