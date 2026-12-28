import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Fichier .ics choisi par l'utilisateur, ou null s'il renonce. */
export async function pickIcs() {
  const r = await DocumentPicker.getDocumentAsync({ type: ['text/calendar', 'text/plain', 'application/octet-stream'], copyToCacheDirectory: true });
  if (r.canceled) return null;
  const { uri, size } = r.assets[0];
  const file = new File(uri);
  try {
    if ((size ?? file.size) > 5e6) throw new Error('Ce fichier est trop volumineux (5 Mo au plus).');
    return await file.text();
  } finally {
    // La copie de travail n'a pas à rester sur le téléphone.
    try { file.delete(); } catch { /* déjà partie */ }
  }
}

/** Ouvre le partage Android avec l'agenda complet. */
export async function shareIcs(text) {
  const file = new File(Paths.cache, 'Pocket Calendar.ics');
  file.create({ overwrite: true });
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/calendar', dialogTitle: 'Exporter mon agenda' });
}
