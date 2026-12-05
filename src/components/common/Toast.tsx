import React from 'react';
import { Text } from 'react-native';
import { ui } from '../../theme/styles';
export const Toast = ({ message }: { message?: string | null }) =>
  message ? (
    <Text accessibilityRole="alert" style={ui.error}>
      {message}
    </Text>
  ) : null;
