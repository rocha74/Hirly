import React from 'react';
import { Text, View } from 'react-native';
import { TERMS_DRAFT, PRIVACY_DRAFT } from '../../constants/legalDocuments';
import { ui } from '../../theme/styles';
export function LegalText() {
  return (
    <View>
      {`${TERMS_DRAFT}\n\n${PRIVACY_DRAFT}`
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line, index) => (
          <Text key={index} selectable style={line.startsWith('#') ? ui.subtitle : ui.body}>
            {line.replace(/^#+\s*/, '').replace(/\*\*/g, '')}
          </Text>
        ))}
    </View>
  );
}
