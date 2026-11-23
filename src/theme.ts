import { Color } from 'expo-router';
import { Platform, type ColorValue } from 'react-native';

const ios = (value: ColorValue, fallback: string): ColorValue => Platform.select({ ios: value, default: fallback });

export const colors = {
  label: ios(Color.ios.label, '#111111'),
  secondaryLabel: ios(Color.ios.secondaryLabel, '#6b6b70'),
  tertiaryLabel: ios(Color.ios.tertiaryLabel, '#9a9aa0'),
  separator: ios(Color.ios.separator, '#d1d1d6'),
  background: ios(Color.ios.systemGroupedBackground, '#f2f2f7'),
  surface: ios(Color.ios.secondarySystemGroupedBackground, '#ffffff'),
  fill: ios(Color.ios.tertiarySystemFill, '#e5e5ea'),
  tint: ios(Color.ios.systemBlue, '#0a84ff'),
  destructive: ios(Color.ios.systemRed, '#ff3b30'),
};

// Pages always look like paper, in light and dark mode, so ink colors stay true.
export const paper = {
  background: '#fbfaf6',
  rule: '#dfe3ea',
  margin: '#f1c9c9',
  shadow: 'rgba(0,0,0,0.12)',
};

// Logical page size in points. Pages are scaled to fit the screen, so drawings
// keep their position on rotation and on iPads of different sizes.
export const PAGE_WIDTH = 820;
export const PAGE_HEIGHT = Math.round(PAGE_WIDTH * 1.414);

// Deep tones first, then pastels. Cover text switches to dark ink on light colors.
export const coverColors = [
  '#2f4858', '#7a3e3e', '#3e6259', '#c08a3e', '#5b4b8a', '#2b2b2b', '#a35d7a', '#4f6d8f',
  '#f4c2c9', '#f7d9c4', '#fbe7a1', '#cde7d8', '#c9d7f2', '#ddd0f0', '#efe6d8', '#e8a0b4',
];

