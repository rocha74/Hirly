import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { sendFeedback } from '../../services/feedback';
import { Button } from './Button';
import { ui } from '../../theme/styles';
export function FeedbackPanel({ demo }: { demo: boolean }) {
  const [rating, setRating] = useState(0),
    [text, setText] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  return (
    <View style={ui.panel}>
      <Text style={ui.subtitle}>Como foi sua experiência?</Text>
      <Text style={ui.body}>
        Seu comentário será lido pela equipe da Hirly. Evite incluir dados pessoais no relato.
      </Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[1, 2, 3, 4, 5].map((value) => (
          <Button
            key={value}
            label={String(value)}
            secondary={rating !== value}
            disabled={busy}
            onPress={() => setRating(value)}
          />
        ))}
      </View>
      <TextInput
        accessibilityLabel="Comentário sobre o piloto"
        multiline
        maxLength={1000}
        style={ui.input}
        value={text}
        onChangeText={setText}
      />
      {!!notice && (
        <Text accessibilityRole="alert" style={ui.body}>
          {notice}
        </Text>
      )}
      <Button
        label="Enviar feedback"
        disabled={busy || !rating}
        onPress={() => {
          if (demo) {
            setNotice('Feedback simulado. Nenhum dado foi enviado.');
            return;
          }
          setBusy(true);
          void sendFeedback(rating, text.trim())
            .then(() => {
              setNotice('Feedback recebido. Obrigado por participar do piloto.');
              setText('');
            })
            .catch(() =>
              setNotice('Não foi possível enviar. Tente novamente quando estiver conectado.'),
            )
            .finally(() => setBusy(false));
        }}
      />
    </View>
  );
}
