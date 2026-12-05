import React from 'react';
import { Text } from 'react-native';
import { COLORS as c } from '../../theme/tokens';
export const Logo = () => (
  <Text accessibilityLabel="Hirly" style={{ fontSize: 34, fontWeight: '900', color: c.text }}>
    hirly<Text style={{ color: c.violet }}>.</Text>
  </Text>
);
