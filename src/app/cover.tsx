import { useLocalSearchParams } from 'expo-router';

import { CoverEditor } from '@/screens/cover';

export default function CoverRoute() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  return <CoverEditor key={id ?? 'new'} id={id} />;
}
