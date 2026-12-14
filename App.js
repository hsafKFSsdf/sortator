import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { getAssetsAsync, deleteAssetsAsync } from 'expo-media-library/legacy';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  FETCH_PAGE_SIZE,
  PREFETCH_AHEAD,
  SAVE_EVERY_N,
  STORAGE_KEY,
} from './src/constants/sortator';
import {
  formatMonthKey,
  isLikelyScreenshot,
  isWithinLast24Hours,
  shuffleArray,
} from './src/utils/gallery';
import { triggerHaptic } from './src/utils/haptics';
import OrganizeMenuScreen from './src/screens/OrganizeMenuScreen';
import SortDeckScreen from './src/screens/SortDeckScreen';
import TrashModal from './src/components/TrashModal';
import SettingsModal from './src/components/SettingsModal';
import FullscreenPhotoModal from './src/components/FullscreenPhotoModal';
import GridGalleryModal from './src/components/GridGalleryModal';

export default function App() {
  const [permission, requestPermission] = MediaLibrary.usePermissions();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [screen, setScreen] = useState('menu');
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [shuffledIds, setShuffledIds] = useState([]);

  const [allGalleryAssets, setAllGalleryAssets] = useState([]);
  const [totalGalleryCount, setTotalGalleryCount] = useState(0);
  const [assetMap, setAssetMap] = useState({});
  const [index, setIndex] = useState(0);

  // Dicționar unic O(1) pentru decizii: { [assetId]: 'memory' | 'work' | 'trash' | 'fav' | 'keep' }
  const [decisionsMap, setDecisionsMap] = useState({});
  const [history, setHistory] = useState([]);

  const [themeMode, setThemeMode] = useState('amoled');
  const [hideSorted, setHideSorted] = useState(false);
  const [swipeActionEnabled, setSwipeActionEnabled] = useState(true);
  const [trashModalVisible, setTrashModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [gridModalVisible, setGridModalVisible] = useState(false);
  const [fullscreenAsset, setFullscreenAsset] = useState(null);

  const endCursorRef = useRef(null);
  const hasNextPageRef = useRef(true);
  const seenIdsRef = useRef(new Set());
  const pendingWritesRef = useRef(0);
  const latestStateRef = useRef({
    decisionsMap: {},
    themeMode: 'amoled',
    hideSorted: false,
    swipeActionEnabled: true,
  });
  const isFetchingRef = useRef(false);

  const buildStoragePayload = useCallback((mapObj, theme, hide, swipe) => {
    const kept = [];
    const trash = [];
    const fav = [];
    const memories = [];
    const work = [];

    Object.entries(mapObj).forEach(([id, tag]) => {
      if (tag === 'trash') trash.push(id);
      else if (tag === 'work') work.push(id);
      else if (tag === 'fav') {
        kept.push(id);
        fav.push(id);
        memories.push(id);
      } else if (tag === 'memory' || tag === 'keep') {
        kept.push(id);
        memories.push(id);
      }
    });

    return {
      kept,
      trash,
      fav,
      memories,
      work,
      themeMode: theme,
      hideSorted: hide,
      swipeActionEnabled: swipe,
    };
  }, []);

  const flushStorage = useCallback(
    async (overrideRef = null) => {
      const current = overrideRef || latestStateRef.current;
      pendingWritesRef.current = 0;
      const payload = buildStoragePayload(
        current.decisionsMap,
        current.themeMode,
        current.hideSorted,
        current.swipeActionEnabled
      );
      try {
        await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      } catch (e) {
        // Ignorăm erorile ocazionale de scriere
      }
    },
    [buildStoragePayload]
  );

  const schedulePersist = useCallback(
    (nextMap, nextTheme, nextHide, nextSwipe, force = false) => {
      const nextRef = {
        decisionsMap: nextMap,
        themeMode: nextTheme,
        hideSorted: nextHide,
        swipeActionEnabled: nextSwipe,
      };
      latestStateRef.current = nextRef;
      pendingWritesRef.current += 1;

      if (force || pendingWritesRef.current >= SAVE_EVERY_N) {
        flushStorage(nextRef);
      }
    },
    [flushStorage]
  );

  // Derivăm rapid listele doar când se schimbă decisionsMap
  const { keptIds, trashIds, favIds, memoriesIds, workIds } = useMemo(() => {
    const kept = [];
    const trash = [];
    const fav = [];
    const memories = [];
    const work = [];

    Object.entries(decisionsMap).forEach(([id, tag]) => {
      if (tag === 'trash') trash.push(id);
      else if (tag === 'work') work.push(id);
      else if (tag === 'fav') {
        kept.push(id);
        fav.push(id);
        memories.push(id);
      } else if (tag === 'memory' || tag === 'keep') {
        kept.push(id);
        memories.push(id);
      }
    });

    return {
      keptIds: kept,
      trashIds: trash,
      favIds: fav,
      memoriesIds: memories,
      workIds: work,
    };
  }, [decisionsMap]);

  const handleToggleThemeMode = async (nextTheme) => {
    setThemeMode(nextTheme);
    schedulePersist(decisionsMap, nextTheme, hideSorted, swipeActionEnabled, true);
  };

  const handleToggleHideSorted = async (value) => {
    setHideSorted(value);
    setIndex(0);
    schedulePersist(decisionsMap, themeMode, value, swipeActionEnabled, true);
  };

  const handleToggleSwipeMode = async (value) => {
    setSwipeActionEnabled(value);
    schedulePersist(decisionsMap, themeMode, hideSorted, value, true);
  };

  const fetchAllRemainingPhotos = useCallback(async (showSpinner = true) => {
    if (isFetchingRef.current || !hasNextPageRef.current) return;
    isFetchingRef.current = true;
    if (showSpinner) setLoadingMore(true);

    try {
      let allNew = [];
      let latestTotal = null;
      let loops = 0;

      while (hasNextPageRef.current && loops < 200) {
        loops += 1;
        const page = await getAssetsAsync({
          mediaType: MediaLibrary.MediaType.photo,
          first: FETCH_PAGE_SIZE,
          after: endCursorRef.current || undefined,
        });

        if (typeof page.totalCount === 'number') latestTotal = page.totalCount;
        endCursorRef.current = page.endCursor || null;
        hasNextPageRef.current = Boolean(page.hasNextPage);

        const batch = page.assets || [];
        const fresh = batch.filter((a) => !seenIdsRef.current.has(a.id));
        fresh.forEach((a) => seenIdsRef.current.add(a.id));
        allNew = [...allNew, ...fresh];
      }

      if (typeof latestTotal === 'number') setTotalGalleryCount(latestTotal);

      if (allNew.length > 0) {
        setAssetMap((prev) => {
          const next = { ...prev };
          allNew.forEach((a) => {
            next[a.id] = a;
          });
          return next;
        });
        setAllGalleryAssets((prev) => [...prev, ...allNew]);
      } else if (typeof latestTotal !== 'number') {
        setTotalGalleryCount((prev) => Math.max(prev, seenIdsRef.current.size));
      }
    } catch (e) {
      Alert.alert('Eroare galerie', e?.message || String(e));
    } finally {
      isFetchingRef.current = false;
      if (showSpinner) setLoadingMore(false);
    }
  }, []);

  const initGallery = useCallback(
    async (resetStorage = false) => {
      setLoading(true);
      try {
        const initMap = {};
        let themeInit = 'amoled';
        let hideSortedInit = false;
        let swipeInit = true;

        if (resetStorage) {
          await AsyncStorage.removeItem(STORAGE_KEY);
        } else {
          const savedRaw = await AsyncStorage.getItem(STORAGE_KEY);
          const saved = savedRaw ? JSON.parse(savedRaw) : {};
          (saved.kept || []).forEach((id) => {
            initMap[id] = 'memory';
          });
          (saved.memories || []).forEach((id) => {
            initMap[id] = 'memory';
          });
          (saved.fav || []).forEach((id) => {
            initMap[id] = 'fav';
          });
          (saved.work || []).forEach((id) => {
            initMap[id] = 'work';
          });
          (saved.trash || []).forEach((id) => {
            initMap[id] = 'trash';
          });

          themeInit = saved.themeMode === 'white' ? 'white' : 'amoled';
          hideSortedInit = Boolean(saved.hideSorted);
          swipeInit =
            typeof saved.swipeActionEnabled === 'boolean'
              ? saved.swipeActionEnabled
              : true;
        }

        latestStateRef.current = {
          decisionsMap: initMap,
          themeMode: themeInit,
          hideSorted: hideSortedInit,
          swipeActionEnabled: swipeInit,
        };
        seenIdsRef.current = new Set();
        endCursorRef.current = null;
        hasNextPageRef.current = true;
        isFetchingRef.current = false;

        setDecisionsMap(initMap);
        setThemeMode(themeInit);
        setHideSorted(hideSortedInit);
        setSwipeActionEnabled(swipeInit);
        setHistory([]);
        setAllGalleryAssets([]);
        setTotalGalleryCount(0);
        setShuffledIds([]);
        setSelectedFilter('ALL');
        setScreen('menu');
        setIndex(0);
        setGridModalVisible(false);
        setFullscreenAsset(null);

        await fetchAllRemainingPhotos(false);
      } catch (e) {
        Alert.alert('Eroare galerie', e?.message || String(e));
      } finally {
        setLoading(false);
      }
    },
    [fetchAllRemainingPhotos]
  );

  useEffect(() => {
    if (!permission) return;
    if (!permission.granted) {
      setLoading(false);
      return;
    }
    initGallery(false);
  }, [permission?.granted, permission?.accessPrivileges, initGallery]);

  useEffect(() => {
    return () => {
      flushStorage();
    };
  }, [flushStorage]);

  const browsableAssets = useMemo(() => {
    if (!hideSorted) return allGalleryAssets;
    return allGalleryAssets.filter((item) => !decisionsMap[item.id]);
  }, [allGalleryAssets, hideSorted, decisionsMap]);

  const last24hAssets = useMemo(
    () => browsableAssets.filter((item) => isWithinLast24Hours(item.creationTime)),
    [browsableAssets]
  );

  const screenshotsAssets = useMemo(
    () => browsableAssets.filter(isLikelyScreenshot),
    [browsableAssets]
  );

  const monthsList = useMemo(() => {
    const counts = {};
    browsableAssets.forEach((item) => {
      const key = formatMonthKey(item.creationTime);
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.keys(counts)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ key, count: counts[key] }));
  }, [browsableAssets]);

  const exactAllCount = hideSorted
    ? browsableAssets.length
    : Math.max(totalGalleryCount, allGalleryAssets.length);

  const queue = useMemo(() => {
    if (selectedFilter === 'MEMORIES') {
      return allGalleryAssets.filter((item) => {
        const t = decisionsMap[item.id];
        return t === 'memory' || t === 'fav' || t === 'keep';
      });
    }
    if (selectedFilter === 'WORK') {
      return allGalleryAssets.filter((item) => decisionsMap[item.id] === 'work');
    }
    if (selectedFilter === 'LAST_24H') return last24hAssets;
    if (selectedFilter === 'SCREENSHOTS') return screenshotsAssets;
    if (selectedFilter.startsWith('MONTH:')) {
      const monthKey = selectedFilter.replace('MONTH:', '');
      return browsableAssets.filter(
        (item) => formatMonthKey(item.creationTime) === monthKey
      );
    }
    if (selectedFilter === 'RANDOM') {
      const orderMap = new Map();
      shuffledIds.forEach((id, idx) => orderMap.set(id, idx));
      return [...browsableAssets].sort((a, b) => {
        const ia = orderMap.has(a.id) ? orderMap.get(a.id) : 999999;
        const ib = orderMap.has(b.id) ? orderMap.get(b.id) : 999999;
        return ia - ib;
      });
    }
    return browsableAssets;
  }, [
    allGalleryAssets,
    browsableAssets,
    decisionsMap,
    last24hAssets,
    screenshotsAssets,
    selectedFilter,
    shuffledIds,
  ]);

  const startSortingFilter = useCallback(
    (filterKey) => {
      triggerHaptic('light');
      if (filterKey === 'RANDOM') {
        setShuffledIds(shuffleArray(browsableAssets.map((a) => a.id)));
      }
      setFullscreenAsset(null);
      setGridModalVisible(false);
      setSelectedFilter(filterKey);
      setIndex(0);
      setScreen('sort');
    },
    [browsableAssets]
  );

  const currentAsset = queue[index] || null;
  const nextAsset = queue[index + 1] || null;
  const thirdAsset = queue[index + 2] || null;

  useEffect(() => {
    if (screen !== 'sort') return;

    const nextUris = queue
      .slice(index + 1, index + 1 + Math.max(PREFETCH_AHEAD, 8))
      .map((item) => item?.uri)
      .filter(Boolean);

    if (nextUris.length > 0) {
      Image.prefetch(nextUris).catch(() => {});
    }

    const remainingInQueue = queue.length - index;
    if (
      permission?.granted &&
      !loading &&
      remainingInQueue <= 20 &&
      hasNextPageRef.current
    ) {
      fetchAllRemainingPhotos(false);
    }
  }, [screen, queue, index, permission?.granted, loading, fetchAllRemainingPhotos]);

  const advanceToNextPeriodOrFinish = useCallback(() => {
    if (selectedFilter.startsWith('MONTH:')) {
      const currentMonthKey = selectedFilter.replace('MONTH:', '');
      const currentMonthIdx = monthsList.findIndex((m) => m.key === currentMonthKey);
      if (currentMonthIdx >= 0 && currentMonthIdx + 1 < monthsList.length) {
        setSelectedFilter(`MONTH:${monthsList[currentMonthIdx + 1].key}`);
        setIndex(0);
        return;
      }
    }
    setIndex((prev) => prev + 1);
  }, [selectedFilter, monthsList]);

  const handleNavigateStep = useCallback(
    (delta) => {
      if (queue.length === 0) return;

      if (delta > 0 && index + 1 >= queue.length) {
        if (selectedFilter.startsWith('MONTH:')) {
          const currentMonthKey = selectedFilter.replace('MONTH:', '');
          const currentMonthIdx = monthsList.findIndex((m) => m.key === currentMonthKey);
          if (currentMonthIdx >= 0 && currentMonthIdx + 1 < monthsList.length) {
            setSelectedFilter(`MONTH:${monthsList[currentMonthIdx + 1].key}`);
            setIndex(0);
          }
        }
        return;
      }

      setIndex((prev) => Math.min(Math.max(prev + delta, 0), queue.length - 1));
    },
    [queue.length, index, selectedFilter, monthsList]
  );

  // O(1) commit instant: fără parcurgeri multiple de liste
  const handleCommitDecision = useCallback(
    (decision) => {
      if (!currentAsset) return;
      const id = currentAsset.id;
      const prevDecision = decisionsMap[id] || null;

      const nextMap = { ...decisionsMap, [id]: decision };
      const removesFromFilteredQueue =
        hideSorted &&
        selectedFilter !== 'MEMORIES' &&
        selectedFilter !== 'WORK';

      setDecisionsMap(nextMap);
      setHistory((prev) => [
        ...prev,
        {
          asset: currentAsset,
          prevDecision,
          prevIndex: index,
          filterKey: selectedFilter,
        },
      ]);

      if (!removesFromFilteredQueue) {
        if (index + 1 >= queue.length && selectedFilter.startsWith('MONTH:')) {
          advanceToNextPeriodOrFinish();
        } else {
          setIndex((prev) => prev + 1);
        }
      }

      schedulePersist(
        nextMap,
        themeMode,
        hideSorted,
        swipeActionEnabled,
        false
      );
    },
    [
      currentAsset,
      decisionsMap,
      hideSorted,
      selectedFilter,
      index,
      queue.length,
      advanceToNextPeriodOrFinish,
      schedulePersist,
      themeMode,
      swipeActionEnabled,
    ]
  );

  const handleToggleTrashFromGrid = useCallback(
    (assetId) => {
      triggerHaptic('light');
      const nextMap = { ...decisionsMap };
      if (nextMap[assetId] === 'trash') {
        delete nextMap[assetId];
      } else {
        nextMap[assetId] = 'trash';
      }
      setDecisionsMap(nextMap);
      schedulePersist(
        nextMap,
        themeMode,
        hideSorted,
        swipeActionEnabled,
        false
      );
    },
    [decisionsMap, themeMode, hideSorted, swipeActionEnabled, schedulePersist]
  );

  const handleJumpToIndexFromGrid = useCallback((targetIdx) => {
    triggerHaptic('light');
    setIndex(targetIdx);
    setGridModalVisible(false);
  }, []);

  const handleUndo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;

    triggerHaptic('light');
    const id = last.asset.id;
    const nextMap = { ...decisionsMap };
    if (last.prevDecision) {
      nextMap[id] = last.prevDecision;
    } else {
      delete nextMap[id];
    }

    setDecisionsMap(nextMap);
    setHistory((prev) => prev.slice(0, -1));

    if (last.filterKey && last.filterKey !== selectedFilter) {
      setSelectedFilter(last.filterKey);
    }

    setIndex(last.prevIndex);
    schedulePersist(nextMap, themeMode, hideSorted, swipeActionEnabled, true);
  }, [
    history,
    decisionsMap,
    selectedFilter,
    schedulePersist,
    themeMode,
    hideSorted,
    swipeActionEnabled,
  ]);

  const handleRemoveFromTrash = useCallback(
    (assetId) => {
      triggerHaptic('light');
      const nextMap = { ...decisionsMap };
      delete nextMap[assetId];
      setDecisionsMap(nextMap);

      const restoredIdx = queue.findIndex((item) => item.id === assetId);
      if (restoredIdx >= 0) setIndex(restoredIdx);

      schedulePersist(nextMap, themeMode, hideSorted, swipeActionEnabled, true);
    },
    [decisionsMap, queue, schedulePersist, themeMode, hideSorted, swipeActionEnabled]
  );

  const handleBatchDelete = async () => {
    if (trashIds.length === 0) return;

    try {
      triggerHaptic('medium');
      const deleted = await deleteAssetsAsync(trashIds);
      if (deleted) {
        const deletedSet = new Set(trashIds);
        setAllGalleryAssets((prev) => prev.filter((item) => !deletedSet.has(item.id)));
        setTotalGalleryCount((prev) => Math.max(prev - deletedSet.size, 0));

        const nextMap = { ...decisionsMap };
        trashIds.forEach((id) => {
          delete nextMap[id];
        });

        setDecisionsMap(nextMap);
        setTrashModalVisible(false);
        setGridModalVisible(false);
        setIndex(0);

        await schedulePersist(
          nextMap,
          themeMode,
          hideSorted,
          swipeActionEnabled,
          true
        );
        Alert.alert('Gata', 'Pozele selectate au fost șterse din galerie.');
      }
    } catch (e) {
      Alert.alert('Eroare la ștergere', e?.message || String(e));
    }
  };

  const handleConfirmReset = () => {
    Alert.alert(
      'Resetezi progresul?',
      'Șterge listele salvate de amintiri, muncă și coș și reîncarcă galeria.',
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Resetează',
          style: 'destructive',
          onPress: () => initGallery(true),
        },
      ]
    );
  };

  const activeFilterLabel = useMemo(() => {
    if (selectedFilter === 'MEMORIES') return 'Amintiri';
    if (selectedFilter === 'WORK') return 'Muncă / Foi';
    if (selectedFilter === 'LAST_24H') return 'Ultimele 24h';
    if (selectedFilter === 'RANDOM') return 'Random';
    if (selectedFilter === 'SCREENSHOTS') return 'Capturi de ecran';
    if (selectedFilter.startsWith('MONTH:')) return selectedFilter.replace('MONTH:', '');
    return 'Toate';
  }, [selectedFilter]);

  const currentDecisionTag = useMemo(() => {
    if (!currentAsset) return null;
    const tag = decisionsMap[currentAsset.id];
    if (tag === 'trash') return 'În coș';
    if (tag === 'work') return 'Muncă';
    if (tag === 'fav') return 'Favorit / Amintire';
    if (tag === 'memory' || tag === 'keep') return 'Amintire';
    return null;
  }, [currentAsset, decisionsMap]);

  const rootBg = themeMode === 'white' ? '#FFFFFF' : '#000000';
  const rootText = themeMode === 'white' ? '#000000' : '#FFFFFF';
  const rootSub = themeMode === 'white' ? '#4B5563' : '#A3A3A3';

  if (!permission) {
    return (
      <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
        <View style={[styles.center, { backgroundColor: rootBg }]} />
      </GestureHandlerRootView>
    );
  }

  if (!permission.granted) {
    return (
      <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
        <SafeAreaView style={[styles.center, { backgroundColor: rootBg }]}>
          <Text style={[styles.title, { color: rootText }]}>Sortator</Text>
          <Text style={[styles.subtitle, { color: rootSub }]}>
            Avem nevoie de acces la poze ca să le poți sorta rapid.
          </Text>
          <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
            <Text style={styles.primaryBtnText}>Permite accesul la galerie</Text>
          </TouchableOpacity>
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  }

  if (loading) {
    return (
      <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
        <SafeAreaView style={[styles.center, { backgroundColor: rootBg }]}>
          <ActivityIndicator size="large" />
          <Text style={[styles.loadingHint, { color: rootSub }]}>Se încarcă galeria...</Text>
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
      {screen === 'menu' ? (
        <OrganizeMenuScreen
          themeMode={themeMode}
          hideSorted={hideSorted}
          keptCount={keptIds.length}
          favCount={favIds.length}
          trashCount={trashIds.length}
          memoriesCount={memoriesIds.length}
          workCount={workIds.length}
          exactAllCount={exactAllCount}
          loadedCount={browsableAssets.length}
          last24hCount={last24hAssets.length}
          screenshotsCount={screenshotsAssets.length}
          monthsList={monthsList}
          hasNextPage={hasNextPageRef.current}
          loadingMore={loadingMore}
          onOpenSettings={() => setSettingsModalVisible(true)}
          onOpenTrash={() => setTrashModalVisible(true)}
          onSelectFilter={startSortingFilter}
          onLoadAllRemaining={() => fetchAllRemainingPhotos(true)}
        />
      ) : (
        <SortDeckScreen
          themeMode={themeMode}
          activeFilterLabel={activeFilterLabel}
          currentAsset={currentAsset}
          nextAsset={nextAsset}
          thirdAsset={thirdAsset}
          index={index}
          totalInQueue={queue.length}
          currentDecisionTag={currentDecisionTag}
          swipeActionEnabled={swipeActionEnabled}
          trashCount={trashIds.length}
          canUndo={history.length > 0}
          loadingMore={loadingMore}
          onBackToMenu={() => setScreen('menu')}
          onOpenGrid={() => {
            triggerHaptic('light');
            setGridModalVisible(true);
          }}
          onOpenSettings={() => setSettingsModalVisible(true)}
          onOpenTrash={() => setTrashModalVisible(true)}
          onOpenFullscreen={(asset) => {
            triggerHaptic('light');
            setFullscreenAsset(asset);
          }}
          onCommitDecision={handleCommitDecision}
          onNavigateStep={handleNavigateStep}
          onUndo={handleUndo}
        />
      )}

      {gridModalVisible ? (
        <GridGalleryModal
          visible={gridModalVisible}
          title={activeFilterLabel}
          assets={queue}
          currentIndex={index}
          trashIds={trashIds}
          onClose={() => {
            flushStorage();
            setGridModalVisible(false);
          }}
          onToggleTrash={handleToggleTrashFromGrid}
          onJumpToIndex={handleJumpToIndexFromGrid}
          onBatchDelete={handleBatchDelete}
        />
      ) : null}

      {trashModalVisible ? (
        <TrashModal
          visible={trashModalVisible}
          trashIds={trashIds}
          assetMap={assetMap}
          onClose={() => setTrashModalVisible(false)}
          onRemoveFromTrash={handleRemoveFromTrash}
          onBatchDelete={handleBatchDelete}
        />
      ) : null}

      {settingsModalVisible ? (
        <SettingsModal
          visible={settingsModalVisible}
          themeMode={themeMode}
          hideSorted={hideSorted}
          swipeActionEnabled={swipeActionEnabled}
          onToggleThemeMode={handleToggleThemeMode}
          onToggleHideSorted={handleToggleHideSorted}
          onToggleSwipeAction={handleToggleSwipeMode}
          onResetPress={handleConfirmReset}
          onClose={() => setSettingsModalVisible(false)}
        />
      ) : null}

      {fullscreenAsset ? (
        <FullscreenPhotoModal
          asset={fullscreenAsset}
          onClose={() => {
            triggerHaptic('light');
            setFullscreenAsset(null);
          }}
        />
      ) : null}
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingHint: { fontSize: 13, marginTop: 10 },
  title: { fontSize: 26, fontWeight: '800', marginBottom: 8 },
  subtitle: { fontSize: 15, textAlign: 'center', marginBottom: 20 },
  primaryBtn: { backgroundColor: '#5337AD', paddingHorizontal: 20, paddingVertical: 12, borderWidth: 1, borderColor: '#7C5DFA' },
  primaryBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14, letterSpacing: 0.5 },
});