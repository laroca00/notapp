import { Image } from 'expo-image';
import { Text, View } from 'react-native';

import { parseJson, type Block, type BlockStyle, type PhotoFrame } from '@/db/types';
import { imageUri } from '@/storage/images';
import { TapeView } from '@/stickers/tape-view';

export const PHOTO_FRAMES: { id: PhotoFrame; title: string }[] = [
  { id: 'polaroid', title: 'Polaroid' },
  { id: 'tape', title: 'Bantlı' },
  { id: 'rounded', title: 'Yuvarlak köşe' },
  { id: 'none', title: 'Çerçevesiz' },
];

/** Polaroid border sizes in page points: sides/top, and the wider bottom for a caption. */
export const POLAROID = { side: 14, bottom: 58 };

/** Block size for a photo of `w`×`h` inside `frame`. */
export function framedSize(frame: PhotoFrame, w: number, h: number): { w: number; h: number } {
  return frame === 'polaroid' ? { w: w + POLAROID.side * 2, h: h + POLAROID.side + POLAROID.bottom } : { w, h };
}

export function PhotoBlock({ block }: { block: Block }) {
  const style = parseJson<BlockStyle>(block.style, {});
  const frame = style.frame ?? 'none';
  const label = block.ocr_text ? `Fotoğraf: ${block.ocr_text.slice(0, 80)}` : 'Fotoğraf';
  const photo = (radius: number) => (
    <Image
      source={{ uri: imageUri(block.content) }}
      style={{ flex: 1, borderRadius: radius }}
      contentFit="cover"
      accessibilityLabel={label}
    />
  );

  switch (frame) {
    case 'polaroid':
      return (
        <View
          style={{
            flex: 1,
            backgroundColor: '#fdfdfb',
            paddingTop: POLAROID.side,
            paddingHorizontal: POLAROID.side,
            boxShadow: '0 3px 10px rgba(0,0,0,0.22)',
            borderRadius: 2,
          }}
        >
          {photo(1)}
          <View style={{ height: POLAROID.bottom, justifyContent: 'center', paddingHorizontal: 4 }}>
            {style.caption ? (
              <Text
                numberOfLines={2}
                style={{ fontFamily: 'Noteworthy', fontSize: 20, color: '#3a3a3c', textAlign: 'center' }}
              >
                {style.caption}
              </Text>
            ) : null}
          </View>
        </View>
      );
    case 'tape':
      return (
        <View style={{ flex: 1, boxShadow: '0 2px 6px rgba(0,0,0,0.18)' }}>
          {photo(2)}
          <View style={{ position: 'absolute', left: -24, top: -6, transform: [{ rotate: '-38deg' }] }}>
            <TapeView id="pink-dots" width={90} height={26} />
          </View>
          <View style={{ position: 'absolute', right: -24, top: -6, transform: [{ rotate: '38deg' }] }}>
            <TapeView id="mint-stripes" width={90} height={26} />
          </View>
        </View>
      );
    case 'rounded':
      return <View style={{ flex: 1, borderRadius: 22, boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }}>{photo(22)}</View>;
    default:
      return photo(4);
  }
}
