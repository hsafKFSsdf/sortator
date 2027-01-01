import React, { useEffect, useState } from 'react';
import {
  Alert,
  Clipboard,
  Image,
  Modal,
  Platform,
  SafeAreaView,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../constants/i18n';

const isExpoGo =
  Constants.appOwnership === 'expo' ||
  Constants.executionEnvironment === 'storeClient';

let alternateIconsApi = null;
if (!isExpoGo) {
  try {
    alternateIconsApi = require('expo-alternate-app-icons');
  } catch {
    alternateIconsApi = null;
  }
}

const ICON_OPTIONS = [
  { id: 'default', iconName: null, labelKey: 'iconDefault', source: require('../../assets/icon.png') },
  { id: 'Dark', iconName: 'Dark', labelKey: null, label: 'Dark', source: require('../../assets/icon-dark.png') },
  { id: 'Beach', iconName: 'Beach', labelKey: null, label: 'Beach', source: require('../../assets/icon-beach.png') },
  { id: 'Retro', iconName: 'Retro', labelKey: null, label: 'Retro', source: require('../../assets/icon-retro.png') },
  { id: 'Snow', iconName: 'Snow', labelKey: 'iconSnow', source: require('../../assets/icon-snow.png') },
];

export default function SettingsModal({
  visible,
  themeMode = 'amoled',
  effectiveThemeMode = 'amoled',
  language = 'ro',
  hideSorted,
  swipeActionEnabled,
  videoMode = 'include',
  hapticsEnabled = true,
  confirmDeleteEnabled = true,
  newestFirst = true,
  showPhotoFrameEnabled = true,
  showWorkButtonEnabled = true,
  showProgressBarEnabled = false,
  onChangeThemeMode,
  onChangeLanguage,
  onToggleHideSorted,
  onToggleSwipeAction,
  onChangeVideoMode,
  onToggleHaptics,
  onToggleConfirmDelete,
  onToggleNewestFirst,
  onToggleShowPhotoFrame,
  onToggleShowWorkButton,
  onToggleShowProgressBar,
  onExportJson,
  onImportJson,
  onResetPress,
  onClose,
}) {
  const isWhite = effectiveThemeMode === 'white';
  const isIos6 = effectiveThemeMode === 'ios6' || themeMode === 'ios6';

  const bg = isWhite ? '#FFFFFF' : isIos6 ? '#3A3F47' : '#000000';
  const surface = isWhite ? '#F3F4F6' : isIos6 ? '#2C323A' : '#0A0A0A';
  const border = isWhite ? '#D1D5DB' : isIos6 ? '#55606E' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : isIos6 ? '#C0C8D1' : '#A3A3A3';

  const [activeIcon, setActiveIcon] = useState('default');
  const [backupVisible, setBackupVisible] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');

  const canChangeIcons = Boolean(
    !isExpoGo &&
      alternateIconsApi &&
      alternateIconsApi.supportsAlternateIcons &&
      typeof alternateIconsApi.setAlternateAppIcon === 'function'
  );

  useEffect(() => {
    if (!visible) return;
    if (!canChangeIcons) {
      setActiveIcon('default');
      return;
    }
    try {
      const current =
        typeof alternateIconsApi?.getAppIconName === 'function'
          ? alternateIconsApi.getAppIconName()
          : null;
      setActiveIcon(current || 'default');
    } catch {
      setActiveIcon('default');
    }
  }, [visible, canChangeIcons]);

  const handleSelectIcon = async (option) => {
    try {
      if (!canChangeIcons) {
        Alert.alert(
          language === 'en' ? 'Unavailable in Expo Go' : 'Indisponibil în Expo Go',
          language === 'en'
            ? 'Changing the app icon only works in a native build after prebuild.'
            : 'Schimbarea iconiței funcționează doar într-un build nativ după prebuild.'
        );
        return;
      }
      if (!option.iconName) {
        await alternateIconsApi.resetAppIcon();
        setActiveIcon('default');
      } else {
        await alternateIconsApi.setAlternateAppIcon(option.iconName);
        setActiveIcon(option.iconName);
      }
    } catch (e) {
      Alert.alert(
        language === 'en' ? 'Icon error' : 'Eroare iconiță',
        e?.message || String(e)
      );
    }
  };

  const handleOpenBackup = () => {
    const exported = typeof onExportJson === 'function' ? onExportJson() : '';
    setJsonDraft(exported);
    setBackupVisible(true);
  };

  const handleCopyBackup = () => {
    Clipboard.setString(jsonDraft);
    Alert.alert(
      language === 'en' ? 'Copied' : 'Copiat',
      language === 'en'
        ? 'JSON backup copied to clipboard.'
        : 'Backup-ul JSON a fost copiat în clipboard.'
    );
  };

  const handleShareBackup = async () => {
    try {
      await Share.share({
        message: jsonDraft,
        title: 'Sortator Backup JSON',
      });
    } catch {
      // Ignorăm anularea partajării
    }
  };

  const handleApplyImport = () => {
    if (typeof onImportJson !== 'function') return;
    const res = onImportJson(jsonDraft);
    if (res?.ok) {
      setBackupVisible(false);
      Alert.alert(
        language === 'en' ? 'Restored' : 'Restaurat',
        language === 'en'
          ? 'Progress imported successfully.'
          : 'Progresul a fost importat cu succes.'
      );
    } else {
      Alert.alert(
        language === 'en' ? 'Import error' : 'Eroare import',
        res?.error || (language === 'en' ? 'Invalid JSON.' : 'JSON invalid.')
      );
    }
  };

  const themeDesc =
    themeMode === 'system'
      ? language === 'en'
        ? `Device theme (${isWhite ? 'White' : 'AMOLED'})`
        : `Tema dispozitivului (${isWhite ? 'Alb' : 'AMOLED'})`
      : themeMode === 'white'
      ? language === 'en'
        ? 'White background (#FFFFFF)'
        : 'Fundal Alb (#FFFFFF)'
      : themeMode === 'ios6'
      ? 'iOS 6 (slate / gloss)'
      : 'AMOLED Black (#000000)';

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View
          style={[
            styles.header,
            { borderBottomColor: border },
            isIos6 && styles.ios6Header,
          ]}
        >
          <Text style={[styles.title, { color: textMain }]}>
            {t(language, 'settings')}
          </Text>
          <TouchableOpacity
            style={[
              styles.closeIconBtn,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Btn,
            ]}
            onPress={onClose}
            accessibilityLabel={t(language, 'back')}
          >
            <Ionicons name="close" size={18} color={textMain} />
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.videoBox,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Card,
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {t(language, 'language')}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Interface language (persisted)'
                  : 'Limba interfeței (salvată automat)'}
              </Text>
            </View>

            <View style={styles.videoModesRow}>
              {[
                { id: 'ro', label: t(language, 'langRo') },
                { id: 'en', label: t(language, 'langEn') },
              ].map((opt) => {
                const active = language === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.modeTextBtn,
                      { borderColor: border },
                      active && styles.modeBtnActive,
                      isIos6 && styles.ios6Btn,
                    ]}
                    onPress={() => onChangeLanguage?.(opt.id)}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        { color: active ? '#FFFFFF' : textMain },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.videoBox,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Card,
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'App icon' : 'Iconiță aplicație'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {canChangeIcons
                  ? language === 'en'
                    ? 'Choose the icon shown on your home screen'
                    : 'Alege iconița afișată pe ecranul principal'
                  : isExpoGo
                  ? language === 'en'
                    ? 'Preview in Expo Go — real change requires a native build'
                    : 'Previzualizare în Expo Go — schimbarea reală cere build nativ'
                  : language === 'en'
                  ? 'Rebuild the native app to enable icon switching'
                  : 'Refă build-ul nativ pentru a activa schimbarea iconiței'}
              </Text>
            </View>

            <View style={styles.iconsGrid}>
              {ICON_OPTIONS.map((item) => {
                const isSelected = activeIcon === item.id;
                const label = item.labelKey
                  ? item.labelKey === 'iconDefault'
                    ? language === 'en'
                      ? 'Default'
                      : 'Implicit'
                    : language === 'en'
                    ? 'Snow'
                    : 'Zăpadă'
                  : item.label;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    style={[
                      styles.iconCard,
                      { borderColor: isSelected ? '#7C5DFA' : border },
                      isSelected && styles.iconCardActive,
                      isIos6 && styles.ios6Btn,
                    ]}
                    onPress={() => handleSelectIcon(item)}
                  >
                    <Image source={item.source} style={styles.iconPreview} />
                    <Text
                      style={[
                        styles.iconLabel,
                        { color: isSelected ? '#FFFFFF' : textMain },
                      ]}
                      numberOfLines={1}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View
            style={[
              styles.videoBox,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Card,
            ]}
          >
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {t(language, 'theme')}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>{themeDesc}</Text>
            </View>

            <View style={styles.videoModesRow}>
              {[
                { id: 'amoled', label: t(language, 'themeAmoled') },
                { id: 'white', label: t(language, 'themeWhite') },
                { id: 'system', label: language === 'en' ? 'Device' : 'Dispozitiv' },
                { id: 'ios6', label: t(language, 'themeIos6') },
              ].map((opt) => {
                const active = themeMode === opt.id;
                return (
                  <TouchableOpacity
                    key={opt.id}
                    style={[
                      styles.modeTextBtn,
                      { borderColor: border },
                      active && styles.modeBtnActive,
                      isIos6 && styles.ios6Btn,
                    ]}
                    onPress={() => onChangeThemeMode?.(opt.id)}
                  >
                    <Text
                      style={[
                        styles.modeBtnText,
                        { color: active ? '#FFFFFF' : textMain },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Photo border' : 'Ramă gri pe poză'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Show the frame hugging the photo edges in the deck'
                  : 'Afișează chenarul gri lipit de marginea pozei în deck'}
              </Text>
            </View>
            <Switch
              value={showPhotoFrameEnabled}
              onValueChange={onToggleShowPhotoFrame}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? '"Work" button' : 'Butonul „Muncă”'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Off = only Trash and Keep (plus utility buttons)'
                  : 'Oprit = doar Șterge și Amintire (plus butoanele extra)'}
              </Text>
            </View>
            <Switch
              value={showWorkButtonEnabled}
              onValueChange={onToggleShowWorkButton}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {t(language, 'progressBar')}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Show a thin top bar for active filter progress'
                  : 'Afișează o bară subțire sus cu progresul din filtrul activ'}
              </Text>
            </View>
            <Switch
              value={showProgressBarEnabled}
              onValueChange={onToggleShowProgressBar}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Hide already sorted items' : 'Ascunde elementele deja sortate'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Skip items already placed in Keep, Work, or Trash'
                  : 'Sare peste elementele puse deja în Amintire, Muncă sau Coș'}
              </Text>
            </View>
            <Switch value={hideSorted} onValueChange={onToggleHideSorted} />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Action swipe' : 'Swipe cu acțiune'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Off = left/right paging only without action'
                  : 'Oprit = doar navigare stânga/dreapta fără acțiune'}
              </Text>
            </View>
            <Switch
              value={swipeActionEnabled}
              onValueChange={onToggleSwipeAction}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Newest first' : 'Cele mai noi primele'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {newestFirst
                  ? language === 'en'
                    ? 'Descending order (newest → oldest)'
                    : 'Ordine descrescătoare (nou → vechi)'
                  : language === 'en'
                  ? 'Ascending order (oldest → newest)'
                  : 'Ordine crescătoare (vechi → nou)'}
              </Text>
            </View>
            <Switch
              value={newestFirst}
              onValueChange={onToggleNewestFirst}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Haptics' : 'Vibrații (Haptics)'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Tactile feedback on swipe threshold, buttons, and navigation'
                  : 'Feedback tactil la pragul de swipe, butoane și navigare'}
              </Text>
            </View>
            <Switch
              value={hapticsEnabled}
              onValueChange={onToggleHaptics}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Confirm before delete' : 'Confirmare la ștergere'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Ask for confirmation before permanent deletion from library'
                  : 'Cere confirmare înainte de ștergerea definitivă din galerie'}
              </Text>
            </View>
            <Switch
              value={confirmDeleteEnabled}
              onValueChange={onToggleConfirmDelete}
            />
          </View>

          <View style={[styles.videoBox, { backgroundColor: surface, borderColor: border }, isIos6 && styles.ios6Card]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                {language === 'en' ? 'Video mode' : 'Mod videouri'}
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Include, exclude, or show videos only'
                  : 'Alege dacă videourile sunt incluse, excluse sau afișate singure'}
              </Text>
            </View>

            <View style={styles.videoModesRow}>
              <TouchableOpacity
                style={[
                  styles.modeIconBtn,
                  { borderColor: border },
                  videoMode === 'include' && styles.modeBtnActive,
                  isIos6 && styles.ios6Btn,
                ]}
                onPress={() => onChangeVideoMode?.('include')}
                accessibilityLabel="Include videouri"
              >
                <Ionicons
                  name="film-outline"
                  size={18}
                  color={videoMode === 'include' ? '#FFFFFF' : textMain}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeIconBtn,
                  { borderColor: border },
                  videoMode === 'exclude' && styles.modeBtnActive,
                  isIos6 && styles.ios6Btn,
                ]}
                onPress={() => onChangeVideoMode?.('exclude')}
                accessibilityLabel="Exclude videouri"
              >
                <Ionicons
                  name="eye-off-outline"
                  size={18}
                  color={videoMode === 'exclude' ? '#FFFFFF' : textMain}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeIconBtn,
                  { borderColor: border },
                  videoMode === 'only' && styles.modeBtnActive,
                  isIos6 && styles.ios6Btn,
                ]}
                onPress={() => onChangeVideoMode?.('only')}
                accessibilityLabel="Doar videouri"
              >
                <Ionicons
                  name="videocam-outline"
                  size={18}
                  color={videoMode === 'only' ? '#FFFFFF' : textMain}
                />
              </TouchableOpacity>
            </View>
          </View>

          <TouchableOpacity
            style={[
              styles.backupIconBtn,
              { backgroundColor: surface, borderColor: '#7C5DFA' },
              isIos6 && styles.ios6Btn,
            ]}
            onPress={handleOpenBackup}
            accessibilityLabel="Backup și restore progres JSON"
          >
            <Ionicons name="cloud-upload-outline" size={20} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.resetIconBtn, isIos6 && styles.ios6Btn]}
            onPress={onResetPress}
            accessibilityLabel="Resetează progresul salvat"
          >
            <Ionicons name="trash-bin-outline" size={20} color="#FFF" />
          </TouchableOpacity>
        </ScrollView>

        <Modal
          visible={backupVisible}
          animationType="slide"
          onRequestClose={() => setBackupVisible(false)}
        >
          <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
            <View
              style={[
                styles.header,
                { borderBottomColor: border },
                isIos6 && styles.ios6Header,
              ]}
            >
              <Text style={[styles.title, { color: textMain }]}>Backup JSON</Text>
              <TouchableOpacity
                style={[
                  styles.closeIconBtn,
                  { backgroundColor: surface, borderColor: border },
                  isIos6 && styles.ios6Btn,
                ]}
                onPress={() => setBackupVisible(false)}
                accessibilityLabel={t(language, 'back')}
              >
                <Ionicons name="close" size={18} color={textMain} />
              </TouchableOpacity>
            </View>

            <View style={styles.backupBody}>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {language === 'en'
                  ? 'Copy, share, or paste a JSON backup to restore tags and settings.'
                  : 'Copiază, partajează sau lipește un JSON de backup pentru a restaura etichetele și setările.'}
              </Text>

              <TextInput
                multiline
                value={jsonDraft}
                onChangeText={setJsonDraft}
                style={[
                  styles.jsonInput,
                  { backgroundColor: surface, borderColor: border, color: textMain },
                ]}
                placeholder={
                  language === 'en'
                    ? 'Paste JSON backup here...'
                    : 'Lipește aici JSON-ul de backup...'
                }
                placeholderTextColor={textSub}
              />

              <View style={styles.videoModesRow}>
                <TouchableOpacity
                  style={[
                    styles.modeIconBtn,
                    { backgroundColor: surface, borderColor: border },
                    isIos6 && styles.ios6Btn,
                  ]}
                  onPress={handleCopyBackup}
                  accessibilityLabel="Copiază JSON"
                >
                  <Ionicons name="copy-outline" size={18} color={textMain} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.modeIconBtn,
                    { backgroundColor: surface, borderColor: border },
                    isIos6 && styles.ios6Btn,
                  ]}
                  onPress={handleShareBackup}
                  accessibilityLabel="Partajează JSON"
                >
                  <Ionicons name="share-outline" size={18} color={textMain} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeIconBtn, styles.modeBtnActive, isIos6 && styles.ios6Btn]}
                  onPress={handleApplyImport}
                  accessibilityLabel="Importă JSON"
                >
                  <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '800', letterSpacing: 0.5 },
  closeIconBtn: {
    width: 36,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: 16,
    paddingBottom: Platform.OS === 'ios' ? 36 : 24,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    gap: 12,
  },
  videoBox: {
    padding: 14,
    borderWidth: 1,
    gap: 10,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowDesc: { fontSize: 12, marginTop: 3 },
  iconsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconCard: {
    width: '31%',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderWidth: 1,
    gap: 6,
  },
  iconCardActive: {
    backgroundColor: '#5337AD',
    borderColor: '#7C5DFA',
  },
  iconPreview: {
    width: 48,
    height: 48,
    borderRadius: 10,
  },
  iconLabel: {
    fontSize: 11,
    fontWeight: '700',
  },
  videoModesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeTextBtn: {
    flexGrow: 1,
    minWidth: '45%',
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 6,
  },
  modeBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  modeIconBtn: {
    flex: 1,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  modeBtnActive: {
    backgroundColor: '#5337AD',
    borderColor: '#7C5DFA',
  },
  backupIconBtn: {
    marginTop: 4,
    borderWidth: 1.5,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetIconBtn: {
    marginTop: 6,
    backgroundColor: '#991B1B',
    borderWidth: 1,
    borderColor: '#DC2626',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backupBody: {
    flex: 1,
    padding: 16,
    gap: 12,
  },
  jsonInput: {
    flex: 1,
    borderWidth: 1,
    padding: 12,
    fontSize: 12,
    textAlignVertical: 'top',
  },
  ios6Header: {
    backgroundColor: '#324A64',
    borderBottomColor: '#1B2A3A',
  },
  ios6Card: {
    borderRadius: 8,
    borderTopColor: 'rgba(255,255,255,0.22)',
    borderBottomColor: 'rgba(0,0,0,0.45)',
  },
  ios6Btn: {
    borderRadius: 6,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(0,0,0,0.5)',
  },
});