import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { migrate } from '@/db/schema';

SplashScreen.preventAutoHideAsync();

async function initDatabase(db: SQLiteDatabase) {
  await migrate(db);
  SplashScreen.hideAsync();
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        <SQLiteProvider databaseName="defter.db" onInit={initDatabase}>
          <Stack>
            <Stack.Screen name="index" options={{ title: 'Defterler', headerLargeTitle: true }} />
            <Stack.Screen name="notebook/[id]" options={{ title: '' }} />
            <Stack.Screen name="cover" options={{ presentation: 'formSheet', title: 'Kapak' }} />
            <Stack.Screen name="merge" options={{ presentation: 'formSheet', title: 'Defterleri birleştir' }} />
          </Stack>
        </SQLiteProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
