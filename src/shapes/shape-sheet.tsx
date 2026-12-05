import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { Segmented } from '@/components/settings-ui';
import { ValueSlider } from '@/components/value-slider';
import type { BlockStyle, LineDash } from '@/db/types';
import { usePreferences } from '@/hooks/use-preferences';
import { packColors, withAlpha } from '@/pens/packs';
import { colors } from '@/theme';
import { SHAPE_CATEGORIES, SHAPES, type ShapeCategory } from './catalog';
import { DEFAULT_SHAPE_STYLE, ShapeView } from './shape-view';

const WIDTH = 560;
const TILE = 76;

/** Stroke color, fill, thickness and line style for shapes. */
export function ShapeStylePanel({ style, onChange }: { style: BlockStyle; onChange: (s: BlockStyle) => void }) {
  const { prefs } = usePreferences();
  const pack = packColors(prefs.penPack);
  const pastel = packColors('pastel');
  const stroke = style.stroke ?? DEFAULT_SHAPE_STYLE.stroke;
  const fills: (string | null)[] = [null, withAlpha(stroke, 0.22), stroke, ...pastel];
  return (
    <View style={{ gap: 12 }}>
      <Label text="KENAR RENGİ" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, padding: 3 }}>
        {[...pack, ...prefs.customColors].map((c, i) => (
          <Swatch key={`${c}-${i}`} color={c} on={c === stroke} onPress={() => onChange({ ...style, stroke: c })} />
        ))}
      </ScrollView>
      <Label text="DOLGU" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, padding: 3 }}>
        {fills.map((c, i) => (
          <Swatch key={`${c}-${i}`} color={c} on={(style.fill ?? null) === c} onPress={() => onChange({ ...style, fill: c })} />
        ))}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600', width: 70 }}>KALINLIK</Text>
        <ValueSlider
          value={style.strokeWidth ?? DEFAULT_SHAPE_STYLE.strokeWidth}
          min={1}
          max={16}
          width={WIDTH - 140}
          color={stroke}
          onChange={(strokeWidth) => onChange({ ...style, strokeWidth: Math.max(1, strokeWidth) })}
          accessibilityLabel="Kenar kalınlığı"
        />
      </View>
      <Segmented<LineDash>
        value={style.dash ?? 'solid'}
        onChange={(dash) => onChange({ ...style, dash })}
        options={[
          { value: 'solid', label: 'Düz' },
          { value: 'dashed', label: 'Kesikli' },
          { value: 'dotted', label: 'Noktalı' },
        ]}
      />
    </View>
  );
}

function Label({ text }: { text: string }) {
  return <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>{text}</Text>;
}

function Swatch({ color, on, onPress }: { color: string | null; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={color ? `Renk ${color}` : 'Dolgu yok'}
      accessibilityState={{ selected: on }}
      style={{
        width: 34,
        height: 34,
        borderRadius: 17,
        backgroundColor: color ?? '#ffffff',
        borderWidth: 1,
        borderColor: colors.separator,
        outlineColor: colors.tint,
        outlineWidth: on ? 3 : 0,
        outlineOffset: 2,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {color ? null : <SymbolView name="nosign" size={18} tintColor="#ff3b30" />}
    </Pressable>
  );
}

type SheetProps = {
  visible: boolean;
  /** Stroke color to start with (the current pen). */
  penColor: string;
  onPick: (shape: string, style: BlockStyle, aspect: number) => void;
  onClose: () => void;
};

/** The shape library: pick a category, set the look, tap a shape to place it. */
export function ShapeSheet({ visible, penColor, onPick, onClose }: SheetProps) {
  const [category, setCategory] = useState<ShapeCategory>('basic');
  const [style, setStyle] = useState<BlockStyle>({ ...DEFAULT_SHAPE_STYLE, stroke: penColor.slice(0, 7) });
  const shown = SHAPES.filter((s) => s.category === category);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.18)', alignItems: 'center', paddingVertical: 80 }}>
        <Pressable
          onPress={() => {}}
          style={{
            width: WIDTH,
            maxHeight: '100%',
            borderRadius: 22,
            borderCurve: 'continuous',
            backgroundColor: colors.surface,
            boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
            overflow: 'hidden',
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', padding: 18, paddingBottom: 8 }}>
            <Text style={{ flex: 1, color: colors.label, fontSize: 20, fontWeight: '700' }}>Şekiller</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Kapat">
              <SymbolView name="xmark.circle.fill" size={26} tintColor={colors.tertiaryLabel} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 4, gap: 16 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {SHAPE_CATEGORIES.map((c) => {
                const on = c.id === category;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCategory(c.id)}
                    accessibilityState={{ selected: on }}
                    style={{ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16, backgroundColor: on ? colors.tint : colors.fill }}
                  >
                    <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14, fontWeight: '600' }}>{c.title}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {shown.map((s) => {
                const tw = s.aspect > 1 ? (TILE - 18) / s.aspect : TILE - 18;
                const th = s.aspect > 1 ? TILE - 18 : (TILE - 18) * s.aspect;
                return (
                  <Pressable
                    key={s.id}
                    onPress={() => onPick(s.id, style, s.aspect)}
                    accessibilityLabel={s.title}
                    style={({ pressed }) => ({
                      width: TILE,
                      height: TILE + 18,
                      borderRadius: 12,
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 4,
                      backgroundColor: pressed ? colors.fill : 'transparent',
                    })}
                  >
                    <View style={{ width: TILE - 14, height: TILE - 14, alignItems: 'center', justifyContent: 'center' }}>
                      <ShapeView shape={s.id} width={Math.max(8, tw)} height={Math.max(8, th)} style={{ ...style, strokeWidth: Math.min(3, style.strokeWidth ?? 3) }} />
                    </View>
                    <Text numberOfLines={1} style={{ color: colors.secondaryLabel, fontSize: 11, maxWidth: TILE }}>
                      {s.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ShapeStylePanel style={style} onChange={setStyle} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

type EditorProps = {
  style: BlockStyle | null;
  onChange: (s: BlockStyle) => void;
  onClose: () => void;
};

/** Edits a placed shape: look plus the text written inside it. */
export function ShapeEditor({ style, onChange, onClose }: EditorProps) {
  return (
    <Modal visible={!!style} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.15)', alignItems: 'center', paddingTop: 120 }}>
        {style ? (
          <Pressable
            onPress={() => {}}
            style={{
              width: WIDTH,
              gap: 16,
              padding: 20,
              borderRadius: 20,
              borderCurve: 'continuous',
              backgroundColor: colors.surface,
              boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
            }}
          >
            <TextInput
              value={style.text ?? ''}
              onChangeText={(text) => onChange({ ...style, text })}
              placeholder="Şeklin içine yaz…"
              placeholderTextColor={colors.tertiaryLabel as string}
              multiline
              style={{ minHeight: 44, fontSize: 17, color: colors.label, backgroundColor: colors.fill, borderRadius: 10, padding: 10 }}
            />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600', width: 70 }}>YAZI</Text>
              <ValueSlider
                value={style.fontSize ?? 20}
                min={10}
                max={64}
                step={1}
                width={WIDTH - 140}
                onChange={(fontSize) => onChange({ ...style, fontSize })}
                accessibilityLabel="Yazı boyutu"
              />
            </View>
            <ShapeStylePanel style={style} onChange={onChange} />
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
