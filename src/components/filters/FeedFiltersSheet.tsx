import React from 'react';
import { TextInput, View } from 'react-native';
import { WORK_MODES } from '../../constants/taxonomy';
import { Button } from '../common/Button';
import { ui } from '../../theme/styles';
export function FeedFiltersSheet({
  mode,
  onMode,
  search,
  onSearch,
}: {
  mode: string;
  onMode(value: string): void;
  search: string;
  onSearch(value: string): void;
}) {
  return (
    <View>
      <TextInput
        style={[ui.input, { minHeight: 46 }]}
        accessibilityLabel="Buscar cargo, empresa ou área"
        placeholder="Buscar cargo, empresa ou área"
        placeholderTextColor="#9AA0B4"
        value={search}
        onChangeText={onSearch}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {['Todas', ...WORK_MODES].map((value) => (
          <Button
            key={value}
            label={value}
            secondary={mode !== value}
            onPress={() => onMode(value)}
          />
        ))}
      </View>
    </View>
  );
}
