import React, { useCallback, useMemo, useState } from 'react';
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
import { SCREEN_WIDTH } from '../constants/sortator';

const NUM_COLUMNS = 3;
const GAP = 2;
const ITEM_SIZE = Math.floor((SCREEN_WIDTH - GAP * (NUM_COLUMNS + 1)) / NUM_COLUMNS);

export default function GridGalleryModal({
  visible,
  title,
  assets = [],
  currentIndex = 0,
  trashIds = [],
  onClose,
  onToggleTrash,
  onJumpToIndex,
  onBatchDelete,
}) {
  const [selectMode, setSelectMode] = useState(false);

  const trashSet = useMemo(() => new Set(trashIds), [trashIds]);

  const keyExtractor = useCallback((item, idx) => item?.id || String(idx), []);

  const getItemLayout = useCallback(
    (_, idx) => ({
      length: ITEM_SIZE + GAP,
      offset: (ITEM_SIZE + GAP) * Math.floor(idx / NUM_COLUMNS),
      index: idx,
    }),
    []
  );

  const renderItem = useCallback(
    ({ item, index: idx }) => {
      const isTrashed = trashSet.has(item.id);
      const isCurrent = idx === currentIndex;

      return (
        <TouchableOpacity
          activeOpacity={0.8}
          style={[
            styles.cell,
            isCurrent && styles.currentCell,
            isTrashed && styles.trashedCell,
          ]}
          onPress={() => {
            if (selectMode) {
              onToggleTrash?.(item.id);
            } else {
              onJumpToIndex?.(idx);
            }
          }}
          onLongPress={() => onToggleTrash?.(item.id)}
        >
          <Image
            source={{ uri: item.uri }}
            style={styles.thumb}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={item.id}
            transition={0}
          />
          {isTrashed ? (
            <View style={styles.trashPill}>
              <Ionicons name="trash-outline" size={11} color="#FFFFFF" />
            </View>
          ) : isCurrent ? (
            <View style={styles.curPill}>
              <Ionicons name="radio-button-on" size={11} color="#FFFFFF" />
            </View>
          ) : null}
        </TouchableOpacity>
      );
    },
    [trashSet, currentIndex, selectMode, onToggleTrash, onJumpToIndex]
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title} numberOfLines={1}>
            {title} ({assets.length})
          </Text>

          <View style={styles.headerActions}>
            <TouchableOpacity
              style={[styles.actionIconChip, selectMode && styles.activeChip]}
              onPress={() => setSelectMode((v) => !v)}
              accessibilityLabel={selectMode ? 'Selectare activă' : 'Selectează pentru coș'}
            >
              <Ionicons
                name={selectMode ? 'checkbox' : 'checkbox-outline'}
                size={18}
                color="#FFFFFF"
              />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.closeIconBtn}
              onPress={onClose}
              accessibilityLabel="Închide"
            >
              <Ionicons name="close" size={18} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        <FlatList
          data={assets}
          numColumns={NUM_COLUMNS}
          keyExtractor={keyExtractor}
          getItemLayout={getItemLayout}
          renderItem={renderItem}
          initialNumToRender={18}
          maxToRenderPerBatch={15}
          windowSize={5}
          removeClippedSubviews={true}
          contentContainerStyle={styles.listContent}
          columnWrapperStyle={styles.row}
        />

        {trashIds.length > 0 ? (
          <View style={styles.footer}>
            <TouchableOpacity
              style={styles.deleteAllIconBtn}
              onPress={onBatchDelete}
              accessibilityLabel="Șterge definitiv elementele din coș"
            >
              <Ionicons name="trash-outline" size={20} color="#FFFFFF" />
              <Text style={styles.deleteAllCountText}>{trashIds.length}</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000000' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#262626',
    gap: 8,
  },
  title: { color: '#FFFFFF', fontSize: 15, fontWeight: '800', flex: 1 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  actionIconChip: {
    width: 36,
    height: 32,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeChip: { backgroundColor: '#5337AD', borderColor: '#7C5DFA' },
  closeIconBtn: {
    width: 36,
    height: 32,
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#333333',
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: { padding: GAP, paddingBottom: 24 },
  row: { gap: GAP, marginBottom: GAP },
  cell: {
    width: ITEM_SIZE,
    height: ITEM_SIZE,
    position: 'relative',
    backgroundColor: '#0A0A0A',
  },
  currentCell: { borderWidth: 2, borderColor: '#7C5DFA' },
  trashedCell: { borderWidth: 2, borderColor: '#EF4444' },
  thumb: { width: '100%', height: '100%' },
  trashPill: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(153, 27, 27, 0.92)',
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  curPill: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(83, 55, 173, 0.92)',
    paddingHorizontal: 5,
    paddingVertical: 3,
  },
  footer: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#262626',
    backgroundColor: '#000000',
  },
  deleteAllIconBtn: {
    flexDirection: 'row',
    gap: 6,
    backgroundColor: '#991B1B',
    borderWidth: 1,
    borderColor: '#EF4444',
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteAllCountText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});