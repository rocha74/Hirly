import React from 'react';
import { Text, View } from 'react-native';
import type { Job, UserProfile } from '../../types';
import { Button } from '../common/Button';
import { computeMatchScore } from '../../utils/matchScore';
import { COLORS as c } from '../../theme/tokens';
export function JobCard({
  job,
  profile = {},
  saved,
  disabled,
  onOpen,
  onSave,
  applyAction,
}: {
  job: Job;
  profile?: Partial<UserProfile>;
  saved?: boolean;
  disabled?: boolean;
  onOpen(): void;
  onSave(): void;
  applyAction?: React.ReactNode;
}) {
  const match = computeMatchScore(job, profile);
  return (
    <View style={{ backgroundColor: c.paper, padding: 22, borderRadius: 8, marginBottom: 20 }}>
      <Text style={{ color: '#4C5470', marginBottom: 12 }}>{job.company}</Text>
      <Text style={{ color: c.paperInk, fontSize: 25, fontWeight: '800', marginBottom: 12 }}>
        {job.title}
      </Text>
      <Text style={{ color: '#424A60', lineHeight: 21 }}>
        {job.location} · {job.type || job.workMode || 'Modalidade não informada'}
      </Text>
      <Text style={{ color: '#374AB4', fontSize: 20, fontWeight: '700', marginVertical: 12 }}>
        {job.salary || 'Remuneração não informada'}
      </Text>
      <Text style={{ color: '#424A60', lineHeight: 21 }}>
        {match.confidence === 'low'
          ? 'Complete seu perfil para avaliar a compatibilidade'
          : `Compatibilidade ${match.score}% · dados avaliados ${match.dataCompleteness}%`}
      </Text>
      <Text style={{ color: '#424A60', lineHeight: 21, marginVertical: 14 }} numberOfLines={3}>
        {job.description}
      </Text>
      {applyAction}
      <Button secondary={!!applyAction} label="Ver detalhes" onPress={onOpen} />
      <Button
        secondary
        label={saved ? 'Remover das salvas' : 'Salvar vaga'}
        onPress={onSave}
        disabled={disabled}
      />
    </View>
  );
}
