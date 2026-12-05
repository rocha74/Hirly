import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { AppNavigator } from './src/navigation/AppNavigator';
import { AuthProvider } from './src/providers/AuthProvider';
import { ApplicationFlowProvider } from './src/providers/ApplicationFlowProvider';
import { GlobalErrorBoundary } from './src/components/common/GlobalErrorBoundary';
export default function App() {
  return (
    <GlobalErrorBoundary>
      <SafeAreaProvider>
        <AuthProvider>
          <ApplicationFlowProvider>
            <StatusBar style="light" />
            <AppNavigator />
          </ApplicationFlowProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </GlobalErrorBoundary>
  );
}
