import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { ui } from '../../theme/styles';
export const JobCardSkeleton = () => (
  <View style={[ui.panel, { minHeight: 180, justifyContent: 'center' }]}>
    <ActivityIndicator accessibilityLabel="Carregando oportunidades" />
  </View>
);
