import React, { useCallback, useEffect, useRef } from 'react';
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
  withTiming,
} from 'react-native-reanimated';
import {
  CARD_BLOCK_HEIGHT,
  SCREEN_HEIGHT,
  SCREEN_WIDTH,
  SWIPE_THRESHOLD_X,
  SWIPE_THRESHOLD_Y,
} from '../constants/sortator';
import { triggerHaptic } from '../utils/haptics';

export default function SortDeckScreen({
  activeFilterLabel,
  currentAsset,
  nextAsset,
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
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const hapticArmedRef = useRef(false);
  const isSwipingRef = useRef(false);

  const resetCard = useCallback(() => {
    translateX.value = 0;
    translateY.value = 0;
    hapticArmedRef.current = false;
    isSwipingRef.current = false;
  }, [translateX, translateY]);

  useEffect(() => {
    resetCard();
  }, [currentAsset?.id, index, resetCard]);

  const setSwipingFlag = useCallback((val) => {
    isSwipingRef.current = val;
  }, []);

  const handleOpenTap = useCallback(() => {
    if (currentAsset && !isSwipingRef.current) {
      onOpenFullscreen(currentAsset);
    }
  }, [currentAsset, onOpenFullscreen]);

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
    triggerHaptic('light');
    isSwipingRef.current = true;

    let targetX = 0;
    let targetY = 0;
    if (decision === 'keep' || decision === 'memory') targetX = SCREEN_WIDTH * 1.25;
    else if (decision === 'trash') targetX = -SCREEN_WIDTH * 1.25;
    else if (decision === 'fav') targetY = -SCREEN_HEIGHT * 0.75;
    else if (decision === 'work') targetY = SCREEN_HEIGHT * 0.55;

    translateX.value = withTiming(targetX, { duration: 160 }, (finished) => {
      if (finished) {
        runOnJS(finishDecision)(decision);
      } else {
        runOnJS(setSwipingFlag)(false);
      }
    });
    translateY.value = withTiming(targetY, { duration: 160 });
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
    .maxDistance(8)
    .onEnd((_event, success) => {
      if (success) {
        runOnJS(handleOpenTap)();
      }
    });

  const panGesture = Gesture.Pan()
    .enabled(Boolean(currentAsset))
    .minDistance(12)
    .onStart(() => {
      hapticArmedRef.current = false;
      runOnJS(setSwipingFlag)(true);
    })
    .onUpdate((event) => {
      translateX.value = event.translationX;
      if (swipeActionEnabled) {
        translateY.value =
          event.translationY < 0
            ? event.translationY * 0.8
            : event.translationY * 0.22;
      } else {
        translateY.value = event.translationY * 0.12;
      }
      runOnJS(handleThresholdCheck)(event.translationX, event.translationY);
    })
    .onEnd((event) => {
      if (!swipeActionEnabled) {
        if (event.translationX < -SWIPE_THRESHOLD_X) {
          translateX.value = withTiming(-SCREEN_WIDTH * 1.2, { duration: 150 }, (finished) => {
            if (finished) {
              runOnJS(finishStep)(1);
            } else {
              runOnJS(setSwipingFlag)(false);
            }
          });
        } else if (event.translationX > SWIPE_THRESHOLD_X && index > 0) {
          translateX.value = withTiming(SCREEN_WIDTH * 1.2, { duration: 150 }, (finished) => {
            if (finished) {
              runOnJS(finishStep)(-1);
            } else {
              runOnJS(setSwipingFlag)(false);
            }
          });
        } else {
          translateX.value = withSpring(0, { damping: 20, stiffness: 260 });
          translateY.value = withSpring(0, { damping: 20, stiffness: 260 });
          runOnJS(setSwipingFlag)(false);
        }
        return;
      }

      if (
        event.translationY < -SWIPE_THRESHOLD_Y &&
        Math.abs(event.translationY) > Math.abs(event.translationX) * 0.85
      ) {
        translateY.value = withTiming(
          -SCREEN_HEIGHT * 0.75,
          { duration: 160 },
          (finished) => {
            if (finished) {
              runOnJS(finishDecision)('fav');
            } else {
              runOnJS(setSwipingFlag)(false);
            }
          }
        );
      } else if (event.translationX > SWIPE_THRESHOLD_X) {
        translateX.value = withTiming(
          SCREEN_WIDTH * 1.25,
          { duration: 160 },
          (finished) => {
            if (finished) {
              runOnJS(finishDecision)('keep');
            } else {
              runOnJS(setSwipingFlag)(false);
            }
          }
        );
      } else if (event.translationX < -SWIPE_THRESHOLD_X) {
        translateX.value = withTiming(
          -SCREEN_WIDTH * 1.25,
          { duration: 160 },
          (finished) => {
            if (finished) {
              runOnJS(finishDecision)('trash');
            } else {
              runOnJS(setSwipingFlag)(false);
            }
          }
        );
      } else {
        translateX.value = withSpring(0, { damping: 20, stiffness: 260 });
        translateY.value = withSpring(0, { damping: 20, stiffness: 260 });
        runOnJS(setSwipingFlag)(false);
      }
    });

  const cardGesture = Gesture.Exclusive(panGesture, singleTapGesture);

  const animatedCardStyle = useAnimatedStyle(() => {
    const rotateDeg = (translateX.value / SCREEN_WIDTH) * 11;
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotateDeg}deg` },
      ],
    };
  });

  const nextCardStyle = useAnimatedStyle(() => {
    const progress = Math.min(
      Math.max(
        Math.max(
          Math.abs(translateX.value) / SWIPE_THRESHOLD_X,
          Math.max(-translateY.value, 0) / SWIPE_THRESHOLD_Y
        ),
        0
      ),
      1
    );
    return {
      transform: [{ scale: 0.94 + progress * 0.06 }],
      opacity: 0.85 + progress * 0.15,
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
    <SafeAreaView style={styles.container}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => {
            resetCard();
            onBackToMenu();
          }}
        >
          <Text style={styles.backBtnText}>← {activeFilterLabel}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.counterBtn}
          onPress={onOpenGrid}
          disabled={totalInQueue === 0}
        >
          <Text style={styles.counter}>
            {totalInQueue === 0
              ? '0 / 0'
              : `${Math.min(index + 1, totalInQueue)} / ${totalInQueue} ⊞`}
          </Text>
        </TouchableOpacity>

        <View style={styles.topBadges}>
          <TouchableOpacity style={styles.settingsBtn} onPress={onOpenSettings}>
            <Text style={styles.settingsBtnText}>Setări</Text>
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
        <Text style={styles.statText}>
          {currentDecisionTag ? `Status: ${currentDecisionTag}` : 'Nedecisă'}
        </Text>
        <Text style={styles.statText}>
          {swipeActionEnabled ? 'Swipe: Acțiune' : 'Swipe: Doar mutare'}
        </Text>
        <Text style={styles.statText}>Tap = Fullscreen</Text>
      </View>

      <View style={styles.deckCenterArea}>
        <View style={styles.compactDeckBox}>
          {nextAsset ? (
            <Animated.View style={[styles.cardBox, styles.nextCard, nextCardStyle]}>
              <Image
                key={`next-${nextAsset.id}`}
                source={{ uri: nextAsset.uri }}
                style={styles.photo}
                contentFit="contain"
                cachePolicy="memory-disk"
              />
            </Animated.View>
          ) : null}

          {currentAsset ? (
            <GestureDetector gesture={cardGesture}>
              <Animated.View style={[styles.cardBox, animatedCardStyle]}>
                <Image
                  key={`cur-${currentAsset.id}`}
                  source={{ uri: currentAsset.uri }}
                  style={styles.photo}
                  contentFit="contain"
                  cachePolicy="memory-disk"
                />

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
                  <Text style={styles.doneText}>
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
            style={[styles.catBtn, styles.memoryBtn]}
            onPress={() => triggerButtonDecision('memory')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Amintire</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.catBtn, styles.workBtn]}
            onPress={() => triggerButtonDecision('work')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Muncă</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.deleteBtn]}
            onPress={() => triggerButtonDecision('trash')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Șterge</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.undoBtn, !canUndo && styles.disabledBtn]}
            onPress={onUndo}
            disabled={!canUndo}
          >
            <Text style={styles.undoText}>Undo</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, styles.favBtn]}
            onPress={() => triggerButtonDecision('fav')}
            disabled={!currentAsset}
          >
            <Text style={styles.actionText}>Fav</Text>
          </TouchableOpacity>

          <TouchableOpacity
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
  container: { flex: 1, backgroundColor: '#111317', justifyContent: 'space-between' },
  primaryBtn: { backgroundColor: '#5337AD', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  primaryBtnText: { color: '#FFF', fontWeight: '600', fontSize: 15 },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  backBtn: { backgroundColor: '#232730', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  backBtnText: { color: '#FFF', fontWeight: '700', fontSize: 12 },
  counterBtn: { backgroundColor: '#1E222B', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#2F3542' },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  counter: { color: '#E5E7EB', fontSize: 13, fontWeight: '700' },
  settingsBtn: { backgroundColor: '#272B33', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  settingsBtnText: { color: '#E5E7EB', fontWeight: '600', fontSize: 12 },
  trashBadge: { backgroundColor: '#DC2626', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  trashBadgeText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  statsStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  statText: { color: '#9CA3AF', fontSize: 11, fontWeight: '500' },
  deckCenterArea: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  compactDeckBox: { height: CARD_BLOCK_HEIGHT, width: '100%', position: 'relative' },
  cardBox: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#1B1E24',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#262B35',
  },
  nextCard: { backgroundColor: '#16191F' },
  emptyBox: { flex: 1, borderRadius: 16, backgroundColor: '#1B1E24', alignItems: 'center', justifyContent: 'center', padding: 20 },
  photo: { width: '100%', height: '100%' },
  stamp: { position: 'absolute', top: 20, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8, borderWidth: 2 },
  keepStamp: { left: 16, backgroundColor: 'rgba(22, 101, 52, 0.88)', borderColor: '#4ADE80' },
  trashStamp: { right: 16, backgroundColor: 'rgba(153, 27, 27, 0.88)', borderColor: '#F87171' },
  favStamp: { alignSelf: 'center', top: 24, backgroundColor: 'rgba(30, 58, 138, 0.92)', borderColor: '#60A5FA' },
  stampText: { color: '#FFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.8 },
  doneText: { color: '#FFF', fontSize: 16, textAlign: 'center' },
  actionsWrap: { gap: 8, paddingHorizontal: 16, paddingBottom: 16 },
  categoryRow: { flexDirection: 'row', gap: 8 },
  catBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
  memoryBtn: { backgroundColor: '#1D4ED8' },
  workBtn: { backgroundColor: '#B45309' },
  actions: { flexDirection: 'row', gap: 8 },
  actionBtn: { flex: 1, paddingVertical: 13, borderRadius: 12, alignItems: 'center' },
  deleteBtn: { backgroundColor: '#991B1B' },
  undoBtn: { backgroundColor: '#272B33' },
  favBtn: { backgroundColor: '#2563EB' },
  keepBtn: { backgroundColor: '#166534' },
  actionText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  undoText: { color: '#E5E7EB', fontWeight: '600', fontSize: 13 },
  disabledBtn: { opacity: 0.4 },
});