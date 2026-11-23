import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';

import { WIDTHS, type PenPreset } from '@/hooks/use-pens';
import { usePreferences } from '@/hooks/use-preferences';
import { ColorPicker } from '@/pens/color-picker';
import { packColors, rememberColor } from '@/pens/packs';
import { colors } from '@/theme';

type Props = {
  pen: PenPreset | null;
  onChange: (pen: PenPreset) => void;
  onClose: () => void;
};

const KINDS: { kind: PenPreset['kind']; label: string }[] = [
  { kind: 'pen', label: 'Kalem' },
  { kind: 'pencil', label: 'Kurşun' },
  { kind: 'marker', label: 'Fosforlu' },
];

/** Every change applies immediately, so the pen is ready the moment the sheet closes. */
export function PenEditor({ pen, onChange, onClose }: Props) {
  const { prefs, update } = usePreferences();
  const [picking, setPicking] = useState(false);
  const pack = packColors(prefs.penPack);

  const close = () => {
    // Colors chosen with the picker are kept as "Özel" swatches for next time.
    if (pen && !pack.includes(pen.color)) update({ customColors: rememberColor(prefs.customColors, pen.color) });
    setPicking(false);
    onClose();
  };

  return (
    <Modal visible={!!pen} transparent animationType="fade" onRequestClose={close}>
      <Pressable onPress={close} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.15)', alignItems: 'center', paddingTop: 140 }}>
        {pen ? (
          <Pressable
            onPress={() => {}}
            style={{
              width: 380,
              gap: 18,
              padding: 20,
              borderRadius: 20,
              borderCurve: 'continuous',
              backgroundColor: colors.surface,
              boxShadow: '0 12px 40px rgba(0,0,0,0.25)',
            }}
          >
            <View style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 10, padding: 3 }}>
              {KINDS.map(({ kind, label }) => (
                <Pressable
                  key={kind}
                  onPress={() => {
                    const idx = WIDTHS[pen.kind].indexOf(pen.width as never);
                    onChange({ ...pen, kind, width: WIDTHS[kind][Math.max(0, idx === -1 ? 1 : idx)] });
                  }}
                  style={{
                    flex: 1,
                    paddingVertical: 8,
                    borderRadius: 8,
                    alignItems: 'center',
                    backgroundColor: pen.kind === kind ? colors.surface : 'transparent',
                  }}
                >
                  <Text style={{ color: colors.label, fontSize: 15, fontWeight: pen.kind === kind ? '600' : '400' }}>{label}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {pack.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => onChange({ ...pen, color: c })}
                  accessibilityLabel={`Renk ${c}`}
                  accessibilityState={{ selected: c === pen.color }}
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 22,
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
              {picking ? <ColorPicker color={pen.color} width={340} onChange={(c) => onChange({ ...pen, color: c })} /> : null}
            </View>

            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {WIDTHS[pen.kind].map((w) => (
                <Pressable
                  key={w}
                  onPress={() => onChange({ ...pen, width: w })}
                  accessibilityLabel={`Kalınlık ${w}`}
                  style={{
                    width: 72,
                    height: 48,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: pen.width === w ? colors.fill : 'transparent',
                  }}
                >
                  <View
                    style={{
                      width: 44,
                      height: Math.max(2, pen.kind === 'marker' ? w / 2.2 : w * 1.4),
                      borderRadius: 4,
                      backgroundColor: pen.color === '#ffffff' ? '#ccc' : pen.color,
                      opacity: pen.kind === 'marker' ? 0.6 : 1,
                    }}
                  />
                </Pressable>
              ))}
            </View>
          </Pressable>
        ) : null}
      </Pressable>
    </Modal>
  );
}
