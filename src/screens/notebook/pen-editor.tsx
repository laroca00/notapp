import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { DashStyle, InkKind } from 'notebook-native';

import { Segmented } from '@/components/settings-ui';
import { ValueSlider } from '@/components/value-slider';
import { defaultOpacity, INK_KINDS, inkInfo, MAX_PENS, type PenPreset } from '@/hooks/use-pens';
import { usePreferences } from '@/hooks/use-preferences';
import { ColorPicker } from '@/pens/color-picker';
import { HIGHLIGHTER_COLORS, packColors, rememberColor } from '@/pens/packs';
import { colors } from '@/theme';

type Props = {
  pen: PenPreset | null;
  index: number;
  count: number;
  onChange: (pen: PenPreset) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (delta: -1 | 1) => void;
  onClose: () => void;
};

export const KIND_ICONS: Record<InkKind, SFSymbol> = {
  pen: 'pencil',
  fountain: 'pencil.and.scribble',
  monoline: 'pencil.line',
  pencil: 'pencil.tip',
  marker: 'highlighter',
  watercolor: 'paintbrush.pointed',
  crayon: 'paintbrush',
};

const WIDTH = 420;

/** Every change applies immediately, so the pen is ready the moment the sheet closes. */
export function PenEditor({ pen, index, count, onChange, onDuplicate, onDelete, onMove, onClose }: Props) {
  const { prefs, update } = usePreferences();
  const [picking, setPicking] = useState(false);
  const pack = pen?.kind === 'marker' ? HIGHLIGHTER_COLORS : packColors(prefs.penPack);

  const close = () => {
    // Colors chosen with the picker are kept as "Özel" swatches for next time.
    if (pen && !pack.includes(pen.color)) update({ customColors: rememberColor(prefs.customColors, pen.color) });
    setPicking(false);
    onClose();
  };

  const info = pen ? inkInfo(pen.kind) : INK_KINDS[0];
  const opacity = pen ? (pen.opacity ?? defaultOpacity(pen.kind)) : 1;

  return (
    <Modal visible={!!pen} transparent animationType="fade" onRequestClose={close}>
      <Pressable onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.15)', alignItems: 'center', paddingTop: 120, paddingBottom: 40 }}>
        {pen ? (
          <Pressable
            onPress={() => {}}
            style={{
              width: WIDTH,
              maxHeight: '100%',
              borderRadius: 20,
              borderCurve: 'continuous',
              backgroundColor: colors.surface,
              boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
              overflow: 'hidden',
            }}
          >
            <ScrollView contentContainerStyle={{ gap: 16, padding: 20 }} keyboardShouldPersistTaps="handled">
              <StrokePreview pen={pen} opacity={opacity} />

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {INK_KINDS.map(({ kind, label, preset }) => {
                  const on = pen.kind === kind;
                  return (
                    <Pressable
                      key={kind}
                      onPress={() => {
                        // Keep the relative thickness when switching kinds.
                        const from = inkInfo(pen.kind);
                        const to = inkInfo(kind);
                        const f = (pen.width - from.min) / (from.max - from.min);
                        const width = Number.isFinite(f) ? to.min + Math.min(1, Math.max(0, f)) * (to.max - to.min) : preset;
                        onChange({
                          ...pen,
                          kind,
                          width: Math.round(width * 2) / 2,
                          opacity: kind === 'marker' || pen.kind === 'marker' ? defaultOpacity(kind) : pen.opacity,
                        });
                      }}
                      accessibilityState={{ selected: on }}
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 6,
                        paddingVertical: 8,
                        paddingHorizontal: 12,
                        borderRadius: 10,
                        backgroundColor: on ? colors.tint : colors.fill,
                      }}
                    >
                      <SymbolView name={KIND_ICONS[kind]} size={16} tintColor={on ? '#fff' : colors.label} />
                      <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14, fontWeight: on ? '700' : '500' }}>{label}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {pack.map((c) => (
                  <Pressable
                    key={c}
                    onPress={() => onChange({ ...pen, color: c })}
                    accessibilityLabel={`Renk ${c}`}
                    accessibilityState={{ selected: c === pen.color }}
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 20,
                      backgroundColor: c,
                      borderWidth: c === '#ffffff' ? 1 : 0,
                      borderColor: colors.separator,
                      outlineColor: colors.tint,
                      outlineWidth: c === pen.color ? 3 : 0,
                      outlineOffset: 2,
                    }}
                  />
                ))}
              </View>

              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text style={{ flex: 1, color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>ÖZEL RENKLER</Text>
                  <Pressable onPress={() => setPicking((p) => !p)} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <SymbolView name={picking ? 'chevron.up' : 'paintpalette.fill'} size={15} tintColor={colors.tint} />
                    <Text style={{ color: colors.tint, fontSize: 15, fontWeight: '600' }}>{picking ? 'Kapat' : 'Renk seç'}</Text>
                  </Pressable>
                </View>
                {prefs.customColors.length ? (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, padding: 3 }}>
                    {prefs.customColors.map((c) => (
                      <Pressable
                        key={c}
                        onPress={() => onChange({ ...pen, color: c })}
                        accessibilityLabel={`Renk ${c}`}
                        style={{
                          width: 32,
                          height: 32,
                          borderRadius: 16,
                          backgroundColor: c,
                          outlineColor: colors.tint,
                          outlineWidth: c === pen.color ? 3 : 0,
                          outlineOffset: 2,
                        }}
                      />
                    ))}
                  </ScrollView>
                ) : null}
                {picking ? <ColorPicker color={pen.color} width={WIDTH - 40} onChange={(c) => onChange({ ...pen, color: c })} /> : null}
              </View>

              <SliderRow
                label="Kalınlık"
                value={`${pen.width.toFixed(1)}`}
                slider={
                  <ValueSlider
                    key={`w-${pen.kind}`}
                    value={pen.width}
                    min={info.min}
                    max={info.max}
                    width={WIDTH - 40}
                    color={pen.color}
                    onChange={(width) => onChange({ ...pen, width: Math.max(info.min, width) })}
                    accessibilityLabel="Kalınlık"
                  />
                }
              />
              <SliderRow
                label="Opaklık"
                value={`%${Math.round(opacity * 100)}`}
                slider={
                  <ValueSlider
                    value={opacity * 100}
                    min={5}
                    max={100}
                    step={1}
                    width={WIDTH - 40}
                    color={pen.color}
                    onChange={(v) => onChange({ ...pen, opacity: v / 100 })}
                    accessibilityLabel="Opaklık"
                  />
                }
              />

              <View style={{ gap: 8 }}>
                <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>ÇİZGİ</Text>
                <Segmented<DashStyle>
                  value={pen.dash ?? 'solid'}
                  onChange={(dash) => onChange({ ...pen, dash })}
                  options={[
                    { value: 'solid', label: 'Düz' },
                    { value: 'dashed', label: 'Kesikli' },
                    { value: 'dotted', label: 'Noktalı' },
                  ]}
                />
              </View>

              <View style={{ flexDirection: 'row', gap: 8 }}>
                <ActionButton icon="chevron.left" label="Sola" disabled={index === 0} onPress={() => onMove(-1)} />
                <ActionButton icon="chevron.right" label="Sağa" disabled={index >= count - 1} onPress={() => onMove(1)} />
                <ActionButton icon="plus.square.on.square" label="Çoğalt" disabled={count >= MAX_PENS} onPress={onDuplicate} />
                <ActionButton icon="trash" label="Sil" destructive disabled={count <= 1} onPress={onDelete} />
              </View>
            </ScrollView>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}

