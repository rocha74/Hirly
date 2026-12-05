import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { COLORS as c } from '../../theme/tokens';
export function MainDock({
  selected,
  onSelect,
}: {
  selected: string;
  onSelect(value: string): void;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        borderTopWidth: 1,
        borderColor: c.line,
        backgroundColor: c.surf,
        paddingVertical: 18,
      }}
    >
      {['Descobrir', 'Salvas', 'Candidaturas', 'Perfil'].map((value) => (
        <Pressable
          key={value}
          accessibilityRole="tab"
          accessibilityLabel={value}
          accessibilityState={{ selected: selected === value }}
          style={{ flex: 1, alignItems: 'center', minHeight: 30, justifyContent: 'center' }}
          onPress={() => onSelect(value)}
        >
          <Text style={{ color: selected === value ? c.sky : c.muted, fontSize: 12 }}>{value}</Text>
        </Pressable>
      ))}
    </View>
  );
}
