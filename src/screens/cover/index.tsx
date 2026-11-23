import * as ImagePicker from 'expo-image-picker';
import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';

import { CoverArt, COVER_ASPECT } from '@/covers/cover-art';
import { COVER_ICONS, COVER_PATTERNS, formatPattern, luminance, parsePattern, type PatternId } from '@/covers/cover-style';
import { EditableCoverSticker } from '@/covers/editable-sticker';
import { PatternLayer } from '@/covers/pattern-layer';
import { createNotebook, getNotebook, updateNotebook } from '@/db/notebooks';
import { parseJson, type CoverSticker, type PaperKind } from '@/db/types';
import { PAPER_KINDS } from '@/paper/paper';
import { usePreferences } from '@/hooks/use-preferences';
import { deleteImages, importImage } from '@/storage/images';
import { StickerSheet } from '@/stickers/sticker-sheet';
import { colors, coverColors } from '@/theme';

const PREVIEW = 250;

/** Cover stickers get a stable key while editing so removing one doesn't shift the others. */
type Keyed = CoverSticker & { k: string };
const keyed = (s: CoverSticker): Keyed => ({ ...s, k: Math.random().toString(36).slice(2) });
const TAG_COLORS = ['#7aa6d8', '#e59bb4', '#e8b45c', '#8cc5a0', '#b39ddb', '#f28b82', '#80cbc4', '#a1887f'];

