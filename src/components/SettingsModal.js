import React from 'react';
import {
  Modal,
  SafeAreaView,
  StyleSheet,
  Switch,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

export default function SettingsModal({
  visible,
  themeMode,
  hideSorted,
  swipeActionEnabled,
  onToggleThemeMode,
  onToggleHideSorted,
  onToggleSwipeAction,
  onResetPress,
  onClose,
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const surface = isWhite ? '#F3F4F6' : '#0A0A0A';
  const border = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  return (
    <Modal visible={visible} animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.header, { borderBottomColor: border }]}>
          <Text style={[styles.title, { color: textMain }]}>Setări</Text>
          <TouchableOpacity
            style={[styles.closeBtn, { backgroundColor: surface, borderColor: border }]}
            onPress={onClose}
          >
            <Text style={[styles.closeText, { color: textMain }]}>Închide</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.body}>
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
              <Text style={[styles.rowTitle, { color: textMain }]}>
                Ascunde pozele deja sortate
              </Text>
              <Text style={[styles.rowDesc, { color: textSub }]}>
                Sare peste pozele puse deja în Amintire, Muncă sau Coș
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

          <TouchableOpacity style={styles.resetBtn} onPress={onResetPress}>
            <Text style={styles.resetText}>Resetează progresul salvat</Text>
          </TouchableOpacity>
        </View>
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
  closeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1 },
  closeText: { fontSize: 13, fontWeight: '700' },
  body: { padding: 16, gap: 12 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1,
    gap: 12,
  },
  rowText: { flex: 1 },
  rowTitle: { fontSize: 15, fontWeight: '700' },
  rowDesc: { fontSize: 12, marginTop: 3 },
  resetBtn: {
    marginTop: 12,
    backgroundColor: '#991B1B',
    borderWidth: 1,
    borderColor: '#DC2626',
    paddingVertical: 14,
    alignItems: 'center',
  },
  resetText: { color: '#FFF', fontSize: 14, fontWeight: '800', letterSpacing: 0.5 },
});