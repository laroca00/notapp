import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { purgeTrash } from '@/db/notebooks';
import { migrate } from '@/db/schema';
import { runAutoBackup } from '@/storage/auto-backup';
import { deleteImages } from '@/storage/images';
import { PreferencesProvider } from '@/hooks/use-preferences';

SplashScreen.preventAutoHideAsync();

async function initDatabase(db: SQLiteDatabase) {
  await migrate(db);
  SplashScreen.hideAsync();
  // Housekeeping after launch: empty old trash, then the weekly backup.
  setTimeout(async () => {
    try {
      deleteImages(await purgeTrash(db, 30 * 24 * 60 * 60 * 1000));
      await runAutoBackup(db);
    } catch {
      // Never let housekeeping disturb the app.
    }
  }, 4000);
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        <SQLiteProvider databaseName="defter.db" onInit={initDatabase}>
          <PreferencesProvider>
            <Stack>
              <Stack.Screen name="index" options={{ title: 'Defterler', headerLargeTitle: true }} />
              <Stack.Screen name="notebook/[id]" options={{ title: '', headerBackTitle: 'Defterler' }} />
              <Stack.Screen name="cover" options={{ presentation: 'formSheet', title: 'Kapak' }} />
              <Stack.Screen
                name="merge"
                options={{
                  presentation: 'formSheet',
                  title: 'Defterleri birleştir',
                }}
              />
              <Stack.Screen name="settings" options={{ presentation: 'formSheet', title: 'Ayarlar' }} />
              <Stack.Screen name="trash" options={{ presentation: 'formSheet', title: 'Çöp kutusu' }} />
              <Stack.Screen name="letter" options={{ presentation: 'fullScreenModal', headerShown: false }} />
              <Stack.Screen
                name="celebrate"
                options={{ presentation: 'transparentModal', animation: 'fade', headerShown: false }}
              />
            </Stack>
          </PreferencesProvider>
        </SQLiteProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
