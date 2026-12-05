import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView } from 'expo-symbols';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
  type ListViewToken,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  pdfToImages,
  readZipEntry,
  recognizeDrawingText,
  recognizeImageText,
  type PencilActionEvent,
  type PencilCanvasHandle,
} from 'notebook-native';

import { movePage } from '@/db/merge';
import {
  addBlock,
  appendPage,
  duplicatePage,
  getNotebook,
  listBlocks,
  listNotebooks,
  listPages,
  setNotebookLocked,
  setNotebookPaper,
  setPageBackground,
  setPagePaper,
  setPageSize,
  trashPage,
  updateBlock,
} from '@/db/notebooks';
import type { BlockStyle, Notebook, Page } from '@/db/types';
import { docxParagraphs, paginate } from '@/export/docx';
import { usePens } from '@/hooks/use-pens';
import { usePreferences } from '@/hooks/use-preferences';
import { PinSetupSheet, UnlockSheet } from '@/lock/lock-sheets';
import { hasPin } from '@/lock/pin';
import { LINE_GAP } from '@/paper/paper-background';
import { resolvePaper } from '@/paper/paper';
import { customSize, pageHeight, PAGE_SIZES } from '@/paper/page-size';
import { PaperPicker, type PaperScope } from '@/paper/paper-picker';
import { ShapeSheet } from '@/shapes/shape-sheet';
import { copyImage, deleteImages, importImage, imagesDirUri, imageUri } from '@/storage/images';
import { resolveSticker } from '@/stickers/catalog';
import { StickerSheet, type StickerPick } from '@/stickers/sticker-sheet';
import { colors, PAGE_WIDTH } from '@/theme';
import { AiPanel } from './ai-panel';
import { AudioRecorderSheet } from './audio-block';
import { CoverOpening } from './cover-opening';
import { ExportModal, type ExportJob } from './export-modal';
import { PageOverview } from './page-overview';
import { PageView, type Mode } from './page-view';
import { framedSize } from './photo-block';
import { PenEditor } from './pen-editor';
import { PenToolbar } from './pen-toolbar';

const AI_WIDTH = 380;
const PAGE_GAP = 28;
const TOOLBAR_SPACE = 76;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;

