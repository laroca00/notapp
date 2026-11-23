import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Row, Section, Segmented, SwitchRow } from '@/components/settings-ui';
import { usePreferences } from '@/hooks/use-preferences';
import { PAPER_COLORS, PAPER_KINDS } from '@/paper/paper';
import { PEN_PACKS } from '@/pens/packs';
import { personal } from '@/personal/config';
import { PHOTO_FRAMES } from '@/screens/notebook/photo-block';
import { pickAndRestoreBackup, shareBackup } from '@/storage/backup-files';
import { colors } from '@/theme';

export function Settings() {
  const db = useSQLiteContext();
  const { prefs, update, reload } = usePreferences();

  const backup = async () => {
    try {
      await shareBackup(db);
    } catch (e) {
      Alert.alert('Yedek alınamadı', (e as Error).message);
    }
  };

  const restore = () => {
    Alert.alert('Yedekten geri yüklensin mi?', 'Şu anki tüm defterlerin yerini yedekteki defterler alır.', [
      { text: 'Vazgeç', style: 'cancel' },
      {
        text: 'Geri yükle',
        style: 'destructive',
        onPress: async () => {
          try {
            if (await pickAndRestoreBackup(db)) {
              await reload();
              router.back();
            }
          } catch (e) {
            Alert.alert('Geri yüklenemedi', (e as Error).message);
          }
        },
      },
    ]);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: 'Ayarlar',
          headerRight: () => (
            <Pressable onPress={() => router.back()} hitSlop={10}>
              <Text style={{ color: colors.tint, fontSize: 17, fontWeight: '600' }}>Bitti</Text>
            </Pressable>
          ),
        }}
      />
      <ScrollView
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ padding: 20, gap: 28, paddingBottom: 48 }}
      >
        <Section title="KÜTÜPHANE">
          <View style={{ padding: 12 }}>
            <Segmented
              value={prefs.libraryView}
              onChange={(libraryView) => update({ libraryView })}
              options={[
                { value: 'shelf', label: 'Raf' },
                { value: 'grid', label: 'Izgara' },
              ]}
            />
          </View>
        </Section>

        <Section title="GÖRÜNÜM" footer="Animasyonlar kapalıyken ya da iPad'de 'Hareketi azalt' açıkken geçişler sade olur.">
          <SwitchRow
            icon="sun.max.fill"
            iconColor="#f2a93b"
            label="Karşılama mesajı"
            value={prefs.greeting}
            onChange={(greeting) => update({ greeting })}
          />
          <SwitchRow
            icon="sparkles"
            iconColor="#c77dd6"
            label="Animasyonlar"
            value={prefs.animations}
            onChange={(animations) => update({ animations })}
            last
          />
        </Section>

        <Section title="YENİ SAYFALARIN KÂĞIDI" footer="Bir defterin ya da sayfanın kâğıdını, sayfa numarasına dokunup değiştirebilirsin.">
          <View style={{ padding: 12, gap: 14 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {PAPER_KINDS.map((k) => (
                <Chip
                  key={k.id}
                  label={k.title}
                  icon={k.icon}
                  on={prefs.defaultPaper === k.id}
                  onPress={() => update({ defaultPaper: k.id })}
                />
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              {PAPER_COLORS.map((c) => (
                <Pressable
                  key={c.id}
                  onPress={() => update({ defaultPaperColor: c.id })}
                  accessibilityLabel={c.title}
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 17,
                    backgroundColor: c.id,
                    borderWidth: 1,
                    borderColor: colors.separator,
                    outlineColor: colors.tint,
                    outlineWidth: prefs.defaultPaperColor === c.id ? 3 : 0,
                    outlineOffset: 2,
                  }}
                />
              ))}
            </View>
          </View>
        </Section>

        <Section title="KALEM RENKLERİ" footer="Kalem ayarında görünen renkler. Renk seçiciyle bulduğun renkler ayrıca saklanır.">
          {PEN_PACKS.map((p, i) => (
            <Row
              key={p.id}
              label={p.title}
              last={i === PEN_PACKS.length - 1}
              onPress={() => update({ penPack: p.id })}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  {p.colors.slice(0, 8).map((c) => (
                    <View key={c} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: c, borderWidth: 0.5, borderColor: colors.separator }} />
                  ))}
                  <View style={{ width: 28, alignItems: 'flex-end' }}>
                    {prefs.penPack === p.id ? <SymbolView name="checkmark" size={16} weight="bold" tintColor={colors.tint} /> : null}
                  </View>
                </View>
              }
            />
          ))}
        </Section>

        <Section title="YENİ FOTOĞRAFLAR">
          <View style={{ padding: 12, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {PHOTO_FRAMES.map((f) => (
              <Chip key={f.id} label={f.title} on={prefs.photoFrame === f.id} onPress={() => update({ photoFrame: f.id })} />
            ))}
          </View>
        </Section>

        <Section title="ETİKETLER" footer="Yeni etiketleri kapak düzenlerken eklersin. Silinen etiket defterlerden kalkmaz, gri görünür.">
          {prefs.tags.length === 0 ? <Row label="Henüz etiket yok" last /> : null}
          {prefs.tags.map((t, i) => (
            <Row
              key={t.name}
              label={t.name}
              last={i === prefs.tags.length - 1}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                  <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: t.color }} />
                  <Pressable
                    hitSlop={10}
                    accessibilityLabel={`${t.name} etiketini sil`}
                    onPress={() => update({ tags: prefs.tags.filter((x) => x.name !== t.name) })}
                  >
                    <SymbolView name="minus.circle.fill" size={20} tintColor={colors.destructive} />
                  </Pressable>
                </View>
              }
            />
          ))}
        </Section>

        <Section
          title="YEDEKLEME"
          footer="Yedek tek bir dosyadır: tüm defterler, fotoğraflar ve stickerlar. Dosyalar uygulamasına ya da iCloud Drive'a kaydet."
        >
          <Row icon="square.and.arrow.up" iconColor="#4f8fdb" label="Yedekle" onPress={backup} />
          <Row icon="clock.arrow.circlepath" iconColor="#8e8e93" label="Yedekten geri yükle" onPress={restore} last />
        </Section>

        {personal.letter.trim() ? (
          <Section>
            <Row icon="envelope.open.fill" iconColor="#e8587d" label="Mektubu tekrar oku" onPress={() => router.push('/letter')} last />
          </Section>
        ) : null}
      </ScrollView>
    </>
  );
}

function Chip({ label, icon, on, onPress }: { label: string; icon?: SFSymbol; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityState={{ selected: on }}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 16,
        borderCurve: 'continuous',
        backgroundColor: on ? colors.tint : colors.fill,
      }}
    >
      {icon ? <SymbolView name={icon} size={14} tintColor={on ? '#fff' : colors.secondaryLabel} /> : null}
      <Text style={{ color: on ? '#fff' : colors.label, fontSize: 14, fontWeight: on ? '600' : '400' }}>{label}</Text>
    </Pressable>
  );
}
