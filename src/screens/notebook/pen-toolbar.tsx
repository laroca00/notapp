import * as Haptics from 'expo-haptics';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { ActionSheetIOS, Pressable, Text, View } from 'react-native';

import { defaultOpacity, MAX_PENS, type ActiveTool, type EraserSettings, type PenPreset } from '@/hooks/use-pens';
import { colors } from '@/theme';
import type { Mode } from './page-view';

type Props = {
  pens: PenPreset[];
  active: ActiveTool;
  mode: Mode;
  eraser: EraserSettings;
  ruler: boolean;
  zoom: number;
  onSelect: (tool: ActiveTool) => void;
  onEditPen: (index: number) => void;
  onAddPen: () => void;
  onEraser: (e: EraserSettings) => void;
  onMode: (mode: Mode) => void;
  onUndo: () => void;
  onRedo: () => void;
  onAddImage: () => void;
  onStickers: () => void;
  onShapes: () => void;
  onAudio: () => void;
  onSelectAll: () => void;
  onRuler: () => void;
  onZoom: (zoom: number) => void;
};

export const ZOOM_STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];

function IconButton({
  icon,
  label,
  active,
  onPress,
  onLongPress,
}: {
  icon: SFSymbol;
  label: string;
  active?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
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

const PEN_LABELS: Record<PenPreset['kind'], string> = {
  pen: 'Tükenmez',
  fountain: 'Dolma kalem',
  monoline: 'Keçeli',
  pencil: 'Kurşun kalem',
  marker: 'Fosforlu',
  watercolor: 'Suluboya',
  crayon: 'Pastel boya',
};

function PenSlot({ pen, active, onPress, onLongPress }: { pen: PenPreset; active: boolean; onPress: () => void; onLongPress: () => void }) {
  const wide = pen.kind === 'marker' || pen.kind === 'watercolor';
  const dot = Math.min(26, Math.max(8, wide ? pen.width * 0.6 : pen.width * 3.2));
  const opacity = pen.opacity ?? defaultOpacity(pen.kind);
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityLabel={`${pen.name ?? PEN_LABELS[pen.kind]} ${pen.color}`}
      accessibilityHint="Uzun basınca kalemin her ayarını değiştirirsin"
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
          borderRadius: wide ? 7 : 16,
          backgroundColor: colors.fill,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: wide ? 3 : dot / 2,
            backgroundColor: pen.color,
            opacity: Math.max(0.35, opacity),
            borderWidth: pen.color.toLowerCase() === '#ffffff' ? 1 : 0,
            borderColor: colors.separator,
          }}
        />
        {pen.dash && pen.dash !== 'solid' ? (
          <View
            style={{
              position: 'absolute',
              bottom: 2,
              width: 20,
              borderBottomWidth: 2,
              borderStyle: pen.dash === 'dotted' ? 'dotted' : 'dashed',
              borderColor: colors.label as string,
            }}
          />
        ) : null}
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

  const eraserMenu = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const options = ['Nesne silgisi (tüm çizgi)', 'Piksel silgisi (dokunduğu yer)', 'İnce', 'Orta', 'Kalın', 'Vazgeç'];
    ActionSheetIOS.showActionSheetWithOptions({ title: 'Silgi', options, cancelButtonIndex: 5 }, (i) => {
      if (i === 0) props.onEraser({ ...props.eraser, type: 'vector' });
      if (i === 1) props.onEraser({ ...props.eraser, type: 'pixel' });
      if (i >= 2 && i <= 4) props.onEraser({ ...props.eraser, width: [6, 16, 40][i - 2] });
      pick({ type: 'eraser' });
    });
  };

  const zoomIndex = ZOOM_STEPS.findIndex((z) => z >= props.zoom - 0.001);
  const zoomOut = () => props.onZoom(ZOOM_STEPS[Math.max(0, (zoomIndex === -1 ? ZOOM_STEPS.length : zoomIndex) - 1)]);
  const zoomIn = () => {
    const next = ZOOM_STEPS.find((z) => z > props.zoom + 0.001);
    if (next) props.onZoom(next);
  };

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
      {pens.length < MAX_PENS ? <IconButton icon="plus.circle" label="Kalem ekle" onPress={props.onAddPen} /> : null}
      <Divider />
      <IconButton
        icon={props.eraser.type === 'pixel' ? 'eraser.line.dashed' : 'eraser'}
        label="Silgi (uzun bas: ayarlar)"
        active={drawing && active.type === 'eraser'}
        onPress={() => pick({ type: 'eraser' })}
        onLongPress={eraserMenu}
      />
      <IconButton icon="lasso" label="Kement: seç ve taşı" active={drawing && active.type === 'lasso'} onPress={() => pick({ type: 'lasso' })} />
      <IconButton icon="cursorarrow.rays" label="Lazer işaretçi" active={drawing && active.type === 'laser'} onPress={() => pick({ type: 'laser' })} />
      <IconButton icon="ruler" label="Cetvel" active={props.ruler} onPress={props.onRuler} />
      <IconButton icon="rectangle.dashed" label="Sayfadaki her şeyi seç" onPress={props.onSelectAll} />
      <Divider />
      {/* Type mode is also where stickers, tape, shapes and photos are moved around. */}
      <IconButton icon="character.cursor.ibeam" label="Yaz ve düzenle" active={mode === 'type'} onPress={() => props.onMode(mode === 'type' ? 'draw' : 'type')} />
      <IconButton icon="square.on.circle" label="Şekil ekle" onPress={props.onShapes} />
      <IconButton icon="photo" label="Fotoğraf ekle" onPress={props.onAddImage} />
      <IconButton icon="heart.text.square" label="Sticker ekle" onPress={props.onStickers} />
      <IconButton icon="mic" label="Sesli not" onPress={props.onAudio} />
      <Divider />
      <IconButton icon="minus.magnifyingglass" label="Uzaklaştır" onPress={zoomOut} />
      <Pressable onPress={() => props.onZoom(1)} accessibilityLabel="Sayfaya sığdır" hitSlop={4} style={{ minWidth: 48, alignItems: 'center' }}>
        <Text style={{ color: colors.label, fontSize: 14, fontWeight: '600', fontVariant: ['tabular-nums'] }}>%{Math.round(props.zoom * 100)}</Text>
      </Pressable>
      <IconButton icon="plus.magnifyingglass" label="Yakınlaştır" onPress={zoomIn} />
    </View>
  );
}

function Divider() {
  return <View style={{ width: 1, height: 26, backgroundColor: colors.separator, marginHorizontal: 4 }} />;
}
