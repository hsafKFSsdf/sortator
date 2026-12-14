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
  swipeActionEnabled,
  onToggleSwipeAction,
  onResetPress,
  onClose,
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>Setări</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Închide</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.settingsBody}>
          <View style={styles.settingRow}>
            <View style={styles.settingTextWrap}>
              <Text style={styles.settingTitle}>Acțiune la swipe</Text>
              <Text style={styles.settingDesc}>
                {swipeActionEnabled
                  ? 'Activ: swipe stânga = Șterge, dreapta = Păstrează, sus = Favorit.'
                  : 'Dezactivat (doar navigare): swipe-ul trece doar la poza următoare/precedentă fără acțiune.'}
              </Text>
            </View>
            <Switch
              value={swipeActionEnabled}
              onValueChange={onToggleSwipeAction}
              trackColor={{ false: '#374151', true: '#5337AD' }}
              thumbColor="#FFFFFF"
            />
          </View>

          <TouchableOpacity
            style={styles.dangerRowBtn}
            onPress={() => {
              onClose();
              onResetPress();
            }}
          >
            <Text style={styles.dangerRowBtnText}>Resetează progresul salvat</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalContainer: { flex: 1, backgroundColor: '#111317' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#232730',
  },
  modalTitle: { color: '#FFF', fontSize: 18, fontWeight: '700' },
  closeBtn: { backgroundColor: '#272B33', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  closeBtnText: { color: '#E5E7EB', fontWeight: '600', fontSize: 13 },
  settingsBody: { padding: 16, gap: 16 },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#1B1E24',
    padding: 16,
    borderRadius: 14,
    gap: 12,
  },
  settingTextWrap: { flex: 1, gap: 4 },
  settingTitle: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  settingDesc: { color: '#9CA3AF', fontSize: 13, lineHeight: 18 },
  dangerRowBtn: {
    backgroundColor: '#2A1619',
    borderWidth: 1,
    borderColor: '#7F1D1D',
    padding: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  dangerRowBtnText: { color: '#FCA5A5', fontSize: 14, fontWeight: '700' },
});