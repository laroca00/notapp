import { Directory, File, Paths } from 'expo-file-system';
import { Image } from 'expo-image';
import * as Haptics from 'expo-haptics';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { drawingImage } from 'notebook-native';

import { appendPage, duplicatePage, reorderPage, trashPage } from '@/db/notebooks';
import type { Page, PaperKind } from '@/db/types';
import { pageHeight } from '@/paper/page-size';
import { copyImage, imageUri } from '@/storage/images';
import { colors, PAGE_WIDTH } from '@/theme';

type Props = {
  visible: boolean;
  notebookId: string;
  pages: Page[];
  getDrawing: (page: Page) => string | null;
  paperOf: (page: Page) => { kind: PaperKind; color: string };
  onJump: (index: number) => void;
  /** Pages were added, moved or removed: reload them. */
  onChanged: () => void;
  onClose: () => void;
};

const THUMB_W = 150;

/** Every page at a glance: jump to one, reorder, duplicate or trash. */
export function PageOverview(props: Props) {
  const { visible, pages } = props;
  const db = useSQLiteContext();
  const [selected, setSelected] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  // Ink thumbnails, rendered natively each time the overview opens.
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    (async () => {
      const dir = new Directory(Paths.cache, 'thumbs');
      if (!dir.exists) dir.create({ intermediates: true });
      const stamp = Date.now();
      for (const p of pages) {
        const drawing = props.getDrawing(p);
        if (!drawing || !alive) continue;
        try {
          const file = new File(dir, `${p.id}-${stamp}.png`);
          await drawingImage(drawing, file.uri, PAGE_WIDTH, pageHeight(p.size), (THUMB_W / PAGE_WIDTH) * 2);
          if (alive) setThumbs((t) => ({ ...t, [p.id]: file.uri }));
        } catch {
          // A missing thumbnail just shows the paper.
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, pages]);

  const index = pages.findIndex((p) => p.id === selected);
  const sel = index >= 0 ? pages[index] : null;

  const move = async (delta: -1 | 1) => {
    if (!sel) return;
    Haptics.selectionAsync();
    await reorderPage(db, sel.id, index + delta);
    props.onChanged();
  };

  const duplicate = async () => {
    if (!sel) return;
    await duplicatePage(db, sel.id, copyImage);
    props.onChanged();
  };

  const trash = () => {
    if (!sel) return;
    Alert.alert('Sayfa çöp kutusuna taşınsın mı?', '30 gün içinde Ayarlar › Çöp kutusu bölümünden geri getirebilirsin.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Çöpe at',
        style: 'destructive',
        onPress: async () => {
          await trashPage(db, sel.id);
          if (pages.length === 1) await appendPage(db, props.notebookId);
          setSelected(null);
          props.onChanged();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={props.onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 20, paddingBottom: 10 }}>
          <Text style={{ flex: 1, color: colors.label, fontSize: 22, fontWeight: '700' }}>Sayfalar</Text>
          <Pressable onPress={props.onClose} hitSlop={10}>
            <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600' }}>Bitti</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', gap: 24, padding: 24, paddingBottom: 140 }}>
          {pages.map((p, i) => {
            const paper = props.paperOf(p);
            const th = (THUMB_W * pageHeight(p.size)) / PAGE_WIDTH;
            const on = p.id === selected;
            return (
              <Pressable
                key={p.id}
                onPress={() => setSelected(on ? null : p.id)}
                onLongPress={() => props.onJump(i)}
                accessibilityLabel={`Sayfa ${i + 1}`}
                accessibilityHint="Dokun: seç. Uzun bas: sayfaya git."
                style={{ width: THUMB_W, gap: 6, alignItems: 'center' }}
              >
                <View
                  style={{
                    width: THUMB_W,
                    height: Math.min(th, THUMB_W * 2.2),
                    backgroundColor: paper.color,
                    borderRadius: 6,
                    overflow: 'hidden',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                    outlineColor: colors.tint,
                    outlineWidth: on ? 3 : 0,
                    outlineOffset: 3,
                  }}
                >
                  {p.background ? <Image source={{ uri: imageUri(p.background) }} style={{ position: 'absolute', inset: 0 }} contentFit="fill" /> : null}
                  {thumbs[p.id] ? (
                    <Image source={{ uri: thumbs[p.id] }} style={{ position: 'absolute', left: 0, top: 0, width: THUMB_W, height: th }} contentFit="fill" />
                  ) : null}
                </View>
                <Text style={{ color: on ? colors.tint : colors.secondaryLabel, fontSize: 13, fontWeight: on ? '700' : '500' }}>{i + 1}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {sel ? (
          <View
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              flexDirection: 'row',
              justifyContent: 'center',
              gap: 10,
              padding: 18,
              paddingBottom: 34,
              backgroundColor: colors.surface,
              borderTopWidth: 0.5,
              borderTopColor: colors.separator,
            }}
          >
            <Action icon="arrow.right.circle" label="Sayfaya git" onPress={() => props.onJump(index)} />
            <Action icon="chevron.left" label="Öne al" disabled={index === 0} onPress={() => move(-1)} />
            <Action icon="chevron.right" label="Geriye al" disabled={index === pages.length - 1} onPress={() => move(1)} />
            <Action icon="plus.square.on.square" label="Çoğalt" onPress={duplicate} />
            <Action icon="trash" label="Çöpe at" destructive onPress={trash} />
          </View>
        ) : null}
      </View>
    </Modal>
  );
}

function Action(props: { icon: SFSymbol; label: string; onPress: () => void; disabled?: boolean; destructive?: boolean }) {
  const tint = props.destructive ? colors.destructive : colors.tint;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 12,
        backgroundColor: colors.fill,
        opacity: props.disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <SymbolView name={props.icon} size={17} tintColor={tint} />
      <Text style={{ color: tint, fontSize: 15, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}
