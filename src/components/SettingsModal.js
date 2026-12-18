import React, { useEffect, useState } from 'react';
import {
  Alert,
  Clipboard,
  Image,
  Modal,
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
  { id: 'default', iconName: null, label: 'Implicit', source: require('../../assets/icon.png') },
  { id: 'Dark', iconName: 'Dark', label: 'Dark', source: require('../../assets/icon-dark.png') },
  { id: 'Beach', iconName: 'Beach', label: 'Beach', source: require('../../assets/icon-beach.png') },
  { id: 'Retro', iconName: 'Retro', label: 'Retro', source: require('../../assets/icon-retro.png') },
  { id: 'Snow', iconName: 'Snow', label: 'Zăpadă', source: require('../../assets/icon-snow.png') },
];

export default function SettingsModal({
  visible,
  themeMode = 'amoled',
  hideSorted,
  swipeActionEnabled,
  videoMode = 'include',
  hapticsEnabled = true,
  confirmDeleteEnabled = true,
  newestFirst = true,
  showPhotoFrameEnabled = true,
  showWorkButtonEnabled = true,
  showProgressBarEnabled = false,
  onToggleThemeMode,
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
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const surface = isWhite ? '#F3F4F6' : '#0A0A0A';
  const border = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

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
          'Indisponibil în Expo Go',
          'Schimbarea iconiței funcționează doar într-un build nativ după prebuild.'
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
      Alert.alert('Eroare iconiță', e?.message || String(e));
    }
  };

  const handleOpenBackup = () => {
    const exported = typeof onExportJson === 'function' ? onExportJson() : '';
    setJsonDraft(exported);
    setBackupVisible(true);
  };

  const handleCopyBackup = () => {
    Clipboard.setString(jsonDraft);
    Alert.alert('Copiat', 'Backup-ul JSON a fost copiat în clipboard.');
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
      Alert.alert('Restaurat', 'Progresul a fost importat cu succes.');
    } else {
      Alert.alert('Eroare import', res?.error || 'JSON invalid.');
    }
  };

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.header, { borderBottomColor: border }]}>
          <Text style={[styles.title, { color: textMain }]}>Setări</Text>
          <TouchableOpacity
            style={[styles.closeIconBtn, { backgroundColor: surface, borderColor: border }]}
            onPress={onClose}
            accessibilityLabel="Închide"
          >
            <Ionicons name="close" size={18} color={textMain} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body}>
          <View style={[styles.videoBox, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Iconiță aplicație</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {canChangeIcons
                  ? 'Alege iconița afișată pe ecranul principal'
                  : isExpoGo
                  ? 'Previzualizare în Expo Go — schimbarea reală cere build nativ'
                  : 'Refă build-ul nativ pentru a activa schimbarea iconiței'}
              </Text>
            </View>

            <View style={styles.iconsGrid}>
              {ICON_OPTIONS.map((item) => {
                const isSelected = activeIcon === item.id;
                return (
                  <TouchableOpacity
                    key={item.id}
                    activeOpacity={0.8}
                    style={[
                      styles.iconCard,
                      { borderColor: isSelected ? '#7C5DFA' : border },
                      isSelected && styles.iconCardActive,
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
                      {item.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Fundal Alb</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {isWhite ? 'Activ: Fundal Alb (#FFFFFF)' : 'Activ: AMOLED Black (#000000)'}
              </Text>
            </View>
            <Switch
              value={isWhite}
              onValueChange={(val) => onToggleThemeMode(val ? 'white' : 'amoled')}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Ramă gri pe poză</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Afișează chenarul gri lipit de marginea pozei în deck
              </Text>
            </View>
            <Switch
              value={showPhotoFrameEnabled}
              onValueChange={onToggleShowPhotoFrame}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Butonul „Muncă”</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Oprit = doar Șterge și Amintire (plus butoanele extra)
              </Text>
            </View>
            <Switch
              value={showWorkButtonEnabled}
              onValueChange={onToggleShowWorkButton}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Bară de progres</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Afișează o bară subțire sus cu progresul din filtrul activ
              </Text>
            </View>
            <Switch
              value={showProgressBarEnabled}
              onValueChange={onToggleShowProgressBar}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>
                Ascunde elementele deja sortate
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Sare peste elementele puse deja în Amintire, Muncă sau Coș
              </Text>
            </View>
            <Switch value={hideSorted} onValueChange={onToggleHideSorted} />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Swipe cu acțiune</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Oprit = doar navigare stânga/dreapta fără acțiune
              </Text>
            </View>
            <Switch
              value={swipeActionEnabled}
              onValueChange={onToggleSwipeAction}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Cele mai noi primele</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                {newestFirst
                  ? 'Ordine descrescătoare (nou → vechi)'
                  : 'Ordine crescătoare (vechi → nou)'}
              </Text>
            </View>
            <Switch
              value={newestFirst}
              onValueChange={onToggleNewestFirst}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Vibrații (Haptics)</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Feedback tactil la pragul de swipe, butoane și navigare
              </Text>
            </View>
            <Switch
              value={hapticsEnabled}
              onValueChange={onToggleHaptics}
            />
          </View>

          <View style={[styles.row, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Confirmare la ștergere</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Cere confirmare înainte de ștergerea definitivă din galerie
              </Text>
            </View>
            <Switch
              value={confirmDeleteEnabled}
              onValueChange={onToggleConfirmDelete}
            />
          </View>

          <View style={[styles.videoBox, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowTitle, { color: textMain }]}>Mod videouri</Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Alege dacă videourile sunt incluse, excluse sau afișate singure
              </Text>
            </View>

            <View style={styles.videoModesRow}>
              <TouchableOpacity
                style={[
                  styles.modeIconBtn,
                  { borderColor: border },
                  videoMode === 'include' && styles.modeBtnActive,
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
            style={[styles.backupIconBtn, { backgroundColor: surface, borderColor: '#7C5DFA' }]}
            onPress={handleOpenBackup}
            accessibilityLabel="Backup și restore progres JSON"
          >
            <Ionicons name="cloud-upload-outline" size={20} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.resetIconBtn}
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
            <View style={[styles.header, { borderBottomColor: border }]}>
              <Text style={[styles.title, { color: textMain }]}>Backup JSON</Text>
              <TouchableOpacity
                style={[styles.closeIconBtn, { backgroundColor: surface, borderColor: border }]}
                onPress={() => setBackupVisible(false)}
                accessibilityLabel="Închide"
              >
                <Ionicons name="close" size={18} color={textMain} />
              </TouchableOpacity>
            </View>

            <View style={styles.backupBody}>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Copiază, partajează sau lipește un JSON de backup pentru a restaura etichetele și setările.
              </Text>

              <TextInput
                multiline
                value={jsonDraft}
                onChangeText={setJsonDraft}
                style={[
                  styles.jsonInput,
                  { backgroundColor: surface, borderColor: border, color: textMain },
                ]}
                placeholder="Lipește aici JSON-ul de backup..."
                placeholderTextColor={textSub}
              />

              <View style={styles.videoModesRow}>
                <TouchableOpacity
                  style={[styles.modeIconBtn, { backgroundColor: surface, borderColor: border }]}
                  onPress={handleCopyBackup}
                  accessibilityLabel="Copiază JSON"
                >
                  <Ionicons name="copy-outline" size={18} color={textMain} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeIconBtn, { backgroundColor: surface, borderColor: border }]}
                  onPress={handleShareBackup}
                  accessibilityLabel="Partajează JSON"
                >
                  <Ionicons name="share-outline" size={18} color={textMain} />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.modeIconBtn, styles.modeBtnActive]}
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
  body: { padding: 16, paddingBottom: 32, gap: 12 },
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
    gap: 8,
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
});