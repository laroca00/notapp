import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { memo, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { ActionSheetIOS, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import {
  PencilCanvas,
  recognizeDrawingText,
  type CanvasTool,
  type DrawingChangeEvent,
  type PencilActionEvent,
  type PencilCanvasHandle,
} from 'notebook-native';

import {
  addBlock,
  deleteBlock,
  listBlocks,
  restackBlock,
  savePageDrawing,
  setPageBlocksLocked,
  updateBlock,
} from '@/db/notebooks';
import { parseJson, type Block, type BlockStyle, type Page, type PaperKind } from '@/db/types';
import { LINE_GAP, PaperBackground } from '@/paper/paper-background';
import { paperTones } from '@/paper/paper';
import { pageHeight as heightOf } from '@/paper/page-size';
import { usePreferences } from '@/hooks/use-preferences';
import { ShapeEditor } from '@/shapes/shape-sheet';
import { ShapeView } from '@/shapes/shape-view';
import { copyImage, deleteImages, imageUri } from '@/storage/images';
import { colors, PAGE_WIDTH, paper } from '@/theme';
import { StickerView } from '@/stickers/sticker-view';
import { TapeView } from '@/stickers/tape-view';
import { AudioBlock } from './audio-block';
import { BlockFrame, type Frame } from './block-frame';
import { PHOTO_FRAMES, PhotoBlock } from './photo-block';

export type Mode = 'draw' | 'type';

type Props = {
  page: Page;
  pageNumber: number;
  scale: number;
  mode: Mode;
  tool: CanvasTool;
  /** Latest drawing for this page if it was edited after the page list loaded. */
  drawing: string | null;
  blocksVersion: number;
  fingerDrawing: boolean;
  ruler: boolean;
  /** Show the select-all frame (move / scale / lock everything on the page). */
  selectAll: boolean;
  onSelectAllDone: () => void;
  onDrawingSaved: (pageId: string, drawing: string) => void;
  onNearBottom: (pageId: string) => void;
  onPencilAction: (e: PencilActionEvent) => void;
  onPageMenu: (page: Page) => void;
  registerCanvas: (pageId: string, handle: PencilCanvasHandle | null) => void;
  /** A block just added from outside (sticker, photo) that should start selected. */
  focusBlockId?: string | null;
  paperKind: PaperKind;
  paperColor: string;
};

type Rect = { x: number; y: number; w: number; h: number };

export const PageView = memo(function PageView(props: Props) {
  const { page, pageNumber, scale, mode, tool, drawing, blocksVersion } = props;
  const db = useSQLiteContext();
  const pageH = heightOf(page.size);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selectedId, setSelected] = useState<string | null>(null);
  const [editingShape, setEditingShape] = useState<string | null>(null);
  // Bumped when blocks are moved from outside their frames (select-all), so the frames re-mount at the new spot.
  const [frameVersion, setFrameVersion] = useState(0);
  // Adopt a block focused from outside once (adjusting state during render, no effect needed).
  const [adoptedFocus, setAdoptedFocus] = useState<string | null | undefined>(null);
  if (props.focusBlockId && props.focusBlockId !== adoptedFocus) {
    setAdoptedFocus(props.focusBlockId);
    setSelected(props.focusBlockId);
  }
  // Switching back to the pen drops any block selection.
  const selected = mode === 'type' ? selectedId : null;
  const tones = paperTones(props.paperColor);
  const reduceMotion = useReducedMotion();
  const { prefs } = usePreferences();
  const animate = prefs.animations && !reduceMotion;
  const latest = useRef<{ drawing: string; ocr: string }>({ drawing: drawing ?? page.drawing ?? '', ocr: page.ocr_text });
  const ocrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvas = useRef<PencilCanvasHandle | null>(null);

  useEffect(() => {
    listBlocks(db, page.id).then(setBlocks);
  }, [db, page.id, blocksVersion]);

  useEffect(
    () => () => {
      if (ocrTimer.current) clearTimeout(ocrTimer.current);
    },
    [],
  );

  const onDrawingChange = useCallback(
    async ({ nativeEvent }: { nativeEvent: DrawingChangeEvent }) => {
      latest.current.drawing = nativeEvent.drawing;
      props.onDrawingSaved(page.id, nativeEvent.drawing);
      await savePageDrawing(db, page.id, nativeEvent.drawing, latest.current.ocr);
      if (nativeEvent.bottom > pageH * 0.8) props.onNearBottom(page.id);

      // Handwriting recognition runs once the writer pauses.
      if (ocrTimer.current) clearTimeout(ocrTimer.current);
      ocrTimer.current = setTimeout(async () => {
        const snapshot = latest.current.drawing;
        try {
          const text = nativeEvent.isEmpty ? '' : await recognizeDrawingText(snapshot);
          if (latest.current.drawing !== snapshot) return; // a newer stroke will schedule its own run
          latest.current.ocr = text;
          await savePageDrawing(db, page.id, snapshot, text);
        } catch {
          // OCR is best-effort; the drawing itself is already saved.
        }
      }, 1500);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db, page.id, pageH, props.onDrawingSaved, props.onNearBottom],
  );

  const addTextAt = async (x: number, y: number) => {
    const block = await addBlock(db, {
      pageId: page.id,
      type: 'text',
      x: Math.min(Math.max(16, x - 20), PAGE_WIDTH - 316),
      y: Math.min(Math.max(16, y - 20), pageH - 80),
      w: 300,
      h: 40,
      content: '',
    });
    setBlocks((b) => [...b, block]);
    setSelected(block.id);
  };

  const removeBlock = async (block: Block) => {
    await deleteBlock(db, block.id);
    if (block.type === 'image' || block.type === 'audio') deleteImages([block.content]);
    setBlocks((b) => b.filter((x) => x.id !== block.id));
    setSelected(null);
  };

  const patchBlock = (block: Block, patch: Partial<Block>) => {
    setBlocks((list) => list.map((b) => (b.id === block.id ? { ...b, ...patch } : b)));
    updateBlock(db, block.id, patch);
  };

  const setStyle = (block: Block, patch: BlockStyle) => {
    const current = blocks.find((b) => b.id === block.id) ?? block;
    const style = JSON.stringify({ ...parseJson<BlockStyle>(current.style, {}), ...patch });
    patchBlock(block, { style });
  };

  const duplicate = async (block: Block) => {
    const content = block.type === 'image' || block.type === 'audio' ? await copyImage(block.content) : block.content;
    const copy = await addBlock(db, {
      pageId: page.id,
      type: block.type,
      x: Math.min(block.x + 24, PAGE_WIDTH - block.w),
      y: Math.min(block.y + 24, pageH - block.h),
      w: block.w,
      h: block.h,
      content,
      ocrText: block.ocr_text,
      rotation: block.rotation,
      style: block.style,
    });
    setBlocks((b) => [...b, copy]);
    setSelected(copy.id);
  };

  const restack = async (block: Block, front: boolean) => {
    const z = await restackBlock(db, block.id, front);
    setBlocks((list) => [...list.map((b) => (b.id === block.id ? { ...b, z } : b))].sort((a, b) => a.z - b.z));
  };

  // "…" on a selected block: arrange, duplicate, lock, plus type-specific options.
  const blockMenu = (block: Block) => {
    const items: { title: string; run: () => void; destructive?: boolean }[] = [];
    if (block.type === 'shape') items.push({ title: 'Şekli düzenle', run: () => setEditingShape(block.id) });
    if (block.type === 'image') {
      for (const f of PHOTO_FRAMES) items.push({ title: `Çerçeve: ${f.title}`, run: () => setStyle(block, { frame: f.id }) });
      items.push({
        title: 'Altyazı yaz',
        run: () => {
          const current = parseJson<BlockStyle>(block.style, {});
          Alert.prompt(
            'Altyazı',
            'Polaroidin altında görünür.',
            (caption) => setStyle(block, { caption: caption ?? '', frame: 'polaroid' }),
            'plain-text',
            current.caption ?? '',
          );
        },
      });
    }
    if (block.type === 'text') {
      const st = parseJson<BlockStyle>(block.style, {});
      items.push({ title: st.bold ? 'Kalın yazıyı kapat' : 'Kalın yaz', run: () => setStyle(block, { bold: !st.bold }) });
      items.push({
        title: st.align === 'center' ? 'Sola hizala' : 'Ortala',
        run: () => setStyle(block, { align: st.align === 'center' ? 'left' : 'center' }),
      });
    }
    items.push({ title: 'Öne getir', run: () => restack(block, true) });
    items.push({ title: 'Arkaya gönder', run: () => restack(block, false) });
    items.push({ title: 'Çoğalt', run: () => duplicate(block) });
    items.push(
      block.locked
        ? { title: 'Kilidi aç', run: () => patchBlock(block, { locked: 0 }) }
        : {
            title: 'Kilitle',
            run: () => {
              patchBlock(block, { locked: 1 });
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            },
          },
    );
    if (!block.locked) items.push({ title: 'Sil', run: () => removeBlock(block), destructive: true });
    const options = [...items.map((i) => i.title), 'Vazgeç'];
    ActionSheetIOS.showActionSheetWithOptions(
      {
        options,
        cancelButtonIndex: options.length - 1,
        destructiveButtonIndex: items.findIndex((i) => i.destructive),
      },
      (i) => items[i]?.run(),
    );
  };

  const changeFrame = (block: Block, frame: Frame) => {
    setBlocks((list) => list.map((b) => (b.id === block.id ? { ...b, ...frame } : b)));
    updateBlock(db, block.id, frame);
  };

  const editing = editingShape ? blocks.find((b) => b.id === editingShape) : null;

  return (
    <View style={{ width: PAGE_WIDTH * scale, height: pageH * scale, alignSelf: 'center' }}>
      <View
        style={{
          width: PAGE_WIDTH,
          height: pageH,
          backgroundColor: props.paperColor,
          transformOrigin: 'top left',
          transform: [{ scale }],
          borderRadius: 4,
          boxShadow: `0 2px 10px ${paper.shadow}`,
          overflow: 'hidden',
        }}
      >
        <PaperBackground kind={props.paperKind} color={props.paperColor} height={pageH} />
        {page.background ? (
          <Image
            source={{ uri: imageUri(page.background) }}
            style={{ position: 'absolute', inset: 0 }}
            contentFit="fill"
            pointerEvents="none"
          />
        ) : null}

        {/* Tapping empty paper in type mode starts a text box there. */}
        <Pressable
          disabled={mode !== 'type'}
          onPress={(e) => (selected ? setSelected(null) : addTextAt(e.nativeEvent.locationX, e.nativeEvent.locationY))}
          style={{ position: 'absolute', inset: 0 }}
        />

        <View pointerEvents={mode === 'type' && !props.selectAll ? 'box-none' : 'none'} style={{ position: 'absolute', inset: 0 }}>
          {blocks.map((block) => (
            <BlockFrame
              key={`${block.id}-${frameVersion}`}
              block={block}
              scale={scale}
              pageHeight={pageH}
              selected={selected === block.id}
              locked={!!block.locked}
              keepAspect={block.type === 'image' || block.type === 'sticker'}
              free={block.type !== 'text'}
              scaleContent={block.type === 'sticker' || block.type === 'tape' || block.type === 'shape'}
              onSelect={() => setSelected(block.id)}
              onChangeFrame={(f) => changeFrame(block, f)}
              onDelete={() => removeBlock(block)}
              onMenu={() => blockMenu(block)}
              pop={animate && block.id === props.focusBlockId}
            >
              <BlockContent block={block} editing={selected === block.id && !block.locked} darkPaper={tones.dark} />
            </BlockFrame>
          ))}
        </View>
      </View>

      <PencilCanvas
        style={{ position: 'absolute', left: 0, top: 0, width: PAGE_WIDTH * scale, height: pageH * scale }}
        pointerEvents={mode === 'draw' && !props.selectAll ? 'auto' : 'none'}
        ref={(h) => {
          canvas.current = h;
          props.registerCanvas(page.id, h);
        }}
        page={{ key: page.id, drawing: drawing ?? page.drawing }}
        pageSize={{ width: PAGE_WIDTH, height: pageH }}
        tool={tool}
        fingerDrawing={props.fingerDrawing}
        ruler={props.ruler}
        onDrawingChange={onDrawingChange}
        onPencilAction={(e) => props.onPencilAction(e.nativeEvent)}
      />

      <Pressable
        onPress={() => props.onPageMenu(page)}
        hitSlop={10}
        accessibilityLabel={`Sayfa ${pageNumber} seçenekleri`}
        style={{ position: 'absolute', right: 24 * scale, bottom: 14 * scale, paddingHorizontal: 10, paddingVertical: 4 }}
      >
        <Text style={{ color: colors.tertiaryLabel, fontSize: 13, fontVariant: ['tabular-nums'] }}>{pageNumber}</Text>
      </Pressable>

      {props.selectAll ? (
        <SelectAllOverlay
          scale={scale}
          blocks={blocks}
          canvas={canvas}
          onBlocksChanged={(next) => {
            setBlocks(next);
            setFrameVersion((v) => v + 1);
          }}
          onDone={props.onSelectAllDone}
        />
      ) : null}

      <ShapeEditor
        style={editing ? parseJson<BlockStyle>(editing.style, {}) : null}
        onChange={(style) => editing && setStyle(editing, style)}
        onClose={() => setEditingShape(null)}
      />
    </View>
  );
});

/**
 * A frame around everything on the page. Drag to move it all, pull the corner to
 * scale, or lock / delete everything at once. Locked blocks stay where they are.
 */
function SelectAllOverlay({
  scale,
  blocks,
  canvas,
  onBlocksChanged,
  onDone,
}: {
  scale: number;
  blocks: Block[];
  canvas: RefObject<PencilCanvasHandle | null>;
  onBlocksChanged: (blocks: Block[]) => void;
  onDone: () => void;
}) {
  const db = useSQLiteContext();
  const [ink, setInk] = useState<Rect | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const dx = useSharedValue(0);
  const dy = useSharedValue(0);
  const k = useSharedValue(1);
  const start = useSharedValue({ dx: 0, dy: 0, k: 1 });

  useEffect(() => {
    let alive = true;
    canvas.current
      ?.inkBounds()
      .then((b) => alive && setInk(b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null))
      .catch(() => alive && setInk(null));
    return () => {
      alive = false;
    };
  }, [canvas]);

  const movable = blocks.filter((b) => !b.locked);
  const rects: Rect[] = [...(ink ? [ink] : []), ...movable.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h }))];
  const allLocked = blocks.length > 0 && movable.length === 0;
  const box: Rect | null = rects.length
    ? (() => {
        const x0 = Math.min(...rects.map((r) => r.x)) - 12;
        const y0 = Math.min(...rects.map((r) => r.y)) - 12;
        const x1 = Math.max(...rects.map((r) => r.x + r.w)) + 12;
        const y1 = Math.max(...rects.map((r) => r.y + r.h)) + 12;
        return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      })()
    : null;

  const commit = async (mx: number, my: number, s: number) => {
    if (!box || busy) return;
    setBusy(true);
    try {
      const ox = box.x;
      const oy = box.y;
      // p' = o + s·(p − o) + d
      if (ink) await canvas.current?.transformInk([s, 0, 0, s, ox * (1 - s) + mx, oy * (1 - s) + my]);
      const next = blocks.map((b) => {
        if (b.locked) return b;
        return { ...b, x: ox + (b.x - ox) * s + mx, y: oy + (b.y - oy) * s + my, w: b.w * s, h: b.h * s };
      });
      for (const b of next) {
        if (!b.locked) await updateBlock(db, b.id, { x: b.x, y: b.y, w: b.w, h: b.h });
      }
      onBlocksChanged(next);
      setInk((r) => (r ? { x: ox + (r.x - ox) * s + mx, y: oy + (r.y - oy) * s + my, w: r.w * s, h: r.h * s } : r));
    } finally {
      dx.value = 0;
      dy.value = 0;
      k.value = 1;
      setBusy(false);
    }
  };

  const pan = Gesture.Pan()
    .onBegin(() => {
      start.value = { dx: dx.value, dy: dy.value, k: k.value };
    })
    .onUpdate((e) => {
      dx.value = start.value.dx + e.translationX / scale;
      dy.value = start.value.dy + e.translationY / scale;
    })
    .onEnd(() => {
      scheduleOnRN(commit, dx.value, dy.value, k.value);
    });

  const bw = box?.w ?? 1;
  const grow = Gesture.Pan()
    .onBegin(() => {
      start.value = { dx: dx.value, dy: dy.value, k: k.value };
    })
    .onUpdate((e) => {
      k.value = Math.min(4, Math.max(0.2, start.value.k + e.translationX / scale / bw));
    })
    .onEnd(() => {
      scheduleOnRN(commit, dx.value, dy.value, k.value);
    });

  const frameStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dx.value * scale }, { translateY: dy.value * scale }],
    width: bw * k.value * scale,
    height: (box?.h ?? 1) * k.value * scale,
  }));

  const lockAll = async (locked: boolean) => {
    const page = blocks[0]?.page_id;
    if (page) await setPageBlocksLocked(db, page, locked);
    onBlocksChanged(blocks.map((b) => ({ ...b, locked: locked ? 1 : 0 })));
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const deleteAll = () => {
    Alert.alert('Sayfadaki her şey silinsin mi?', 'Yazılar ve kilitli olmayan bloklar silinir. Geri al ile mürekkebi geri getirebilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          await canvas.current?.clearInk();
          for (const b of movable) await deleteBlock(db, b.id);
          deleteImages(movable.filter((b) => b.type === 'image' || b.type === 'audio').map((b) => b.content));
          onBlocksChanged(blocks.filter((b) => b.locked));
          onDone();
        },
      },
    ]);
  };

  return (
    <View style={{ position: 'absolute', inset: 0 }}>
      <Pressable style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(10,132,255,0.04)' }} onPress={onDone} />
      {box ? (
        <Animated.View style={[{ position: 'absolute', left: box.x * scale, top: box.y * scale }, frameStyle]}>
          <GestureDetector gesture={pan}>
            <View
              accessibilityLabel="Seçimi taşı"
              style={{
                flex: 1,
                borderWidth: 2,
                borderColor: colors.tint,
                borderStyle: 'dashed',
                borderRadius: 8,
                backgroundColor: 'rgba(10,132,255,0.07)',
              }}
            />
          </GestureDetector>
          <GestureDetector gesture={grow}>
            <View
              hitSlop={14}
              accessibilityLabel="Seçimi büyüt veya küçült"
              style={{
                position: 'absolute',
                right: -14,
                bottom: -14,
                width: 28,
                height: 28,
                borderRadius: 14,
                backgroundColor: '#fff',
                borderWidth: 2,
                borderColor: colors.tint,
              }}
            />
          </GestureDetector>
        </Animated.View>
      ) : null}
      <View
        style={{
          position: 'absolute',
          top: box ? Math.max(8, box.y * scale - 58) : 16,
          alignSelf: 'center',
          flexDirection: 'row',
          gap: 4,
          padding: 6,
          borderRadius: 16,
          backgroundColor: colors.surface,
          boxShadow: '0 4px 18px rgba(0,0,0,0.18)',
        }}
      >
        {box || blocks.length ? null : <BarText text="Sayfa boş" />}
        <BarButton icon={allLocked ? 'lock.open' : 'lock'} label={allLocked ? 'Kilidi aç' : 'Kilitle'} onPress={() => lockAll(!allLocked)} disabled={!blocks.length} />
        <BarButton icon="trash" label="Hepsini sil" destructive onPress={deleteAll} disabled={!box} />
        <BarButton icon="checkmark" label="Bitti" onPress={onDone} />
      </View>
    </View>
  );
}

