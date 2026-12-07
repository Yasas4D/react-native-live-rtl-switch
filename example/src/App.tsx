import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  I18nManager,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  Settings,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  LiveRTLView,
  createLanguageSwitcher,
  isLiveRTLAvailable,
} from 'react-native-live-rtl-switch';

type Language = 'en' | 'ar';

const RTL_LANGUAGES = ['ar', 'he', 'fa', 'ur'];
const isRTLLanguage = (language: string) => RTL_LANGUAGES.includes(language);

const strings = {
  en: {
    title: 'Settings',
    switchTo: 'العربية',
    session: (time: string, count: number) =>
      `Session started ${time} · ${count} live switch${count === 1 ? '' : 'es'}`,
    chips: [
      'Markets',
      'News',
      'Alerts',
      'Portfolio',
      'Watchlist',
      'Orders',
      'Funds',
      'Help',
    ],
    rows: [
      ['Profile', ''],
      ['Theme', 'Light'],
      ['Font size', 'Medium'],
      ['Language', 'English'],
    ],
    inputLabel: 'Type something, then switch: it stays.',
    placeholder: 'Your note',
    native: (available: boolean) =>
      `Native module: ${available ? 'available' : 'not linked'}`,
  },
  ar: {
    title: 'الإعدادات',
    switchTo: 'English',
    session: (time: string, count: number) =>
      `بدأت الجلسة ${time} · عدد مرات التبديل: ${count}`,
    chips: [
      'الأسواق',
      'الأخبار',
      'التنبيهات',
      'المحفظة',
      'المتابعة',
      'الأوامر',
      'الصناديق',
      'المساعدة',
    ],
    rows: [
      ['الملف الشخصي', ''],
      ['المظهر', 'فاتح'],
      ['حجم الخط', 'متوسط'],
      ['اللغة', 'العربية'],
    ],
    inputLabel: 'اكتب شيئاً ثم بدّل اللغة: سيبقى النص.',
    placeholder: 'ملاحظتك',
    native: (available: boolean) =>
      `الوحدة الأصلية: ${available ? 'متاحة' : 'غير مرتبطة'}`,
  },
} as const;

// The native RTL flag survives restarts (applyLayoutDirection stores it), so a cold start opens
// in the direction the app last switched to. A real app would persist the language itself.
const initialLanguage: Language = I18nManager.getConstants().isRTL
  ? 'ar'
  : 'en';
const sessionStartedAt = new Date().toLocaleTimeString('en-GB');

// Demo mode, used by the automated checks on iOS (custom URL schemes need a tap there):
// `xcrun simctl launch booted livertlswitch.example -LiveRTLDemoLanguage ar` types a note, then
// switches live two seconds after launch. Launch arguments land in NSUserDefaults, which
// Settings reads.
const demoLanguage: unknown =
  Platform.OS === 'ios' ? Settings.get('LiveRTLDemoLanguage') : undefined;

