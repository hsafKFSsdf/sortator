import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  ActivityIndicator,
  Alert,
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
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import {
  SCREEN_WIDTH,
  SWIPE_THRESHOLD_X,
  SWIPE_THRESHOLD_Y,
} from '../constants/sortator';
import { triggerHaptic } from '../utils/haptics';

const EDGE_ZONE_RATIO = 0.22;
const MAX_PINCH_SCALE = 2.5;
const MAX_PAN_OFFSET = 260;
const BATCH_DELETE_MILESTONE = 25;

function clamp(val, min, max) {
  'worklet';
  return Math.min(Math.max(val, min), max);
}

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

function getActionFeedbackMeta(decision, isFavToggle = false) {
  if (isFavToggle) {
    return {
      label: '★ MARCAT FAVORIT',
      bgColor: 'rgba(29, 78, 216, 0.92)',
      borderColor: '#93C5FD',
      edgeColor: '#3B82F6',
    };
  }
  if (decision === 'trash') {
    return {
      label: '✕ PUS ÎN COȘ (ȘTERGE)',
      bgColor: 'rgba(153, 27, 27, 0.94)',
      borderColor: '#FCA5A5',
      edgeColor: '#EF4444',
    };
  }
  if (decision === 'work') {
    return {
      label: '▣ SALVAT LA MUNCĂ',
      bgColor: 'rgba(180, 83, 9, 0.94)',
      borderColor: '#FCD34D',
      edgeColor: '#F59E0B',
    };
  }
  return {
    label: '✓ PĂSTRAT LA AMINTIRI',
    bgColor: 'rgba(22, 101, 52, 0.94)',
    borderColor: '#86EFAC',
    edgeColor: '#22C55E',
  };
}

