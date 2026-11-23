import { useLocalSearchParams } from 'expo-router';

import { NotebookScreen } from '@/screens/notebook';

export default function NotebookRoute() {
  const { id, page } = useLocalSearchParams<{ id: string; page?: string }>();
  return <NotebookScreen key={id} id={id} initialPage={page ? Number(page) : undefined} />;
}
