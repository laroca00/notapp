import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { PencilCanvas, type PencilCanvasHandle } from 'notebook-native';

import { deleteCustomSticker, listCustomStickers } from '@/db/notebooks';
import type { CustomSticker } from '@/db/types';
import { deleteImages } from '@/storage/images';
import { colors } from '@/theme';
import { STICKER_PACKS, stickerAspect, stickerId, TAPES } from './catalog';
import { stickerFromDrawing, stickerFromPhoto } from './make';
import { StickerView } from './sticker-view';
import { TapeView } from './tape-view';

export type StickerPick = { type: 'sticker'; id: string; aspect: number } | { type: 'tape'; id: string };

type Props = {
  visible: boolean;
  /** Washi tape only makes sense on pages, not on covers. */
  allowTape?: boolean;
  onPick: (pick: StickerPick) => void;
  onClose: () => void;
};

type Tab = 'mine' | 'tape' | string;

const TILE = 92;
const DRAW_COLORS = ['#1d1d1f', '#ff6b8b', '#ffb03a', '#4caf7a', '#4f8fdb', '#9c6ade'];

export function StickerSheet({ visible, allowTape = true, onPick, onClose }: Props) {
  const db = useSQLiteContext();
  const [tab, setTab] = useState<Tab>(STICKER_PACKS[0].id);
  const [mine, setMine] = useState<CustomSticker[]>([]);
  const [busy, setBusy] = useState(false);
  const [drawing, setDrawing] = useState(false);

  const loadMine = useCallback(() => listCustomStickers(db).then(setMine), [db]);

  useEffect(() => {
    if (visible) loadMine();
  }, [visible, loadMine]);

  const pick = (p: StickerPick) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPick(p);
  };

  const fromPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    setBusy(true);
    try {
      const made = await stickerFromPhoto(db, asset.uri);
      await loadMine();
      pick({ type: 'sticker', ...made });
    } catch (e) {
      Alert.alert('Sticker yapılamadı', (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const removeMine = (s: CustomSticker) => {
    Alert.alert('Sticker silinsin mi?', 'Sayfalara yapıştırdıkların yerinde kalır.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Sil',
        style: 'destructive',
        onPress: async () => {
          const file = await deleteCustomSticker(db, s.id);
          if (file) deleteImages([file]);
          loadMine();
        },
      },
    ]);
  };

  const tabs: { id: Tab; title: string; icon: SFSymbol }[] = [
    { id: 'mine', title: 'Benim', icon: 'person.crop.circle.fill' },
    ...STICKER_PACKS.map((p) => ({ id: p.id, title: p.title, icon: p.icon })),
    ...(allowTape ? [{ id: 'tape' as Tab, title: 'Bant', icon: 'bandage.fill' as SFSymbol }] : []),
  ];

  return (
    <Modal visible={visible} presentationStyle="pageSheet" animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: 18, paddingBottom: 10 }}>
          <Text style={{ flex: 1, fontSize: 22, fontWeight: '700', color: colors.label }}>Stickerlar</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Kapat">
            <SymbolView name="xmark.circle.fill" size={28} tintColor={colors.tertiaryLabel} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
          contentContainerStyle={{ paddingHorizontal: 14, gap: 8, paddingBottom: 12 }}
        >
          {tabs.map((t) => {
            const on = t.id === tab;
            return (
              <Pressable
                key={t.id}
                onPress={() => setTab(t.id)}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 6,
                  paddingHorizontal: 14,
                  paddingVertical: 8,
                  borderRadius: 18,
                  borderCurve: 'continuous',
                  backgroundColor: on ? colors.tint : colors.surface,
                }}
              >
                <SymbolView name={t.icon} size={15} tintColor={on ? '#fff' : colors.secondaryLabel} />
                <Text style={{ color: on ? '#fff' : colors.label, fontSize: 15, fontWeight: on ? '600' : '400' }}>
                  {t.title}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 40 }}>
          {tab === 'mine' ? (
            <Grid>
              <ActionTile icon="person.and.background.dotted" label="Fotoğraftan" onPress={fromPhoto} />
              <ActionTile icon="scribble.variable" label="Kendin çiz" onPress={() => setDrawing(true)} />
              {mine.map((s) => {
                const id = `custom:${s.file}`;
                return (
                  <Tile key={s.id} onPress={() => pick({ type: 'sticker', id, aspect: 1 })} onLongPress={() => removeMine(s)}>
                    <StickerView id={id} width={TILE - 18} />
                  </Tile>
                );
              })}
            </Grid>
          ) : tab === 'tape' ? (
            <View style={{ gap: 14 }}>
              {TAPES.map((t) => (
                <Pressable
                  key={t.id}
                  onPress={() => pick({ type: 'tape', id: t.id })}
                  accessibilityLabel={t.title}
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 16, opacity: pressed ? 0.6 : 1 })}
                >
                  <TapeView id={t.id} width={260} height={38} />
                  <Text style={{ color: colors.secondaryLabel, fontSize: 15 }}>{t.title}</Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Grid>
              {(STICKER_PACKS.find((p) => p.id === tab)?.stickers ?? []).map((s, i) => {
                const id = stickerId(tab, i);
                const aspect = stickerAspect(id);
                const wide = s.kind === 'label';
                return (
                  <Tile key={id} wide={wide} onPress={() => pick({ type: 'sticker', id, aspect })}>
                    <StickerView id={id} width={wide ? TILE * 2 - 10 : TILE - 18} height={wide ? (TILE * 2 - 10) * aspect : undefined} />
                  </Tile>
                );
              })}
            </Grid>
          )}
        </ScrollView>

        {busy ? (
          <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.2)' }}>
            <View style={{ padding: 24, borderRadius: 18, backgroundColor: colors.surface, alignItems: 'center', gap: 12 }}>
              <ActivityIndicator />
              <Text style={{ color: colors.label }}>Sticker hazırlanıyor…</Text>
            </View>
          </View>
        ) : null}

        <DrawSticker
          visible={drawing}
          onClose={() => setDrawing(false)}
          onSave={async (data) => {
            setDrawing(false);
            setBusy(true);
            try {
              const made = await stickerFromDrawing(db, data);
              await loadMine();
              pick({ type: 'sticker', ...made });
            } catch (e) {
              Alert.alert('Sticker yapılamadı', (e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </Modal>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{children}</View>;
}

function Tile(props: { children: React.ReactNode; wide?: boolean; onPress: () => void; onLongPress?: () => void }) {
  return (
    <Pressable
      onPress={props.onPress}
      onLongPress={props.onLongPress}
      style={({ pressed }) => ({
        width: props.wide ? TILE * 2 + 10 : TILE,
        height: TILE,
        borderRadius: 18,
        borderCurve: 'continuous',
        backgroundColor: colors.surface,
        alignItems: 'center',
        justifyContent: 'center',
        transform: [{ scale: pressed ? 0.92 : 1 }],
      })}
    >
      {props.children}
    </Pressable>
  );
}

function ActionTile({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Tile onPress={onPress}>
      <View style={{ alignItems: 'center', gap: 6 }}>
        <SymbolView name={icon} size={28} tintColor={colors.tint} />
        <Text style={{ color: colors.tint, fontSize: 12, fontWeight: '600' }}>{label}</Text>
      </View>
    </Tile>
  );
}

/** A small square canvas for drawing a sticker. Finger drawing is allowed here. */
function DrawSticker({ visible, onClose, onSave }: { visible: boolean; onClose: () => void; onSave: (drawing: string) => void }) {
  const canvas = useRef<PencilCanvasHandle>(null);
  const [color, setColor] = useState(DRAW_COLORS[0]);
  const [width, setWidth] = useState(8);
  const [key, setKey] = useState(0);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' }}>
        <View style={{ padding: 18, gap: 14, borderRadius: 24, borderCurve: 'continuous', backgroundColor: colors.surface }}>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.label }}>Sticker çiz</Text>
          <View
            style={{
              width: 380,
              height: 380,
              borderRadius: 16,
              overflow: 'hidden',
              backgroundColor: '#fff',
              borderWidth: 1,
              borderColor: colors.separator,
            }}
          >
            <PencilCanvas
              ref={canvas}
              style={{ flex: 1 }}
              page={{ key: `sticker-${key}`, drawing: null }}
              pageSize={{ width: 380, height: 380 }}
              tool={{ kind: 'pen', color, width }}
              fingerDrawing
            />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {DRAW_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setColor(c)}
                accessibilityLabel={`Renk ${c}`}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: c,
                  borderWidth: c === color ? 3 : 0,
                  borderColor: colors.tint,
                }}
              />
            ))}
            <View style={{ flex: 1 }} />
            {[4, 8, 14].map((w) => (
              <Pressable
                key={w}
                onPress={() => setWidth(w)}
                accessibilityLabel={`Kalınlık ${w}`}
                style={{ width: 30, height: 30, alignItems: 'center', justifyContent: 'center' }}
              >
                <View style={{ width: w + 4, height: w + 4, borderRadius: 20, backgroundColor: w === width ? colors.tint : colors.tertiaryLabel }} />
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <SheetButton label="Vazgeç" onPress={onClose} />
            <SheetButton label="Temizle" onPress={() => setKey((k) => k + 1)} />
            <SheetButton
              label="Sticker yap"
              primary
              onPress={async () => {
                const data = await canvas.current?.getDrawing();
                if (data) onSave(data);
              }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

function SheetButton({ label, primary, onPress }: { label: string; primary?: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        paddingVertical: 12,
        borderRadius: 12,
        borderCurve: 'continuous',
        alignItems: 'center',
        backgroundColor: primary ? colors.tint : colors.fill,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: primary ? '#fff' : colors.label, fontSize: 16, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}
