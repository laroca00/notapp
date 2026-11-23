import type { ReactElement } from 'react';
import { FlatList, useColorScheme, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { NotebookSummary } from '@/db/types';

type Props = {
  notebooks: NotebookSummary[];
  width: number;
  bottomInset: number;
  empty?: ReactElement;
  header?: ReactElement;
  renderCover: (nb: NotebookSummary, coverWidth: number, tilt: number) => ReactElement;
};

const PAD = 40;
const GAP = 26;
const COVER = 150;

/** Small, stable tilt per notebook so the shelf looks lived-in, not gridded. */
function tiltFor(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const t = (Math.abs(h) % 5) - 2; // -2…2
  return t === 0 || Math.abs(h) % 3 === 0 ? 0 : t * 0.8;
}

/** Notebooks standing on wooden shelves. */
export function ShelfView({ notebooks, width, bottomInset, empty, header, renderCover }: Props) {
  const dark = useColorScheme() === 'dark';
  const perRow = Math.max(2, Math.floor((width - PAD * 2 + GAP) / (COVER + GAP)));
  const coverWidth = Math.floor((width - PAD * 2 - GAP * (perRow - 1)) / perRow);
  const rows: NotebookSummary[][] = [];
  for (let i = 0; i < notebooks.length; i += perRow) rows.push(notebooks.slice(i, i + perRow));

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row[0].id}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: dark ? '#221d1a' : '#f5ede3' }}
      contentContainerStyle={{ paddingTop: 24, paddingBottom: bottomInset }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      renderItem={({ item: row }) => (
        <View style={{ marginBottom: 34 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: GAP, paddingHorizontal: PAD, zIndex: 1 }}>
            {row.map((nb) => (
              <View key={nb.id}>{renderCover(nb, coverWidth, tiltFor(nb.id))}</View>
            ))}
          </View>
          <Plank width={width} dark={dark} />
        </View>
      )}
    />
  );
}

function Plank({ width, dark }: { width: number; dark: boolean }) {
  const top = dark ? '#6b4e3a' : '#c99a6b';
  const front = dark ? '#4e3627' : '#a87849';
  return (
    <View style={{ marginTop: -2, marginHorizontal: 18, boxShadow: '0 10px 14px rgba(60,35,15,0.22)', borderRadius: 4 }}>
      <Svg width={width - 36} height={26}>
        <Defs>
          <LinearGradient id="plankTop" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={top} stopOpacity={0.85} />
            <Stop offset="1" stopColor={top} />
          </LinearGradient>
          <LinearGradient id="plankFront" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={front} />
            <Stop offset="1" stopColor={front} stopOpacity={0.9} />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={width - 36} height={12} rx={3} fill="url(#plankTop)" />
        <Rect x={0} y={10} width={width - 36} height={16} rx={3} fill="url(#plankFront)" />
        {/* wood grain */}
        <Rect x={0} y={16} width={width - 36} height={1} fill="#000" opacity={0.08} />
        <Rect x={0} y={21} width={width - 36} height={1} fill="#fff" opacity={0.08} />
      </Svg>
    </View>
  );
}
