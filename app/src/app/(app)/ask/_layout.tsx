import { Stack } from 'expo-router';
import { colors } from '../../../lib/theme';

// The section's list is always the first screen: a link straight to one item still has the list under it.
export const unstable_settings = { anchor: 'index' };

export default function SectionLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }} />;
}
