import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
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
  withSpring,
} from 'react-native-reanimated';
import {
  SCREEN_WIDTH,
  SWIPE_THRESHOLD_X,
  SWIPE_THRESHOLD_Y,
} from '../constants/sortator';
import { triggerHaptic } from '../utils/haptics';

const EDGE_ZONE_RATIO = 0.22;
const MAX_PINCH_SCALE = 3;

function formatAssetMeta(asset) {
  if (!asset) return '';
  const parts = [];
  if (asset.width && asset.height) {
    parts.push(`${asset.width}×${asset.height}`);
  }
  if (asset.creationTime) {
    const d = new Date(
      asset.creationTime > 1e12 ? asset.creationTime : asset.creationTime * 1000
    );
    if (!Number.isNaN(d.getTime())) {
      parts.push(d.toLocaleDateString('ro-RO'));
    }
  }
  return parts.join(' · ');
}

export default function SortDeckScreen({
  themeMode = 'amoled',
  activeFilterLabel,
  currentAsset,
  nextAsset,
  thirdAsset,
  index,
  totalInQueue,
  currentDecisionTag,
  swipeActionEnabled,
  trashCount,
  canUndo,
  loadingMore,
  onBackToMenu,
  onOpenGrid,
  onOpenSettings,
  onOpenTrash,
  onOpenFullscreen,
  onCommitDecision,
  onNavigateStep,
  onUndo,
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const panelBg = isWhite ? '#F3F4F6' : '#0A0A0A';
  const borderCol = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const [inspectVisible, setInspectVisible] = useState(false);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const pinchScale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const pinchOffsetX = useSharedValue(0);
  const pinchOffsetY = useSharedValue(0);
  const savedPinchX = useSharedValue(0);
  const savedPinchY = useSharedValue(0);
  const deckWidth = useSharedValue(SCREEN_WIDTH);

  const hapticArmedRef = useRef(false);
  const isSwipingRef = useRef(false);
  const lastTapTimeRef = useRef(0);

  const currentSource = useMemo(
    () => (currentAsset?.uri ? { uri: currentAsset.uri } : null),
    [currentAsset?.uri]
  );

  const nextSource = useMemo(
    () => (nextAsset?.uri ? { uri: nextAsset.uri } : null),
    [nextAsset?.uri]
  );

  const thirdSource = useMemo(
    () => (thirdAsset?.uri ? { uri: thirdAsset.uri } : null),
    [thirdAsset?.uri]
  );

  const assetMeta = useMemo(() => formatAssetMeta(currentAsset), [currentAsset]);

  const resetZoom = useCallback(() => {
    pinchScale.value = 1;
    savedScale.value = 1;
    pinchOffsetX.value = 0;
    pinchOffsetY.value = 0;
    savedPinchX.value = 0;
    savedPinchY.value = 0;
  }, [
    pinchScale,
    savedScale,
    pinchOffsetX,
    pinchOffsetY,
    savedPinchX,
    savedPinchY,
  ]);

  const resetCard = useCallback(() => {
    translateX.value = 0;
    translateY.value = 0;
    pinchScale.value = 1;
    savedScale.value = 1;
    pinchOffsetX.value = 0;
    pinchOffsetY.value = 0;
    savedPinchX.value = 0;
    savedPinchY.value = 0;
    hapticArmedRef.current = false;
    isSwipingRef.current = false;
  }, [
    translateX,
    translateY,
    pinchScale,
    savedScale,
    pinchOffsetX,
    pinchOffsetY,
    savedPinchX,
    savedPinchY,
  ]);

  useLayoutEffect(() => {
    resetCard();
    setInspectVisible(false);
  }, [index, currentAsset?.id, resetCard]);

  const setSwipingFlag = useCallback((val) => {
    isSwipingRef.current = val;
  }, []);

  const showInspect = useCallback(() => {
    if (!currentAsset || isSwipingRef.current) return;
    setInspectVisible(true);
  }, [currentAsset]);

  const hideInspect = useCallback(() => {
    setInspectVisible(false);
  }, []);

  const handleZoneTap = useCallback(
    (x, width) => {
      if (!currentAsset || isSwipingRef.current) return;

      const now = Date.now();
      const isDoubleTap = now - lastTapTimeRef.current < 260;
      lastTapTimeRef.current = now;

      if (isDoubleTap && pinchScale.value > 1.02) {
        resetZoom();
        return;
      }

      const safeWidth = width > 0 ? width : SCREEN_WIDTH;
      const leftEdge = safeWidth * EDGE_ZONE_RATIO;
      const rightEdge = safeWidth * (1 - EDGE_ZONE_RATIO);

      if (x <= leftEdge) {
        if (index > 0) {
          onNavigateStep(-1);
        }
      } else if (x >= rightEdge) {
        if (index + 1 < totalInQueue) {
          onNavigateStep(1);
        }
      } else if (pinchScale.value <= 1.02) {
        onOpenFullscreen(currentAsset);
      }
    },
    [
      currentAsset,
      index,
      totalInQueue,
      resetZoom,
      onNavigateStep,
      pinchScale,
      onOpenFullscreen,
    ]
  );

  const finishDecision = useCallback(
    (decision) => {
      onCommitDecision(decision);
    },
    [onCommitDecision]
  );

  const finishStep = useCallback(
    (delta) => {
      onNavigateStep(delta);
    },
    [onNavigateStep]
  );

  const triggerButtonDecision = (decision) => {
    if (!currentAsset) return;
    finishDecision(decision);
  };

  const handleThresholdCheck = useCallback(
    (dx, dy) => {
      if (!swipeActionEnabled) return;
      const crossed =
        Math.abs(dx) > SWIPE_THRESHOLD_X || dy < -SWIPE_THRESHOLD_Y;
      if (crossed && !hapticArmedRef.current) {
        hapticArmedRef.current = true;
        triggerHaptic('light');
      } else if (!crossed && hapticArmedRef.current) {
        hapticArmedRef.current = false;
      }
    },
    [swipeActionEnabled]
  );

  const singleTapGesture = Gesture.Tap()
    .enabled(Boolean(currentAsset))
    .maxDuration(220)
    .maxDistance(12)
    .onEnd((event, success) => {
      if (success) {
        runOnJS(handleZoneTap)(event.x, deckWidth.value);
      }
    });

  const longPressGesture = Gesture.LongPress()
    .enabled(Boolean(currentAsset))
    .minDuration(350)
    .onStart(() => {
      runOnJS(showInspect)();
    })
    .onEnd(() => {
      runOnJS(hideInspect)();
    })
    .onFinalize(() => {
      runOnJS(hideInspect)();
    });

  const pinchGesture = Gesture.Pinch()
    .enabled(Boolean(currentAsset))
    .onStart(() => {
      runOnJS(hideInspect)();
      runOnJS(setSwipingFlag)(true);
    })
    .onUpdate((event) => {
      const nextScale = Math.min(
        Math.max(savedScale.value * event.scale, 1),
        MAX_PINCH_SCALE
      );
      pinchScale.value = nextScale;
      if (nextScale > 1) {
        pinchOffsetX.value =
          savedPinchX.value + event.focalX * 0.08 * (nextScale - 1);
        pinchOffsetY.value =
          savedPinchY.value + event.focalY * 0.08 * (nextScale - 1);
      } else {
        pinchOffsetX.value = 0;
        pinchOffsetY.value = 0;
      }
    })
    .onEnd(() => {
      if (pinchScale.value <= 1.02) {
        resetZoom();
      } else {
        savedScale.value = pinchScale.value;
        savedPinchX.value = pinchOffsetX.value;
        savedPinchY.value = pinchOffsetY.value;
      }
      runOnJS(setSwipingFlag)(false);
    });

  const panGesture = Gesture.Pan()
    .enabled(Boolean(currentAsset))
    .minDistance(10)
    .onStart(() => {
      runOnJS(hideInspect)();
      hapticArmedRef.current = false;
      runOnJS(setSwipingFlag)(true);
    })
    .onUpdate((event) => {
      if (pinchScale.value > 1.02) {
        pinchOffsetX.value = savedPinchX.value + event.translationX;
        pinchOffsetY.value = savedPinchY.value + event.translationY;
        return;
      }
      translateX.value = event.translationX;
      if (swipeActionEnabled && event.translationY < 0) {
        translateY.value = event.translationY * 0.35;
      } else {
        translateY.value = 0;
      }
      runOnJS(handleThresholdCheck)(event.translationX, event.translationY);
    })
    .onEnd((event) => {
      if (pinchScale.value > 1.02) {
        savedPinchX.value = pinchOffsetX.value;
        savedPinchY.value = pinchOffsetY.value;
        runOnJS(setSwipingFlag)(false);
        return;
      }

      if (!swipeActionEnabled) {
        if (event.translationX < -SWIPE_THRESHOLD_X) {
          runOnJS(finishStep)(1);
        } else if (event.translationX > SWIPE_THRESHOLD_X && index > 0) {
          runOnJS(finishStep)(-1);
        } else {
          translateX.value = withSpring(0, { damping: 24, stiffness: 320 });
          translateY.value = withSpring(0, { damping: 24, stiffness: 320 });
          runOnJS(setSwipingFlag)(false);
        }
        return;
      }

      if (
        event.translationY < -SWIPE_THRESHOLD_Y &&
        Math.abs(event.translationY) > Math.abs(event.translationX) * 0.9
      ) {
        runOnJS(finishDecision)('fav');
      } else if (event.translationX > SWIPE_THRESHOLD_X) {
        runOnJS(finishDecision)('keep');
      } else if (event.translationX < -SWIPE_THRESHOLD_X) {
        runOnJS(finishDecision)('trash');
      } else {
        translateX.value = withSpring(0, { damping: 24, stiffness: 320 });
        translateY.value = withSpring(0, { damping: 24, stiffness: 320 });
        runOnJS(setSwipingFlag)(false);
      }
    });

  const cardGesture = Gesture.Simultaneous(
    pinchGesture,
    longPressGesture,
    Gesture.Exclusive(panGesture, singleTapGesture)
  );

  const animatedCardStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
      ],
    };
  });

  const animatedPhotoStyle = useAnimatedStyle(() => {
    return {
      transform: [
        { translateX: pinchOffsetX.value },
        { translateY: pinchOffsetY.value },
        { scale: pinchScale.value },
      ],
    };
  });

  const keepBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return { opacity: Math.min(Math.max(translateX.value / SWIPE_THRESHOLD_X, 0), 1) };
  });

  const trashBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return { opacity: Math.min(Math.max(-translateX.value / SWIPE_THRESHOLD_X, 0), 1) };
  });

  const favBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return { opacity: Math.min(Math.max(-translateY.value / SWIPE_THRESHOLD_Y, 0), 1) };
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={[styles.backBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
          onPress={() => {
            resetCard();
            onBackToMenu();
          }}
        >
          <Text style={[styles.backBtnText, { color: textMain }]}>← {activeFilterLabel}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.counterBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
          onPress={onOpenGrid}
          disabled={totalInQueue === 0}
        >
          <Text style={[styles.counter, { color: textMain }]}>
            {totalInQueue === 0
              ? '0 / 0'
              : `${Math.min(index + 1, totalInQueue)} / ${totalInQueue} ⊞`}
          </Text>
        </TouchableOpacity>

        <View style={styles.topBadges}>
          <TouchableOpacity
            style={[styles.settingsBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
            onPress={onOpenSettings}
          >
            <Text style={[styles.settingsBtnText, { color: textMain }]}>Setări</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.trashBadge, trashCount === 0 && styles.disabledBtn]}
            disabled={trashCount === 0}
            onPress={onOpenTrash}
          >
            <Text style={styles.trashBadgeText}>Șterge ({trashCount})</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsStrip}>
        <Text style={[styles.statText, { color: textSub }]}>
          {currentDecisionTag ? `Status: ${currentDecisionTag}` : 'Nedecisă'}
        </Text>
        <Text style={[styles.statText, { color: textSub }]}>
          {swipeActionEnabled ? 'Swipe: Acțiune' : 'Swipe: Doar mutare'}
        </Text>
        <Text style={[styles.statText, { color: textSub }]}>2×Tap = Reset Zoom</Text>
      </View>

      <View style={styles.deckCenterArea}>
        <View
          style={styles.compactDeckBox}
          onLayout={(e) => {
            const w = e.nativeEvent?.layout?.width;
            if (w > 0) deckWidth.value = w;
          }}
        >
          {thirdSource ? (
            <Image
              source={thirdSource}
              style={[styles.photo, styles.hiddenPreload]}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={0}
            />
          ) : null}

          {nextSource ? (
            <Image
              source={nextSource}
              style={[styles.photo, styles.hiddenPreload]}
              contentFit="contain"
              cachePolicy="memory-disk"
              transition={0}
            />
          ) : null}

          {currentAsset ? (
            <GestureDetector gesture={cardGesture}>
              <Animated.View style={[styles.cardBox, animatedCardStyle]}>
                <Animated.View style={[styles.photoWrap, animatedPhotoStyle]}>
                  <Image
                    source={currentSource}
                    style={styles.photo}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                    transition={0}
                  />
                </Animated.View>

                {inspectVisible ? (
                  <View pointerEvents="none" style={styles.inspectBar}>
                    <Text style={styles.inspectText}>
                      {currentDecisionTag || 'Nedecisă'}
                      {assetMeta ? ` · ${assetMeta}` : ''}
                    </Text>
                  </View>
                ) : null}

                <Animated.View style={[styles.stamp, styles.keepStamp, keepBadgeStyle]}>
                  <Text style={styles.stampText}>PĂSTREAZĂ</Text>
                </Animated.View>

                <Animated.View style={[styles.stamp, styles.trashStamp, trashBadgeStyle]}>
                  <Text style={styles.stampText}>ȘTERGE</Text>
                </Animated.View>

                <Animated.View style={[styles.stamp, styles.favStamp, favBadgeStyle]}>
                  <Text style={styles.stampText}>FAVORIT</Text>
                </Animated.View>
              </Animated.View>
            </GestureDetector>
          ) : (
            <View style={styles.emptyBox}>
              {loadingMore ? (
                <ActivityIndicator size="large" />
              ) : (
                <>
                  <Text style={[styles.doneText, { color: textMain }]}>
                    Nu mai sunt poze în această secțiune.
                  </Text>
                  <TouchableOpacity
                    style={[styles.primaryBtn, { marginTop: 14 }]}
                    onPress={onBackToMenu}
                  >
                    <Text style={styles.primaryBtnText}>Înapoi la Organize</Text>
                  </TouchableOpacity>
                </>
              )}
            </View>
          )}
        </View>
      </View>

      <View style={styles.actionsWrap}>
        <View style={styles.categoryRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.catBtn, styles.memoryBtn]}
            onPress={() => triggerButtonDecision('memory')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Amintire</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.catBtn, styles.workBtn]}
            onPress={() => triggerButtonDecision('work')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Muncă</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => triggerButtonDecision('trash')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Șterge</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.actionBtn,
              styles.undoBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              !canUndo && styles.disabledBtn,
            ]}
            onPress={onUndo}
            disabled={!canUndo}
          >
            <Text style={[styles.undoText, { color: textMain }]}>Undo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.actionBtn, styles.favBtn]}
            onPress={() => triggerButtonDecision('fav')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Fav</Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[styles.actionBtn, styles.keepBtn]}
            onPress={() => triggerButtonDecision('keep')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Păstrează</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },
  primaryBtn: { backgroundColor: '#5337AD', paddingHorizontal: 20, paddingVertical: 12, borderWidth: 1, borderColor: '#7C5DFA' },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14, letterSpacing: 0.5 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  backBtn: { paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1 },
  backBtnText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.5 },
  counterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1 },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  counter: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  settingsBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  settingsBtnText: { fontWeight: '600', fontSize: 12 },
  trashBadge: { backgroundColor: '#DC2626', paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#EF4444' },
  trashBadgeText: { color: '#FFF', fontWeight: '700', fontSize: 13, letterSpacing: 0.5 },
  statsStrip: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 14, paddingTop: 6, paddingBottom: 4, gap: 8 },
  statText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3 },
  deckCenterArea: { flex: 1, width: '100%', paddingHorizontal: 0, paddingVertical: 4 },
  compactDeckBox: { flex: 1, width: '100%', position: 'relative' },
  cardBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoWrap: { width: '100%', height: '100%' },
  hiddenPreload: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0,
  },
  inspectBar: {
    position: 'absolute',
    bottom: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#404040',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inspectText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  photo: { width: '100%', height: '100%' },
  stamp: { position: 'absolute', top: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 2 },
  keepStamp: { left: 16, backgroundColor: '#166534', borderColor: '#4ADE80' },
  trashStamp: { right: 16, backgroundColor: '#991B1B', borderColor: '#F87171' },
  favStamp: { alignSelf: 'center', top: 24, backgroundColor: '#1D4ED8', borderColor: '#60A5FA' },
  stampText: { color: '#FFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.8 },
  doneText: { fontSize: 15, fontWeight: '700', textAlign: 'center', letterSpacing: 0.5 },
  actionsWrap: { gap: 6, paddingHorizontal: 16, paddingBottom: 16 },
  categoryRow: { flexDirection: 'row', gap: 6 },
  catBtn: { flex: 1, paddingVertical: 12, alignItems: 'center', borderWidth: 1 },
  memoryBtn: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  workBtn: { backgroundColor: '#B45309', borderColor: '#F59E0B' },
  actions: { flexDirection: 'row', gap: 6 },
  actionBtn: { flex: 1, paddingVertical: 14, alignItems: 'center', borderWidth: 1 },
  deleteBtn: { backgroundColor: '#991B1B', borderColor: '#DC2626' },
  undoBtn: {},
  favBtn: { backgroundColor: '#1D4ED8', borderColor: '#3B82F6' },
  keepBtn: { backgroundColor: '#166534', borderColor: '#22C55E' },
  actionText: { color: '#FFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.8 },
  undoText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.5 },
  disabledBtn: { opacity: 0.35 },
});