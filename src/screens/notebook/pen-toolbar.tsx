import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Pressable, View } from 'react-native';

import type { ActiveTool, PenPreset } from '@/hooks/use-pens';
import { colors } from '@/theme';
import type { Mode } from './page-view';

type Props = {
  pens: PenPreset[];
  active: ActiveTool;
  mode: Mode;
  onSelect: (tool: ActiveTool) => void;
  onEditPen: (index: number) => void;
  onMode: (mode: Mode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddImage: () => void;
  onStickers: () => void;
};

function IconButton({
  icon,
  label,
  active,
  onPress,
}: {
  icon: SFSymbol;
  label: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={label}
      accessibilityState={{ selected: !!active }}
      hitSlop={4}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 12,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: active ? colors.fill : 'transparent',
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <SymbolView name={icon} size={22} tintColor={active ? colors.tint : colors.label} />
    </Pressable>
  );
}

function PenSlot({ pen, active, onPress, onLongPress }: { pen: PenPreset; active: boolean; onPress: () => void; onLongPress: () => void }) {
  const dot = Math.min(26, Math.max(8, pen.kind === 'marker' ? pen.width * 0.6 : pen.width * 3.2));
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityLabel={`${pen.kind === 'marker' ? 'Fosforlu' : pen.kind === 'pencil' ? 'Kurşun kalem' : 'Kalem'} ${pen.color}`}
      accessibilityHint="Uzun basınca renk ve kalınlığı değiştirir"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        borderRadius: 22,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: active ? 2.5 : 0,
        borderColor: colors.tint,
        transform: [{ translateY: active ? -3 : 0 }, { scale: pressed ? 0.92 : 1 }],
      })}
    >
      <View
        style={{
          width: 32,
          height: 32,
          borderRadius: pen.kind === 'marker' ? 7 : 16,
          backgroundColor: colors.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: pen.kind === 'marker' ? 3 : dot / 2,
            backgroundColor: pen.color,
            opacity: pen.kind === 'marker' ? 0.7 : 1,
            borderWidth: pen.color.toLowerCase() === '#ffffff' ? 1 : 0,
            borderColor: colors.separator,
          }}
        />
      </View>
    </Pressable>
  );
}

export function PenToolbar(props: Props) {
  const { pens, active, mode } = props;
  const pick = (tool: ActiveTool) => {
    Haptics.selectionAsync();
    props.onSelect(tool);
    if (mode !== 'draw') props.onMode('draw');
  };
  const drawing = mode === 'draw';
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 22,
        borderCurve: 'continuous',
        backgroundColor: colors.surface,
        boxShadow: '0 4px 18px rgba(0,0,0,0.14)',
        alignSelf: 'center',
      }}
    >
      <IconButton icon="arrow.uturn.backward" label="Geri al" onPress={props.onUndo} />
      <IconButton icon="arrow.uturn.forward" label="Yinele" onPress={props.onRedo} />
      <Divider />
      {pens.map((pen, i) => (
        <PenSlot
          key={i}
          pen={pen}
          active={drawing && active.type === 'slot' && active.index === i}
          onPress={() => pick({ type: 'slot', index: i })}
          onLongPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            pick({ type: 'slot', index: i });
            props.onEditPen(i);
          }}
        />
      ))}
      <Divider />
      <IconButton icon="eraser" label="Silgi" active={drawing && active.type === 'eraser'} onPress={() => pick({ type: 'eraser' })} />
      <IconButton icon="lasso" label="Seç ve taşı" active={drawing && active.type === 'lasso'} onPress={() => pick({ type: 'lasso' })} />
      <Divider />
      {/* Type mode is also where stickers, tape and photos are moved around. */}
      <IconButton icon="character.cursor.ibeam" label="Yaz ve düzenle" active={mode === 'type'} onPress={() => props.onMode(mode === 'type' ? 'draw' : 'type')} />
      <IconButton icon="photo" label="Fotoğraf ekle" onPress={props.onAddImage} />
      <IconButton icon="heart.text.square" label="Sticker ekle" onPress={props.onStickers} />
    </View>
  );
}

function Divider() {
  return <View style={{ width: 1, height: 26, backgroundColor: colors.separator, marginHorizontal: 4 }} />;
}
