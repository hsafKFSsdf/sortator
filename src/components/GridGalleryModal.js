import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Modal,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';

const MIN_COLS = 2;
const MAX_COLS = 5;
const DEFAULT_COLS = 3;
const GRID_GAP = 2;

const GridCell = React.memo(function GridCell({
  item,
  index,
  cellSize,
  isCurrent,
  isTrashed,
  isSelected,
  selectionMode,
  onPressCell,
  onPreviewCell,
  onToggleTrash,
}) {
  return (
    <View style={[styles.cellWrap, { width: cellSize, height: cellSize }]}>
      <TouchableOpacity
        activeOpacity={0.82}
        style={[styles.cellPress, isSelected && styles.cellSelected]}
        onPress={() => onPressCell(item, index)}
        onLongPress={() => {
          if (!selectionMode) {
            onPreviewCell(item, index);
          }
        }}
        delayLongPress={220}
      >
        <Image
          source={item?.uri ? { uri: item.uri } : null}
          style={styles.thumb}
          contentFit="cover"
          cachePolicy="memory-disk"
          transition={0}
          recyclingKey={item?.id}
        />

        {isCurrent && !selectionMode ? (
          <View pointerEvents="none" style={styles.currentTag}>
            <Text style={styles.currentTagText}>CURENT</Text>
          </View>
        ) : null}

        {isSelected ? (
          <View pointerEvents="none" style={styles.selectedBadge}>
            <Text style={styles.selectedBadgeText}>✓</Text>
          </View>
        ) : null}
      </TouchableOpacity>

      {!selectionMode ? (
        <TouchableOpacity
          activeOpacity={0.8}
          style={[styles.trashToggle, isTrashed && styles.trashToggleActive]}
          onPress={() => onToggleTrash(item.id)}
        >
          <Text style={styles.trashToggleText}>{isTrashed ? '✕' : '+'}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
});

export default function GridGalleryModal({
  visible,
  themeMode = 'amoled',
  title,
  assets = [],
  currentIndex = 0,
  trashIds = [],
  onClose,
  onToggleTrash,
  onJumpToIndex,
  onBatchDelete,
  onBatchAction,
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const panelBg = isWhite ? '#F3F4F6' : '#0A0A0A';
  const borderCol = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const [numColumns, setNumColumns] = useState(DEFAULT_COLS);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [previewItem, setPreviewItem] = useState(null);

  useEffect(() => {
    if (!visible) {
      setSelectionMode(false);
      setSelectedIds([]);
      setPreviewItem(null);
    }
  }, [visible]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const trashSet = useMemo(() => new Set(trashIds), [trashIds]);

  const screenWidth = Dimensions.get('window').width;
  const cellSize = useMemo(
    () =>
      Math.floor(
        (screenWidth - GRID_GAP * (numColumns - 1)) / numColumns
      ),
    [screenWidth, numColumns]
  );
  const rowHeight = cellSize + GRID_GAP;

  const handleStepCols = useCallback((delta) => {
    setNumColumns((prev) =>
      Math.min(Math.max(prev + delta, MIN_COLS), MAX_COLS)
    );
  }, []);

  const handleToggleSelectionMode = useCallback(() => {
    setSelectionMode((prev) => {
      const next = !prev;
      if (!next) {
        setSelectedIds([]);
      }
      return next;
    });
  }, []);

  const handlePreviewCell = useCallback((item, index) => {
    if (!item?.id) return;
    setPreviewItem({ asset: item, index });
  }, []);

  const handlePressCell = useCallback(
    (item, index) => {
      if (!item?.id) return;
      if (selectionMode) {
        setSelectedIds((prev) =>
          prev.includes(item.id)
            ? prev.filter((id) => id !== item.id)
            : [...prev, item.id]
        );
        return;
      }
      onJumpToIndex(index);
    },
    [selectionMode, onJumpToIndex]
  );

  const handleApplyBatch = useCallback(
    (action) => {
      if (selectedIds.length === 0) return;
      if (onBatchAction) {
        onBatchAction(selectedIds, action);
      }
      setSelectedIds([]);
      setSelectionMode(false);
    },
    [selectedIds, onBatchAction]
  );

  const getItemLayout = useCallback(
    (_data, idx) => ({
      length: rowHeight,
      offset: rowHeight * Math.floor(idx / numColumns),
      index: idx,
    }),
    [rowHeight, numColumns]
  );

  const keyExtractor = useCallback((item, idx) => item?.id || String(idx), []);

  const renderItem = useCallback(
    ({ item, index }) => (
      <GridCell
        item={item}
        index={index}
        cellSize={cellSize}
        isCurrent={index === currentIndex}
        isTrashed={trashSet.has(item.id)}
        isSelected={selectedSet.has(item.id)}
        selectionMode={selectionMode}
        onPressCell={handlePressCell}
        onPreviewCell={handlePreviewCell}
        onToggleTrash={onToggleTrash}
      />
    ),
    [
      cellSize,
      currentIndex,
      trashSet,
      selectedSet,
      selectionMode,
      handlePressCell,
      handlePreviewCell,
      onToggleTrash,
    ]
  );

  const initialScrollIndex = useMemo(() => {
    if (!assets.length || currentIndex <= 0) return 0;
    const row = Math.floor(currentIndex / numColumns);
    return Math.min(row * numColumns, Math.max(assets.length - 1, 0));
  }, [assets.length, currentIndex, numColumns]);

  return (
    <Modal visible={visible} animationType="none" onRequestClose={onClose}>
      <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
        <View style={[styles.header, { borderBottomColor: borderCol }]}>
          <TouchableOpacity
            style={[styles.headerBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
            onPress={onClose}
          >
            <Text style={[styles.headerBtnText, { color: textMain }]}>← Înapoi</Text>
          </TouchableOpacity>

          <Text style={[styles.title, { color: textMain }]} numberOfLines={1}>
            {title || 'Grilă'} ({assets.length})
          </Text>

          <TouchableOpacity
            style={[
              styles.headerBtn,
              selectionMode
                ? styles.selectActiveBtn
                : { backgroundColor: panelBg, borderColor: borderCol },
            ]}
            onPress={handleToggleSelectionMode}
          >
            <Text
              style={[
                styles.headerBtnText,
                { color: selectionMode ? '#FFFFFF' : textMain },
              ]}
            >
              {selectionMode ? 'Gata' : 'Selectează'}
            </Text>
          </TouchableOpacity>

          <View style={styles.zoomControls}>
            <TouchableOpacity
              style={[
                styles.zoomBtn,
                { backgroundColor: panelBg, borderColor: borderCol },
                numColumns <= MIN_COLS && styles.disabledBtn,
              ]}
              disabled={numColumns <= MIN_COLS}
              onPress={() => handleStepCols(-1)}
            >
              <Text style={[styles.zoomBtnText, { color: textMain }]}>-</Text>
            </TouchableOpacity>

            <Text style={[styles.colIndicator, { color: textSub }]}>
              {numColumns}×
            </Text>

            <TouchableOpacity
              style={[
                styles.zoomBtn,
                { backgroundColor: panelBg, borderColor: borderCol },
                numColumns >= MAX_COLS && styles.disabledBtn,
              ]}
              disabled={numColumns >= MAX_COLS}
              onPress={() => handleStepCols(1)}
            >
              <Text style={[styles.zoomBtnText, { color: textMain }]}>+</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.deleteBtn, trashIds.length === 0 && styles.disabledBtn]}
            disabled={trashIds.length === 0}
            onPress={onBatchDelete}
          >
            <Text style={styles.deleteBtnText}>Coș ({trashIds.length})</Text>
          </TouchableOpacity>
        </View>

        {selectionMode ? (
          <View
            style={[
              styles.selectionBar,
              { backgroundColor: panelBg, borderBottomColor: borderCol },
            ]}
          >
            <Text style={[styles.selectionCount, { color: textMain }]}>
              Selectate: {selectedIds.length}
            </Text>

            <View style={styles.selectionActions}>
              <TouchableOpacity
                style={[
                  styles.batchBtn,
                  styles.batchMem,
                  selectedIds.length === 0 && styles.disabledBtn,
                ]}
                disabled={selectedIds.length === 0}
                onPress={() => handleApplyBatch('memory')}
              >
                <Text style={styles.batchBtnText}>Amintire</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.batchBtn,
                  styles.batchWork,
                  selectedIds.length === 0 && styles.disabledBtn,
                ]}
                disabled={selectedIds.length === 0}
                onPress={() => handleApplyBatch('work')}
              >
                <Text style={styles.batchBtnText}>Muncă</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.batchBtn,
                  styles.batchTrash,
                  selectedIds.length === 0 && styles.disabledBtn,
                ]}
                disabled={selectedIds.length === 0}
                onPress={() => handleApplyBatch('trash')}
              >
                <Text style={styles.batchBtnText}>Coș</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.hintStrip}>
            <Text style={[styles.hintText, { color: textSub }]}>
              Ține apăsat pentru preview · Selectează pentru multe poze · - / + densitate ({numColumns} col.)
            </Text>
          </View>
        )}

        <FlatList
          key={`grid-${numColumns}`}
          data={assets}
          numColumns={numColumns}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          getItemLayout={getItemLayout}
          initialNumToRender={numColumns * 6}
          maxToRenderPerBatch={numColumns * 6}
          windowSize={5}
          updateCellsBatchingPeriod={25}
          removeClippedSubviews
          initialScrollIndex={initialScrollIndex}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.listContent}
        />

        <Modal
          visible={Boolean(previewItem)}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewItem(null)}
        >
          <View style={styles.previewBackdrop}>
            <SafeAreaView style={styles.previewSafe}>
              <View style={styles.previewTop}>
                <Text style={styles.previewLabel}>
                  {previewItem ? `Poza ${previewItem.index + 1} / ${assets.length}` : ''}
                </Text>
                <TouchableOpacity
                  style={styles.previewCloseBtn}
                  onPress={() => setPreviewItem(null)}
                >
                  <Text style={styles.previewCloseText}>Închide</Text>
                </TouchableOpacity>
              </View>

              {previewItem?.asset ? (
                <View style={styles.previewBody}>
                  <Image
                    source={{ uri: previewItem.asset.uri }}
                    style={styles.previewImage}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                    transition={0}
                  />
                </View>
              ) : null}

              {previewItem?.asset ? (
                <View style={styles.previewActions}>
                  <TouchableOpacity
                    style={[styles.previewActionBtn, styles.batchMem]}
                    onPress={() => {
                      onBatchAction?.([previewItem.asset.id], 'memory');
                      setPreviewItem(null);
                    }}
                  >
                    <Text style={styles.batchBtnText}>Amintire</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.previewActionBtn, styles.batchWork]}
                    onPress={() => {
                      onBatchAction?.([previewItem.asset.id], 'work');
                      setPreviewItem(null);
                    }}
                  >
                    <Text style={styles.batchBtnText}>Muncă</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.previewActionBtn, styles.batchTrash]}
                    onPress={() => {
                      onBatchAction?.([previewItem.asset.id], 'trash');
                      setPreviewItem(null);
                    }}
                  >
                    <Text style={styles.batchBtnText}>Coș</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.previewActionBtn, styles.previewJumpBtn]}
                    onPress={() => {
                      const target = previewItem.index;
                      setPreviewItem(null);
                      onJumpToIndex(target);
                    }}
                  >
                    <Text style={styles.batchBtnText}>Deschide</Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </SafeAreaView>
          </View>
        </Modal>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 5,
  },
  headerBtn: {
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  selectActiveBtn: {
    backgroundColor: '#1D4ED8',
    borderColor: '#3B82F6',
  },
  headerBtnText: { fontSize: 11, fontWeight: '700' },
  title: { fontSize: 12, fontWeight: '800', flex: 1 },
  zoomControls: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  zoomBtn: {
    width: 26,
    height: 26,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: { fontSize: 14, fontWeight: '800' },
  colIndicator: { fontSize: 11, fontWeight: '700', minWidth: 18, textAlign: 'center' },
  deleteBtn: {
    backgroundColor: '#991B1B',
    borderWidth: 1,
    borderColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  deleteBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  disabledBtn: { opacity: 0.35 },
  hintStrip: { paddingHorizontal: 12, paddingVertical: 5 },
  hintText: { fontSize: 11, fontWeight: '600' },
  selectionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    gap: 6,
  },
  selectionCount: { fontSize: 12, fontWeight: '800' },
  selectionActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  batchBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  batchMem: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  batchWork: { backgroundColor: '#B45309', borderColor: '#F59E0B' },
  batchTrash: { backgroundColor: '#991B1B', borderColor: '#DC2626' },
  batchBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  row: { gap: GRID_GAP },
  listContent: { gap: GRID_GAP, paddingBottom: 24 },
  cellWrap: {
    position: 'relative',
    backgroundColor: '#0A0A0A',
  },
  cellPress: { width: '100%', height: '100%' },
  cellSelected: { borderWidth: 2, borderColor: '#3B82F6' },
  thumb: { width: '100%', height: '100%' },
  currentTag: {
    position: 'absolute',
    bottom: 4,
    left: 4,
    backgroundColor: '#1D4ED8',
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  currentTagText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
  selectedBadge: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 22,
    height: 22,
    backgroundColor: '#1D4ED8',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  trashToggle: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderWidth: 1,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashToggleActive: {
    backgroundColor: '#DC2626',
    borderColor: '#EF4444',
  },
  trashToggleText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  previewBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.94)',
  },
  previewSafe: {
    flex: 1,
    justifyContent: 'space-between',
  },
  previewTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  previewLabel: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  previewCloseBtn: {
    backgroundColor: '#171717',
    borderWidth: 1,
    borderColor: '#404040',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  previewCloseText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  previewBody: {
    flex: 1,
    paddingHorizontal: 10,
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  previewActions: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: 16,
  },
  previewActionBtn: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  previewJumpBtn: {
    backgroundColor: '#374151',
    borderColor: '#6B7280',
  },
});