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
import { SCREEN_WIDTH, SWIPE_THRESHOLD_Y } from '../constants/sortator';
import { t } from '../constants/i18n';
import { triggerHaptic } from '../utils/haptics';

const BATCH_DELETE_MILESTONE = 25;
const PREFETCH_AHEAD = 2;
const PREFETCH_BEHIND = 1;
const MAX_PREFETCH_CACHE = 80;
const SWIPE_THRESHOLD_X = 85;

function formatAssetMeta(asset, language = 'ro') {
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
      parts.push(d.toLocaleDateString(language === 'en' ? 'en-US' : 'ro-RO'));
    }
  }
  return parts.join(' · ');
}

function computeFittedFrame(asset, maxW, maxH) {
  const safeW = Math.max(Math.floor(maxW || SCREEN_WIDTH), 1);
  const safeH = Math.max(Math.floor(maxH || 400), 1);
  const aw = asset?.width || 0;
  const ah = asset?.height || 0;

  if (!aw || !ah) {
    return { width: safeW, height: safeH };
  }

  const ratio = aw / ah;
  const boxRatio = safeW / safeH;

  if (ratio > boxRatio) {
    return {
      width: safeW,
      height: Math.max(Math.floor(safeW / ratio), 1),
    };
  }
  return {
    width: Math.max(Math.floor(safeH * ratio), 1),
    height: safeH,
  };
}

function getEdgeColorForAction(decision, isFavToggle = false) {
  if (isFavToggle || decision === 'fav') return '#FACC15';
  if (decision === 'trash') return '#EF4444';
  if (decision === 'work') return '#F59E0B';
  return '#22C55E';
}