export default function SortDeckScreen({
  themeMode = 'amoled',
  activeFilterLabel,
  currentAsset,
  nextAsset,
  index,
  totalInQueue,
  sessionSortedCount = 0,
  hasUndecidedAhead = false,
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
  onJumpToNextUndecided,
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
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const [inspectVisible, setInspectVisible] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [playableVideoUri, setPlayableVideoUri] = useState(null);
  const [actionToast, setActionToast] = useState(null);

  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const pinchScale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const pinchOffsetX = useSharedValue(0);
  const pinchOffsetY = useSharedValue(0);
  const savedPinchX = useSharedValue(0);
  const savedPinchY = useSharedValue(0);
  const deckWidth = useSharedValue(SCREEN_WIDTH);
  const toastOpacity = useSharedValue(0);
  const toastTranslateY = useSharedValue(-10);
  const edgeFlashOpacity = useSharedValue(0);

  const hapticArmedRef = useRef(false);
  const isSwipingRef = useRef(false);
  const lastTapTimeRef = useRef(0);
  const toastTimeoutRef = useRef(null);

  const isVideo = currentAsset?.mediaType === 'video';
  const reachedDeleteMilestone = trashCount >= BATCH_DELETE_MILESTONE;
  const canSkipForward = index + 1 < totalInQueue;

  const emitHaptic = useCallback(
    (type = 'light') => {
      if (!hapticsEnabled) return;
      triggerHaptic(type);
    },
    [hapticsEnabled]
  );

  const videoPlayer = useVideoPlayer(null, (player) => {
    player.loop = true;
    player.muted = true;
  });

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
      try {
        videoPlayer.pause();
        videoPlayer.muted = true;
        videoPlayer.replace(null);
      } catch {
        // Ignorăm
      }
    };
  }, [videoPlayer]);

  const showActionConfirmation = useCallback(
    (decision, isFavToggle = false) => {
      const meta = getActionFeedbackMeta(decision, isFavToggle);
      setActionToast(meta);

      if (decision === 'trash') {
        emitHaptic('medium');
      } else {
        emitHaptic('light');
      }

      toastOpacity.value = withSequence(
        withTiming(1, { duration: 70 }),
        withTiming(1, { duration: 420 }),
        withTiming(0, { duration: 180 })
      );
      toastTranslateY.value = withSequence(
        withTiming(0, { duration: 90 }),
        withTiming(0, { duration: 420 }),
        withTiming(-8, { duration: 180 })
      );

      edgeFlashOpacity.value = withSequence(
        withTiming(0.45, { duration: 80 }),
        withTiming(0, { duration: 260 })
      );

      if (toastTimeoutRef.current) {
        clearTimeout(toastTimeoutRef.current);
      }
      toastTimeoutRef.current = setTimeout(() => {
        setActionToast(null);
      }, 720);
    },
    [emitHaptic, toastOpacity, toastTranslateY, edgeFlashOpacity]
  );

  useEffect(() => {
    let cancelled = false;

    if (!currentAsset || currentAsset.mediaType !== 'video') {
      setPlayableVideoUri(null);
      try {
        videoPlayer.pause();
        videoPlayer.muted = true;
        videoPlayer.replace(null);
      } catch {
        // Ignorăm
      }
      return;
    }

    const fallbackUri = currentAsset.uri || null;
    setPlayableVideoUri(fallbackUri);

    getAssetInfoAsync(currentAsset.id)
      .then((info) => {
        if (cancelled) return;
        setPlayableVideoUri(info?.localUri || fallbackUri);
      })
      .catch(() => {
        if (!cancelled) {
          setPlayableVideoUri(fallbackUri);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [currentAsset, videoPlayer]);

  useEffect(() => {
    if (!isVideo || !playableVideoUri) return;
    let active = true;
    (async () => {
      try {
        await videoPlayer.replaceAsync(playableVideoUri);
        if (active) {
          videoPlayer.muted = true;
          videoPlayer.loop = true;
          videoPlayer.pause();
        }
      } catch {
        try {
          videoPlayer.replace(playableVideoUri);
          if (active) {
            videoPlayer.muted = true;
            videoPlayer.loop = true;
            videoPlayer.pause();
          }
        } catch {
          // Ignorăm
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [isVideo, playableVideoUri, videoPlayer]);

  const currentSource = useMemo(
    () => (currentAsset?.uri ? { uri: currentAsset.uri } : null),
    [currentAsset?.uri]
  );

  const nextSource = useMemo(
    () =>
      nextAsset?.uri && nextAsset?.mediaType !== 'video'
        ? { uri: nextAsset.uri }
        : null,
    [nextAsset?.uri, nextAsset?.mediaType]
  );

  const assetMeta = useMemo(() => formatAssetMeta(currentAsset), [currentAsset]);

  const resetZoom = useCallback(() => {
    pinchScale.value = withTiming(1, { duration: 120 });
    savedScale.value = 1;
    pinchOffsetX.value = withTiming(0, { duration: 120 });
    pinchOffsetY.value = withTiming(0, { duration: 120 });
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
      } else if (!isVideo && pinchScale.value <= 1.02) {
        onOpenFullscreen(currentAsset);
      }
    },
    [
      currentAsset,
      isVideo,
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
      const normalized = decision === 'keep' ? 'memory' : decision;
      showActionConfirmation(normalized, false);
      onCommitDecision(normalized);
    },
    [onCommitDecision, showActionConfirmation]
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

  const handleSkipPress = useCallback(() => {
    if (!canSkipForward) return;
    emitHaptic('light');
    onNavigateStep(1);
  }, [canSkipForward, emitHaptic, onNavigateStep]);

  const triggerFavoriteToggle = useCallback(() => {
    if (!currentAsset) return;
    showActionConfirmation('fav', true);
    if (typeof onToggleFavorite === 'function') {
      onToggleFavorite();
    } else {
      onCommitDecision('fav');
    }
  }, [currentAsset, onToggleFavorite, onCommitDecision, showActionConfirmation]);

  const handleShareRealAsset = useCallback(async () => {
    if (!currentAsset?.id || sharing) return;
    setSharing(true);
    emitHaptic('light');
    try {
      const info = await getAssetInfoAsync(currentAsset.id);
      const realUri = info?.localUri || currentAsset.uri;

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
          : { url: realUri, message: currentAsset.filename || '' }
      );
    } catch (e) {
      Alert.alert('Eroare la share', e?.message || String(e));
    } finally {
      setSharing(false);
    }
  }, [currentAsset, sharing, emitHaptic]);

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
      const nextScale = clamp(savedScale.value * event.scale, 1, MAX_PINCH_SCALE);
      pinchScale.value = nextScale;
      if (nextScale > 1.01) {
        pinchOffsetX.value = clamp(
          savedPinchX.value +
            (event.focalX - deckWidth.value / 2) * 0.12 * (nextScale - 1),
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
        pinchOffsetY.value = clamp(
          savedPinchY.value + event.translationY * 0.35,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
      } else {
        pinchOffsetX.value = 0;
        pinchOffsetY.value = 0;
      }
    })
    .onEnd(() => {
      if (pinchScale.value <= 1.03) {
        pinchScale.value = 1;
        savedScale.value = 1;
        pinchOffsetX.value = 0;
        pinchOffsetY.value = 0;
        savedPinchX.value = 0;
        savedPinchY.value = 0;
      } else {
        savedScale.value = pinchScale.value;
        savedPinchX.value = clamp(
          pinchOffsetX.value,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
        savedPinchY.value = clamp(
          pinchOffsetY.value,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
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
      if (pinchScale.value > 1.03) {
        pinchOffsetX.value = clamp(
          savedPinchX.value + event.translationX,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
        pinchOffsetY.value = clamp(
          savedPinchY.value + event.translationY,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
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
      if (pinchScale.value > 1.03) {
        savedPinchX.value = clamp(
          pinchOffsetX.value,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
        savedPinchY.value = clamp(
          pinchOffsetY.value,
          -MAX_PAN_OFFSET,
          MAX_PAN_OFFSET
        );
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
        runOnJS(finishDecision)('memory');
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
    return {
      opacity: Math.min(Math.max(translateX.value / SWIPE_THRESHOLD_X, 0), 1),
    };
  });

  const trashBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return {
      opacity: Math.min(Math.max(-translateX.value / SWIPE_THRESHOLD_X, 0), 1),
    };
  });

  const favBadgeStyle = useAnimatedStyle(() => {
    if (!swipeActionEnabled) return { opacity: 0 };
    return {
      opacity: Math.min(Math.max(-translateY.value / SWIPE_THRESHOLD_Y, 0), 1),
    };
  });

  const toastAnimatedStyle = useAnimatedStyle(() => {
    return {
      opacity: toastOpacity.value,
      transform: [{ translateY: toastTranslateY.value }],
    };
  });

  const edgeFlashStyle = useAnimatedStyle(() => {
    return {
      opacity: edgeFlashOpacity.value,
    };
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
          <Text style={[styles.backBtnText, { color: textMain }]} numberOfLines={1}>
            ← {activeFilterLabel}
          </Text>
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
            style={[
              styles.trashBadge,
              reachedDeleteMilestone && styles.trashBadgeMilestone,
              trashCount === 0 && styles.disabledBtn,
            ]}
            disabled={trashCount === 0}
            onPress={reachedDeleteMilestone ? onBatchDelete : onOpenTrash}
          >
            <Text style={styles.trashBadgeText}>
              {reachedDeleteMilestone ? `Șterge (${trashCount})!` : `Coș (${trashCount})`}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.statsStrip}>
        <Text style={[styles.statText, { color: textSub }]} numberOfLines={1}>
          Sesiune: {sessionSortedCount} ·{' '}
          {isVideo ? '▶ VIDEO · ' : ''}
          {isCurrentAssetFavorite
            ? '★ Favorită'
            : currentDecisionTag
            ? `Status: ${currentDecisionTag}`
            : 'Nedecisă'}
        </Text>

        <View style={styles.quickControlsRow}>
          {hasUndecidedAhead ? (
            <TouchableOpacity onPress={onJumpToNextUndecided}>
              <Text style={styles.jumpLinkText}>Nedecisă →</Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={[
              styles.quickSwipeChip,
              {
                backgroundColor: swipeActionEnabled ? '#1E1B4B' : panelBg,
                borderColor: swipeActionEnabled ? '#7C5DFA' : borderCol,
              },
            ]}
            onPress={onQuickToggleSwipeMode}
          >
            <Text
              style={[
                styles.quickSwipeChipText,
                { color: swipeActionEnabled ? '#DDD6FE' : textSub },
              ]}
            >
              {swipeActionEnabled ? 'Swipe: Acțiune' : 'Swipe: Mutare'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.deckCenterArea}>
        <View
          style={styles.compactDeckBox}
          onLayout={(e) => {
            const w = e.nativeEvent?.layout?.width;
            if (w > 0) deckWidth.value = w;
          }}
        >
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
                  {isVideo && playableVideoUri ? (
                    <VideoView
                      player={videoPlayer}
                      style={styles.photo}
                      contentFit="contain"
                      nativeControls={true}
                      allowsFullscreen={true}
                    />
                  ) : (
                    <Image
                      source={currentSource}
                      style={styles.photo}
                      contentFit="contain"
                      cachePolicy="memory-disk"
                      transition={0}
                    />
                  )}
                </Animated.View>

                {isVideo ? (
                  <View pointerEvents="none" style={styles.videoTag}>
                    <Text style={styles.videoTagText}>
                      ▶ VIDEO{assetMeta ? ` · ${assetMeta}` : ''}
                    </Text>
                  </View>
                ) : null}

                {inspectVisible ? (
                  <View pointerEvents="none" style={styles.inspectBar}>
                    <Text style={styles.inspectText}>
                      {isCurrentAssetFavorite ? '★ Favorită · ' : ''}
                      {currentDecisionTag || 'Nedecisă'}
                      {assetMeta ? ` · ${assetMeta}` : ''}
                    </Text>
                  </View>
                ) : null}

                <Animated.View style={[styles.stamp, styles.keepStamp, keepBadgeStyle]}>
                  <Text style={styles.stampText}>AMINTIRE</Text>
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
                    Nu mai sunt elemente în această secțiune.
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

          {actionToast ? (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.edgeFlashOverlay,
                  { borderColor: actionToast.edgeColor },
                  edgeFlashStyle,
                ]}
              />
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.actionFeedbackBanner,
                  {
                    backgroundColor: actionToast.bgColor,
                    borderColor: actionToast.borderColor,
                  },
                  toastAnimatedStyle,
                ]}
              >
                <Text style={styles.actionFeedbackText}>{actionToast.label}</Text>
              </Animated.View>
            </>
          ) : null}
        </View>
      </View>

      <View style={styles.actionsWrap}>
        {/* Rând utilitar: Undo (stânga) · Share & Favorit (centru) · Skip (dreapta) */}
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
          >
            <Text style={[styles.utilText, { color: textMain }]}>↺ Undo</Text>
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
          >
            <Text style={[styles.utilText, { color: textMain }]}>
              {sharing ? '...' : 'Share'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.75}
            style={[
              styles.utilBtn,
              isCurrentAssetFavorite
                ? styles.favBtnActive
                : { backgroundColor: panelBg, borderColor: borderCol },
              !currentAsset && styles.disabledBtn,
            ]}
            onPress={triggerFavoriteToggle}
            disabled={!currentAsset}
          >
            <Text
              style={[
                styles.utilText,
                { color: isCurrentAssetFavorite ? '#FFFFFF' : textMain },
              ]}
            >
              {isCurrentAssetFavorite ? '★ Fav' : '☆ Fav'}
            </Text>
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
          >
            <Text style={[styles.utilText, { color: textMain }]}>Skip →</Text>
          </TouchableOpacity>
        </View>

        {/* Rând principal: Stânga ȘTERGE · Mijloc MUNCĂ · Dreapta AMINTIRE */}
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
          >
            <Text style={styles.bigDecisionText}>ȘTERGE</Text>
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
          >
            <Text style={styles.bigDecisionText}>MUNCĂ</Text>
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
          >
            <Text style={styles.bigDecisionText}>AMINTIRE</Text>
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
  backBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, flexShrink: 1 },
  backBtnText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.4 },
  counterBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  counter: { fontSize: 13, fontWeight: '700', letterSpacing: 0.5 },
  settingsBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  settingsBtnText: { fontWeight: '600', fontSize: 12 },
  trashBadge: { backgroundColor: '#991B1B', paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1, borderColor: '#DC2626' },
  trashBadgeMilestone: { backgroundColor: '#DC2626', borderColor: '#FCA5A5' },
  trashBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 12, letterSpacing: 0.4 },
  statsStrip: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 12, paddingTop: 6, paddingBottom: 4, gap: 8 },
  statText: { fontSize: 11, fontWeight: '600', letterSpacing: 0.3, flexShrink: 1 },
  quickControlsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  jumpLinkText: { color: '#A78BFA', fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  quickSwipeChip: { paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
  quickSwipeChipText: { fontSize: 10, fontWeight: '700', letterSpacing: 0.3 },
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
  videoTag: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 4,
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
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    borderWidth: 1,
    borderColor: '#404040',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inspectText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', letterSpacing: 0.4 },
  edgeFlashOverlay: {
    position: 'absolute',
    top: 2,
    left: 2,
    right: 2,
    bottom: 2,
    borderWidth: 3,
    zIndex: 15,
  },
  actionFeedbackBanner: {
    position: 'absolute',
    top: 14,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderWidth: 1.5,
    zIndex: 20,
  },
  actionFeedbackText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  emptyBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  photo: { width: '100%', height: '100%' },
  stamp: { position: 'absolute', top: 20, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 2 },
  keepStamp: { left: 16, backgroundColor: '#166534', borderColor: '#4ADE80' },
  trashStamp: { right: 16, backgroundColor: '#991B1B', borderColor: '#F87171' },
  favStamp: { alignSelf: 'center', top: 24, backgroundColor: '#1D4ED8', borderColor: '#60A5FA' },
  stampText: { color: '#FFF', fontWeight: '800', fontSize: 13, letterSpacing: 0.8 },
  doneText: { fontSize: 15, fontWeight: '700', textAlign: 'center', letterSpacing: 0.5 },
  actionsWrap: { gap: 8, paddingHorizontal: 10, paddingBottom: Platform.OS === 'ios' ? 22 : 16 },
  utilityRow: { flexDirection: 'row', gap: 6 },
  utilBtn: { flex: 1, height: 38, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  favBtnActive: { backgroundColor: '#1D4ED8', borderColor: '#60A5FA' },
  utilText: { fontWeight: '700', fontSize: 11, letterSpacing: 0.4 },
  primaryDecisionsRow: { flexDirection: 'row', gap: 8 },
  bigDecisionBtn: { flex: 1, height: 60, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  deleteBtn: { backgroundColor: '#991B1B', borderColor: '#EF4444' },
  memoryBtn: { backgroundColor: '#166534', borderColor: '#22C55E' },
  workBtn: { backgroundColor: '#B45309', borderColor: '#F59E0B' },
  bigDecisionText: { color: '#FFF', fontWeight: '900', fontSize: 13, letterSpacing: 0.6 },
  disabledBtn: { opacity: 0.35 },
});