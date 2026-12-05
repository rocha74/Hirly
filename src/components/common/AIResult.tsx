import React from 'react';
import { Text, View } from 'react-native';
import { ui } from '../../theme/styles';
const labels: Record<string, string> = {
  oneLiner: 'Resumo',
  bullets: 'Atividades e requisitos',
  seniority: 'Nível da vaga',
  redFlags: 'Pontos de atenção',
  headline: 'Compatibilidade',
  pros: 'Pontos de alinhamento',
  cons: 'Lacunas',
  verdict: 'Orientação',
  score: 'Pontuação orientativa',
  confidence: 'Cobertura dos dados',
  dataCompleteness: 'Dados avaliados (%)',
  missingData: 'Informações ausentes',
  strengths: 'Pontos presentes no perfil',
  improvements: 'O que melhorar',
  skillSuggestions: 'Competências para desenvolver',
  nextStep: 'Próximo passo',
};
const categories: Record<string, string> = {
  go: 'Vale considerar a candidatura',
  maybe: 'Revise requisitos e informações ausentes',
  skip: 'Baixa compatibilidade com as preferências declaradas',
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  estagiario: 'Estágio',
  junior: 'Júnior',
  pleno: 'Pleno',
  senior: 'Sênior',
  qualquer: 'Não definido',
};
export function AIResult({ value }: { value: string }) {
  let result: Record<string, unknown>;
  try {
    result = JSON.parse(value);
  } catch {
    return (
      <Text selectable style={ui.body}>
        {value}
      </Text>
    );
  }
  return (
    <View>
      <Text style={ui.caption}>
        Orientação a partir dos dados fornecidos. Confira as informações antes de usar.
      </Text>
      {Object.entries(result)
        .filter(([key]) => labels[key])
        .map(([key, content]) => (
          <View key={key} style={{ marginBottom: 12 }}>
            <Text style={ui.subtitle}>{labels[key]}</Text>
            {Array.isArray(content) ? (
              content.map((text, index) => (
                <Text key={index} selectable style={ui.body}>
                  • {String(text)}
                </Text>
              ))
            ) : (
              <Text selectable style={ui.body}>
                {categories[String(content)] || String(content)}
              </Text>
            )}
          </View>
        ))}
    </View>
  );
}
