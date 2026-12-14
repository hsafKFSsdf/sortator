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
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { SCREEN_WIDTH } from '../constants/sortator';
import { triggerHaptic } from '../utils/haptics';

const COLUMN_LEVELS = [1, 3, 5, 7];
const GRID_GAP = 2;

export default function GridGalleryModal({
  visible,
  title,
  assets,
  currentIndex,
  trashIds,
  onClose,
  onToggleTrash,
  onJumpToIndex,
  onBatchDelete,
}) {
  const [levelIdx, setLevelIdx] = useState(1);
  const pinchScale = useSharedValue(1);
  const committedDirection = useSharedValue(0);

  const numColumns = COLUMN_LEVELS[levelIdx];
  const trashSet = useMemo(() => new Set(trashIds), [trashIds]);

  const itemSize = useMemo(() => {
    const totalGap = GRID_GAP * (numColumns + 1);
    return Math.floor((SCREEN_WIDTH - totalGap) / numColumns);
  }, [numColumns]);

  const applyColumnStep = useCallback((delta) => {
    setLevelIdx((prev) => {
      const next = Math.min(Math.max(prev + delta, 0), COLUMN_LEVELS.length - 1);
      if (next !== prev) {
        triggerHaptic('light');
      }
      return next;
    });
  }, []);

  const pinchGesture = Gesture.Pinch()
    .onBegin(() => {
      committedDirection.value = 0;
    })
    .onUpdate((event) => {
      // Variație subtilă și fermă în timpul gestului, fără întindere exagerată
      const subtleScale = 1 + (Math.min(Math.max(event.scale, 0.7), 1.45) - 1) * 0.25;
      pinchScale.value = subtleScale;

      if (committedDirection.value === 0) {
        if (event.scale > 1.28) {
          committedDirection.value = -1;
          pinchScale.value = withTiming(1, { duration: 90 });
          runOnJS(applyColumnStep)(-1);
        } else if (event.scale < 0.76) {
          committedDirection.value = 1;
          pinchScale.value = withTiming(1, { duration: 90 });
          runOnJS(applyColumnStep)(1);
        }
      }
    })
    .onEnd(() => {
      committedDirection.value = 0;
      pinchScale.value = withTiming(1, { duration: 100 });
    });

  const animatedGridStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pinchScale.value }],
  }));

  const renderItem = useCallback(
    ({ item, index }) => {
      const isSelected = trashSet.has(item.id);
      const isCurrent = index === currentIndex;

      return (
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => onToggleTrash(item.id)}
          onLongPress={() => onJumpToIndex(index)}
          style={[
            styles.cell,
            {
              width: itemSize,
              height: itemSize,
              marginLeft: GRID_GAP,
              marginBottom: GRID_GAP,
            },
            isSelected && styles.cellSelected,
            !isSelected && isCurrent && styles.cellCurrent,
          ]}
        >
          <Image
            source={{ uri: item.uri }}
            style={styles.thumb}
            contentFit="cover"
            cachePolicy="memory-disk"
            recyclingKey={item.id}
          />

          {isSelected ? (
            <View style={styles.selectedOverlay}>
              <View style={styles.checkBadge}>
                <Text style={styles.checkText}>✕</Text>
              </View>
            </View>
          ) : null}

          {!isSelected && isCurrent && numColumns <= 5 ? (
            <View style={styles.currentDot} />
          ) : null}
        </TouchableOpacity>
      );
    },
    [trashSet, currentIndex, itemSize, numColumns, onToggleTrash, onJumpToIndex]
  );

  const getItemLayout = useCallback(
    (_data, idx) => {
      const rowHeight = itemSize + GRID_GAP;
      const rowIndex = Math.floor(idx / numColumns);
      return {
        length: rowHeight,
        offset: rowHeight * rowIndex,
        index: idx,
      };
    },
    [itemSize, numColumns]
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.title} numberOfLines={1}>
              {title} ({assets.length})
            </Text>
            <Text style={styles.subtitle}>
              Tap = selectează de șters • Ține apăsat = sari la poză
            </Text>
          </View>

          <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeBtnText}>Închide</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.zoomBar}>
          <Text style={styles.zoomHint}>Pinch pentru zoom grilă</Text>
          <View style={styles.zoomControls}>
            <TouchableOpacity
              style={[
                styles.zoomBtn,
                levelIdx === COLUMN_LEVELS.length - 1 && styles.disabledBtn,
              ]}
              disabled={levelIdx === COLUMN_LEVELS.length - 1}
              onPress={() => applyColumnStep(1)}
            >
              <Text style={styles.zoomBtnText}>−</Text>
            </TouchableOpacity>

            <Text style={styles.colLabel}>{numColumns} col</Text>

            <TouchableOpacity
              style={[styles.zoomBtn, levelIdx === 0 && styles.disabledBtn]}
              disabled={levelIdx === 0}
              onPress={() => applyColumnStep(-1)}
            >
              <Text style={styles.zoomBtnText}>+</Text>
            </TouchableOpacity>
          </View>
        </View>

        <GestureDetector gesture={pinchGesture}>
          <View style={styles.gridWrap}>
            <Animated.View style={[styles.gridClip, animatedGridStyle]}>
              <FlatList
                key={`grid-${numColumns}`}
                data={assets}
                keyExtractor={(item) => item.id}
                numColumns={numColumns}
                renderItem={renderItem}
                getItemLayout={getItemLayout}
                initialNumToRender={48}
                maxToRenderPerBatch={48}
                windowSize={9}
                decelerationRate="fast"
                contentContainerStyle={styles.gridContent}
              />
            </Animated.View>
          </View>
        </GestureDetector>

        <View style={styles.footer}>
          <TouchableOpacity
            style={[
              styles.deleteBtn,
              trashIds.length === 0 && styles.disabledBtn,
            ]}
            disabled={trashIds.length === 0}
            onPress={onBatchDelete}
          >
            <Text style={styles.deleteBtnText}>
              Șterge definitiv ({trashIds.length})
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111317' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#232730',
    gap: 10,
  },
  headerLeft: { flex: 1 },
  title: { color: '#FFF', fontSize: 17, fontWeight: '700' },
  subtitle: { color: '#9CA3AF', fontSize: 11, marginTop: 2 },
  closeBtn: {
    backgroundColor: '#272B33',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  closeBtnText: { color: '#E5E7EB', fontWeight: '600', fontSize: 13 },
  zoomBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#16191F',
  },
  zoomHint: { color: '#9CA3AF', fontSize: 12, fontWeight: '500' },
  zoomControls: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  zoomBtn: {
    backgroundColor: '#272B33',
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  colLabel: { color: '#E5E7EB', fontSize: 12, fontWeight: '700', minWidth: 38, textAlign: 'center' },
  gridWrap: { flex: 1, overflow: 'hidden' },
  gridClip: { flex: 1 },
  gridContent: { paddingTop: GRID_GAP, paddingBottom: 16 },
  cell: {
    backgroundColor: '#1B1E24',
    overflow: 'hidden',
    position: 'relative',
  },
  cellSelected: {
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  cellCurrent: {
    borderWidth: 2,
    borderColor: '#7C5DFA',
  },
  thumb: { width: '100%', height: '100%' },
  selectedOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(220, 38, 38, 0.35)',
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
    padding: 4,
  },
  checkBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#DC2626',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  currentDot: {
    position: 'absolute',
    bottom: 5,
    right: 5,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#7C5DFA',
  },
  footer: {
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: '#232730',
  },
  deleteBtn: {
    backgroundColor: '#DC2626',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteBtnText: { color: '#FFF', fontWeight: '700', fontSize: 15 },
  disabledBtn: { opacity: 0.4 },
});