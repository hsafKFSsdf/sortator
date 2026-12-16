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
import { Ionicons } from '@expo/vector-icons';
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
          <TouchableOpacity
            style={styles.closeIconBtn}
            onPress={onClose}
            accessibilityLabel="Închide"
          >
            <Ionicons name="close" size={18} color="#E5E7EB" />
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
                accessibilityLabel="Scoate din coș"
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
                    <Ionicons name="image-outline" size={20} color="#9CA3AF" />
                  </View>
                )}
                <View style={styles.removeBadge}>
                  <Ionicons name="arrow-undo" size={12} color="#FFF" />
                </View>
              </TouchableOpacity>
            );
          }}
        />

        <View style={styles.modalFooter}>
          <TouchableOpacity
            style={[styles.confirmDeleteIconBtn, trashIds.length === 0 && styles.disabledBtn]}
            disabled={trashIds.length === 0}
            onPress={onBatchDelete}
            accessibilityLabel="Șterge definitiv elementele din coș"
          >
            <Ionicons name="trash-outline" size={20} color="#FFF" />
            <Text style={styles.confirmDeleteCountText}>{trashIds.length}</Text>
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
  closeIconBtn: {
    width: 36,
    height: 32,
    backgroundColor: '#272B33',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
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
  removeBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(17, 19, 23, 0.85)',
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderRadius: 6,
  },
  modalFooter: { padding: 16, borderTopWidth: 1, borderTopColor: '#232730' },
  confirmDeleteIconBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#DC2626',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDeleteCountText: { color: '#FFF', fontWeight: '800', fontSize: 15 },
  disabledBtn: { opacity: 0.4 },
});