export function CoverEditor({ id }: { id?: string }) {
  const db = useSQLiteContext();
  const { prefs, update } = usePreferences();
  const [title, setTitle] = useState('');
  const [coverText, setCoverText] = useState('');
  const [coverColor, setCoverColor] = useState(coverColors[0]);
  const [pattern, setPattern] = useState<PatternId>('plain');
  const [band, setBand] = useState(false);
  const [image, setImage] = useState<string | null>(null);
  const [icon, setIcon] = useState<string | null>(null);
  const [stickers, setStickers] = useState<Keyed[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [paper, setPaper] = useState<PaperKind | null>(null);
  const [stickersOpen, setStickersOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  // Photo files picked in this session; whichever isn't kept gets deleted.
  const originalImage = useRef<string | null>(null);
  const pickedImages = useRef<string[]>([]);

  useEffect(() => {
    if (!id) return;
    getNotebook(db, id).then((nb) => {
      if (!nb) return;
      const p = parsePattern(nb.cover_pattern);
      setTitle(nb.title);
      setCoverText(nb.cover_text);
      setCoverColor(nb.cover_color);
      setPattern(p.pattern);
      setBand(p.band);
      setImage(nb.cover_image);
      originalImage.current = nb.cover_image;
      setIcon(nb.icon);
      setStickers(parseJson<CoverSticker[]>(nb.cover_stickers, []).map(keyed));
      setTags(parseJson<string[]>(nb.tags, []));
      setPaper(nb.paper);
    });
  }, [db, id]);

  const cleanupImages = (kept: string | null) => {
    const unused = [...pickedImages.current, originalImage.current].filter((f): f is string => !!f && f !== kept);
    deleteImages(unused);
  };

  const cancel = () => {
    deleteImages(pickedImages.current);
    router.back();
  };

  const save = async () => {
    setSaving(true);
    try {
      const input = {
        title,
        coverText,
        coverColor,
        coverPattern: formatPattern(pattern, band),
        coverImage: image,
        coverStickers: stickers.map(({ k: _k, ...s }) => s),
        icon,
        tags,
        paper,
      };
      if (id) {
        await updateNotebook(db, id, input);
        cleanupImages(image);
        router.back();
      } else {
        const newId = await createNotebook(db, input);
        cleanupImages(image);
        router.replace(`/notebook/${newId}`);
      }
    } catch (e) {
      setSaving(false);
      Alert.alert('Kaydedilemedi', (e as Error).message);
    }
  };

  const pickPhoto = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85, allowsEditing: true, aspect: [10, 13] });
    const asset = result.assets?.[0];
    if (result.canceled || !asset) return;
    const name = await importImage(asset.uri);
    pickedImages.current.push(name);
    setImage(name);
  };

  const addTag = () => {
    Alert.prompt('Yeni etiket', 'Örn. Okul, Günlük, Tarifler', (text) => {
      const name = text?.trim();
      if (!name) return;
      if (!prefs.tags.some((t) => t.name === name)) {
        update({ tags: [...prefs.tags, { name, color: TAG_COLORS[prefs.tags.length % TAG_COLORS.length] }] });
      }
      setTags((t) => (t.includes(name) ? t : [...t, name]));
    });
  };

  const preview = {
    title,
    cover_text: coverText,
    cover_color: coverColor,
    cover_pattern: formatPattern(pattern, band),
    cover_image: image,
    cover_stickers: null,
    icon,
    tags: tags.length ? JSON.stringify(tags) : null,
  };
  const previewH = Math.round(PREVIEW * COVER_ASPECT);

  return (
    <>
      <Stack.Screen
        options={{
          title: id ? 'Kapağı düzenle' : 'Yeni defter',
          headerLeft: () => (
            <Pressable onPress={cancel} hitSlop={10}>
              <Text style={{ color: colors.tint, fontSize: 17 }}>Vazgeç</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable onPress={save} disabled={saving} hitSlop={10} testID="cover-save">
              <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600', opacity: saving ? 0.4 : 1 }}>
                {id ? 'Kaydet' : 'Oluştur'}
              </Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 24, gap: 28, flexDirection: 'row', flexWrap: 'wrap' }}
      >
        <View style={{ gap: 12, alignItems: 'center' }}>
          <CoverArt data={preview} width={PREVIEW} tags={prefs.tags} hideStickers>
            {stickers.map((s) => (
              <EditableCoverSticker
                key={s.k}
                sticker={s}
                width={PREVIEW}
                height={previewH}
                onChange={(next) => setStickers((list) => list.map((x) => (x.k === s.k ? { ...next, k: s.k } : x)))}
                onRemove={() => setStickers((list) => list.filter((x) => x.k !== s.k))}
              />
            ))}
          </CoverArt>
          <Pill icon="heart.text.square" label="Sticker ekle" onPress={() => setStickersOpen(true)} />
          {stickers.length ? (
            <Text style={{ color: colors.secondaryLabel, fontSize: 12, width: PREVIEW, textAlign: 'center' }}>
              Sürükle · iki parmakla büyüt ve döndür · kaldırmak için uzun bas
            </Text>
          ) : null}
        </View>

        <View style={{ flex: 1, minWidth: 300, gap: 22 }}>
          <Field label="Ad">
            <TextInput
              value={title}
              onChangeText={setTitle}
              testID="cover-title"
              placeholder="Örn. Kimya 11"
              placeholderTextColor={colors.tertiaryLabel}
              autoFocus={!id}
              returnKeyType="next"
              style={inputStyle}
            />
          </Field>
          <Field label="Kapak yazısı">
            <TextInput
              value={coverText}
              onChangeText={setCoverText}
              testID="cover-text"
              placeholder="Bu defterde ne olduğunu yaz: konular, dönem, ders…"
              placeholderTextColor={colors.tertiaryLabel}
              multiline
              style={[inputStyle, { minHeight: 90, textAlignVertical: 'top' }]}
            />
          </Field>

          <Field label="Renk">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {coverColors.map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCoverColor(c)}
                  accessibilityLabel={`Renk ${c}`}
                  accessibilityState={{ selected: c === coverColor }}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: c,
                    borderWidth: luminance(c) > 0.7 ? 1 : 0,
                    borderColor: colors.separator,
                    outlineColor: colors.tint,
                    outlineWidth: c === coverColor ? 3 : 0,
                    outlineOffset: 2,
                  }}
                />
              ))}
            </View>
          </Field>

          <Field label="Desen">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {COVER_PATTERNS.map((p) => (
                <Pressable key={p.id} onPress={() => setPattern(p.id)} accessibilityLabel={p.title} style={{ alignItems: 'center', gap: 4 }}>
                  <View
                    style={{
                      width: 52,
                      height: 52 * COVER_ASPECT,
                      borderRadius: 8,
                      overflow: 'hidden',
                      backgroundColor: coverColor,
                      outlineColor: colors.tint,
                      outlineWidth: p.id === pattern ? 3 : 0,
                      outlineOffset: 2,
                    }}
                  >
                    <PatternLayer pattern={p.id} ink={luminance(coverColor) > 0.45 ? 'dark' : 'light'} aspect={COVER_ASPECT} />
                  </View>
                  <Text style={{ fontSize: 11, color: colors.secondaryLabel }}>{p.title}</Text>
                </Pressable>
              ))}
            </View>
          </Field>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={{ flex: 1, color: colors.label, fontSize: 16 }}>Lastik bant</Text>
            <Switch value={band} onValueChange={setBand} />
          </View>

          <Field label="Kapak fotoğrafı">
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Pill icon="photo" label={image ? 'Fotoğrafı değiştir' : 'Fotoğraf seç'} onPress={pickPhoto} />
              {image ? <Pill icon="xmark" label="Kaldır" onPress={() => setImage(null)} /> : null}
            </View>
          </Field>

          <Field label="İkon">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <IconChoice selected={!icon} onPress={() => setIcon(null)} label="Yok">
                <SymbolView name="circle.slash" size={20} tintColor={colors.tertiaryLabel} />
              </IconChoice>
              {COVER_ICONS.map((name) => (
                <IconChoice key={name} selected={icon === name} onPress={() => setIcon(name)} label={name}>
                  <SymbolView name={name} size={20} tintColor={icon === name ? '#fff' : colors.label} />
                </IconChoice>
              ))}
            </View>
          </Field>

          <Field label="Kâğıt">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {[{ id: null, title: 'Ayarlardaki gibi', icon: 'gearshape' as SFSymbol }, ...PAPER_KINDS].map((k) => {
                const on = paper === k.id;
                return (
                  <Pressable
                    key={k.id ?? 'default'}
                    onPress={() => setPaper(k.id)}
                    accessibilityState={{ selected: on }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 16,
                      backgroundColor: on ? colors.tint : colors.surface,
                    }}
                  >
                    <SymbolView name={k.icon} size={14} tintColor={on ? '#fff' : colors.secondaryLabel} />
                    <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14 }}>{k.title}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Field>

          <Field label="Etiketler">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {prefs.tags.map((t) => {
                const on = tags.includes(t.name);
                return (
                  <Pressable
                    key={t.name}
                    onPress={() => setTags((list) => (on ? list.filter((x) => x !== t.name) : [...list, t.name]))}
                    accessibilityState={{ selected: on }}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 6,
                      paddingHorizontal: 12,
                      paddingVertical: 7,
                      borderRadius: 16,
                      backgroundColor: on ? t.color : colors.surface,
                      borderWidth: 1.5,
                      borderColor: t.color,
                    }}
                  >
                    {on ? <SymbolView name="checkmark" size={12} weight="bold" tintColor="#fff" /> : null}
                    <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14, fontWeight: '600' }}>{t.name}</Text>
                  </Pressable>
                );
              })}
              <Pill icon="plus" label="Yeni etiket" onPress={addTag} />
            </View>
          </Field>
        </View>
      </ScrollView>

      <StickerSheet
        visible={stickersOpen}
        allowTape={false}
        onClose={() => setStickersOpen(false)}
        onPick={(p) => {
          setStickersOpen(false);
          if (p.type !== 'sticker') return;
          setStickers((list) => [
            ...list,
            keyed({
              sticker: p.id,
              x: 0.35 + Math.random() * 0.4,
              y: 0.55 + Math.random() * 0.3,
              size: 0.32,
              rotation: Math.round((Math.random() - 0.5) * 24),
            }),
          ]);
        }}
      />
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.secondaryLabel, fontSize: 13, fontWeight: '600' }}>{label}</Text>
      {children}
    </View>
  );
}

function Pill({ icon, label, onPress }: { icon: SFSymbol; label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        borderRadius: 18,
        borderCurve: 'continuous',
        backgroundColor: colors.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <SymbolView name={icon} size={15} tintColor={colors.tint} />
      <Text style={{ color: colors.tint, fontSize: 15, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

function IconChoice(props: { selected: boolean; label: string; onPress: () => void; children: React.ReactNode }) {
  return (
    <Pressable
      onPress={props.onPress}
      accessibilityLabel={props.label}
      accessibilityState={{ selected: props.selected }}
      style={{
        width: 42,
        height: 42,
        borderRadius: 12,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: props.selected ? colors.tint : colors.surface,
      }}
    >
      {props.children}
    </Pressable>
  );
}

const inputStyle = {
  backgroundColor: colors.surface,
  color: colors.label,
  fontSize: 17,
  padding: 14,
  borderRadius: 12,
  borderCurve: 'continuous' as const,
};