function SliderRow({ label, value, slider }: { label: string; value: string; slider: ReactNode }) {
  return (
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row' }}>
        <Text style={{ flex: 1, color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>{label.toLocaleUpperCase('tr-TR')}</Text>
        <Text style={{ color: colors.label, fontSize: 13, fontVariant: ['tabular-nums'] }}>{value}</Text>
      </View>
      {slider}
    </View>
  );
}

function ActionButton(props: { icon: SFSymbol; label: string; disabled?: boolean; destructive?: boolean; onPress: () => void }) {
  const tint = props.destructive ? colors.destructive : colors.tint;
  return (
    <Pressable
      onPress={props.onPress}
      disabled={props.disabled}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: 4,
        paddingVertical: 10,
        borderRadius: 12,
        backgroundColor: colors.fill,
        opacity: props.disabled ? 0.35 : pressed ? 0.6 : 1,
      })}
    >
      <SymbolView name={props.icon} size={18} tintColor={tint} />
      <Text style={{ color: tint, fontSize: 12, fontWeight: '600' }}>{props.label}</Text>
    </Pressable>
  );
}

function StrokePreview({ pen, opacity }: { pen: PenPreset; opacity: number }) {
  const w = Math.min(pen.width, 34);
  const dash = pen.dash === 'dashed' ? `${Math.max(6, w * 3)} ${Math.max(5, w * 2)}` : pen.dash === 'dotted' ? `0.1 ${Math.max(4, w * 1.8)}` : undefined;
  const light = pen.color.toLowerCase().startsWith('#fff');
  return (
    <View style={{ height: 80, borderRadius: 14, backgroundColor: light ? '#555' : '#fbfaf6', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={WIDTH - 60} height={70}>
        <Path
          d={`M 16 40 C 70 6, 120 72, 180 36 S 290 8, ${WIDTH - 80} 38`}
          stroke={pen.color}
          strokeWidth={w}
          strokeOpacity={opacity}
          strokeLinecap={pen.kind === 'marker' ? 'square' : 'round'}
          strokeDasharray={dash}
          fill="none"
        />
      </Svg>
    </View>
  );
}
