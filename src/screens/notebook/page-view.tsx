import { Image } from 'expo-image';
import { useSQLiteContext } from 'expo-sqlite';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import {
  PencilCanvas,
  recognizeDrawingText,
  type CanvasTool,
  type DrawingChangeEvent,
  type PencilActionEvent,
  type PencilCanvasHandle,
} from 'notebook-native';

import { addBlock, deleteBlock, listBlocks, savePageDrawing, updateBlock } from '@/db/notebooks';
import type { Block, Page } from '@/db/types';
import { deleteImages, imageUri } from '@/storage/images';
import { colors, PAGE_HEIGHT, PAGE_WIDTH, paper } from '@/theme';
import { StickerView } from '@/stickers/sticker-view';
import { TapeView } from '@/stickers/tape-view';
import { BlockFrame, type Frame } from './block-frame';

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
  onDrawingSaved: (pageId: string, drawing: string) => void;
  onNearBottom: (pageId: string) => void;
  onPencilAction: (e: PencilActionEvent) => void;
  onPageMenu: (page: Page) => void;
  registerCanvas: (pageId: string, handle: PencilCanvasHandle | null) => void;
  /** A block just added from outside (sticker, photo) that should start selected. */
  focusBlockId?: string | null;
};

const LINE_GAP = 34;
const TOP_MARGIN = 90;

function Paper() {
  const lines = [];
  for (let y = TOP_MARGIN; y < PAGE_HEIGHT - 20; y += LINE_GAP) {
    lines.push(<View key={y} style={{ position: 'absolute', left: 0, right: 0, top: y, height: 1, backgroundColor: paper.rule }} />);
  }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      {lines}
      <View style={{ position: 'absolute', top: 0, bottom: 0, left: 72, width: 1.5, backgroundColor: paper.margin }} />
    </View>
  );
}

export const PageView = memo(function PageView(props: Props) {
  const { page, pageNumber, scale, mode, tool, drawing, blocksVersion } = props;
  const db = useSQLiteContext();
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [selectedId, setSelected] = useState<string | null>(null);
  // Adopt a block focused from outside once (adjusting state during render, no effect needed).
  const [adoptedFocus, setAdoptedFocus] = useState<string | null | undefined>(null);
  if (props.focusBlockId && props.focusBlockId !== adoptedFocus) {
    setAdoptedFocus(props.focusBlockId);
    setSelected(props.focusBlockId);
  }
  // Switching back to the pen drops any block selection.
  const selected = mode === 'type' ? selectedId : null;
  const latest = useRef<{ drawing: string; ocr: string }>({ drawing: drawing ?? page.drawing ?? '', ocr: page.ocr_text });
  const ocrTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      if (nativeEvent.bottom > PAGE_HEIGHT * 0.8) props.onNearBottom(page.id);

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
    [db, page.id, props.onDrawingSaved, props.onNearBottom],
  );

  const addTextAt = async (x: number, y: number) => {
    const block = await addBlock(db, {
      pageId: page.id,
      type: 'text',
      x: Math.min(Math.max(16, x - 20), PAGE_WIDTH - 316),
      y: Math.min(Math.max(16, y - 20), PAGE_HEIGHT - 80),
      w: 300,
      h: 40,
      content: '',
    });
    setBlocks((b) => [...b, block]);
    setSelected(block.id);
  };

  const removeBlock = async (block: Block) => {
    await deleteBlock(db, block.id);
    if (block.type === 'image') deleteImages([block.content]);
    setBlocks((b) => b.filter((x) => x.id !== block.id));
    setSelected(null);
  };

  const changeFrame = (block: Block, frame: Frame) => {
    setBlocks((list) => list.map((b) => (b.id === block.id ? { ...b, ...frame } : b)));
    updateBlock(db, block.id, frame);
  };

  return (
    <View style={{ width: PAGE_WIDTH * scale, height: PAGE_HEIGHT * scale, alignSelf: 'center' }}>
      <View
        style={{
          width: PAGE_WIDTH,
          height: PAGE_HEIGHT,
          backgroundColor: paper.background,
          transformOrigin: 'top left',
          transform: [{ scale }],
          borderRadius: 4,
          boxShadow: `0 2px 10px ${paper.shadow}`,
          overflow: 'hidden',
        }}
      >
        <Paper />

        {/* Tapping empty paper in type mode starts a text box there. */}
        <Pressable
          disabled={mode !== 'type'}
          onPress={(e) => (selected ? setSelected(null) : addTextAt(e.nativeEvent.locationX, e.nativeEvent.locationY))}
          style={{ position: 'absolute', inset: 0 }}
        />

        <View pointerEvents={mode === 'type' ? 'box-none' : 'none'} style={{ position: 'absolute', inset: 0 }}>
          {blocks.map((block) => (
            <BlockFrame
              key={block.id}
              block={block}
              scale={scale}
              selected={selected === block.id}
              keepAspect={block.type === 'image' || block.type === 'sticker'}
              free={block.type !== 'text'}
              scaleContent={block.type === 'sticker' || block.type === 'tape'}
              onSelect={() => setSelected(block.id)}
              onChangeFrame={(f) => changeFrame(block, f)}
              onDelete={() => removeBlock(block)}
            >
              <BlockContent block={block} editing={selected === block.id} />
            </BlockFrame>
          ))}
        </View>

        <PencilCanvas
          style={{ position: 'absolute', inset: 0 }}
          pointerEvents={mode === 'draw' ? 'auto' : 'none'}
          ref={(h) => props.registerCanvas(page.id, h)}
          page={{ key: page.id, drawing: drawing ?? page.drawing }}
          tool={tool}
          onDrawingChange={onDrawingChange}
          onPencilAction={(e) => props.onPencilAction(e.nativeEvent)}
        />

        <Pressable
          onPress={() => props.onPageMenu(page)}
          hitSlop={10}
          accessibilityLabel={`Sayfa ${pageNumber} seçenekleri`}
          style={{ position: 'absolute', right: 24, bottom: 18, paddingHorizontal: 10, paddingVertical: 4 }}
        >
          <Text style={{ color: colors.tertiaryLabel, fontSize: 13, fontVariant: ['tabular-nums'] }}>{pageNumber}</Text>
        </Pressable>
      </View>
    </View>
  );
});

function BlockContent({ block, editing }: { block: Block; editing: boolean }) {
  switch (block.type) {
    case 'image':
      return (
        <Image
          source={{ uri: imageUri(block.content) }}
          style={{ width: '100%', height: '100%', borderRadius: 4 }}
          contentFit="cover"
          accessibilityLabel={block.ocr_text ? `Fotoğraf: ${block.ocr_text.slice(0, 80)}` : 'Fotoğraf'}
        />
      );
    case 'sticker':
      return <StickerView id={block.content} width={block.w} height={block.h} />;
    case 'tape':
      return <TapeView id={block.content} width={block.w} height={block.h} />;
    case 'text':
      return <TextBlock block={block} editing={editing} />;
  }
}

function TextBlock({ block, editing }: { block: Block; editing: boolean }) {
  const db = useSQLiteContext();
  const [text, setText] = useState(block.content);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      style={{ fontSize: 20, lineHeight: LINE_GAP, color: '#1d1d1f', padding: 6, minHeight: 40 }}
    />
  );
}
