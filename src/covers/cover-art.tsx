import { Image } from 'expo-image';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { memo, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import type { Tag } from '@/hooks/use-preferences';
import { imageUri } from '@/storage/images';
import { stickerAspect } from '@/stickers/catalog';
import { StickerView } from '@/stickers/sticker-view';
import { LockSticker } from '@/lock/lock-sticker';
import { coverStickers, inkOn, luminance, notebookTags, parsePattern, type CoverData } from './cover-style';
import { PatternLayer } from './pattern-layer';

export const COVER_ASPECT = 1.3;

type Props = {
  data: CoverData;
  width: number;
  /** Tag name → color, from preferences. */
  tags?: Tag[];
  /** Hide the cover stickers (the editor draws its own editable ones). */
  hideStickers?: boolean;
  children?: ReactNode;
};

/** The look of a notebook cover at any size. Everything scales with `width`. */
export const CoverArt = memo(function CoverArt({ data, width, tags, hideStickers, children }: Props) {
  const height = Math.round(width * COVER_ASPECT);
  const k = width / 200;
  const { pattern, band } = parsePattern(data.cover_pattern);
  const hasPhoto = !!data.cover_image;
  const light = luminance(data.cover_color) > 0.45;
  const { ink, soft } = inkOn(data.cover_color);
  // Patterned and photo covers carry the title on a paper label, like a real notebook.
  const labelled = hasPhoto || pattern !== 'plain';
  const noteTags = notebookTags(data)
    .map((name) => tags?.find((t) => t.name === name) ?? { name, color: '#8e8e93' })
    .slice(0, 2);

  return (
    <View style={{ width, height, boxShadow: `0 ${6 * k}px ${16 * k}px rgba(0,0,0,0.2)`, borderRadius: 14 * k }}>
      <View
        style={{
          flex: 1,
          backgroundColor: data.cover_color,
          borderRadius: 14 * k,
          borderTopLeftRadius: 4 * k,
          borderBottomLeftRadius: 4 * k,
          borderCurve: 'continuous',
          overflow: 'hidden',
        }}
      >
        {hasPhoto ? (
          <Image source={{ uri: imageUri(data.cover_image!) }} style={{ position: 'absolute', inset: 0 }} contentFit="cover" />
        ) : (
          <PatternLayer pattern={pattern} ink={light ? 'dark' : 'light'} aspect={COVER_ASPECT} />
        )}

        {/* Spine */}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 12 * k, backgroundColor: 'rgba(0,0,0,0.12)' }} />
        <View style={{ position: 'absolute', left: 12 * k, top: 0, bottom: 0, width: 1.5 * k, backgroundColor: 'rgba(255,255,255,0.25)' }} />

        {band ? (
          <View
            style={{
              position: 'absolute',
              right: 22 * k,
              top: 0,
              bottom: 0,
              width: 9 * k,
              backgroundColor: 'rgba(30,24,26,0.78)',
              borderLeftWidth: 1.5 * k,
              borderLeftColor: 'rgba(255,255,255,0.22)',
            }}
          />
        ) : null}

        <View style={{ flex: 1, padding: 16 * k, paddingLeft: 24 * k, paddingRight: band ? 40 * k : 16 * k, gap: 10 * k }}>
          {data.icon ? (
            <View
              style={{
                width: 34 * k,
                height: 34 * k,
                borderRadius: 17 * k,
                backgroundColor: labelled || light ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.22)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SymbolView
                name={data.icon as SFSymbol}
                size={18 * k}
                tintColor={labelled || light ? data.cover_color : '#ffffff'}
              />
            </View>
          ) : null}

          {labelled ? (
            <View
              style={{
                marginTop: data.icon ? 0 : 18 * k,
                backgroundColor: '#fffaf2',
                borderRadius: 8 * k,
                borderCurve: 'continuous',
                paddingVertical: 10 * k,
                paddingHorizontal: 12 * k,
                gap: 4 * k,
                boxShadow: `0 ${1 * k}px ${3 * k}px rgba(0,0,0,0.15)`,
              }}
            >
              <Text numberOfLines={2} style={{ color: '#2b2326', fontSize: 17 * k, fontWeight: '700', lineHeight: 21 * k }}>
                {data.title || 'Defter adı'}
              </Text>
              {data.cover_text ? (
                <Text numberOfLines={3} style={{ color: '#6b5d61', fontSize: 12 * k, lineHeight: 16 * k }}>
                  {data.cover_text}
                </Text>
              ) : null}
            </View>
          ) : (
            <View style={{ gap: 8 * k }}>
              <Text numberOfLines={3} style={{ color: ink, fontSize: 20 * k, fontWeight: '700', lineHeight: 24 * k }}>
                {data.title || 'Defter adı'}
              </Text>
              {data.cover_text ? (
                <Text numberOfLines={6} style={{ color: soft, fontSize: 14 * k, lineHeight: 19 * k }}>
                  {data.cover_text}
                </Text>
              ) : null}
            </View>
          )}
        </View>

        {noteTags.length ? (
          <View style={{ position: 'absolute', left: 22 * k, bottom: 12 * k, flexDirection: 'row', gap: 5 * k }}>
            {noteTags.map((t) => (
              <View key={t.name} style={{ backgroundColor: t.color, borderRadius: 8 * k, paddingHorizontal: 7 * k, paddingVertical: 2 * k }}>
                <Text style={{ color: '#fff', fontSize: 11 * k, fontWeight: '700' }}>{t.name}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {hideStickers
          ? null
          : coverStickers(data).map((s, i) => {
              const size = s.size * width;
              const h = size * stickerAspect(s.sticker);
              return (
                <View
                  key={`${s.sticker}-${i}`}
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: s.x * width - size / 2,
                    top: s.y * height - h / 2,
                    transform: [{ rotate: `${s.rotation}deg` }],
                  }}
                >
                  <StickerView id={s.sticker} width={size} height={h} />
                </View>
              );
            })}

        {data.locked ? (
          // Locked notebooks wear a padlock sticker, slightly tilted like it was stuck on by hand.
          <View
            pointerEvents="none"
            accessibilityLabel="Kilitli"
            style={{ position: 'absolute', right: 10 * k, top: height * 0.42, transform: [{ rotate: '-8deg' }] }}
          >
            <LockSticker size={52 * k} animated={false} />
          </View>
        ) : null}

        {children}
      </View>
    </View>
  );
});