const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 20) / 20));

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
  const [shapesOpen, setShapesOpen] = useState(false);
  const [recording, setRecording] = useState(false);
  const [overviewOpen, setOverviewOpen] = useState(false);
  const [exportJob, setExportJob] = useState<ExportJob | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [ruler, setRuler] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [selectAllPage, setSelectAllPage] = useState<string | null>(null);
  const [pinSetup, setPinSetup] = useState(false);
  const [unlockToRemove, setUnlockToRemove] = useState(false);
  // A block added from the toolbar (sticker, tape, photo) that its page should select.
  const [focus, setFocus] = useState<{ pageId: string; blockId: string } | null>(null);
  const scrollY = useRef(0);
  const scrollX = useRef(0);
  const { prefs } = usePreferences();
  const reduceMotion = useReducedMotion();
  const animate = prefs.animations && !reduceMotion;
  // Pages present when the notebook opened; pages added later slide in.
  const [initialIds, setInitialIds] = useState<Set<string> | null>(null);
  const [paperPicker, setPaperPicker] = useState<{ mode: 'change' | 'new'; page: Page | null } | null>(null);
  const paperDefaults = { paper: prefs.defaultPaper, color: prefs.defaultPaperColor };
  const paperOf = (page: Page) => resolvePaper(page, notebook?.paper, paperDefaults);
  const viewportH = useRef(0);
  const viewportW = useRef(0);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const { pens, active, select, swapToPrevious, updatePen, addPen, removePen, movePen, eraser, setEraser, canvasTool } = usePens();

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

  // A locked notebook closes when the app goes to the background.
  useEffect(() => {
    if (!notebook?.locked) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' && router.canGoBack()) router.back();
    });
    return () => sub.remove();
  }, [notebook?.locked]);

  const available = width - (aiOpen && !focusMode ? AI_WIDTH : 0) - 48;
  const fit = Math.min(1.4, available / PAGE_WIDTH);
  const scale = fit * zoom;
  const pageW = PAGE_WIDTH * scale;

  // Pages have different heights (A4, landscape, long, imported PDF pages).
  const layout = useMemo(() => {
    const lengths = (pages ?? []).map((p) => pageHeight(p.size) * scale + PAGE_GAP);
    const offsets: number[] = [];
    let acc = 0;
    for (const l of lengths) {
      offsets.push(acc);
      acc += l;
    }
    return { lengths, offsets };
  }, [pages, scale]);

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

  const drawingOf = useCallback((page: Page) => drawings.current.get(page.id) ?? page.drawing, []);

  const pageText = useCallback(
    async (pageId: string) => {
      const fresh = await db.getFirstAsync<{ ocr_text: string }>('SELECT ocr_text FROM pages WHERE id = ?', [pageId]);
      // Reading order for the assistant: top to bottom, left to right.
      const blocks = (await listBlocks(db, pageId)).sort((a, b) => a.y - b.y || a.x - b.x);
      return [
        ...blocks.map((b) => (b.type === 'text' ? b.content : b.type === 'shape' ? (parseStyle(b.style).text ?? '') : b.ocr_text)),
        fresh?.ocr_text ?? '',
      ]
        .map((t) => t.trim())
        .filter(Boolean)
        .join('\n');
    },
    [db],
  );

  const getPageContext = useCallback(async () => {
    const page = currentPage.current;
    if (!page || !pages) return null;
    const number = pages.findIndex((p) => p.id === page.id) + 1;
    return { number, text: await pageText(page.id) };
  }, [pages, pageText]);

  const getNotebookContext = useCallback(async () => {
    if (!pages) return null;
    const parts: string[] = [];
    for (const [i, p] of pages.entries()) {
      const text = await pageText(p.id);
      if (text) parts.push(`— Sayfa ${i + 1} —\n${text}`);
    }
    return { number: 0, text: parts.join('\n\n'), label: 'tüm defter' };
  }, [pages, pageText]);

  /** Center of the part of `page` that is on screen, in page coordinates. */
  const visibleCenter = (page: Page): { x: number; y: number } => {
    const index = Math.max(0, pages?.findIndex((p) => p.id === page.id) ?? 0);
    const pageTop = TOOLBAR_SPACE + (layout.offsets[index] ?? 0);
    const centerInContent = scrollY.current + (headerHeight + viewportH.current) / 2;
    const contentW = Math.max(viewportW.current, pageW + 48);
    const pageLeft = (contentW - pageW) / 2;
    const cx = (scrollX.current + viewportW.current / 2 - pageLeft) / scale;
    return { x: Math.min(PAGE_WIDTH - 40, Math.max(40, cx || PAGE_WIDTH / 2)), y: (centerInContent - pageTop) / scale };
  };

  /** Adds a block near the middle of the visible part of the current page and selects it. */
  const placeBlock = async (input: {
    type: 'sticker' | 'tape' | 'image' | 'shape' | 'audio';
    content: string;
    w: number;
    h: number;
    rotation?: number;
    ocrText?: string;
    style?: string;
    jitter?: boolean;
  }) => {
    const page = currentPage.current;
    if (!page) return null;
    const c = visibleCenter(page);
    const ph = pageHeight(page.size);
    // A little scatter so several stickers in a row don't stack exactly.
    const jitter = () => (input.jitter === false ? 0 : (Math.random() - 0.5) * 60);
    const x = Math.min(Math.max(10, c.x - input.w / 2 + jitter()), PAGE_WIDTH - input.w - 10);
    const y = Math.min(Math.max(60, c.y - input.h / 2 + jitter()), ph - input.h - 40);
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

  const addShape = async (shape: string, style: BlockStyle, aspect: number) => {
    setShapesOpen(false);
    let w = 220;
    let h = Math.max(24, w * aspect);
    if (h > 380) {
      h = 380;
      w = Math.max(40, h / aspect);
    }
    await placeBlock({ type: 'shape', content: shape, w: Math.round(w), h: Math.round(h), style: JSON.stringify(style), jitter: false });
  };

  const addAudio = async (file: string, duration: number) => {
    setRecording(false);
    await placeBlock({ type: 'audio', content: file, w: 280, h: 58, style: JSON.stringify({ duration }), ocrText: 'Sesli not', jitter: false });
  };

  const pickPhoto = (onPicked: (asset: ImagePicker.ImagePickerAsset) => Promise<void>) => {
    ActionSheetIOS.showActionSheetWithOptions(
      { options: ['Fotoğraf arşivi', 'Fotoğraf çek', 'Vazgeç'], cancelButtonIndex: 2 },
      async (i) => {
        if (i === 2) return;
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
          await onPicked(asset);
        } catch (e) {
          Alert.alert('Fotoğraf eklenemedi', (e as Error).message);
        }
      },
    );
  };

  const addImage = () =>
    pickPhoto(async (asset) => {
      const page = currentPage.current;
      if (!page) return;
      const name = await importImage(asset.uri);
      const ph = pageHeight(page.size);
      let w = 420;
      let h = asset.width && asset.height ? Math.round((w * asset.height) / asset.width) : 300;
      if (h > ph * 0.6) {
        w = Math.round((w * ph * 0.6) / h);
        h = Math.round(ph * 0.6);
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
    });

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

  const jumpTo = (index: number) => {
    setOverviewOpen(false);
    setTimeout(() => list.current?.scrollToIndex({ index, animated: true }), 350);
  };

  const changeZoom = (next: number) => setZoom(clampZoom(next));
  // After a zoom the content size changes: bring the page you were looking at back on screen.
  const shownScale = useRef(scale);
  const keepPageAfterZoom = () => {
    if (shownScale.current === scale) return;
    shownScale.current = scale;
    const index = Math.max(0, pages?.findIndex((p) => p.id === currentPage.current?.id) ?? 0);
    list.current?.scrollToOffset({ offset: layout.offsets[index] ?? 0, animated: false });
  };

  // Two-finger pinch zooms the whole notebook; it re-renders crisply when the fingers lift.
  const pinchScale = useSharedValue(1);
  const applyPinch = (f: number) => setZoom((z) => clampZoom(z * f));
  const nativeScroll = Gesture.Native();
  const pinch = Gesture.Pinch()
    .simultaneousWithExternalGesture(nativeScroll)
    .onUpdate((e) => {
      pinchScale.value = Math.min(MAX_ZOOM / zoom, Math.max(MIN_ZOOM / zoom, e.scale));
    })
    .onEnd(() => {
      scheduleOnRN(applyPinch, pinchScale.value);
      pinchScale.value = 1;
    });
  const pinchStyle = useAnimatedStyle(() => ({ transform: [{ scale: pinchScale.value }] }));

  // MARK: Page actions

  const handwritingToText = async (page: Page) => {
    const drawing = drawingOf(page);
    if (!drawing) {
      Alert.alert('El yazısı yok', 'Bu sayfada önce kalemle bir şey yaz.');
      return;
    }
    setBusy('El yazısı okunuyor…');
    let text = '';
    try {
      text = await recognizeDrawingText(drawing);
    } finally {
      setBusy(null);
    }
    if (!text.trim()) {
      Alert.alert('Yazı bulunamadı', 'El yazısı okunamadı. Biraz daha net yazmayı dene.');
      return;
    }
    const add = async (value: string | undefined, removeInk: boolean) => {
      const content = (value ?? text).trim();
      if (!content) return;
      const lines = content.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 32)), 0);
      const bounds = await canvases.current.get(page.id)?.inkBounds();
      await addBlock(db, {
        pageId: page.id,
        type: 'text',
        x: Math.max(16, Math.min(bounds?.x ?? 90, PAGE_WIDTH - 420)),
        y: Math.max(16, bounds?.y ?? 90),
        w: 400,
        h: lines * LINE_GAP + 12,
        content,
      });
      if (removeInk) await canvases.current.get(page.id)?.clearInk();
      setBlocksVersion((v) => v + 1);
    };
    Alert.prompt(
      'El yazısından metin',
      'Düzeltip sayfaya metin olarak ekleyebilirsin.',
      [
        { text: 'Vazgeç', style: 'cancel' },
        { text: 'Ekle', onPress: (v?: string) => add(v, false) },
        { text: 'Ekle, el yazısını sil', style: 'destructive', onPress: (v?: string) => add(v, true) },
      ],
      'plain-text',
      text,
    );
  };

  const changePageSize = (page: Page) => {
    const options = [...PAGE_SIZES.map((s) => s.title), 'Vazgeç'];
    ActionSheetIOS.showActionSheetWithOptions({ title: 'Sayfa boyutu', options, cancelButtonIndex: options.length - 1 }, async (i) => {
      const size = PAGE_SIZES[i];
      if (!size) return;
      const value = size.id === 'a4' ? null : size.id;
      await setPageSize(db, page.id, value);
      setPages((ps) => ps?.map((p) => (p.id === page.id ? { ...p, size: value } : p)) ?? ps);
    });
  };

  const selectAllOn = (page: Page | null) => {
    if (!page) return;
    Haptics.selectionAsync();
    setMode('draw');
    setSelectAllPage(page.id);
  };

  const pageMenu = useCallback(
    (page: Page) => {
      const items: { title: string; run: () => void; destructive?: boolean }[] = [
        { title: 'Kâğıdı değiştir', run: () => setPaperPicker({ mode: 'change', page }) },
        { title: 'Sayfa boyutu', run: () => changePageSize(page) },
        { title: 'El yazısını metne çevir', run: () => handwritingToText(page) },
        { title: 'Her şeyi seç', run: () => selectAllOn(page) },
        {
          title: 'Sayfayı çoğalt',
          run: async () => {
            await duplicatePage(db, page.id, copyImage);
            load();
          },
        },
        {
          title: 'Başka deftere taşı',
          run: async () => {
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
          },
        },
      ];
      if (page.background) {
        items.push({
          title: 'Arka planı kaldır',
          run: async () => {
            await setPageBackground(db, page.id, null);
            deleteImages([page.background!]);
            setPages((ps) => ps?.map((p) => (p.id === page.id ? { ...p, background: null } : p)) ?? ps);
          },
        });
      }
      items.push({
        title: 'Çöp kutusuna taşı',
        destructive: true,
        run: async () => {
          await trashPage(db, page.id);
          drawings.current.delete(page.id);
          if (pages && pages.length === 1) await appendPage(db, id);
          load();
        },
      });
      const options = [...items.map((i) => i.title), 'Vazgeç'];
      ActionSheetIOS.showActionSheetWithOptions(
        { options, cancelButtonIndex: options.length - 1, destructiveButtonIndex: items.findIndex((i) => i.destructive) },
        (i) => items[i]?.run(),
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, id, load, pages],
  );

  // MARK: Notebook menu (import / export / lock)

  const importPdf = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf'], copyToCacheDirectory: true });
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return;
    setBusy('PDF sayfaları ekleniyor…');
    try {
      const images = await pdfToImages(asset.uri, imagesDirUri(), PAGE_WIDTH * 2);
      for (const img of images) {
        await appendPage(db, id, 'blank', '#ffffff', { size: customSize(img.width, img.height), background: img.file });
      }
      await load();
      Alert.alert('PDF eklendi', `${images.length} sayfa defterin sonuna eklendi. Üzerine kalemle yazabilirsin.`);
    } catch (e) {
      Alert.alert('PDF açılamadı', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const importWord = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'org.openxmlformats.wordprocessingml.document'],
      copyToCacheDirectory: true,
    });
    const asset = res.assets?.[0];
    if (res.canceled || !asset) return;
    setBusy('Word belgesi ekleniyor…');
    try {
      const xml = await readZipEntry(asset.uri, 'word/document.xml');
      const paragraphs = docxParagraphs(xml);
      while (paragraphs.length && !paragraphs[paragraphs.length - 1].trim()) paragraphs.pop();
      const chunks = paginate(paragraphs);
      for (const chunk of chunks) {
        const page = await appendPage(db, id, 'lined', null);
        const content = chunk.join('\n');
        const lines = chunk.reduce((n, p) => n + Math.max(1, Math.ceil(p.length / 60)), 0);
        await addBlock(db, { pageId: page.id, type: 'text', x: 84, y: 78, w: PAGE_WIDTH - 134, h: lines * LINE_GAP + 12, content });
      }
      await load();
      setBlocksVersion((v) => v + 1);
      Alert.alert('Belge eklendi', `${chunks.length} sayfa defterin sonuna eklendi.`);
    } catch (e) {
      Alert.alert('Belge açılamadı', (e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const importPhotoPage = () =>
    pickPhoto(async (asset) => {
      const name = await importImage(asset.uri);
      const size = asset.width && asset.height ? customSize(asset.width, asset.height) : null;
      const page = await appendPage(db, id, 'blank', '#ffffff', { size, background: name });
      setPages((ps) => (ps ? [...ps, page] : [page]));
      setTimeout(() => list.current?.scrollToEnd({ animated: true }), 300);
    });

  const exportAs = (format: 'pdf' | 'docx') => {
    if (!pages || !notebook) return;
    const current = currentPage.current;
    if (format === 'docx' || !current) {
      setExportJob({ format, pages, title: notebook.title });
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      { title: 'PDF olarak dışa aktar', options: ['Tüm defter', 'Yalnızca bu sayfa', 'Vazgeç'], cancelButtonIndex: 2 },
      (i) => {
        if (i === 0) setExportJob({ format, pages, title: notebook.title });
        if (i === 1) {
          const n = pages.findIndex((p) => p.id === current.id) + 1;
          setExportJob({ format, pages: [current], title: `${notebook.title} - sayfa ${n}` });
        }
      },
    );
  };

  const lockNotebook = async () => {
    if (!(await hasPin(db))) {
      setPinSetup(true);
      return;
    }
    await setNotebookLocked(db, id, true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    await load();
    Alert.alert('Defter kilitlendi', 'Kapağında asma kilit görünecek. Açmak için Face ID ya da PIN gerekecek.');
  };

  const notebookMenu = () => {
    const items: { title: string; run: () => void }[] = [
      { title: 'Sayfalara genel bakış', run: () => setOverviewOpen(true) },
      { title: 'PDF olarak dışa aktar', run: () => exportAs('pdf') },
      { title: 'Word (.docx) olarak dışa aktar', run: () => exportAs('docx') },
      { title: 'PDF içe aktar', run: importPdf },
      { title: 'Word belgesi içe aktar', run: importWord },
      { title: 'Fotoğrafı sayfa olarak ekle', run: importPhotoPage },
      notebook?.locked
        ? { title: 'Kilidi kaldır', run: () => setUnlockToRemove(true) }
        : { title: 'Defteri kilitle', run: lockNotebook },
      { title: 'Odak modu', run: () => setFocusMode(true) },
    ];
    const options = [...items.map((i) => i.title), 'Vazgeç'];
    ActionSheetIOS.showActionSheetWithOptions({ title: notebook?.title, options, cancelButtonIndex: options.length - 1 }, (i) =>
      items[i]?.run(),
    );
  };

  const initialIndex = Math.max(0, Math.min((initialPage ?? 1) - 1, (pages?.length ?? 1) - 1));
  const showChrome = !focusMode;

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      <Stack.Screen
        options={{
          title: notebook?.title ?? '',
          headerShown: showChrome,
          headerRight: () => (
            <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
              {notebook?.locked ? <SymbolView name="lock.fill" size={16} tintColor="#d9963b" /> : null}
              <Pressable
                onPress={() => router.push({ pathname: '/cover', params: { id } })}
                hitSlop={10}
                accessibilityLabel="Kapağı düzenle"
              >
                <SymbolView name="book.closed" size={22} tintColor={colors.tint} />
              </Pressable>
              <Pressable onPress={notebookMenu} hitSlop={10} accessibilityLabel="Defter seçenekleri">
                <SymbolView name="ellipsis.circle" size={22} tintColor={colors.tint} />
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
      <View
        style={{ flex: 1 }}
        onLayout={(e) => {
          viewportW.current = e.nativeEvent.layout.width;
          setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
        }}
      >
        <GestureDetector gesture={pinch}>
          <Animated.View style={[{ flex: 1 }, pinchStyle]}>
            <ScrollView
              horizontal
              bounces={false}
              showsHorizontalScrollIndicator={zoom > 1}
              scrollEnabled={pageW + 48 > (box.w || width)}
              contentInsetAdjustmentBehavior="never"
              onScroll={(e) => {
                scrollX.current = e.nativeEvent.contentOffset.x;
              }}
              scrollEventThrottle={64}
              contentContainerStyle={{ minWidth: '100%' }}
            >
              {pages ? (
                <GestureDetector gesture={nativeScroll}>
                  <FlatList
                    ref={list}
                    data={pages}
                    style={{ width: Math.max(box.w || width - (aiOpen ? AI_WIDTH : 0), pageW + 48), height: box.h || undefined }}
                    keyExtractor={(p) => p.id}
                    extraData={`${scale}-${mode}-${blocksVersion}-${canvasTool.kind}-${canvasTool.color}-${canvasTool.width}-${canvasTool.dash}-${canvasTool.snap}-${focus?.blockId}-${notebook?.paper}-${prefs.defaultPaper}-${prefs.defaultPaperColor}-${ruler}-${prefs.fingerDrawing}-${selectAllPage}`}
                    contentInsetAdjustmentBehavior="automatic"
                    onScroll={(e) => {
                      scrollY.current = e.nativeEvent.contentOffset.y;
                    }}
                    scrollEventThrottle={64}
                    onContentSizeChange={keepPageAfterZoom}
                    onLayout={(e) => {
                      viewportH.current = e.nativeEvent.layout.height;
                    }}
                    contentContainerStyle={{ paddingTop: showChrome ? TOOLBAR_SPACE : 24, paddingBottom: 80 }}
                    getItemLayout={(_, index) => ({
                      length: layout.lengths[index] ?? 0,
                      offset: layout.offsets[index] ?? 0,
                      index,
                    })}
                    initialScrollIndex={initialIndex}
                    windowSize={3}
                    initialNumToRender={2}
                    maxToRenderPerBatch={2}
                    removeClippedSubviews={false}
                    keyboardShouldPersistTaps="handled"
                    keyboardDismissMode="on-drag"
                    onViewableItemsChanged={onViewable}
                    viewabilityConfig={{ itemVisiblePercentThreshold: 40 }}
                    onScrollToIndexFailed={(info) => {
                      list.current?.scrollToOffset({ offset: layout.offsets[info.index] ?? 0, animated: false });
                    }}
                    renderItem={({ item, index }) => (
                      <Animated.View
                        style={{ height: layout.lengths[index] }}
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
                          fingerDrawing={prefs.fingerDrawing}
                          ruler={ruler}
                          selectAll={selectAllPage === item.id}
                          onSelectAllDone={() => setSelectAllPage(null)}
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
                        <FooterButton icon="plus" label="Yeni sayfa" onPress={addPage} />
                        <FooterButton icon="doc.badge.plus" label="Şablonla ekle" onPress={() => setPaperPicker({ mode: 'new', page: null })} />
                        <FooterButton icon="square.grid.2x2" label="Tüm sayfalar" onPress={() => setOverviewOpen(true)} />
                      </View>
                    }
                  />
                </GestureDetector>
              ) : null}
            </ScrollView>
          </Animated.View>
        </GestureDetector>

        {animate && notebook && pages && (initialPage ?? 1) === 1 ? (
          <CoverOpening notebook={notebook} width={PAGE_WIDTH * fit} top={headerHeight + TOOLBAR_SPACE} />
        ) : null}

        {showChrome ? (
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
                eraser={eraser}
                ruler={ruler}
                zoom={zoom}
                onSelect={select}
                onEditPen={setEditingPen}
                onAddPen={() => {
                  const i = addPen(active.type === 'slot' ? pens[active.index] : undefined);
                  if (i >= 0) setEditingPen(i);
                }}
                onEraser={setEraser}
                onMode={setMode}
                onUndo={() => withCurrentCanvas((c) => c.undo())}
                onRedo={() => withCurrentCanvas((c) => c.redo())}
                onAddImage={addImage}
                onStickers={() => setStickersOpen(true)}
                onShapes={() => setShapesOpen(true)}
                onAudio={() => setRecording(true)}
                onSelectAll={() => selectAllOn(currentPage.current)}
                onRuler={() => setRuler((r) => !r)}
                onZoom={changeZoom}
              />
            </ScrollView>
          </View>
        ) : (
          <Pressable
            onPress={() => setFocusMode(false)}
            accessibilityLabel="Odak modundan çık"
            style={{
              position: 'absolute',
              top: 24,
              right: 24,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 14,
              paddingVertical: 9,
              borderRadius: 18,
              backgroundColor: colors.surface,
              boxShadow: '0 3px 12px rgba(0,0,0,0.16)',
            }}
          >
            <SymbolView name="arrow.down.right.and.arrow.up.left" size={15} tintColor={colors.tint} />
            <Text style={{ color: colors.tint, fontSize: 15, fontWeight: '600' }}>Odaktan çık</Text>
          </Pressable>
        )}

        {busy ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.12)' }}>
            <View style={{ padding: 24, gap: 12, borderRadius: 18, alignItems: 'center', backgroundColor: colors.surface }}>
              <ActivityIndicator size="large" />
              <Text style={{ color: colors.label, fontSize: 16 }}>{busy}</Text>
            </View>
          </View>
        ) : null}
      </View>

      {aiOpen && showChrome ? (
        <AiPanel
          topInset={headerHeight}
          notebookId={id}
          getPageContext={getPageContext}
          getNotebookContext={getNotebookContext}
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

      <ShapeSheet
        visible={shapesOpen}
        penColor={active.type === 'slot' ? (pens[active.index]?.color ?? '#1d1d1f') : '#1d1d1f'}
        onPick={addShape}
        onClose={() => setShapesOpen(false)}
      />

      <AudioRecorderSheet visible={recording} onDone={addAudio} onClose={() => setRecording(false)} />

      <PenEditor
        pen={editingPen === null ? null : (pens[editingPen] ?? null)}
        index={editingPen ?? 0}
        count={pens.length}
        onChange={(pen) => editingPen !== null && updatePen(editingPen, pen)}
        onDuplicate={() => {
          if (editingPen === null) return;
          const i = addPen(pens[editingPen]);
          if (i >= 0) setEditingPen(i);
        }}
        onDelete={() => {
          if (editingPen === null) return;
          removePen(editingPen);
          setEditingPen(null);
        }}
        onMove={(delta) => {
          if (editingPen === null) return;
          setEditingPen(movePen(editingPen, delta));
        }}
        onClose={() => setEditingPen(null)}
      />

      {pages ? (
        <PageOverview
          visible={overviewOpen}
          notebookId={id}
          pages={pages}
          getDrawing={drawingOf}
          paperOf={paperOf}
          onJump={jumpTo}
          onChanged={load}
          onClose={() => setOverviewOpen(false)}
        />
      ) : null}

      <ExportModal job={exportJob} getDrawing={drawingOf} paperOf={paperOf} onClose={() => setExportJob(null)} />

      <PinSetupSheet
        visible={pinSetup}
        requireOld={false}
        onCancel={() => setPinSetup(false)}
        onDone={() => {
          setPinSetup(false);
          lockNotebook();
        }}
      />

      <UnlockSheet
        title={unlockToRemove ? (notebook?.title ?? '') : null}
        onCancel={() => setUnlockToRemove(false)}
        onUnlocked={async () => {
          setUnlockToRemove(false);
          await setNotebookLocked(db, id, false);
          load();
        }}
      />
    </View>
  );
}

function parseStyle(style: string | null): BlockStyle {
  try {
    return style ? (JSON.parse(style) as BlockStyle) : {};
  } catch {
    return {};
  }
}

function FooterButton({ icon, label, onPress }: { icon: 'plus' | 'doc.badge.plus' | 'square.grid.2x2'; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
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
      <SymbolView name={icon} size={18} tintColor={colors.tint} />
      <Text style={{ color: colors.tint, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
