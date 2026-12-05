import { StyleSheet } from 'react-native';
import { COLORS as c } from './tokens';
export const ui = StyleSheet.create({
  page: { flex: 1, backgroundColor: c.bg },
  content: { padding: 24, paddingBottom: 50, maxWidth: 680, width: '100%', alignSelf: 'center' },
  title: { fontSize: 28, fontWeight: '800', color: c.text, marginVertical: 16 },
  subtitle: { fontSize: 20, fontWeight: '700', color: c.text, marginBottom: 10 },
  body: { color: c.muted, fontSize: 15, lineHeight: 23, marginBottom: 14 },
  panel: { backgroundColor: c.surf, padding: 18, borderRadius: 8, marginVertical: 10 },
  input: {
    minHeight: 100,
    padding: 14,
    borderRadius: 8,
    color: c.text,
    borderWidth: 1,
    borderColor: c.line,
    marginBottom: 10,
  },
  error: { color: '#FFAAB8', marginVertical: 12, lineHeight: 22 },
  caption: { color: c.sky, fontSize: 13, marginVertical: 8 },
});
