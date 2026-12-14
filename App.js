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

  const [keptIds, setKeptIds] = useState([]);
  const [trashIds, setTrashIds] = useState([]);
  const [favIds, setFavIds] = useState([]);
  const [memoriesIds, setMemoriesIds] = useState([]);
  const [workIds, setWorkIds] = useState([]);
  const [history, setHistory] = useState([]);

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
    kept: [],
    trash: [],
    fav: [],
    memories: [],
    work: [],
    swipeActionEnabled: true,
  });
  const isFetchingRef = useRef(false);

  const flushStorage = useCallback(async (overrideState = null) => {
    const payload = overrideState || latestStateRef.current;
    pendingWritesRef.current = 0;
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      // Ignorăm erorile ocazionale de scriere pe disc
    }
  }, []);

  const schedulePersist = useCallback(
    (
      nextKept,
      nextTrash,
      nextFav,
      nextMemories,
      nextWork,
      nextSwipeEnabled,
      force = false
    ) => {
      const nextPayload = {
        kept: nextKept,
        trash: nextTrash,
        fav: nextFav,
        memories: nextMemories,
        work: nextWork,
        swipeActionEnabled: nextSwipeEnabled,
      };
      latestStateRef.current = nextPayload;
      pendingWritesRef.current += 1;

      if (force || pendingWritesRef.current >= SAVE_EVERY_N) {
        flushStorage(nextPayload);
      }
    },
    [flushStorage]
  );

  const handleToggleSwipeMode = async (value) => {
    setSwipeActionEnabled(value);
    const updated = {
      ...latestStateRef.current,
      swipeActionEnabled: value,
    };
    latestStateRef.current = updated;
    await flushStorage(updated);
  };

  const fetchAllRemainingPhotos = useCallback(async (showSpinner = true) => {
    if (isFetchingRef.current || !hasNextPageRef.current) return;
    isFetchingRef.current = true;
    if (showSpinner) {
      setLoadingMore(true);
    }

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

        if (typeof page.totalCount === 'number') {
          latestTotal = page.totalCount;
        }
        endCursorRef.current = page.endCursor || null;
        hasNextPageRef.current = Boolean(page.hasNextPage);

        const batch = page.assets || [];
        const fresh = batch.filter((a) => !seenIdsRef.current.has(a.id));
        fresh.forEach((a) => seenIdsRef.current.add(a.id));
        allNew = [...allNew, ...fresh];
      }

      if (typeof latestTotal === 'number') {
        setTotalGalleryCount(latestTotal);
      }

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
      if (showSpinner) {
        setLoadingMore(false);
      }
    }
  }, []);

  const initGallery = useCallback(
    async (resetStorage = false) => {
      setLoading(true);
      try {
        let keptInit = [];
        let trashInit = [];
        let favInit = [];
        let memoriesInit = [];
        let workInit = [];
        let swipeInit = true;

        if (resetStorage) {
          await AsyncStorage.removeItem(STORAGE_KEY);
        } else {
          const savedRaw = await AsyncStorage.getItem(STORAGE_KEY);
          const saved = savedRaw ? JSON.parse(savedRaw) : {};
          keptInit = saved.kept || [];
          trashInit = saved.trash || [];
          favInit = saved.fav || [];
          memoriesInit = saved.memories || keptInit;
          workInit = saved.work || [];
          swipeInit =
            typeof saved.swipeActionEnabled === 'boolean'
              ? saved.swipeActionEnabled
              : true;
        }

        latestStateRef.current = {
          kept: keptInit,
          trash: trashInit,
          fav: favInit,
          memories: memoriesInit,
          work: workInit,
          swipeActionEnabled: swipeInit,
        };
        seenIdsRef.current = new Set();
        endCursorRef.current = null;
        hasNextPageRef.current = true;
        isFetchingRef.current = false;

        setKeptIds(keptInit);
        setTrashIds(trashInit);
        setFavIds(favInit);
        setMemoriesIds(memoriesInit);
        setWorkIds(workInit);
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

  const last24hAssets = useMemo(
    () => allGalleryAssets.filter((item) => isWithinLast24Hours(item.creationTime)),
    [allGalleryAssets]
  );

  const screenshotsAssets = useMemo(
    () => allGalleryAssets.filter(isLikelyScreenshot),
    [allGalleryAssets]
  );

  const monthsList = useMemo(() => {
    const counts = {};
    allGalleryAssets.forEach((item) => {
      const key = formatMonthKey(item.creationTime);
      counts[key] = (counts[key] || 0) + 1;
    });
    return Object.keys(counts)
      .sort((a, b) => b.localeCompare(a))
      .map((key) => ({ key, count: counts[key] }));
  }, [allGalleryAssets]);

  const exactAllCount = Math.max(totalGalleryCount, allGalleryAssets.length);

  const queue = useMemo(() => {
    if (selectedFilter === 'MEMORIES') {
      const memSet = new Set(memoriesIds);
      return allGalleryAssets.filter((item) => memSet.has(item.id));
    }
    if (selectedFilter === 'WORK') {
      const workSet = new Set(workIds);
      return allGalleryAssets.filter((item) => workSet.has(item.id));
    }
    if (selectedFilter === 'LAST_24H') return last24hAssets;
    if (selectedFilter === 'SCREENSHOTS') return screenshotsAssets;
    if (selectedFilter.startsWith('MONTH:')) {
      const monthKey = selectedFilter.replace('MONTH:', '');
      return allGalleryAssets.filter(
        (item) => formatMonthKey(item.creationTime) === monthKey
      );
    }
    if (selectedFilter === 'RANDOM') {
      const orderMap = new Map();
      shuffledIds.forEach((id, idx) => orderMap.set(id, idx));
      return [...allGalleryAssets].sort((a, b) => {
        const ia = orderMap.has(a.id) ? orderMap.get(a.id) : 999999;
        const ib = orderMap.has(b.id) ? orderMap.get(b.id) : 999999;
        return ia - ib;
      });
    }
    return allGalleryAssets;
  }, [
    allGalleryAssets,
    memoriesIds,
    workIds,
    last24hAssets,
    screenshotsAssets,
    selectedFilter,
    shuffledIds,
  ]);

  const startSortingFilter = (filterKey) => {
    triggerHaptic('light');
    if (filterKey === 'RANDOM') {
      setShuffledIds(shuffleArray(allGalleryAssets.map((a) => a.id)));
    }
    setFullscreenAsset(null);
    setGridModalVisible(false);
    setSelectedFilter(filterKey);
    setIndex(0);
    setScreen('sort');
  };

  const currentAsset = queue[index] || null;
  const nextAsset = queue[index + 1] || null;

  useEffect(() => {
    if (screen !== 'sort') return;

    const nextUris = queue
      .slice(index + 1, index + 1 + PREFETCH_AHEAD)
      .map((item) => item?.uri)
      .filter(Boolean);

    if (nextUris.length > 0) {
      Image.prefetch(nextUris).catch(() => {});
    }

    const remainingInQueue = queue.length - index;
    if (
      permission?.granted &&
      !loading &&
      remainingInQueue <= 15 &&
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
      setFullscreenAsset(null);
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

  const handleCommitDecision = useCallback(
    async (decision) => {
      if (!currentAsset) return;
      const id = currentAsset.id;

      let nextKept = keptIds.filter((x) => x !== id);
      let nextTrash = trashIds.filter((x) => x !== id);
      let nextFav = favIds.filter((x) => x !== id);
      let nextMemories = memoriesIds.filter((x) => x !== id);
      let nextWork = workIds.filter((x) => x !== id);

      if (decision === 'keep') {
        nextKept = [...nextKept, id];
        nextMemories = [...nextMemories, id];
      } else if (decision === 'memory') {
        nextKept = [...nextKept, id];
        nextMemories = [...nextMemories, id];
      } else if (decision === 'work') {
        nextWork = [...nextWork, id];
      } else if (decision === 'fav') {
        nextKept = [...nextKept, id];
        nextFav = [...nextFav, id];
        nextMemories = [...nextMemories, id];
      } else if (decision === 'trash') {
        nextTrash = [...nextTrash, id];
      }

      setKeptIds(nextKept);
      setTrashIds(nextTrash);
      setFavIds(nextFav);
      setMemoriesIds(nextMemories);
      setWorkIds(nextWork);
      setHistory((prev) => [
        ...prev,
        {
          asset: currentAsset,
          decision,
          prevIndex: index,
          filterKey: selectedFilter,
        },
      ]);

      if (index + 1 >= queue.length && selectedFilter.startsWith('MONTH:')) {
        advanceToNextPeriodOrFinish();
      } else {
        setIndex((prev) => prev + 1);
      }

      schedulePersist(
        nextKept,
        nextTrash,
        nextFav,
        nextMemories,
        nextWork,
        swipeActionEnabled,
        false
      );
    },
    [
      currentAsset,
      keptIds,
      trashIds,
      favIds,
      memoriesIds,
      workIds,
      index,
      selectedFilter,
      queue.length,
      advanceToNextPeriodOrFinish,
      schedulePersist,
      swipeActionEnabled,
    ]
  );

  const handleToggleTrashFromGrid = useCallback(
    (assetId) => {
      triggerHaptic('light');
      const exists = trashIds.includes(assetId);
      const nextTrash = exists
        ? trashIds.filter((id) => id !== assetId)
        : [...trashIds, assetId];
      const nextKept = exists ? keptIds : keptIds.filter((id) => id !== assetId);
      const nextFav = exists ? favIds : favIds.filter((id) => id !== assetId);
      const nextMemories = exists
        ? memoriesIds
        : memoriesIds.filter((id) => id !== assetId);
      const nextWork = exists ? workIds : workIds.filter((id) => id !== assetId);

      setTrashIds(nextTrash);
      setKeptIds(nextKept);
      setFavIds(nextFav);
      setMemoriesIds(nextMemories);
      setWorkIds(nextWork);
      schedulePersist(
        nextKept,
        nextTrash,
        nextFav,
        nextMemories,
        nextWork,
        swipeActionEnabled,
        false
      );
    },
    [
      trashIds,
      keptIds,
      favIds,
      memoriesIds,
      workIds,
      swipeActionEnabled,
      schedulePersist,
    ]
  );

  const handleJumpToIndexFromGrid = useCallback((targetIdx) => {
    triggerHaptic('light');
    setIndex(targetIdx);
    setGridModalVisible(false);
  }, []);

  const handleUndo = async () => {
    const last = history[history.length - 1];
    if (!last) return;

    triggerHaptic('light');
    const id = last.asset.id;
    const nextKept = keptIds.filter((x) => x !== id);
    const nextTrash = trashIds.filter((x) => x !== id);
    const nextFav = favIds.filter((x) => x !== id);
    const nextMemories = memoriesIds.filter((x) => x !== id);
    const nextWork = workIds.filter((x) => x !== id);

    setKeptIds(nextKept);
    setTrashIds(nextTrash);
    setFavIds(nextFav);
    setMemoriesIds(nextMemories);
    setWorkIds(nextWork);
    setHistory((prev) => prev.slice(0, -1));

    if (last.filterKey && last.filterKey !== selectedFilter) {
      setSelectedFilter(last.filterKey);
    }

    setIndex(last.prevIndex);
    await flushStorage({
      kept: nextKept,
      trash: nextTrash,
      fav: nextFav,
      memories: nextMemories,
      work: nextWork,
      swipeActionEnabled,
    });
  };

  const handleRemoveFromTrash = async (assetId) => {
    triggerHaptic('light');
    const nextTrash = trashIds.filter((id) => id !== assetId);
    setTrashIds(nextTrash);

    const restoredIdx = queue.findIndex((item) => item.id === assetId);
    if (restoredIdx >= 0) {
      setIndex(restoredIdx);
    }

    await flushStorage({
      kept: keptIds,
      trash: nextTrash,
      fav: favIds,
      memories: memoriesIds,
      work: workIds,
      swipeActionEnabled,
    });
  };

  const handleBatchDelete = async () => {
    if (trashIds.length === 0) return;

    try {
      triggerHaptic('medium');
      const deleted = await deleteAssetsAsync(trashIds);
      if (deleted) {
        const deletedSet = new Set(trashIds);
        setAllGalleryAssets((prev) => prev.filter((item) => !deletedSet.has(item.id)));
        setTotalGalleryCount((prev) => Math.max(prev - deletedSet.size, 0));
        const nextKept = keptIds.filter((id) => !deletedSet.has(id));
        const nextFav = favIds.filter((id) => !deletedSet.has(id));
        const nextMemories = memoriesIds.filter((id) => !deletedSet.has(id));
        const nextWork = workIds.filter((id) => !deletedSet.has(id));
        const nextTrash = [];

        setKeptIds(nextKept);
        setFavIds(nextFav);
        setMemoriesIds(nextMemories);
        setWorkIds(nextWork);
        setTrashIds(nextTrash);
        setTrashModalVisible(false);
        setGridModalVisible(false);
        setIndex(0);

        await flushStorage({
          kept: nextKept,
          trash: nextTrash,
          fav: nextFav,
          memories: nextMemories,
          work: nextWork,
          swipeActionEnabled,
        });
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
    if (trashIds.includes(currentAsset.id)) return 'În coș';
    if (workIds.includes(currentAsset.id)) return 'Muncă';
    if (favIds.includes(currentAsset.id)) return 'Favorit / Amintire';
    if (memoriesIds.includes(currentAsset.id)) return 'Amintire';
    return null;
  }, [currentAsset, trashIds, workIds, favIds, memoriesIds]);

  if (!permission) {
    return (
      <GestureHandlerRootView style={styles.root}>
        <View style={styles.center} />
      </GestureHandlerRootView>
    );
  }

  if (!permission.granted) {
    return (
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaView style={styles.center}>
          <Text style={styles.title}>Sortator</Text>
          <Text style={styles.subtitle}>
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
      <GestureHandlerRootView style={styles.root}>
        <SafeAreaView style={styles.center}>
          <ActivityIndicator size="large" />
          <Text style={styles.loadingHint}>Se încarcă galeria...</Text>
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={styles.root}>
      {screen === 'menu' ? (
        <OrganizeMenuScreen
          keptCount={keptIds.length}
          favCount={favIds.length}
          trashCount={trashIds.length}
          memoriesCount={memoriesIds.length}
          workCount={workIds.length}
          exactAllCount={exactAllCount}
          loadedCount={allGalleryAssets.length}
          last24hCount={last24hAssets.length}
          screenshotsCount={screenshotsAssets.length}
          monthsList={monthsList}
          hasNextPage={hasNextPageRef.current}
          loadingMore={loadingMore}
          swipeActionEnabled={swipeActionEnabled}
          onOpenSettings={() => setSettingsModalVisible(true)}
          onOpenTrash={() => setTrashModalVisible(true)}
          onSelectFilter={startSortingFilter}
          onLoadAllRemaining={() => fetchAllRemainingPhotos(true)}
        />
      ) : (
        <SortDeckScreen
          activeFilterLabel={activeFilterLabel}
          currentAsset={currentAsset}
          nextAsset={nextAsset}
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

      <TrashModal
        visible={trashModalVisible}
        trashIds={trashIds}
        assetMap={assetMap}
        onClose={() => setTrashModalVisible(false)}
        onRemoveFromTrash={handleRemoveFromTrash}
        onBatchDelete={handleBatchDelete}
      />

      <SettingsModal
        visible={settingsModalVisible}
        swipeActionEnabled={swipeActionEnabled}
        onToggleSwipeAction={handleToggleSwipeMode}
        onResetPress={handleConfirmReset}
        onClose={() => setSettingsModalVisible(false)}
      />

      <FullscreenPhotoModal
        asset={fullscreenAsset}
        onClose={() => {
          triggerHaptic('light');
          setFullscreenAsset(null);
        }}
      />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#111317' },
  center: {
    flex: 1,
    backgroundColor: '#111317',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  loadingHint: { color: '#A6ADBB', fontSize: 13, marginTop: 10 },
  title: { color: '#FFF', fontSize: 26, fontWeight: '700', marginBottom: 8 },
  subtitle: { color: '#A6ADBB', fontSize: 15, textAlign: 'center', marginBottom: 20 },
  primaryBtn: { backgroundColor: '#5337AD', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 10 },
  primaryBtnText: { color: '#FFF', fontWeight: '600', fontSize: 15 },
});