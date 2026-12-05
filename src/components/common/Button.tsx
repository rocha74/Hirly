import React from 'react';
import { Pressable, Text, StyleSheet } from 'react-native';
import { COLORS } from '../../theme/tokens';
export function Button({
  label,
  onPress,
  disabled = false,
  secondary = false,
}: {
  label: string;
  onPress(): void;
  disabled?: boolean;
  secondary?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, secondary && styles.secondary, disabled && { opacity: 0.5 }]}
    >
      <Text style={styles.text}>{label}</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    backgroundColor: COLORS.signal,
    padding: 14,
    borderRadius: 8,
    marginVertical: 5,
    minHeight: 46,
    justifyContent: 'center',
  },
  secondary: { backgroundColor: COLORS.elevated, borderWidth: 1, borderColor: COLORS.line },
  text: { color: 'white', fontWeight: '600', textAlign: 'center' },
});
