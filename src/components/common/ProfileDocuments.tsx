import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import {
  deleteProfileDocument,
  uploadProfileDocument,
  type ProfileDocument,
} from '../../services/profileDocuments';
import { Button } from './Button';
import { ui } from '../../theme/styles';
export function ProfileDocuments({
  documents,
  demo,
}: {
  documents: ProfileDocument[];
  demo: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [remove, setRemove] = useState('');
  async function act(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch {
      setError('Não foi possível salvar a alteração. Confira sua conexão e tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View>
      <Text style={ui.subtitle}>Documentos complementares</Text>
      <Text style={ui.body}>
        Até cinco PDFs de 10 MB. O upload não envia documentos para empresas.
      </Text>
      {documents.map((document) => (
        <View key={document.id} style={ui.panel}>
          <Text style={ui.body}>{document.fileName}</Text>
          <Button
            label={
              remove === document.id ? 'Confirmar remoção deste documento' : 'Remover documento'
            }
            secondary
            disabled={busy}
            onPress={() =>
              remove === document.id
                ? void act(async () => {
                    await deleteProfileDocument(document);
                    setRemove('');
                  })
                : setRemove(document.id)
            }
          />
        </View>
      ))}
      {!!error && <Text style={ui.error}>{error}</Text>}
      <Button
        label="Adicionar PDF complementar"
        secondary
        disabled={busy || demo || documents.length >= 5}
        onPress={() =>
          void act(async () => {
            const result = await DocumentPicker.getDocumentAsync({
              type: 'application/pdf',
              copyToCacheDirectory: true,
            });
            if (result.canceled) return;
            const file = result.assets[0];
            await uploadProfileDocument(
              {
                uri: file.uri,
                fileName: file.name,
                sizeBytes: file.size || 0,
                contentType: file.mimeType,
              },
              documents.length,
            );
          })
        }
      />
    </View>
  );
}
