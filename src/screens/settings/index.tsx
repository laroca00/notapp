import { router, Stack } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Alert, Pressable, ScrollView, Text, View } from 'react-native';

import { Row, Section, Segmented, SwitchRow } from '@/components/settings-ui';
import { usePreferences } from '@/hooks/use-preferences';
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

        <Section
          title="YEDEKLEME"
          footer="Yedek tek bir dosyadır: tüm defterler, fotoğraflar ve stickerlar. Dosyalar uygulamasına ya da iCloud Drive'a kaydet."
        >
          <Row icon="square.and.arrow.up" iconColor="#4f8fdb" label="Yedekle" onPress={backup} />
          <Row icon="clock.arrow.circlepath" iconColor="#8e8e93" label="Yedekten geri yükle" onPress={restore} last />
        </Section>
      </ScrollView>
    </>
  );
}