function BarText({ text }: { text: string }) {
  return <Text style={{ color: colors.secondaryLabel, fontSize: 14, alignSelf: 'center', paddingHorizontal: 8 }}>{text}</Text>;
}

function BarButton(props: { icon: SFSymbol; label: string; onPress: () => void; destructive?: boolean; disabled?: boolean }) {
  const tint = props.destructive ? colors.destructive : colors.tint;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 11,
        opacity: props.disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <SymbolView name={props.icon} size={16} tintColor={tint} />
      <Text style={{ color: tint, fontSize: 15, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}

export function BlockContent({ block, editing, darkPaper }: { block: Block; editing: boolean; darkPaper: boolean }) {
  switch (block.type) {
    case 'image':
      return <PhotoBlock block={block} />;
    case 'sticker':
      return <StickerView id={block.content} width={block.w} height={block.h} />;
    case 'tape':
      return <TapeView id={block.content} width={block.w} height={block.h} />;
    case 'shape':
      return <ShapeView shape={block.content} width={block.w} height={block.h} style={parseJson<BlockStyle>(block.style, {})} />;
    case 'audio':
      return <AudioBlock block={block} />;
    case 'text':
      return <TextBlock block={block} editing={editing} darkPaper={darkPaper} />;
  }
}

function TextBlock({ block, editing, darkPaper }: { block: Block; editing: boolean; darkPaper: boolean }) {
  const db = useSQLiteContext();
  const [text, setText] = useState(block.content);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const style = parseJson<BlockStyle>(block.style, {});

  const change = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => updateBlock(db, block.id, { content: value }), 400);
  };

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <TextInput
      value={text}
      onChangeText={change}
      onBlur={() => updateBlock(db, block.id, { content: text })}
      editable={editing}
      autoFocus={editing && !block.content}
      multiline
      scrollEnabled={false}
      placeholder={editing ? 'Yaz…' : undefined}
      placeholderTextColor="#9aa0a6"
      style={{
        fontSize: 20,
        lineHeight: LINE_GAP,
        color: style.color ?? (darkPaper ? '#f2f2f7' : '#1d1d1f'),
        fontWeight: style.bold ? '700' : '400',
        textAlign: style.align ?? 'left',
        padding: 6,
        minHeight: 40,
      }}
    />
  );
}
