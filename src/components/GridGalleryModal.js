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
              <Text style={styles.pillText}>COȘ</Text>
            </View>
          ) : isCurrent ? (
            <View style={styles.curPill}>
              <Text style={styles.pillText}>ACTIV</Text>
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
              style={[styles.actionChip, selectMode && styles.activeChip]}
              onPress={() => setSelectMode((v) => !v)}
            >
              <Text style={styles.chipText}>
                {selectMode ? 'Selectare: ON' : 'Selectează Coș'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeText}>Închide</Text>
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
            <TouchableOpacity style={styles.deleteAllBtn} onPress={onBatchDelete}>
              <Text style={styles.deleteAllText}>
                Șterge definitiv ({trashIds.length})
              </Text>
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
  actionChip: {
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#333333',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  activeChip: { backgroundColor: '#5337AD', borderColor: '#7C5DFA' },
  chipText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  closeBtn: {
    backgroundColor: '#141414',
    borderWidth: 1,
    borderColor: '#333333',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  closeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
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
    paddingVertical: 2,
  },
  curPill: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: 'rgba(83, 55, 173, 0.92)',
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  pillText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  footer: {
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#262626',
    backgroundColor: '#000000',
  },
  deleteAllBtn: {
    backgroundColor: '#991B1B',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingVertical: 13,
    alignItems: 'center',
  },
  deleteAllText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
});