function DeckVideoPage({
  asset,
  isActive,
  initialMuted = true,
  language = 'ro',
  style,
  onAssetSizeResolved,
}) {
  const [resolvedUri, setResolvedUri] = useState(null);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadError(false);

    if (!asset?.id || !isActive) {
      setResolvedUri(null);
      return undefined;
    }

    const fallbackUri =
      asset.uri && !asset.uri.startsWith('ph://') ? asset.uri : null;
    setResolvedUri(fallbackUri);

    (async () => {
      try {
        const info = await getAssetInfoAsync(asset.id);
        if (cancelled) return;
        const bestUri = info?.localUri || info?.uri || asset.uri || null;
        if (bestUri) {
          setResolvedUri(bestUri);
        }
        const fSize = info?.fileSize || info?.size || 0;
        if (fSize > 0 && typeof onAssetSizeResolved === 'function') {
          onAssetSizeResolved(asset.id, fSize);
        }
      } catch {
        if (!cancelled && asset.uri) setResolvedUri(asset.uri);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [asset?.id, asset?.uri, isActive, onAssetSizeResolved]);

  const activeSource = isActive ? resolvedUri : null;

  const player = useVideoPlayer(activeSource, (p) => {
    p.loop = true;
    p.muted = Boolean(initialMuted);
  });

  useEffect(() => {
    if (!player) return undefined;

    try {
      if (isActive && resolvedUri) {
        player.loop = true;
        if (!player.playing) {
          player.play();
        }
      } else {
        player.pause();
      }
    } catch {
      setLoadError(true);
    }

    return () => {
      try {
        player.pause();
      } catch {
        // Ignorăm la unmount
      }
    };
  }, [isActive, resolvedUri, player]);

  if (!isActive || !resolvedUri) {
    return (
      <Image
        source={asset?.uri ? { uri: asset.uri } : null}
        style={style}
        contentFit="contain"
        cachePolicy="memory-disk"
        transition={0}
      />
    );
  }

  if (loadError) {
    return (
      <View style={[style, styles.videoPlaceholder]}>
        <Ionicons name="alert-circle-outline" size={28} color="#F59E0B" />
        <Text style={styles.videoErrorText}>
          {t(language, 'videoLocalUnavailable')}
        </Text>
      </View>
    );
  }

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
  isActive,
  sessionMuted,
  language,
  pageWidth,
  pageHeight,
  frameBorderCol,
  showPhotoFrameEnabled,
  swipeActionEnabled,
  bg,
  canGoPrev,
  canGoNext,
  onStepPrev,
  onStepNext,
  onDoubleTapCenter,
  onAssetSizeResolved,
}) {
  const source = useMemo(() => (item?.uri ? { uri: item.uri } : null), [item?.uri]);
  const fitted = useMemo(
    () => computeFittedFrame(item, pageWidth, pageHeight),
    [item, pageWidth, pageHeight]
  );

  const lastTapRef = useRef(0);
  const handleCenterPress = useCallback(() => {
    if (!item || item.mediaType === 'video') return;
    const now = Date.now();
    if (now - lastTapRef.current < 260) {
      lastTapRef.current = 0;
      onDoubleTapCenter();
    } else {
      lastTapRef.current = now;
    }
  }, [item, onDoubleTapCenter]);

  const isVideoItem = item?.mediaType === 'video';

  return (
    <View style={[styles.carouselPage, { width: pageWidth, backgroundColor: bg }]}>
      <View
        style={[
          styles.photoFrame,
          {
            width: fitted.width,
            height: fitted.height,
            borderWidth: showPhotoFrameEnabled ? 1 : 0,
            borderColor: showPhotoFrameEnabled ? frameBorderCol : 'transparent',
            backgroundColor: bg,
          },
        ]}
      >
        {isVideoItem ? (
          <DeckVideoPage
            asset={item}
            isActive={isActive}
            initialMuted={sessionMuted}
            language={language}
            style={styles.photo}
            onAssetSizeResolved={onAssetSizeResolved}
          />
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
      </View>

      {!isVideoItem && !swipeActionEnabled ? (
        <View pointerEvents="box-none" style={styles.sideTapLayer}>
          <TouchableOpacity
            activeOpacity={1}
            disabled={!canGoPrev}
            onPress={onStepPrev}
            style={styles.sideTapZone}
          />
          <TouchableOpacity
            activeOpacity={1}
            onPress={handleCenterPress}
            style={styles.centerDoubleTapZone}
          />
          <TouchableOpacity
            activeOpacity={1}
            disabled={!canGoNext}
            onPress={onStepNext}
            style={styles.sideTapZone}
          />
        </View>
      ) : null}
    </View>
  );
});

export default function SortDeckScreen({
  themeMode = 'amoled',
  language = 'ro',
  queue = [],
  currentAsset,
  index,
  totalInQueue,
  sessionSortedCount = 0,
  currentDecisionTag,
  isCurrentAssetFavorite = false,
  swipeActionEnabled,
  showPhotoFrameEnabled = true,
  showWorkButtonEnabled = true,
  showProgressBarEnabled = false,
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
  onAssetSizeResolved,
  onUndo,
}) {
  const isWhite = themeMode === 'white';
  const isIos6 = themeMode === 'ios6';

  const bg = isWhite ? '#FFFFFF' : isIos6 ? '#3A3F47' : '#000000';
  const panelBg = isWhite ? '#F3F4F6' : isIos6 ? '#2C323A' : '#0A0A0A';
  const borderCol = isWhite ? '#D1D5DB' : isIos6 ? '#55606E' : '#262626';
  const frameBorderCol = isWhite ? '#9CA3AF' : isIos6 ? '#8A96A6' : '#3F3F46';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : isIos6 ? '#C0C8D1' : '#A3A3A3';

  const [viewportSize, setViewportSize] = useState({
    width: SCREEN_WIDTH,
    height: 460,
  });
  const [inspectVisible, setInspectVisible] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [edgeFlashColor, setEdgeFlashColor] = useState('#22C55E');
  const [sessionVideoMuted] = useState(true);

  const flatListRef = useRef(null);
  const hapticArmedRef = useRef(false);
  const prefetchedMapRef = useRef(new Map());
  const currentAssetRef = useRef(currentAsset);
  currentAssetRef.current = currentAsset;
  const lastScrolledIndexRef = useRef(index);
  const skipNextEffectSyncRef = useRef(false);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const edgeFlashOpacity = useSharedValue(0);

  const isVideo = currentAsset?.mediaType === 'video';
  const reachedDeleteMilestone = trashCount >= BATCH_DELETE_MILESTONE;
  const canSkipForward = index + 1 < totalInQueue;
  const canGoPrev = index > 0;
  const canGoNext = index + 1 < totalInQueue;
  const assetMeta = useMemo(
    () => formatAssetMeta(currentAsset, language),
    [currentAsset, language]
  );
  const progressPct =
    totalInQueue > 0
      ? Math.min(Math.max(((index + 1) / totalInQueue) * 100, 0), 100)
      : 0;

  useEffect(() => {
    if (!Array.isArray(queue) || queue.length === 0) return;
    const startIdx = Math.max(0, index - PREFETCH_BEHIND);
    const endIdx = Math.min(queue.length - 1, index + PREFETCH_AHEAD);

    for (let i = startIdx; i <= endIdx; i += 1) {
      if (i === index) continue;
      const item = queue[i];
      if (!item || item.mediaType === 'video' || !item.uri) continue;
      if (prefetchedMapRef.current.has(item.uri)) continue;

      prefetchedMapRef.current.set(item.uri, true);
      if (prefetchedMapRef.current.size > MAX_PREFETCH_CACHE) {
        const oldestKey = prefetchedMapRef.current.keys().next().value;
        if (oldestKey) prefetchedMapRef.current.delete(oldestKey);
      }

      Promise.resolve(
        Image.prefetch(item.uri, { cachePolicy: 'memory-disk' })
      ).catch(() => {});
    }
  }, [queue, index]);

  useEffect(() => {
    setInspectVisible(false);
    translateX.value = 0;
    translateY.value = 0;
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
  }, [index, queue.length, translateX, translateY]);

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
      emitHaptic(decision === 'trash' ? 'medium' : 'light');
      edgeFlashOpacity.value = withSequence(
        withTiming(0.75, { duration: 90 }),
        withTiming(0, { duration: 260 })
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
      showActionConfirmation(normalized, normalized === 'fav');
      onCommitDecision(normalized);
    },
    [onCommitDecision, showActionConfirmation]
  );

  const handleThresholdCheck = useCallback(
    (dx, dy) => {
      if (!swipeActionEnabled) return;
      const crossed =
        Math.abs(dx) > SWIPE_THRESHOLD_X || dy < -SWIPE_THRESHOLD_Y;
      if (crossed && !hapticArmedRef.current) {
        hapticArmedRef.current = true;
        emitHaptic('light');
      } else if (!crossed && hapticArmedRef.current) {
        hapticArmedRef.current = false;
      }
    },
    [swipeActionEnabled, emitHaptic]
  );

  const longPressGesture = useMemo(
    () =>
      Gesture.LongPress()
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
        }),
    [currentAsset, showInspect, hideInspect]
  );

  const actionSwipeGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(Boolean(currentAsset) && Boolean(swipeActionEnabled))
        .minDistance(12)
        .onStart(() => {
          runOnJS(hideInspect)();
          hapticArmedRef.current = false;
        })
        .onUpdate((event) => {
          translateX.value = event.translationX * 0.55;
          translateY.value =
            event.translationY < 0 ? event.translationY * 0.45 : 0;
          runOnJS(handleThresholdCheck)(event.translationX, event.translationY);
        })
        .onEnd((event) => {
          const { translationX: dx, translationY: dy } = event;
          translateX.value = withTiming(0, { duration: 130 });
          translateY.value = withTiming(0, { duration: 130 });

          if (dx < -SWIPE_THRESHOLD_X) {
            runOnJS(finishDecision)('trash');
          } else if (dx > SWIPE_THRESHOLD_X) {
            runOnJS(finishDecision)('memory');
          } else if (dy < -SWIPE_THRESHOLD_Y) {
            runOnJS(finishDecision)('fav');
          }
        }),
    [
      currentAsset,
      swipeActionEnabled,
      hideInspect,
      handleThresholdCheck,
      finishDecision,
      translateX,
      translateY,
    ]
  );

  const deckGestures = useMemo(
    () =>
      swipeActionEnabled
        ? Gesture.Simultaneous(actionSwipeGesture, longPressGesture)
        : longPressGesture,
    [swipeActionEnabled, actionSwipeGesture, longPressGesture]
  );

  const animatedDeckStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: swipeActionEnabled ? translateX.value : 0 },
      { translateY: swipeActionEnabled ? translateY.value : 0 },
    ],
  }));

  const trashStampStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return {
      opacity: Math.min(Math.max(-translateX.value / SWIPE_THRESHOLD_X, 0), 1),
    };
  });

  const keepStampStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return {
      opacity: Math.min(Math.max(translateX.value / SWIPE_THRESHOLD_X, 0), 1),
    };
  });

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
          t(language, 'shareUnavailableTitle'),
          t(language, 'shareUnavailableBody')
        );
        return;
      }

      await Share.share(
        Platform.OS === 'ios'
          ? { url: realUri }
          : { url: realUri, message: assetNow.filename || '' }
      );
    } catch (e) {
      Alert.alert(t(language, 'shareErrorTitle'), e?.message || String(e));
    } finally {
      setSharing(false);
    }
  }, [sharing, emitHaptic, language]);

  const handleMomentumScrollEnd = useCallback(
    (e) => {
      if (swipeActionEnabled) return;
      const offsetX = e?.nativeEvent?.contentOffset?.x ?? 0;
      const safeW = Math.max(viewportSize.width || SCREEN_WIDTH, 1);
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
    [swipeActionEnabled, viewportSize.width, queue.length, onNavigateStep]
  );

  const getItemLayout = useCallback(
    (_, idx) => ({
      length: viewportSize.width,
      offset: viewportSize.width * idx,
      index: idx,
    }),
    [viewportSize.width]
  );

  const renderPageItem = useCallback(
    ({ item, index: itemIdx }) => (
      <CarouselPageItem
        item={item}
        isActive={itemIdx === index}
        sessionMuted={sessionVideoMuted}
        language={language}
        pageWidth={viewportSize.width}
        pageHeight={viewportSize.height}
        frameBorderCol={frameBorderCol}
        showPhotoFrameEnabled={showPhotoFrameEnabled}
        swipeActionEnabled={swipeActionEnabled}
        bg={bg}
        canGoPrev={canGoPrev}
        canGoNext={canGoNext}
        onStepPrev={handleStepPrev}
        onStepNext={handleStepNext}
        onDoubleTapCenter={openCurrentAssetFullscreen}
        onAssetSizeResolved={onAssetSizeResolved}
      />
    ),
    [
      index,
      sessionVideoMuted,
      language,
      viewportSize.width,
      viewportSize.height,
      frameBorderCol,
      showPhotoFrameEnabled,
      swipeActionEnabled,
      bg,
      canGoPrev,
      canGoNext,
      handleStepPrev,
      handleStepNext,
      openCurrentAssetFullscreen,
      onAssetSizeResolved,
    ]
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.appEdgeFlashOverlay,
          { borderColor: edgeFlashColor },
          edgeFlashStyle,
        ]}
      />

      {showProgressBarEnabled ? (
        <View style={[styles.progressTrack, { backgroundColor: borderCol }]}>
          <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
        </View>
      ) : null}

      <View
        style={[
          styles.topBar,
          isIos6 && {
            backgroundColor: '#324A64',
            paddingBottom: 8,
            borderBottomWidth: 1,
            borderBottomColor: '#1B2A3A',
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.iconTopBtn,
            { backgroundColor: panelBg, borderColor: borderCol },
            isIos6 && styles.ios6GlossBtn,
          ]}
          onPress={onBackToMenu}
          accessibilityLabel={t(language, 'back')}
        >
          <Ionicons name="chevron-back" size={18} color={textMain} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[
            styles.counterBtn,
            { backgroundColor: panelBg, borderColor: borderCol },
            isIos6 && styles.ios6GlossBtn,
          ]}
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
            style={[
              styles.iconTopBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              isIos6 && styles.ios6GlossBtn,
            ]}
            onPress={onOpenSettings}
            accessibilityLabel={t(language, 'settings')}
          >
            <Ionicons name="settings-outline" size={18} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.trashBadge,
              reachedDeleteMilestone && styles.trashBadgeMilestone,
              trashCount === 0 && styles.disabledBtn,
              isIos6 && styles.ios6Rounded,
            ]}
            disabled={trashCount === 0}
            onPress={reachedDeleteMilestone ? onBatchDelete : onOpenTrash}
            accessibilityLabel={t(language, 'trash')}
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
          {sessionSortedCount} · {isCurrentAssetFavorite ? '★' : currentDecisionTag || '—'}
        </Text>

        <View pointerEvents="box-none" style={styles.centerActionSlot}>
          {currentAsset && !isVideo ? (
            <TouchableOpacity
              style={[
                styles.fullscreenCenterBtn,
                { backgroundColor: panelBg, borderColor: borderCol },
                isIos6 && styles.ios6GlossBtn,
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
              isIos6 && styles.ios6Rounded,
            ]}
            onPress={onQuickToggleSwipeMode}
            accessibilityLabel="Swipe"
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
          const { width: w, height: h } = e?.nativeEvent?.layout || {};
          if (
            w &&
            h &&
            (Math.abs(w - viewportSize.width) > 1 ||
              Math.abs(h - viewportSize.height) > 1)
          ) {
            setViewportSize({ width: w, height: h });
          }
        }}
      >
        {queue.length > 0 && currentAsset ? (
          <GestureDetector gesture={deckGestures}>
            <Animated.View
              style={[styles.bufferViewport, { backgroundColor: bg }, animatedDeckStyle]}
            >
              <FlatList
                ref={flatListRef}
                data={queue}
                keyExtractor={(item) => String(item.id)}
                renderItem={renderPageItem}
                horizontal
                pagingEnabled
                scrollEnabled={!swipeActionEnabled}
                showsHorizontalScrollIndicator={false}
                bounces={false}
                alwaysBounceHorizontal={false}
                overScrollMode="never"
                initialNumToRender={1}
                maxToRenderPerBatch={1}
                windowSize={2}
                removeClippedSubviews={Platform.OS === 'android'}
                getItemLayout={getItemLayout}
                onMomentumScrollEnd={handleMomentumScrollEnd}
                onScrollToIndexFailed={() => {}}
              />

              {isVideo ? (
                <View pointerEvents="none" style={styles.videoTag}>
                  <Ionicons name="videocam" size={14} color="#FBBF24" />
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

              <Animated.View style={[styles.stamp, styles.trashStamp, trashStampStyle]}>
                <Ionicons name="trash" size={18} color="#FCA5A5" />
              </Animated.View>

              <Animated.View style={[styles.stamp, styles.keepStamp, keepStampStyle]}>
                <Ionicons name="checkmark" size={18} color="#86EFAC" />
              </Animated.View>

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
                accessibilityLabel={t(language, 'back')}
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
              isIos6 && styles.ios6GlossBtn,
              !canUndo && styles.disabledBtn,
            ]}
            onPress={() => {
              emitHaptic('light');
              onUndo();
            }}
            disabled={!canUndo}
            accessibilityLabel={t(language, 'undo')}
          >
            <Ionicons name="arrow-undo" size={18} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              { backgroundColor: panelBg, borderColor: borderCol },
              isIos6 && styles.ios6GlossBtn,
              (!currentAsset || sharing) && styles.disabledBtn,
            ]}
            onPress={handleShareRealAsset}
            disabled={!currentAsset || sharing}
            accessibilityLabel={t(language, 'share')}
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
              isIos6 && styles.ios6GlossBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={triggerFavoriteToggle}
            disabled={!currentAsset}
            accessibilityLabel={t(language, 'favorite')}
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
              isIos6 && styles.ios6GlossBtn,
              !canSkipForward && styles.disabledBtn,
            ]}
            onPress={handleSkipPress}
            disabled={!canSkipForward}
            accessibilityLabel={t(language, 'skip')}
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
              isIos6 && styles.ios6RubyBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={() => triggerButtonDecision('trash')}
            disabled={!currentAsset}
            accessibilityLabel={t(language, 'trash')}
          >
            <Ionicons name="trash-outline" size={24} color="#FFF" />
          </TouchableOpacity>

          {showWorkButtonEnabled ? (
            <TouchableOpacity
              activeOpacity={0.75}
              style={[
                styles.bigDecisionBtn,
                styles.workBtn,
                isIos6 && styles.ios6AmberBtn,
                !currentAsset && styles.disabledBtn,
              ]}
              onPress={() => triggerButtonDecision('work')}
              disabled={!currentAsset}
              accessibilityLabel={t(language, 'work')}
            >
              <Ionicons name="briefcase-outline" size={24} color="#FFF" />
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.bigDecisionBtn,
              styles.memoryBtn,
              isIos6 && styles.ios6GreenBtn,
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={() => triggerButtonDecision('memory')}
            disabled={!currentAsset}
            accessibilityLabel={t(language, 'memory')}
          >
            <Ionicons name="checkmark-outline" size={26} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between', position: 'relative' },
  appEdgeFlashOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 3,
    zIndex: 50,
  },
  progressTrack: {
    height: 2,
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#7C5DFA',
  },
  primaryBtn: {
    backgroundColor: '#5337AD',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#7C5DFA',
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 6,
  },
  iconTopBtn: {
    width: 36,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  counterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    height: 32,
    borderWidth: 1,
  },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  counter: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  trashBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#991B1B',
    paddingHorizontal: 10,
    height: 32,
    borderWidth: 1,
    borderColor: '#DC2626',
  },
  trashBadgeMilestone: { backgroundColor: '#DC2626', borderColor: '#FCA5A5' },
  trashBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
  statsStrip: {
    position: 'relative',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 4,
    minHeight: 34,
  },
  statText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3, zIndex: 1 },
  centerActionSlot: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 6,
    bottom: 4,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  fullscreenCenterBtn: {
    width: 42,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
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
    position: 'relative',
  },
  photoFrame: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  videoPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0A0A0A',
    gap: 8,
  },
  videoErrorText: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '700',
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
  centerDoubleTapZone: {
    flex: 1,
    height: '100%',
  },
  videoTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#FBBF24',
    padding: 6,
    zIndex: 12,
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
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  photo: { width: '100%', height: '100%' },
  stamp: {
    position: 'absolute',
    top: 24,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderWidth: 2,
    zIndex: 12,
  },
  trashStamp: { left: 16, backgroundColor: '#450A0A', borderColor: '#EF4444' },
  keepStamp: { right: 16, backgroundColor: '#052E16', borderColor: '#22C55E' },
  favStamp: { alignSelf: 'center', backgroundColor: '#111827', borderColor: '#FACC15' },
  actionsWrap: {
    gap: 8,
    paddingHorizontal: 10,
    paddingBottom: Platform.OS === 'ios' ? 28 : 18,
  },
  utilityRow: { flexDirection: 'row', gap: 6 },
  utilBtn: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  primaryDecisionsRow: { flexDirection: 'row', gap: 8 },
  bigDecisionBtn: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  deleteBtn: { backgroundColor: '#991B1B', borderColor: '#EF4444' },
  memoryBtn: { backgroundColor: '#166534', borderColor: '#22C55E' },
  workBtn: { backgroundColor: '#B45309', borderColor: '#F59E0B' },
  disabledBtn: { opacity: 0.35 },
  ios6Rounded: { borderRadius: 6 },
  ios6GlossBtn: {
    borderRadius: 6,
    borderTopColor: 'rgba(255,255,255,0.42)',
    borderBottomColor: 'rgba(0,0,0,0.55)',
  },
  ios6RubyBtn: {
    borderRadius: 8,
    backgroundColor: '#A81E1E',
    borderColor: '#5B0E0E',
    borderTopColor: '#E05252',
    borderBottomColor: '#3F0707',
  },
  ios6AmberBtn: {
    borderRadius: 8,
    backgroundColor: '#C26A0A',
    borderColor: '#693704',
    borderTopColor: '#F6A93B',
    borderBottomColor: '#472402',
  },
  ios6GreenBtn: {
    borderRadius: 8,
    backgroundColor: '#1E6A2B',
    borderColor: '#0E3816',
    borderTopColor: '#49B85E',
    borderBottomColor: '#09240E',
  },
});