export default function App() {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  const [switchCount, setSwitchCount] = useState(0);
  const [note, setNote] = useState('');
  const languageRef = useRef(language);

  const switchLanguage = useMemo(
    () =>
      createLanguageSwitcher<Language>({
        isRTL: isRTLLanguage,
        getLanguage: () => languageRef.current,
        applyLanguage: (next) => {
          // With i18next: i18n.changeLanguage(next) here, in the same tick, for one render.
          languageRef.current = next;
          setLanguage(next);
          setSwitchCount((count) => count + 1);
        },
        onLiveSwitchUnavailable: () =>
          Alert.alert(
            'Restart required',
            'This build cannot switch direction live.'
          ),
      }),
    []
  );

  useEffect(() => {
    if (demoLanguage !== 'en' && demoLanguage !== 'ar') return;

    setNote('Typed before the switch');
    const timer = setTimeout(() => switchLanguage(demoLanguage), 2000);
    return () => clearTimeout(timer);
  }, [switchLanguage]);

  // Deep links, used by the automated checks: livertlswitch://lang/ar, livertlswitch://lang/en
  useEffect(() => {
    const open = (url?: string | null) => {
      const match = url ? /lang\/(en|ar)\b/.exec(url) : null;
      if (match) switchLanguage(match[1] as Language);
    };

    Linking.getInitialURL().then(open);
    const subscription = Linking.addEventListener('url', ({ url }) =>
      open(url)
    );
    return () => subscription.remove();
  }, [switchLanguage]);

  const t = strings[language];
  const isRTL = isRTLLanguage(language);

  return (
    <LiveRTLView isRTL={isRTL} style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.title}>{t.title}</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.switchButton}
          onPress={() => switchLanguage(language === 'en' ? 'ar' : 'en')}
        >
          <Text style={styles.switchButtonText}>{t.switchTo}</Text>
        </Pressable>
      </View>

      <Text style={styles.session}>
        {t.session(sessionStartedAt, switchCount)}
      </Text>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipStrip}
        contentContainerStyle={styles.chipStripContent}
      >
        {t.chips.map((chip, index) => (
          <View
            key={chip}
            style={[styles.chip, index === 0 && styles.chipSelected]}
          >
            <Text
              style={[styles.chipText, index === 0 && styles.chipTextSelected]}
            >
              {chip}
            </Text>
          </View>
        ))}
      </ScrollView>

      <View style={styles.card}>
        {t.rows.map(([label, value], index) => (
          <View
            key={index}
            style={[styles.row, index > 0 && styles.rowDivider]}
          >
            {/* Physical left/right styles on purpose: the native swap mirrors them in RTL. */}
            <View style={styles.icon} />
            <Text style={styles.rowLabel}>{label}</Text>
            <Text style={styles.rowValue}>{value}</Text>
            <Text style={styles.chevron}>{isRTL ? '‹' : '›'}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.inputLabel}>{t.inputLabel}</Text>
      <TextInput
        value={note}
        onChangeText={setNote}
        placeholder={t.placeholder}
        style={[styles.input, isRTL ? styles.inputRTL : styles.inputLTR]}
      />

      <Text style={styles.footer}>{t.native(isLiveRTLAvailable())}</Text>
    </LiveRTLView>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: '#f4f6fb', paddingTop: 64 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 16,
  },
  title: { fontSize: 30, fontWeight: '800', color: '#141a33' },
  switchButton: {
    backgroundColor: '#2546a8',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  switchButtonText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  session: { marginTop: 10, marginLeft: 20, color: '#5b6388', fontSize: 13 },
  chipStrip: { marginTop: 18, flexGrow: 0 },
  chipStripContent: { paddingLeft: 20, paddingRight: 20 },
  chip: {
    marginRight: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: '#e4e9ff',
  },
  chipSelected: { backgroundColor: '#2546a8' },
  chipText: { color: '#2546a8', fontWeight: '700' },
  chipTextSelected: { color: '#fff' },
  card: {
    marginTop: 18,
    marginLeft: 16,
    marginRight: 16,
    backgroundColor: '#fff',
    borderRadius: 16,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 16,
    paddingRight: 14,
    paddingVertical: 15,
  },
  rowDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#e3e6f0',
  },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#e4e9ff',
    marginRight: 12,
  },
  rowLabel: { fontSize: 16, fontWeight: '600', color: '#141a33' },
  rowValue: {
    marginLeft: 'auto',
    marginRight: 10,
    color: '#6b7399',
    fontSize: 15,
  },
  chevron: { fontSize: 22, color: '#8d95bb' },
  inputLabel: { marginTop: 22, marginLeft: 20, color: '#5b6388', fontSize: 14 },
  input: {
    marginTop: 8,
    marginLeft: 16,
    marginRight: 16,
    backgroundColor: '#fff',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 16,
    color: '#141a33',
  },
  inputLTR: { textAlign: 'left' },
  inputRTL: { textAlign: 'right' },
  footer: { marginTop: 22, marginLeft: 20, color: '#8d95bb', fontSize: 12 },
});
