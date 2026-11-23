import { SymbolView, type SFSymbol } from 'expo-symbols';
import type { ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';

import { colors } from '@/theme';

/** iOS-style grouped section: small caption, rounded card, optional footer. */
export function Section({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      {title ? (
        <Text style={{ color: colors.secondaryLabel, fontSize: 13, marginLeft: 16 }}>{title}</Text>
      ) : null}
      <View style={{ backgroundColor: colors.surface, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden' }}>
        {children}
      </View>
      {footer ? <Text style={{ color: colors.secondaryLabel, fontSize: 13, marginHorizontal: 16 }}>{footer}</Text> : null}
    </View>
  );
}

type RowProps = {
  icon?: SFSymbol;
  iconColor?: string;
  label: string;
  detail?: string;
  onPress?: () => void;
  destructive?: boolean;
  right?: ReactNode;
  last?: boolean;
};

export function Row({ icon, iconColor, label, detail, onPress, destructive, right, last }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        minHeight: 48,
        paddingHorizontal: 16,
        backgroundColor: pressed ? colors.fill : 'transparent',
      })}
    >
      {icon ? (
        <View
          style={{
            width: 30,
            height: 30,
            borderRadius: 8,
            borderCurve: 'continuous',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: iconColor ?? colors.tint,
          }}
        >
          <SymbolView name={icon} size={17} tintColor="#fff" />
        </View>
      ) : null}
      <View
        style={{
          flex: 1,
          flexDirection: 'row',
          alignItems: 'center',
          alignSelf: 'stretch',
          gap: 8,
          borderBottomWidth: last ? 0 : 0.5,
          borderBottomColor: colors.separator,
          paddingVertical: 12,
        }}
      >
        <Text style={{ flex: 1, fontSize: 17, color: destructive ? colors.destructive : colors.label }}>{label}</Text>
        {detail ? <Text style={{ fontSize: 17, color: colors.secondaryLabel }}>{detail}</Text> : null}
        {right}
        {onPress && !right ? <SymbolView name="chevron.right" size={14} tintColor={colors.tertiaryLabel} /> : null}
      </View>
    </Pressable>
  );
}

export function SwitchRow(props: Omit<RowProps, 'right' | 'onPress'> & { value: boolean; onChange: (v: boolean) => void }) {
  const { value, onChange, ...row } = props;
  return <Row {...row} right={<Switch value={value} onValueChange={onChange} />} />;
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 10, padding: 3 }}>
      {options.map((o) => (
        <Pressable
          key={o.value}
          onPress={() => onChange(o.value)}
          accessibilityRole="button"
          accessibilityState={{ selected: o.value === value }}
          style={{
            flex: 1,
            paddingVertical: 8,
            borderRadius: 8,
            alignItems: 'center',
            backgroundColor: o.value === value ? colors.surface : 'transparent',
          }}
        >
          <Text style={{ color: colors.label, fontSize: 15, fontWeight: o.value === value ? '600' : '400' }}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
