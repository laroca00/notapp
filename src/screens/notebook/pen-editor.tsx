import { Modal, Pressable, Text, View } from 'react-native';

import { WIDTHS, type PenPreset } from '@/hooks/use-pens';
import { colors, inkColors } from '@/theme';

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
  return (
    <Modal visible={!!pen} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.15)', alignItems: 'center', paddingTop: 140 }}>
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
              {inkColors.map((c) => (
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
