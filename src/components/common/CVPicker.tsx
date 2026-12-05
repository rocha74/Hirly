import React, { useState } from 'react';
import { Text, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { uploadCV, deleteCV } from '../../services/cv';
import type { CVMetadata } from '../../types';
import { Button } from './Button';
import { ui } from '../../theme/styles';
export function CVPicker({
  value,
  onBusyChange,
  onChange,
  onUploaded,
}: {
  value?: CVMetadata | null;
  onBusyChange(busy: boolean): void;
  onChange(cv: CVMetadata | null): void;
  onUploaded(info: { uri: string; fileName: string; sizeBytes: number }): void;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [confirmDelete, setConfirmDelete] = useState(false);
  async function act(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    onBusyChange(true);
    setError('');
    try {
      await task();
    } catch {
      setError(
        'Não foi possível salvar a alteração. Selecione um PDF de até 10 MB e tente novamente.',
      );
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <View>
      <Text style={ui.body}>{value?.fileName || 'Nenhum currículo enviado'}</Text>
      {!!error && <Text style={ui.error}>{error}</Text>}
      <Button
        label={value ? 'Substituir currículo PDF' : 'Selecionar currículo PDF'}
        disabled={busy}
        onPress={() =>
          void act(async () => {
            const selected = await DocumentPicker.getDocumentAsync({
              type: 'application/pdf',
              copyToCacheDirectory: true,
            });
            if (selected.canceled) return;
            const file = selected.assets[0];
            let size = file.size || 0;
            if (!size && file.uri.startsWith('file:')) {
              const info = await FileSystem.getInfoAsync(file.uri);
              size = info.exists && 'size' in info ? info.size : 0;
            }
            const cv = await uploadCV({
              uri: file.uri,
              fileName: file.name,
              sizeBytes: size,
              contentType: file.mimeType,
            });
            onChange(cv);
            onUploaded({ uri: file.uri, fileName: file.name, sizeBytes: size });
            setConfirmDelete(false);
          })
        }
      />
      {value && (
        <Button
          label={confirmDelete ? 'Confirmar remoção do PDF' : 'Remover PDF'}
          secondary
          disabled={busy}
          onPress={() =>
            confirmDelete
              ? void act(async () => {
                  await deleteCV();
                  onChange(null);
                  setConfirmDelete(false);
                })
              : setConfirmDelete(true)
          }
        />
      )}
    </View>
  );
}
