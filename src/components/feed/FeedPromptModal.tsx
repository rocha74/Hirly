import React from 'react';
import { Text, View } from 'react-native';
import { Button } from '../common/Button';
import { ui } from '../../theme/styles';
export function FeedPromptModal({
  visible,
  onContinue,
  onClose,
}: {
  visible: boolean;
  onContinue(): void;
  onClose(): void;
}) {
  return visible ? (
    <View style={ui.panel}>
      <Text style={ui.subtitle}>Complete seu perfil quando quiser</Text>
      <Text style={ui.body}>
        Um currículo pode ajudar a preencher seus dados. Você também pode continuar explorando.
      </Text>
      <Button label="Revisar meu perfil" secondary onPress={onContinue} />
      <Button label="Continuar explorando" secondary onPress={onClose} />
    </View>
  ) : null;
}
