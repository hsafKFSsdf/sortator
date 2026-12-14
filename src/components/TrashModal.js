import React from 'react';
import {
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { THUMB_SIZE } from '../constants/sortator';

export default function TrashModal({
  visible,
  trashIds,
  assetMap,
  onClose,
  onRemoveFromTrash,
  onBatchDelete,
}) {
  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <Text style={styles.modalTitle}>
            Coș de ștergere ({trashIds.length})
          </Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Închide</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.modalHint}>
          Atinge o poză pentru a o scoate din coș.
        </Text>

        <FlatList
          data={trashIds}
          keyExtractor={(id) => id}
          numColumns={3}
          contentContainerStyle={styles.gridContent}
          renderItem={({ item: id }) => {
            const asset = assetMap[id];
            return (
              <TouchableOpacity
                style={styles.thumbItem}
                onPress={() => onRemoveFromTrash(id)}
              >
                {asset?.uri ? (
                  <Image
                    source={{ uri: asset.uri }}
                    style={styles.thumbImage}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                ) : (
                  <View style={styles.thumbFallback}>
                    <Text style={styles.thumbFallbackText}>ID</Text>
                  </View>
                )}
                <View style={styles.removeBadge}>
                  <Text style={styles.removeBadgeText}>Scoate</Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />

        <View style={styles.modalFooter}>
          <TouchableOpacity
            style={[styles.confirmDeleteBtn, trashIds.length === 0 && styles.disabledBtn]}
            disabled={trashIds.length === 0}
            onPress={onBatchDelete}
          >
            <Text style={styles.confirmDeleteText}>
              Șterge definitiv ({trashIds.length})
            </Text>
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
  modalHint: { color: '#9CA3AF', fontSize: 12, paddingHorizontal: 16, paddingTop: 10 },
  gridContent: { padding: 16, gap: 8 },
  thumbItem: {
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    marginRight: 8,
    marginBottom: 8,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1B1E24',
  },
  thumbImage: { width: '100%', height: '100%' },
  thumbFallback: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  thumbFallbackText: { color: '#9CA3AF', fontSize: 12 },
  removeBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(17, 19, 23, 0.85)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  removeBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '700' },
  modalFooter: { padding: 16, borderTopWidth: 1, borderTopColor: '#232730' },
  confirmDeleteBtn: { backgroundColor: '#DC2626', paddingVertical: 14, borderRadius: 12, alignItems: 'center' },
  confirmDeleteText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  disabledBtn: { opacity: 0.4 },
});