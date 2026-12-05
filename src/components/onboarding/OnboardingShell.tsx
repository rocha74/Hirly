import React from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ui } from '../../theme/styles';
export function OnboardingShell({
  children,
  footer,
}: React.PropsWithChildren<{ footer?: React.ReactNode }>) {
  return (
    <SafeAreaView style={ui.page}>
      <ScrollView contentContainerStyle={ui.content}>
        {children}
        <View style={{ marginTop: 20 }}>{footer}</View>
      </ScrollView>
    </SafeAreaView>
  );
}
