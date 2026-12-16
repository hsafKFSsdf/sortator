import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  SafeAreaView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { getAssetInfoAsync } from 'expo-media-library/legacy';
import { Ionicons } from '@expo/vector-icons';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import {
  SCREEN_WIDTH,
  SWIPE_THRESHOLD_Y,
} from '../constants/sortator';
import { triggerHaptic } from '../utils/haptics';

const BATCH_DELETE_MILESTONE = 25;
const PREFETCH_AHEAD = 3;
const PREFETCH_BEHIND = 2;

function formatAssetMeta(asset) {
  if (!asset) return '';
  const parts = [];
  if (typeof asset.duration === 'number' && asset.duration > 0) {
    const sec = Math.round(asset.duration);
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    parts.push(`${mins}:${String(rem).padStart(2, '0')}`);
  }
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

function getEdgeColorForAction(decision, isFavToggle = false) {
  if (isFavToggle) return '#3B82F6';
  if (decision === 'trash') return '#EF4444';
  if (decision === 'work') return '#F59E0B';
  return '#22C55E';
}

function DeckVideoPage({ uri, style }) {
  const player = useVideoPlayer(uri || null, (p) => {
    p.loop = true;
    p.muted = true;
  });

  useEffect(() => {
    try {
      if (!uri) {
        player.pause();
        return;
      }
      player.muted = true;
      player.loop = true;
      player.play();
    } catch {
      // Ignorăm
    }
  }, [uri, player]);

  if (!uri) return null;

  return (
    <VideoView
      player={player}
      style={style}
      contentFit="contain"
      nativeControls={true}
      allowsFullscreen={true}
    />
  );
}

const CarouselPageItem = React.memo(function CarouselPageItem({
  item,
  pageWidth,
  frameBorderCol,
  bg,
  canGoPrev,
  canGoNext,
  onStepPrev,
  onStepNext,
}) {
  const source = useMemo(() => (item?.uri ? { uri: item.uri } : null), [item?.uri]);

  return (
    <View style={[styles.carouselPage, { width: pageWidth, backgroundColor: bg }]}>
      <View style={[styles.photoFrame, { borderColor: frameBorderCol, backgroundColor: bg }]}>
        {item?.mediaType === 'video' && item?.uri ? (
          <DeckVideoPage uri={item.uri} style={styles.photo} />
        ) : (
          <Image
            source={source}
            style={styles.photo}
            contentFit="contain"
            cachePolicy="memory-disk"
            allowDownscaling={true}
            priority="high"
            transition={0}
          />
        )}

        <View pointerEvents="box-none" style={styles.sideTapLayer}>
          <TouchableOpacity
            activeOpacity={1}
            disabled={!canGoPrev}
            onPress={onStepPrev}
            style={styles.sideTapZone}
          />
          <View pointerEvents="none" style={styles.centerSpacer} />
          <TouchableOpacity
            activeOpacity={1}
            disabled={!canGoNext}
            onPress={onStepNext}
            style={styles.sideTapZone}
          />
        </View>
      </View>
    </View>
  );
});

export default function SortDeckScreen({
  themeMode = 'amoled',
  activeFilterLabel,
  queue = [],
  currentAsset,
  index,
  totalInQueue,
  sessionSortedCount = 0,
  currentDecisionTag,
  isCurrentAssetFavorite = false,
  swipeActionEnabled,
  hapticsEnabled = true,
  trashCount,
  canUndo,
  loadingMore,
  onBackToMenu,
  onOpenGrid,
  onOpenSettings,
  onOpenTrash,
  onBatchDelete,
  onQuickToggleSwipeMode,
  onOpenFullscreen,
  onCommitDecision,
  onToggleFavorite,
  onNavigateStep,
  onUndo,
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const panelBg = isWhite ? '#F3F4F6' : '#0A0A0A';
  const borderCol = isWhite ? '#D1D5DB' : '#262626';
  const frameBorderCol = isWhite ? '#CBD5E1' : '#2A2A2A';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const [pageWidth, setPageWidth] = useState(SCREEN_WIDTH);
  const [inspectVisible, setInspectVisible] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [edgeFlashColor, setEdgeFlashColor] = useState('#22C55E');

  const flatListRef = useRef(null);
  const hapticArmedRef = useRef(false);
  const prefetchedUrisRef = useRef(new Set());
  const currentAssetRef = useRef(currentAsset);
  currentAssetRef.current = currentAsset;
  const lastScrolledIndexRef = useRef(index);
  const skipNextEffectSyncRef = useRef(false);

  const translateY = useSharedValue(0);
  const edgeFlashOpacity = useSharedValue(0);

  const isVideo = currentAsset?.mediaType === 'video';
  const reachedDeleteMilestone = trashCount >= BATCH_DELETE_MILESTONE;
  const canSkipForward = index + 1 < totalInQueue;
  const canGoPrev = index > 0;
  const canGoNext = index + 1 < totalInQueue;
  const assetMeta = useMemo(() => formatAssetMeta(currentAsset), [currentAsset]);

  useEffect(() => {
    if (!Array.isArray(queue) || queue.length === 0) return;
    const startIdx = Math.max(0, index - PREFETCH_BEHIND);
    const endIdx = Math.min(queue.length - 1, index + PREFETCH_AHEAD);

    for (let i = startIdx; i <= endIdx; i += 1) {
      if (i === index) continue;
      const item = queue[i];
      if (!item || item.mediaType === 'video' || !item.uri) continue;
      if (prefetchedUrisRef.current.has(item.uri)) continue;

      prefetchedUrisRef.current.add(item.uri);
      if (prefetchedUrisRef.current.size > 160) {
        prefetchedUrisRef.current.clear();
        prefetchedUrisRef.current.add(item.uri);
      }

      Promise.resolve(
        Image.prefetch(item.uri, { cachePolicy: 'memory-disk' })
      ).catch(() => {
        // Ignorăm erorile de preîncărcare
      });
    }
  }, [queue, index]);

  useEffect(() => {
    setInspectVisible(false);
    if (!flatListRef.current || queue.length === 0) return;
    const safeIdx = Math.min(Math.max(index, 0), queue.length - 1);
    if (skipNextEffectSyncRef.current) {
      skipNextEffectSyncRef.current = false;
      return;
    }
    lastScrolledIndexRef.current = safeIdx;
    try {
      flatListRef.current.scrollToIndex({ index: safeIdx, animated: false });
    } catch {
      // Ignorăm până la layout
    }
  }, [index, queue.length]);

  const emitHaptic = useCallback(
    (type = 'light') => {
      if (!hapticsEnabled) return;
      triggerHaptic(type);
    },
    [hapticsEnabled]
  );

  const showActionConfirmation = useCallback(
    (decision, isFavToggle = false) => {
      setEdgeFlashColor(getEdgeColorForAction(decision, isFavToggle));
      if (decision === 'trash') {
        emitHaptic('medium');
      } else {
        emitHaptic('light');
      }
      edgeFlashOpacity.value = withSequence(
        withTiming(0.55, { duration: 80 }),
        withTiming(0, { duration: 240 })
      );
    },
    [emitHaptic, edgeFlashOpacity]
  );

  const showInspect = useCallback(() => {
    if (!currentAssetRef.current) return;
    setInspectVisible(true);
  }, []);

  const hideInspect = useCallback(() => {
    setInspectVisible(false);
  }, []);

  const openCurrentAssetFullscreen = useCallback(() => {
    const assetNow = currentAssetRef.current;
    if (!assetNow || assetNow.mediaType === 'video') return;
    onOpenFullscreen(assetNow);
  }, [onOpenFullscreen]);

  const finishDecision = useCallback(
    (decision) => {
      const normalized = decision === 'keep' ? 'memory' : decision;
      showActionConfirmation(normalized, false);
      onCommitDecision(normalized);
    },
    [onCommitDecision, showActionConfirmation]
  );

  const handleUpThresholdCheck = useCallback(
    (dy) => {
      if (!swipeActionEnabled) return;
      const crossed = dy < -SWIPE_THRESHOLD_Y;
      if (crossed && !hapticArmedRef.current) {
        hapticArmedRef.current = true;
        emitHaptic('light');
      } else if (!crossed && hapticArmedRef.current) {
        hapticArmedRef.current = false;
      }
    },
    [swipeActionEnabled, emitHaptic]
  );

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

  const verticalFavGesture = Gesture.Pan()
    .enabled(Boolean(currentAsset) && swipeActionEnabled)
    .activeOffsetY([-22, 22])
    .failOffsetX([-18, 18])
    .onStart(() => {
      runOnJS(hideInspect)();
      hapticArmedRef.current = false;
    })
    .onUpdate((event) => {
      if (event.translationY < 0) {
        translateY.value = event.translationY * 0.35;
      } else {
        translateY.value = 0;
      }
      runOnJS(handleUpThresholdCheck)(event.translationY);
    })
    .onEnd((event) => {
      if (event.translationY < -SWIPE_THRESHOLD_Y) {
        translateY.value = withTiming(0, { duration: 120 });
        runOnJS(finishDecision)('fav');
      } else {
        translateY.value = withTiming(0, { duration: 140 });
      }
    });

  const deckGestures = Gesture.Simultaneous(verticalFavGesture, longPressGesture);

  const animatedDeckStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
  }));

  const favBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return {
      opacity: Math.min(Math.max(-translateY.value / SWIPE_THRESHOLD_Y, 0), 1),
    };
  });

  const edgeFlashStyle = useAnimatedStyle(() => ({
    opacity: edgeFlashOpacity.value,
  }));

  const stepBy = useCallback(
    (delta) => {
      if (!delta || queue.length === 0) return;
      const targetIdx = Math.min(
        Math.max(lastScrolledIndexRef.current + delta, 0),
        queue.length - 1
      );
      const actualDelta = targetIdx - lastScrolledIndexRef.current;
      if (actualDelta === 0) return;
      lastScrolledIndexRef.current = targetIdx;
      skipNextEffectSyncRef.current = false;
      onNavigateStep(actualDelta);
    },
    [queue.length, onNavigateStep]
  );

  const handleStepPrev = useCallback(() => stepBy(-1), [stepBy]);
  const handleStepNext = useCallback(() => stepBy(1), [stepBy]);

  const triggerButtonDecision = (decision) => {
    if (!currentAssetRef.current) return;
    finishDecision(decision);
  };

  const handleSkipPress = useCallback(() => {
    if (!canSkipForward) return;
    emitHaptic('light');
    stepBy(1);
  }, [canSkipForward, emitHaptic, stepBy]);

  const triggerFavoriteToggle = useCallback(() => {
    if (!currentAssetRef.current) return;
    showActionConfirmation('fav', true);
    if (typeof onToggleFavorite === 'function') {
      onToggleFavorite();
    } else {
      onCommitDecision('fav');
    }
  }, [onToggleFavorite, onCommitDecision, showActionConfirmation]);

  const handleShareRealAsset = useCallback(async () => {
    const assetNow = currentAssetRef.current;
    if (!assetNow?.id || sharing) return;
    setSharing(true);
    emitHaptic('light');
    try {
      const info = await getAssetInfoAsync(assetNow.id);
      const realUri = info?.localUri || assetNow.uri;

      if (!realUri || realUri.startsWith('ph://')) {
        Alert.alert(
          'Fișier indisponibil local',
          'Elementul este doar în iCloud sau nu a putut fi accesat ca fișier local.'
        );
        return;
      }

      await Share.share(
        Platform.OS === 'ios'
          ? { url: realUri }
          : { url: realUri, message: assetNow.filename || '' }
      );
    } catch (e) {
      Alert.alert('Eroare la share', e?.message || String(e));
    } finally {
      setSharing(false);
    }
  }, [sharing, emitHaptic]);

  const handleMomentumScrollEnd = useCallback(
    (e) => {
      const offsetX = e?.nativeEvent?.contentOffset?.x ?? 0;
      const safeW = Math.max(pageWidth || SCREEN_WIDTH, 1);
      const nextIdx = Math.min(
        Math.max(Math.round(offsetX / safeW), 0),
        Math.max(queue.length - 1, 0)
      );
      const prevIdx = lastScrolledIndexRef.current;
      const delta = nextIdx - prevIdx;
      lastScrolledIndexRef.current = nextIdx;
      if (delta !== 0) {
        skipNextEffectSyncRef.current = true;
        onNavigateStep(delta);
      }
    },
    [pageWidth, queue.length, onNavigateStep]
  );

  const getItemLayout = useCallback(
    (_, idx) => ({
      length: pageWidth,
      offset: pageWidth * idx,
      index: idx,
    }),
    [pageWidth]
  );

  const renderPageItem = useCallback(
    ({ item }) => (
      <CarouselPageItem
        item={item}
        pageWidth={pageWidth}
        frameBorderCol={frameBorderCol}
        bg={bg}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
        onStepPrev={handleStepPrev}
        onStepNext={handleStepNext}
      />
    ),
    [pageWidth, frameBorderCol, bg, canGoPrev, canGoNext, handleStepPrev, handleStepNext]
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.topBar}>
        <TouchableOpacity
          style={[styles.iconTopBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
          onPress={onBackToMenu}
          accessibilityLabel="Înapoi"
        >
          <Ionicons name="chevron-back" size={18} color={textMain} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.counterBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
          onPress={onOpenGrid}
          disabled={totalInQueue === 0}
        >
          <Text style={[styles.counter, { color: textMain }]}>
            {totalInQueue === 0
              ? '0 / 0'
              : `${Math.min(index + 1, totalInQueue)} / ${totalInQueue}`}
          </Text>
          <Ionicons name="grid-outline" size={14} color={textMain} />
        </TouchableOpacity>

        <View style={styles.topBadges}>
          <TouchableOpacity
            style={[styles.iconTopBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
            onPress={onOpenSettings}
            accessibilityLabel="Setări"
          >
            <Ionicons name="settings-outline" size={18} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.trashBadge,
              reachedDeleteMilestone && styles.trashBadgeMilestone,
              trashCount === 0 && styles.disabledBtn,
            ]}
            disabled={trashCount === 0}
            onPress={reachedDeleteMilestone ? onBatchDelete : onOpenTrash}
            accessibilityLabel="Coș"
          >
            <Ionicons
              name={reachedDeleteMilestone ? 'trash' : 'trash-outline'}
              size={16}
              color="#FFF"
            />
            <Text style={styles.trashBadgeText}>{trashCount}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsStrip}>
        <Text style={[styles.statText, { color: textSub }]} numberOfLines={1}>
          {sessionSortedCount} ·{' '}
          {isCurrentAssetFavorite
            ? '★'
            : currentDecisionTag || '—'}
        </Text>

        <View pointerEvents="box-none" style={styles.centerActionSlot}>
          {currentAsset && !isVideo ? (
            <TouchableOpacity
              style={[
                styles.fullscreenCenterBtn,
                { backgroundColor: panelBg, borderColor: borderCol },
              ]}
              onPress={openCurrentAssetFullscreen}
              accessibilityLabel="Fullscreen"
            >
              <Ionicons name="expand-outline" size={16} color={textMain} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.quickControlsRow}>
          <TouchableOpacity
            style={[
              styles.quickIconChip,
              {
                backgroundColor: swipeActionEnabled ? '#1E1B4B' : panelBg,
                borderColor: swipeActionEnabled ? '#7C5DFA' : borderCol,
              },
            ]}
            onPress={onQuickToggleSwipeMode}
            accessibilityLabel="Mod swipe"
          >
            <Ionicons
              name={swipeActionEnabled ? 'flash' : 'swap-horizontal'}
              size={15}
              color={swipeActionEnabled ? '#DDD6FE' : textSub}
            />
          </TouchableOpacity>
        </View>
      </View>

      <View
        style={styles.deckCenterArea}
        onLayout={(e) => {
          const w = e?.nativeEvent?.layout?.width;
          if (w && w > 0 && Math.abs(w - pageWidth) > 1) {
            setPageWidth(w);
          }
        }}
      >
        {queue.length > 0 && currentAsset ? (
          <GestureDetector gesture={deckGestures}>
            <Animated.View style={[styles.bufferViewport, { backgroundColor: bg }, animatedDeckStyle]}>
              <FlatList
                ref={flatListRef}
                data={queue}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderPageItem}
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                initialNumToRender={2}
                maxToRenderPerBatch={2}
                windowSize={3}
                getItemLayout={getItemLayout}
                onMomentumScrollEnd={handleMomentumScrollEnd}
                onScrollToIndexFailed={() => {}}
              />

              <Animated.View
                pointerEvents="none"
                style={[
                  styles.edgeFlashOverlay,
                  { borderColor: edgeFlashColor },
                  edgeFlashStyle,
                ]}
              />

              {isVideo ? (
                <View pointerEvents="none" style={styles.videoTag}>
                  <Ionicons name="videocam" size={12} color="#FBBF24" />
                  {assetMeta ? (
                    <Text style={styles.videoTagText}>{assetMeta}</Text>
                  ) : null}
                </View>
              ) : null}

              {inspectVisible ? (
                <View pointerEvents="none" style={styles.inspectBar}>
                  <Text style={styles.inspectText}>
                    {isCurrentAssetFavorite ? '★ · ' : ''}
                    {currentDecisionTag || '—'}
                    {assetMeta ? ` · ${assetMeta}` : ''}
                  </Text>
                </View>
              ) : null}

              <Animated.View style={[styles.stamp, styles.favStamp, favBadgeStyle]}>
                <Ionicons name="star" size={16} color="#FACC15" />
              </Animated.View>
            </Animated.View>
          </GestureDetector>
        ) : (
          <View style={styles.emptyBox}>
            {loadingMore ? (
              <ActivityIndicator size="large" color={textMain} />
            ) : (
              <TouchableOpacity
                style={styles.primaryBtn}
                onPress={onBackToMenu}
                accessibilityLabel="Înapoi"
              >
                <Ionicons name="arrow-back" size={20} color="#FFF" />
              </TouchableOpacity>
            )}
          </View>
        )}
      </View>

      <View style={styles.actionsWrap}>
        <View style={styles.utilityRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              !canUndo && styles.disabledBtn,
            ]}
            onPress={() => {
              emitHaptic('light');
              onUndo();
            }}
            disabled={!canUndo}
            accessibilityLabel="Undo"
          >
            <Ionicons name="arrow-undo" size={18} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              (!currentAsset || sharing) && styles.disabledBtn,
            ]}
            onPress={handleShareRealAsset}
            disabled={!currentAsset || sharing}
            accessibilityLabel="Share"
          >
            {sharing ? (
              <ActivityIndicator size="small" color={textMain} />
            ) : (
              <Ionicons name="share-outline" size={18} color={textMain} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={triggerFavoriteToggle}
            disabled={!currentAsset}
            accessibilityLabel="Favorit"
          >
            <Ionicons
              name={isCurrentAssetFavorite ? 'star' : 'star-outline'}
              size={18}
              color={isCurrentAssetFavorite ? '#FACC15' : textMain}
            />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              !canSkipForward && styles.disabledBtn,
            ]}
            onPress={handleSkipPress}
            disabled={!canSkipForward}
            accessibilityLabel="Skip"
          >
            <Ionicons name="play-forward-outline" size={18} color={textMain} />
          </TouchableOpacity>
        </View>

        <View style={styles.primaryDecisionsRow}>
          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.bigDecisionBtn,
              styles.deleteBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={() => triggerButtonDecision('trash')}
            disabled={!currentAsset}
            accessibilityLabel="Șterge"
          >
            <Ionicons name="trash-outline" size={24} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.bigDecisionBtn,
              styles.workBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={() => triggerButtonDecision('work')}
            disabled={!currentAsset}
            accessibilityLabel="Muncă"
          >
            <Ionicons name="briefcase-outline" size={24} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.bigDecisionBtn,
              styles.memoryBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={() => triggerButtonDecision('memory')}
            disabled={!currentAsset}
            accessibilityLabel="Amintire"
          >
            <Ionicons name="checkmark-outline" size={26} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },
  primaryBtn: { backgroundColor: '#5337AD', paddingHorizontal: 20, paddingVertical: 12, borderWidth: 1, borderColor: '#7C5DFA' },
  topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 6 },
  iconTopBtn: { width: 36, height: 32, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  counterBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, height: 32, borderWidth: 1 },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  counter: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  trashBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#991B1B', paddingHorizontal: 10, height: 32, borderWidth: 1, borderColor: '#DC2626' },
  trashBadgeMilestone: { backgroundColor: '#DC2626', borderColor: '#FCA5A5' },
  trashBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
  statsStrip: { position: 'relative', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4, minHeight: 34 },
  statText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3, zIndex: 1 },
  centerActionSlot: { position: 'absolute', left: 0, right: 0, top: 6, bottom: 4, alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  fullscreenCenterBtn: { width: 42, height: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  quickControlsRow: { flexDirection: 'row', alignItems: 'center', gap: 6, zIndex: 3 },
  quickIconChip: { width: 30, height: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  deckCenterArea: { flex: 1, width: '100%', paddingHorizontal: 0, paddingVertical: 4 },
  bufferViewport: {
    flex: 1,
    width: '100%',
    overflow: 'hidden',
    position: 'relative',
  },
  carouselPage: {
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoFrame: {
    width: '100%',
    height: '100%',
    borderWidth: 1,
    position: 'relative',
  },
  sideTapLayer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    zIndex: 10,
  },
  sideTapZone: {
    width: '22%',
    height: '100%',
  },
  centerSpacer: {
    flex: 1,
    height: '100%',
  },
  videoTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    zIndex: 12,
  },
  videoTagText: {
    color: '#FBBF24',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  inspectBar: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#404040',
    paddingHorizontal: 12,
    paddingVertical: 6,
    zIndex: 12,
  },
  inspectText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  edgeFlashOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 2,
    zIndex: 15,
  },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  photo: { width: '100%', height: '100%' },
  stamp: { position: 'absolute', top: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 2, zIndex: 12 },
  favStamp: { alignSelf: 'center', top: 24, backgroundColor: '#111827', borderColor: '#FACC15' },
  actionsWrap: { gap: 8, paddingHorizontal: 10, paddingBottom: Platform.OS === 'ios' ? 22 : 16 },
  utilityRow: { flexDirection: 'row', gap: 6 },
  utilBtn: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  primaryDecisionsRow: { flexDirection: 'row', gap: 8 },
  bigDecisionBtn: { flex: 1, height: 60, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  deleteBtn: { backgroundColor: '#991B1B', borderColor: '#EF4444' },
  memoryBtn: { backgroundColor: '#166534', borderColor: '#22C55E' },
  workBtn: { backgroundColor: '#B45309', borderColor: '#F59E0B' },
  disabledBtn: { opacity: 0.35 },
});