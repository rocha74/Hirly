import React from 'react';
import { View, Text } from 'react-native';
import { Button } from './Button';
import { captureException } from '../../services/monitoring';
import { COLORS } from '../../theme/tokens';
export class GlobalErrorBoundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    captureException(error, { operation: 'render', stage: 'boundary' });
  }
  render() {
    return this.state.failed ? (
      <View style={{ flex: 1, padding: 28, justifyContent: 'center', backgroundColor: COLORS.bg }}>
        <Text style={{ color: COLORS.text, fontSize: 22 }}>Não foi possível exibir esta tela.</Text>
        <Text style={{ color: COLORS.muted, marginVertical: 16 }}>
          Seus dados salvos permanecem na conta. Tente carregar o aplicativo novamente.
        </Text>
        <Button label="Tentar novamente" onPress={() => this.setState({ failed: false })} />
      </View>
    ) : (
      this.props.children
    );
  }
}
