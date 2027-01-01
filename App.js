import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useColorScheme,
  View,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { getAssetsAsync, deleteAssetsAsync } from 'expo-media-library/legacy';
import { Image } from 'expo-image';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import {
  FETCH_PAGE_SIZE,
  STORAGE_KEY,
} from './src/constants/sortator';
import { normalizeLanguage, t } from './src/constants/i18n';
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

const PHOTO_MEDIA_TYPE = MediaLibrary.MediaType?.photo || 'photo';
const VIDEO_MEDIA_TYPE = MediaLibrary.MediaType?.video || 'video';
const MIN_MONTH_ITEMS = 15;
const PREFETCH_DEBOUNCE_MS = 180;
const BATCH_SAVE_THRESHOLD = 12;
const LARGE_FILE_THRESHOLD_BYTES = 50 * 1024 * 1024;
const SIZE_CACHE_KEY = `${STORAGE_KEY}:size_cache_v1`;
const LANGUAGE_STORAGE_KEY = `${STORAGE_KEY}:language_v1`;
const INITIAL_PHOTO_PAGES = 2;
const INITIAL_VIDEO_PAGES = 1;
const BACKGROUND_CHUNK_PAGES = 8;

function normalizeThemeMode(mode) {
  if (mode === 'white' || mode === 'system' || mode === 'ios6') return mode;
  return 'amoled';
}

function estimateAssetBytes(asset, sizeCache = {}) {
  if (!asset) return 0;
  if (typeof asset.fileSize === 'number' && asset.fileSize > 0) {
    return asset.fileSize;
  }
  const cached = sizeCache?.[asset.id];
  if (typeof cached === 'number' && cached > 0) {
    return cached;
  }

  const w = asset.width || 0;
  const h = asset.height || 0;
  const pixels = w * h;

  if (asset.mediaType === VIDEO_MEDIA_TYPE) {
    const duration = Math.max(asset.duration || 0, 1);
    let bytesPerSec = 2.0 * 1024 * 1024;
    if (pixels >= 3840 * 2160 * 0.8) {
      bytesPerSec = 5.5 * 1024 * 1024;
    } else if (pixels > 0 && pixels < 1280 * 720 * 0.9) {
      bytesPerSec = 0.9 * 1024 * 1024;
    }
    return Math.round(duration * bytesPerSec);
  }

  if (pixels > 0) {
    return Math.round(pixels * 0.45);
  }
  return 0;
}

function formatTotalBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  if (bytes >= gb) {
    return `${(bytes / gb).toFixed(1)} GB`;
  }
  return `${Math.round(bytes / mb)} MB`;
}

export default function App() {
  const systemColorScheme = useColorScheme();
  const [permission, requestPermission] = MediaLibrary.usePermissions();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [screen, setScreen] = useState('menu');
  const [selectedFilter, setSelectedFilter] = useState('ALL');
  const [shuffledIds, setShuffledIds] = useState([]);

  const [allGalleryAssets, setAllGalleryAssets] = useState([]);
  const [totalGalleryCount, setTotalGalleryCount] = useState(0);
  const [assetMap, setAssetMap] = useState({});
  const [sizeCache, setSizeCache] = useState({});
  const [index, setIndex] = useState(0);
  const [sessionSortedCount, setSessionSortedCount] = useState(0);

  const [decisionsMap, setDecisionsMap] = useState({});
  const [history, setHistory] = useState([]);

  const [themeMode, setThemeMode] = useState('amoled');
  const [language, setLanguage] = useState('ro');
  const [hideSorted, setHideSorted] = useState(false);
  const [swipeActionEnabled, setSwipeActionEnabled] = useState(true);
  const [videoMode, setVideoMode] = useState('include');
  const [hapticsEnabled, setHapticsEnabled] = useState(true);
  const [confirmDeleteEnabled, setConfirmDeleteEnabled] = useState(true);
  const [newestFirst, setNewestFirst] = useState(true);
  const [showPhotoFrameEnabled, setShowPhotoFrameEnabled] = useState(true);
  const [showWorkButtonEnabled, setShowWorkButtonEnabled] = useState(true);
  const [showProgressBarEnabled, setShowProgressBarEnabled] = useState(false);

  const [trashModalVisible, setTrashModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [gridModalVisible, setGridModalVisible] = useState(false);
  const [fullscreenAsset, setFullscreenAsset] = useState(null);

  const photoCursorRef = useRef(null);
  const photoHasNextRef = useRef(true);
  const videoCursorRef = useRef(null);
  const videoHasNextRef = useRef(true);

  const seenIdsRef = useRef(new Set());
  const pendingWritesRef = useRef(0);
  const prefetchTimerRef = useRef(null);
  const sizeCacheRef = useRef({});
  const sizeDirtyRef = useRef(false);
  const latestStateRef = useRef({
    decisionsMap: {},
    themeMode: 'amoled',
    language: 'ro',
    hideSorted: false,
    swipeActionEnabled: true,
    videoMode: 'include',
    hapticsEnabled: true,
    confirmDeleteEnabled: true,
    newestFirst: true,
    showPhotoFrameEnabled: true,
    showWorkButtonEnabled: true,
    showProgressBarEnabled: false,
  });
  const isFetchingRef = useRef(false);

  const effectiveThemeMode = useMemo(() => {
    if (themeMode === 'ios6') return 'ios6';
    if (themeMode === 'system') {
      return systemColorScheme === 'light' ? 'white' : 'amoled';
    }
    return themeMode === 'white' ? 'white' : 'amoled';
  }, [themeMode, systemColorScheme]);

  const notifyHaptic = useCallback(
    (type = 'light') => {
      if (!hapticsEnabled) return;
      triggerHaptic(type);
    },
    [hapticsEnabled]
  );

  const hasNextPage = photoHasNextRef.current || videoHasNextRef.current;

  const buildStoragePayload = useCallback(
    (
      mapObj,
      theme,
      lang,
      hide,
      swipe,
      vidMode,
      haptics,
      confirmDel,
      newest,
      photoFrame,
      workBtn,
      progressBar
    ) => {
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
        version: 1,
        exportedAt: new Date().toISOString(),
        kept,
        trash,
        fav,
        memories,
        work,
        themeMode: normalizeThemeMode(theme),
        language: normalizeLanguage(lang),
        hideSorted: hide,
        swipeActionEnabled: swipe,
        videoMode: vidMode,
        hapticsEnabled: haptics,
        confirmDeleteEnabled: confirmDel,
        newestFirst: newest,
        showPhotoFrameEnabled: photoFrame,
        showWorkButtonEnabled: workBtn,
        showProgressBarEnabled: progressBar,
      };
    },
    []
  );

  const flushSizeCache = useCallback(async () => {
    if (!sizeDirtyRef.current) return;
    sizeDirtyRef.current = false;
    try {
      const entries = Object.entries(sizeCacheRef.current);
      const trimmed =
        entries.length > 1500
          ? Object.fromEntries(entries.slice(entries.length - 1500))
          : sizeCacheRef.current;
      sizeCacheRef.current = trimmed;
      await AsyncStorage.setItem(SIZE_CACHE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignorăm erorile de cache
    }
  }, []);

  const flushStorage = useCallback(
    async (overrideRef = null) => {
      const current = overrideRef || latestStateRef.current;
      pendingWritesRef.current = 0;
      const payload = buildStoragePayload(
        current.decisionsMap,
        current.themeMode,
        current.language,
        current.hideSorted,
        current.swipeActionEnabled,
        current.videoMode,
        current.hapticsEnabled,
        current.confirmDeleteEnabled,
        current.newestFirst,
        current.showPhotoFrameEnabled,
        current.showWorkButtonEnabled,
        current.showProgressBarEnabled
      );
      try {
        await Promise.all([
          AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)),
          AsyncStorage.setItem(
            LANGUAGE_STORAGE_KEY,
            normalizeLanguage(current.language)
          ),
        ]);
      } catch {
        // Ignorăm erorile ocazionale de scriere
      }
      await flushSizeCache();
    },
    [buildStoragePayload, flushSizeCache]
  );

  const handleAssetSizeResolved = useCallback((assetId, bytes) => {
    if (!assetId || typeof bytes !== 'number' || bytes <= 0) return;
    if (sizeCacheRef.current[assetId] === bytes) return;
    sizeCacheRef.current = { ...sizeCacheRef.current, [assetId]: bytes };
    sizeDirtyRef.current = true;
    setSizeCache(sizeCacheRef.current);
  }, []);

  const schedulePersist = useCallback(
    (
      nextMap,
      nextTheme,
      nextLanguage,
      nextHide,
      nextSwipe,
      nextVideoMode,
      nextHaptics,
      nextConfirmDel,
      nextNewest,
      nextPhotoFrame,
      nextWorkBtn,
      nextProgressBar,
      force = false
    ) => {
      const nextRef = {
        decisionsMap: nextMap,
        themeMode: normalizeThemeMode(nextTheme),
        language: normalizeLanguage(nextLanguage),
        hideSorted: nextHide,
        swipeActionEnabled: nextSwipe,
        videoMode: nextVideoMode,
        hapticsEnabled: nextHaptics,
        confirmDeleteEnabled: nextConfirmDel,
        newestFirst: nextNewest,
        showPhotoFrameEnabled: nextPhotoFrame,
        showWorkButtonEnabled: nextWorkBtn,
        showProgressBarEnabled: nextProgressBar,
      };
      latestStateRef.current = nextRef;
      pendingWritesRef.current += 1;

      if (force || pendingWritesRef.current >= BATCH_SAVE_THRESHOLD) {
        flushStorage(nextRef);
      }
    },
    [flushStorage]
  );

  const persistCurrentPrefs = useCallback(
    (overrides = {}) => {
      const nextTheme = normalizeThemeMode(overrides.themeMode ?? themeMode);
      const nextLanguage = normalizeLanguage(overrides.language ?? language);
      const nextHide = overrides.hideSorted ?? hideSorted;
      const nextSwipe = overrides.swipeActionEnabled ?? swipeActionEnabled;
      const nextVideo = overrides.videoMode ?? videoMode;
      const nextHaptics = overrides.hapticsEnabled ?? hapticsEnabled;
      const nextConfirm = overrides.confirmDeleteEnabled ?? confirmDeleteEnabled;
      const nextNewest = overrides.newestFirst ?? newestFirst;
      const nextPhotoFrame = overrides.showPhotoFrameEnabled ?? showPhotoFrameEnabled;
      const nextWorkBtn = overrides.showWorkButtonEnabled ?? showWorkButtonEnabled;
      const nextProgressBar = overrides.showProgressBarEnabled ?? showProgressBarEnabled;

      schedulePersist(
        decisionsMap,
        nextTheme,
        nextLanguage,
        nextHide,
        nextSwipe,
        nextVideo,
        nextHaptics,
        nextConfirm,
        nextNewest,
        nextPhotoFrame,
        nextWorkBtn,
        nextProgressBar,
        true
      );
    },
    [
      decisionsMap,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
      schedulePersist,
    ]
  );

  const applySavedDataObject = useCallback(
    (saved = {}) => {
      const initMap = {};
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

      const themeInit = normalizeThemeMode(saved.themeMode);
      const langInit = normalizeLanguage(saved.language ?? language);
      const hideSortedInit = Boolean(saved.hideSorted);
      const swipeInit =
        typeof saved.swipeActionEnabled === 'boolean'
          ? saved.swipeActionEnabled
          : true;
      const videoInit = ['include', 'exclude', 'only'].includes(saved.videoMode)
        ? saved.videoMode
        : 'include';
      const hapticsInit =
        typeof saved.hapticsEnabled === 'boolean' ? saved.hapticsEnabled : true;
      const confirmDelInit =
        typeof saved.confirmDeleteEnabled === 'boolean'
          ? saved.confirmDeleteEnabled
          : true;
      const newestInit =
        typeof saved.newestFirst === 'boolean' ? saved.newestFirst : true;
      const photoFrameInit =
        typeof saved.showPhotoFrameEnabled === 'boolean'
          ? saved.showPhotoFrameEnabled
          : true;
      const workBtnInit =
        typeof saved.showWorkButtonEnabled === 'boolean'
          ? saved.showWorkButtonEnabled
          : true;
      const progressBarInit = Boolean(saved.showProgressBarEnabled);

      latestStateRef.current = {
        decisionsMap: initMap,
        themeMode: themeInit,
        language: langInit,
        hideSorted: hideSortedInit,
        swipeActionEnabled: swipeInit,
        videoMode: videoInit,
        hapticsEnabled: hapticsInit,
        confirmDeleteEnabled: confirmDelInit,
        newestFirst: newestInit,
        showPhotoFrameEnabled: photoFrameInit,
        showWorkButtonEnabled: workBtnInit,
        showProgressBarEnabled: progressBarInit,
      };

      setDecisionsMap(initMap);
      setThemeMode(themeInit);
      setLanguage(langInit);
      setHideSorted(hideSortedInit);
      setSwipeActionEnabled(swipeInit);
      setVideoMode(videoInit);
      setHapticsEnabled(hapticsInit);
      setConfirmDeleteEnabled(confirmDelInit);
      setNewestFirst(newestInit);
      setShowPhotoFrameEnabled(photoFrameInit);
      setShowWorkButtonEnabled(workBtnInit);
      setShowProgressBarEnabled(progressBarInit);
      setHistory([]);
      setIndex(0);

      flushStorage(latestStateRef.current);
    },
    [flushStorage, language]
  );

  const exportProgressJson = useCallback(() => {
    const payload = buildStoragePayload(
      decisionsMap,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled
    );
    return JSON.stringify(payload, null, 2);
  }, [
    buildStoragePayload,
    decisionsMap,
    themeMode,
    language,
    hideSorted,
    swipeActionEnabled,
    videoMode,
    hapticsEnabled,
    confirmDeleteEnabled,
    newestFirst,
    showPhotoFrameEnabled,
    showWorkButtonEnabled,
    showProgressBarEnabled,
  ]);

  const importProgressJson = useCallback(
    (rawJson) => {
      try {
        const parsed = JSON.parse(rawJson);
        if (!parsed || typeof parsed !== 'object') {
          return { ok: false, error: 'JSON invalid.' };
        }
        applySavedDataObject(parsed);
        return { ok: true };
      } catch (e) {
        return { ok: false, error: e?.message || 'Eroare la parsarea JSON-ului.' };
      }
    },
    [applySavedDataObject]
  );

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

  const handleChangeThemeMode = async (nextTheme) => {
    const normalized = normalizeThemeMode(nextTheme);
    setThemeMode(normalized);
    persistCurrentPrefs({ themeMode: normalized });
  };

  const handleChangeLanguage = useCallback(
    async (nextLang) => {
      const normalized = normalizeLanguage(nextLang);
      setLanguage(normalized);
      persistCurrentPrefs({ language: normalized });
    },
    [persistCurrentPrefs]
  );

  const handleToggleHideSorted = async (value) => {
    setHideSorted(value);
    setIndex(0);
    persistCurrentPrefs({ hideSorted: value });
  };

  const handleToggleSwipeMode = useCallback(
    async (value) => {
      setSwipeActionEnabled(value);
      persistCurrentPrefs({ swipeActionEnabled: value });
    },
    [persistCurrentPrefs]
  );

  const handleQuickToggleSwipeMode = useCallback(() => {
    notifyHaptic('light');
    handleToggleSwipeMode(!swipeActionEnabled);
  }, [notifyHaptic, handleToggleSwipeMode, swipeActionEnabled]);

  const handleToggleHaptics = async (value) => {
    setHapticsEnabled(value);
    persistCurrentPrefs({ hapticsEnabled: value });
  };

  const handleToggleConfirmDelete = async (value) => {
    setConfirmDeleteEnabled(value);
    persistCurrentPrefs({ confirmDeleteEnabled: value });
  };

  const handleToggleNewestFirst = async (value) => {
    setNewestFirst(value);
    setIndex(0);
    persistCurrentPrefs({ newestFirst: value });
  };

  const handleToggleShowPhotoFrame = async (value) => {
    setShowPhotoFrameEnabled(value);
    persistCurrentPrefs({ showPhotoFrameEnabled: value });
  };

  const handleToggleShowWorkButton = async (value) => {
    setShowWorkButtonEnabled(value);
    persistCurrentPrefs({ showWorkButtonEnabled: value });
  };

  const handleToggleShowProgressBar = async (value) => {
    setShowProgressBarEnabled(value);
    persistCurrentPrefs({ showProgressBarEnabled: value });
  };

  const handleChangeVideoMode = useCallback(
    async (nextMode) => {
      if (!['include', 'exclude', 'only'].includes(nextMode)) return;
      setVideoMode(nextMode);
      setIndex(0);
      if (nextMode === 'only') {
        setSelectedFilter('VIDEOS');
      } else if (selectedFilter === 'VIDEOS') {
        setSelectedFilter('ALL');
      }
      persistCurrentPrefs({ videoMode: nextMode });
    },
    [selectedFilter, persistCurrentPrefs]
  );

  const fetchGalleryChunk = useCallback(
    async ({ maxPhotoPages = 250, maxVideoPages = 250, showSpinner = true } = {}) => {
      if (
        isFetchingRef.current ||
        (!photoHasNextRef.current && !videoHasNextRef.current)
      ) {
        return;
      }
      isFetchingRef.current = true;
      if (showSpinner) setLoadingMore(true);

      try {
        let allNew = [];
        let totalPhotos = 0;
        let totalVideos = 0;

        let loops = 0;
        while (photoHasNextRef.current && loops < maxPhotoPages) {
          loops += 1;
          const page = await getAssetsAsync({
            mediaType: PHOTO_MEDIA_TYPE,
            first: FETCH_PAGE_SIZE,
            after: photoCursorRef.current || undefined,
          });
          if (typeof page.totalCount === 'number') totalPhotos = page.totalCount;
          photoCursorRef.current = page.endCursor || null;
          photoHasNextRef.current = Boolean(page.hasNextPage);

          const batch = (page.assets || []).map((a) => ({
            ...a,
            mediaType: a.mediaType || PHOTO_MEDIA_TYPE,
          }));
          const fresh = batch.filter((a) => !seenIdsRef.current.has(a.id));
          fresh.forEach((a) => seenIdsRef.current.add(a.id));
          allNew = [...allNew, ...fresh];
        }

        loops = 0;
        while (videoHasNextRef.current && loops < maxVideoPages) {
          loops += 1;
          const page = await getAssetsAsync({
            mediaType: VIDEO_MEDIA_TYPE,
            first: FETCH_PAGE_SIZE,
            after: videoCursorRef.current || undefined,
          });
          if (typeof page.totalCount === 'number') totalVideos = page.totalCount;
          videoCursorRef.current = page.endCursor || null;
          videoHasNextRef.current = Boolean(page.hasNextPage);

          const batch = (page.assets || []).map((a) => ({
            ...a,
            mediaType: VIDEO_MEDIA_TYPE,
          }));
          const fresh = batch.filter((a) => !seenIdsRef.current.has(a.id));
          fresh.forEach((a) => seenIdsRef.current.add(a.id));
          allNew = [...allNew, ...fresh];
        }

        if (allNew.length > 0) {
          setAssetMap((prev) => {
            const next = { ...prev };
            allNew.forEach((a) => {
              next[a.id] = a;
            });
            return next;
          });
          setAllGalleryAssets((prev) => {
            const merged = [...prev, ...allNew];
            if (!photoHasNextRef.current && !videoHasNextRef.current) {
              setTotalGalleryCount(merged.length);
            } else {
              setTotalGalleryCount(
                Math.max(merged.length, totalPhotos + totalVideos)
              );
            }
            return merged;
          });
        } else if (!photoHasNextRef.current && !videoHasNextRef.current) {
          setTotalGalleryCount(seenIdsRef.current.size);
        }
      } catch (e) {
        Alert.alert('Eroare galerie', e?.message || String(e));
      } finally {
        isFetchingRef.current = false;
        if (showSpinner) setLoadingMore(false);
      }
    },
    []
  );

  const fetchAllRemainingPhotos = useCallback(
    async (showSpinner = true) => {
      await fetchGalleryChunk({
        maxPhotoPages: 250,
        maxVideoPages: 250,
        showSpinner,
      });
    },
    [fetchGalleryChunk]
  );

  const handleRefreshGallery = useCallback(async () => {
    if (isFetchingRef.current) return;
    notifyHaptic('light');
    seenIdsRef.current = new Set();
    photoCursorRef.current = null;
    photoHasNextRef.current = true;
    videoCursorRef.current = null;
    videoHasNextRef.current = true;
    setAllGalleryAssets([]);
    setAssetMap({});
    setTotalGalleryCount(0);
    setIndex(0);
    await fetchGalleryChunk({
      maxPhotoPages: INITIAL_PHOTO_PAGES,
      maxVideoPages: INITIAL_VIDEO_PAGES,
      showSpinner: true,
    });
  }, [fetchGalleryChunk, notifyHaptic]);

  const initGallery = useCallback(
    async (resetStorage = false) => {
      setLoading(true);
      try {
        let saved = {};
        let savedLang = null;
        if (resetStorage) {
          await AsyncStorage.removeItem(STORAGE_KEY);
          await AsyncStorage.removeItem(SIZE_CACHE_KEY);
          sizeCacheRef.current = {};
          setSizeCache({});
        } else {
          const [savedRaw, sizeRaw, langRaw] = await Promise.all([
            AsyncStorage.getItem(STORAGE_KEY),
            AsyncStorage.getItem(SIZE_CACHE_KEY),
            AsyncStorage.getItem(LANGUAGE_STORAGE_KEY),
          ]);
          saved = savedRaw ? JSON.parse(savedRaw) : {};
          savedLang = langRaw;
          const parsedSizes = sizeRaw ? JSON.parse(sizeRaw) : {};
          if (parsedSizes && typeof parsedSizes === 'object') {
            sizeCacheRef.current = parsedSizes;
            setSizeCache(parsedSizes);
          }
        }

        const initMap = {};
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

        const themeInit = normalizeThemeMode(saved.themeMode);
        const langInit = normalizeLanguage(savedLang ?? saved.language);
        const hideSortedInit = Boolean(saved.hideSorted);
        const swipeInit =
          typeof saved.swipeActionEnabled === 'boolean'
            ? saved.swipeActionEnabled
            : true;
        const videoInit = ['include', 'exclude', 'only'].includes(saved.videoMode)
          ? saved.videoMode
          : 'include';
        const hapticsInit =
          typeof saved.hapticsEnabled === 'boolean'
            ? saved.hapticsEnabled
            : true;
        const confirmDelInit =
          typeof saved.confirmDeleteEnabled === 'boolean'
            ? saved.confirmDeleteEnabled
            : true;
        const newestInit =
          typeof saved.newestFirst === 'boolean' ? saved.newestFirst : true;
        const photoFrameInit =
          typeof saved.showPhotoFrameEnabled === 'boolean'
            ? saved.showPhotoFrameEnabled
            : true;
        const workBtnInit =
          typeof saved.showWorkButtonEnabled === 'boolean'
            ? saved.showWorkButtonEnabled
            : true;
        const progressBarInit = Boolean(saved.showProgressBarEnabled);

        latestStateRef.current = {
          decisionsMap: initMap,
          themeMode: themeInit,
          language: langInit,
          hideSorted: hideSortedInit,
          swipeActionEnabled: swipeInit,
          videoMode: videoInit,
          hapticsEnabled: hapticsInit,
          confirmDeleteEnabled: confirmDelInit,
          newestFirst: newestInit,
          showPhotoFrameEnabled: photoFrameInit,
          showWorkButtonEnabled: workBtnInit,
          showProgressBarEnabled: progressBarInit,
        };
        seenIdsRef.current = new Set();
        photoCursorRef.current = null;
        photoHasNextRef.current = true;
        videoCursorRef.current = null;
        videoHasNextRef.current = true;
        isFetchingRef.current = false;

        setDecisionsMap(initMap);
        setThemeMode(themeInit);
        setLanguage(langInit);
        setHideSorted(hideSortedInit);
        setSwipeActionEnabled(swipeInit);
        setVideoMode(videoInit);
        setHapticsEnabled(hapticsInit);
        setConfirmDeleteEnabled(confirmDelInit);
        setNewestFirst(newestInit);
        setShowPhotoFrameEnabled(photoFrameInit);
        setShowWorkButtonEnabled(workBtnInit);
        setShowProgressBarEnabled(progressBarInit);
        setHistory([]);
        setSessionSortedCount(0);
        setAllGalleryAssets([]);
        setAssetMap({});
        setTotalGalleryCount(0);
        setShuffledIds([]);
        setSelectedFilter(videoInit === 'only' ? 'VIDEOS' : 'ALL');
        setScreen('menu');
        setIndex(0);
        setGridModalVisible(false);
        setFullscreenAsset(null);

        await fetchGalleryChunk({
          maxPhotoPages: INITIAL_PHOTO_PAGES,
          maxVideoPages: INITIAL_VIDEO_PAGES,
          showSpinner: false,
        });
      } catch (e) {
        Alert.alert('Eroare galerie', e?.message || String(e));
      } finally {
        setLoading(false);
      }
    },
    [fetchGalleryChunk]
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
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        flushStorage();
      }
    });
    return () => {
      sub.remove();
      flushStorage();
    };
  }, [flushStorage]);

  const orderedAssets = useMemo(() => {
    const list = [...allGalleryAssets];
    list.sort((a, b) => {
      const ta = a.creationTime || 0;
      const tb = b.creationTime || 0;
      return newestFirst ? tb - ta : ta - tb;
    });
    return list;
  }, [allGalleryAssets, newestFirst]);

  const mediaFilteredAssets = useMemo(() => {
    if (selectedFilter === 'VIDEOS' || videoMode === 'only') {
      return orderedAssets.filter((item) => item.mediaType === VIDEO_MEDIA_TYPE);
    }
    if (videoMode === 'exclude') {
      return orderedAssets.filter((item) => item.mediaType !== VIDEO_MEDIA_TYPE);
    }
    return orderedAssets;
  }, [orderedAssets, videoMode, selectedFilter]);

  const videosCount = useMemo(() => {
    const base = orderedAssets.filter(
      (item) => item.mediaType === VIDEO_MEDIA_TYPE
    );
    return hideSorted
      ? base.filter((item) => !decisionsMap[item.id]).length
      : base.length;
  }, [orderedAssets, hideSorted, decisionsMap]);

  const browsableAssets = useMemo(() => {
    if (!hideSorted) return mediaFilteredAssets;
    return mediaFilteredAssets.filter((item) => !decisionsMap[item.id]);
  }, [mediaFilteredAssets, hideSorted, decisionsMap]);

  const { largeFilesAssets, largeFilesSizeLabel } = useMemo(() => {
    const base = hideSorted
      ? orderedAssets.filter((item) => !decisionsMap[item.id])
      : orderedAssets;

    const heavy = [];
    let totalBytes = 0;

    base.forEach((item) => {
      const est = estimateAssetBytes(item, sizeCache);
      if (est >= LARGE_FILE_THRESHOLD_BYTES) {
        heavy.push({ item, est });
        totalBytes += est;
      }
    });

    heavy.sort((a, b) => b.est - a.est);

    return {
      largeFilesAssets: heavy.map((entry) => entry.item),
      largeFilesSizeLabel: formatTotalBytes(totalBytes),
    };
  }, [orderedAssets, hideSorted, decisionsMap, sizeCache]);

  const trashEstimatedBytes = useMemo(() => {
    let total = 0;
    trashIds.forEach((id) => {
      const asset = assetMap[id];
      if (asset) total += estimateAssetBytes(asset, sizeCache);
    });
    return total;
  }, [trashIds, assetMap, sizeCache]);

  const last24hAssets = useMemo(
    () => browsableAssets.filter((item) => isWithinLast24Hours(item.creationTime)),
    [browsableAssets]
  );

  const screenshotsAssets = useMemo(
    () =>
      browsableAssets.filter(
        (item) =>
          item.mediaType !== VIDEO_MEDIA_TYPE && isLikelyScreenshot(item)
      ),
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

  const smallMonthKeys = useMemo(() => {
    const set = new Set();
    monthsList.forEach((m) => {
      if ((m?.count || 0) < MIN_MONTH_ITEMS) {
        set.add(m.key);
      }
    });
    return set;
  }, [monthsList]);

  const exactAllCount = useMemo(() => {
    if (videoMode === 'include' && selectedFilter === 'ALL') {
      if (hideSorted) return browsableAssets.length;
      return !hasNextPage
        ? orderedAssets.length
        : Math.max(orderedAssets.length, totalGalleryCount);
    }
    return browsableAssets.length;
  }, [
    videoMode,
    selectedFilter,
    hideSorted,
    browsableAssets.length,
    orderedAssets.length,
    totalGalleryCount,
    hasNextPage,
  ]);

  const queue = useMemo(() => {
    if (selectedFilter === 'LARGE_FILES') {
      return largeFilesAssets;
    }
    if (selectedFilter === 'VIDEOS') {
      return browsableAssets;
    }
    if (selectedFilter === 'MEMORIES') {
      return mediaFilteredAssets.filter((item) => {
        const tag = decisionsMap[item.id];
        return tag === 'memory' || tag === 'fav' || tag === 'keep';
      });
    }
    if (selectedFilter === 'WORK') {
      return mediaFilteredAssets.filter(
        (item) => decisionsMap[item.id] === 'work'
      );
    }
    if (selectedFilter === 'LAST_24H') return last24hAssets;
    if (selectedFilter === 'SCREENSHOTS') return screenshotsAssets;
    if (selectedFilter === 'SMALL_MONTHS') {
      return browsableAssets.filter((item) =>
        smallMonthKeys.has(formatMonthKey(item.creationTime))
      );
    }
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
    mediaFilteredAssets,
    browsableAssets,
    largeFilesAssets,
    decisionsMap,
    last24hAssets,
    screenshotsAssets,
    smallMonthKeys,
    selectedFilter,
    shuffledIds,
  ]);

  useEffect(() => {
    if (queue.length === 0) {
      if (index !== 0) setIndex(0);
      return;
    }
    if (index > queue.length - 1) {
      setIndex(queue.length - 1);
    }
  }, [queue.length, index]);

  const hasUndecidedAhead = useMemo(() => {
    for (let i = index + 1; i < queue.length; i += 1) {
      if (!decisionsMap[queue[i].id]) return true;
    }
    return false;
  }, [queue, index, decisionsMap]);

  const handleJumpToNextUndecided = useCallback(() => {
    notifyHaptic('light');
    for (let i = index + 1; i < queue.length; i += 1) {
      if (!decisionsMap[queue[i].id]) {
        setIndex(i);
        return;
      }
    }
  }, [queue, index, decisionsMap, notifyHaptic]);

  const startSortingFilter = useCallback(
    (filterKey) => {
      notifyHaptic('light');
      const nextList =
        filterKey === 'VIDEOS'
          ? orderedAssets.filter(
              (item) =>
                item.mediaType === VIDEO_MEDIA_TYPE &&
                (!hideSorted || !decisionsMap[item.id])
            )
          : browsableAssets;

      if (filterKey === 'RANDOM') {
        setShuffledIds(shuffleArray(nextList.map((a) => a.id)));
      }
      setFullscreenAsset(null);
      setGridModalVisible(false);
      setSelectedFilter(filterKey);
      setIndex(0);
      setScreen('sort');
    },
    [orderedAssets, browsableAssets, hideSorted, decisionsMap, notifyHaptic]
  );

  const currentAsset = queue[index] || null;
  const queueLength = queue.length;

  useEffect(() => {
    if (prefetchTimerRef.current) {
      clearTimeout(prefetchTimerRef.current);
      prefetchTimerRef.current = null;
    }

    if (screen !== 'sort' || queueLength === 0) return;

    prefetchTimerRef.current = setTimeout(() => {
      const urisToPrefetch = [
        ...(index > 0 && queue[index - 1] ? [queue[index - 1]] : []),
        ...(index + 1 < queueLength && queue[index + 1] ? [queue[index + 1]] : []),
      ]
        .filter((item) => item?.mediaType !== VIDEO_MEDIA_TYPE)
        .map((item) => item?.uri)
        .filter(Boolean);

      if (urisToPrefetch.length > 0) {
        Image.prefetch(urisToPrefetch, { cachePolicy: 'memory-disk' }).catch(
          () => {}
        );
      }

      const remainingInQueue = queueLength - index;
      if (
        permission?.granted &&
        !loading &&
        remainingInQueue <= 15 &&
        hasNextPage
      ) {
        fetchGalleryChunk({
          maxPhotoPages: BACKGROUND_CHUNK_PAGES,
          maxVideoPages: Math.max(2, Math.floor(BACKGROUND_CHUNK_PAGES / 2)),
          showSpinner: false,
        });
      }
    }, PREFETCH_DEBOUNCE_MS);

    return () => {
      if (prefetchTimerRef.current) {
        clearTimeout(prefetchTimerRef.current);
        prefetchTimerRef.current = null;
      }
    };
  }, [
    screen,
    queue,
    queueLength,
    index,
    permission?.granted,
    loading,
    fetchGalleryChunk,
    hasNextPage,
  ]);

  const advanceToNextPeriodOrFinish = useCallback(() => {
    if (selectedFilter.startsWith('MONTH:')) {
      const currentMonthKey = selectedFilter.replace('MONTH:', '');
      const currentMonthIdx = monthsList.findIndex(
        (m) => m.key === currentMonthKey
      );
      if (currentMonthIdx >= 0 && currentMonthIdx + 1 < monthsList.length) {
        setSelectedFilter(`MONTH:${monthsList[currentMonthIdx + 1].key}`);
        setIndex(0);
        return;
      }
    }
    setIndex((prev) => Math.min(prev + 1, Math.max(queueLength - 1, 0)));
  }, [selectedFilter, monthsList, queueLength]);

  const handleNavigateStep = useCallback(
    (delta) => {
      if (queueLength === 0) return;

      if (delta > 0) {
        setIndex((prev) => {
          if (prev + 1 < queueLength) {
            return prev + 1;
          }
          if (selectedFilter.startsWith('MONTH:')) {
            const currentMonthKey = selectedFilter.replace('MONTH:', '');
            const currentMonthIdx = monthsList.findIndex(
              (m) => m.key === currentMonthKey
            );
            if (currentMonthIdx >= 0 && currentMonthIdx + 1 < monthsList.length) {
              setSelectedFilter(`MONTH:${monthsList[currentMonthIdx + 1].key}`);
              return 0;
            }
          }
          return prev;
        });
        return;
      }

      if (delta < 0) {
        setIndex((prev) => Math.max(prev - 1, 0));
      }
    },
    [queueLength, selectedFilter, monthsList]
  );

  const handleToggleFavorite = useCallback(() => {
    if (!currentAsset) return;
    notifyHaptic('light');

    const id = currentAsset.id;
    const prevDecision = decisionsMap[id] || null;
    const isCurrentlyFav = prevDecision === 'fav';
    const nextDecision = isCurrentlyFav ? 'memory' : 'fav';

    const nextMap = {
      ...decisionsMap,
      [id]: nextDecision,
    };

    setDecisionsMap(nextMap);
    setSessionSortedCount((c) => c + 1);
    setHistory((prev) => [
      ...prev,
      {
        asset: currentAsset,
        prevDecision,
        prevIndex: index,
        filterKey: selectedFilter,
      },
    ]);

    schedulePersist(
      nextMap,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
      true
    );
  }, [
    currentAsset,
    decisionsMap,
    index,
    selectedFilter,
    schedulePersist,
    themeMode,
    language,
    hideSorted,
    swipeActionEnabled,
    videoMode,
    hapticsEnabled,
    confirmDeleteEnabled,
    newestFirst,
    showPhotoFrameEnabled,
    showWorkButtonEnabled,
    showProgressBarEnabled,
    notifyHaptic,
  ]);

  const handleCommitDecision = useCallback(
    (decision) => {
      if (decision === 'fav') {
        handleToggleFavorite();
        return;
      }

      if (!currentAsset) return;
      const id = currentAsset.id;
      const prevDecision = decisionsMap[id] || null;

      const nextMap = { ...decisionsMap, [id]: decision };
      const removesFromFilteredQueue =
        hideSorted &&
        selectedFilter !== 'MEMORIES' &&
        selectedFilter !== 'WORK';

      setDecisionsMap(nextMap);
      setSessionSortedCount((c) => c + 1);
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
        if (index + 1 >= queueLength && selectedFilter.startsWith('MONTH:')) {
          advanceToNextPeriodOrFinish();
        } else if (index + 1 < queueLength) {
          setIndex((prev) => Math.min(prev + 1, queueLength - 1));
        }
      }

      schedulePersist(
        nextMap,
        themeMode,
        language,
        hideSorted,
        swipeActionEnabled,
        videoMode,
        hapticsEnabled,
        confirmDeleteEnabled,
        newestFirst,
        showPhotoFrameEnabled,
        showWorkButtonEnabled,
        showProgressBarEnabled,
        false
      );
    },
    [
      handleToggleFavorite,
      currentAsset,
      decisionsMap,
      hideSorted,
      selectedFilter,
      index,
      queueLength,
      advanceToNextPeriodOrFinish,
      schedulePersist,
      themeMode,
      language,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
    ]
  );

  const handleToggleTrashFromGrid = useCallback(
    (assetId) => {
      notifyHaptic('light');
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
        language,
        hideSorted,
        swipeActionEnabled,
        videoMode,
        hapticsEnabled,
        confirmDeleteEnabled,
        newestFirst,
        showPhotoFrameEnabled,
        showWorkButtonEnabled,
        showProgressBarEnabled,
        false
      );
    },
    [
      decisionsMap,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
      schedulePersist,
      notifyHaptic,
    ]
  );

  const handleJumpToIndexFromGrid = useCallback(
    (targetIdx) => {
      notifyHaptic('light');
      setIndex(Math.min(Math.max(targetIdx, 0), Math.max(queueLength - 1, 0)));
      setGridModalVisible(false);
    },
    [notifyHaptic, queueLength]
  );

  const handleUndo = useCallback(() => {
    const last = history[history.length - 1];
    if (!last) return;

    notifyHaptic('light');
    const id = last.asset.id;
    const nextMap = { ...decisionsMap };

    if (last.prevDecision && last.prevDecision !== 'trash') {
      nextMap[id] = last.prevDecision;
    } else {
      delete nextMap[id];
    }

    const nextFilter = last.filterKey || selectedFilter;
    let targetIdx = typeof last.prevIndex === 'number' ? last.prevIndex : 0;

    if (hideSorted && nextFilter !== 'MEMORIES' && nextFilter !== 'WORK') {
      const idxInNextQueue = queue.findIndex((item) => item.id === id);
      if (idxInNextQueue >= 0) {
        targetIdx = idxInNextQueue;
      } else {
        targetIdx = Math.min(targetIdx, Math.max(queueLength, 0));
      }
    }

    setDecisionsMap(nextMap);
    setHistory((prev) => prev.slice(0, -1));
    if (nextFilter !== selectedFilter) {
      setSelectedFilter(nextFilter);
    }
    setIndex(Math.max(targetIdx, 0));

    schedulePersist(
      nextMap,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
      true
    );
  }, [
    history,
    decisionsMap,
    selectedFilter,
    hideSorted,
    queue,
    queueLength,
    schedulePersist,
    themeMode,
    language,
    swipeActionEnabled,
    videoMode,
    hapticsEnabled,
    confirmDeleteEnabled,
    newestFirst,
    showPhotoFrameEnabled,
    showWorkButtonEnabled,
    showProgressBarEnabled,
    notifyHaptic,
  ]);

  const handleRemoveFromTrash = useCallback(
    (assetId) => {
      notifyHaptic('light');
      const nextMap = { ...decisionsMap };
      delete nextMap[assetId];
      setDecisionsMap(nextMap);

      const restoredIdx = queue.findIndex((item) => item.id === assetId);
      if (restoredIdx >= 0) setIndex(restoredIdx);

      schedulePersist(
        nextMap,
        themeMode,
        language,
        hideSorted,
        swipeActionEnabled,
        videoMode,
        hapticsEnabled,
        confirmDeleteEnabled,
        newestFirst,
        showPhotoFrameEnabled,
        showWorkButtonEnabled,
        showProgressBarEnabled,
        true
      );
    },
    [
      decisionsMap,
      queue,
      schedulePersist,
      themeMode,
      language,
      hideSorted,
      swipeActionEnabled,
      videoMode,
      hapticsEnabled,
      confirmDeleteEnabled,
      newestFirst,
      showPhotoFrameEnabled,
      showWorkButtonEnabled,
      showProgressBarEnabled,
      notifyHaptic,
    ]
  );

  const executeBatchDelete = useCallback(async () => {
    if (trashIds.length === 0) return;

    try {
      notifyHaptic('medium');
      const deleted = await deleteAssetsAsync(trashIds);
      if (deleted) {
        const deletedSet = new Set(trashIds);
        const removedBeforeCurrent = queue
          .slice(0, index)
          .filter((item) => deletedSet.has(item.id)).length;
        const remainingAfterDelete = Math.max(queueLength - deletedSet.size, 0);
        const nextIndex =
          remainingAfterDelete === 0
            ? 0
            : Math.min(
                Math.max(index - removedBeforeCurrent, 0),
                remainingAfterDelete - 1
              );

        setAllGalleryAssets((prev) =>
          prev.filter((item) => !deletedSet.has(item.id))
        );
        setTotalGalleryCount((prev) => Math.max(prev - deletedSet.size, 0));

        const nextMap = { ...decisionsMap };
        trashIds.forEach((id) => {
          delete nextMap[id];
        });
        setHistory((prev) =>
          prev.filter((entry) => !deletedSet.has(entry.asset?.id))
        );

        setDecisionsMap(nextMap);
        setTrashModalVisible(false);
        setGridModalVisible(false);
        setIndex(nextIndex);

        await schedulePersist(
          nextMap,
          themeMode,
          language,
          hideSorted,
          swipeActionEnabled,
          videoMode,
          hapticsEnabled,
          confirmDeleteEnabled,
          newestFirst,
          showPhotoFrameEnabled,
          showWorkButtonEnabled,
          showProgressBarEnabled,
          true
        );
        Alert.alert('Gata', 'Elementele selectate au fost șterse din galerie.');
      }
    } catch (e) {
      Alert.alert('Eroare la ștergere', e?.message || String(e));
    }
  }, [
    trashIds,
    queue,
    queueLength,
    index,
    decisionsMap,
    themeMode,
    language,
    hideSorted,
    swipeActionEnabled,
    videoMode,
    hapticsEnabled,
    confirmDeleteEnabled,
    newestFirst,
    showPhotoFrameEnabled,
    showWorkButtonEnabled,
    showProgressBarEnabled,
    schedulePersist,
    notifyHaptic,
  ]);

  const handleBatchDelete = useCallback(async () => {
    if (trashIds.length === 0) return;
    if (!confirmDeleteEnabled) {
      await executeBatchDelete();
      return;
    }

    const freedLabel = formatTotalBytes(trashEstimatedBytes);
    Alert.alert(
      `Ștergi definitiv ${trashIds.length} elemente?`,
      `Vor fi eliminate din galeria telefonului (~${freedLabel} eliberați).`,
      [
        { text: 'Anulează', style: 'cancel' },
        {
          text: 'Șterge',
          style: 'destructive',
          onPress: executeBatchDelete,
        },
      ]
    );
  }, [trashIds.length, trashEstimatedBytes, confirmDeleteEnabled, executeBatchDelete]);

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
    if (selectedFilter === 'LARGE_FILES') return 'Fișiere mari';
    if (selectedFilter === 'VIDEOS') return 'Doar videouri';
    if (selectedFilter === 'MEMORIES') return t(language, 'memory');
    if (selectedFilter === 'WORK') return t(language, 'work');
    if (selectedFilter === 'LAST_24H') return 'Ultimele 24h';
    if (selectedFilter === 'RANDOM') return 'Random';
    if (selectedFilter === 'SCREENSHOTS') return 'Capturi de ecran';
    if (selectedFilter === 'SMALL_MONTHS') return `Alte luni (<${MIN_MONTH_ITEMS})`;
    if (selectedFilter.startsWith('MONTH:'))
      return selectedFilter.replace('MONTH:', '');
    return videoMode === 'exclude' ? 'Doar poze' : 'Toate';
  }, [selectedFilter, videoMode, language]);

  const isCurrentAssetFavorite = useMemo(() => {
    if (!currentAsset) return false;
    return decisionsMap[currentAsset.id] === 'fav';
  }, [currentAsset, decisionsMap]);

  const currentDecisionTag = useMemo(() => {
    if (!currentAsset) return null;
    const tag = decisionsMap[currentAsset.id];
    if (tag === 'trash') return t(language, 'trash');
    if (tag === 'work') return t(language, 'work');
    if (tag === 'fav') return `${t(language, 'favorite')} / ${t(language, 'memory')}`;
    if (tag === 'memory' || tag === 'keep') return t(language, 'memory');
    return null;
  }, [currentAsset, decisionsMap, language]);

  const rootBg =
    effectiveThemeMode === 'white'
      ? '#FFFFFF'
      : effectiveThemeMode === 'ios6'
      ? '#3A3F47'
      : '#000000';
  const rootText = effectiveThemeMode === 'white' ? '#000000' : '#FFFFFF';
  const rootSub =
    effectiveThemeMode === 'white'
      ? '#4B5563'
      : effectiveThemeMode === 'ios6'
      ? '#C0C8D1'
      : '#A3A3A3';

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
            Avem nevoie de acces la galerie ca să poți sorta rapid.
          </Text>
          <TouchableOpacity
            style={styles.primaryIconBtn}
            onPress={requestPermission}
            accessibilityLabel="Permite accesul la galerie"
          >
            <Ionicons name="folder-open-outline" size={22} color="#FFF" />
          </TouchableOpacity>
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  }

  if (loading) {
    return (
      <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
        <SafeAreaView style={[styles.center, { backgroundColor: rootBg }]}>
          <ActivityIndicator size="large" color={rootText} />
        </SafeAreaView>
      </GestureHandlerRootView>
    );
  }

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: rootBg }]}>
      {screen === 'menu' ? (
        <OrganizeMenuScreen
          themeMode={effectiveThemeMode}
          language={language}
          hideSorted={hideSorted}
          videoMode={videoMode}
          videosCount={videosCount}
          largeFilesSizeLabel={largeFilesSizeLabel}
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
          hasNextPage={hasNextPage}
          loadingMore={loadingMore}
          onOpenSettings={() => setSettingsModalVisible(true)}
          onOpenTrash={() => setTrashModalVisible(true)}
          onSelectFilter={startSortingFilter}
          onChangeVideoMode={handleChangeVideoMode}
          onLoadAllRemaining={() => fetchAllRemainingPhotos(true)}
          onRefreshGallery={handleRefreshGallery}
        />
      ) : (
        <SortDeckScreen
          themeMode={effectiveThemeMode}
          language={language}
          activeFilterLabel={activeFilterLabel}
          queue={queue}
          currentAsset={currentAsset}
          index={index}
          totalInQueue={queueLength}
          sessionSortedCount={sessionSortedCount}
          hasUndecidedAhead={hasUndecidedAhead}
          currentDecisionTag={currentDecisionTag}
          isCurrentAssetFavorite={isCurrentAssetFavorite}
          swipeActionEnabled={swipeActionEnabled}
          showPhotoFrameEnabled={showPhotoFrameEnabled}
          showWorkButtonEnabled={showWorkButtonEnabled}
          showProgressBarEnabled={showProgressBarEnabled}
          hapticsEnabled={hapticsEnabled}
          trashCount={trashIds.length}
          canUndo={history.length > 0}
          loadingMore={loadingMore}
          onBackToMenu={() => {
            flushStorage();
            setScreen('menu');
          }}
          onOpenGrid={() => {
            flushStorage();
            notifyHaptic('light');
            setGridModalVisible(true);
          }}
          onOpenSettings={() => {
            flushStorage();
            setSettingsModalVisible(true);
          }}
          onOpenTrash={() => {
            flushStorage();
            setTrashModalVisible(true);
          }}
          onBatchDelete={handleBatchDelete}
          onJumpToNextUndecided={handleJumpToNextUndecided}
          onQuickToggleSwipeMode={handleQuickToggleSwipeMode}
          onOpenFullscreen={(asset) => {
            notifyHaptic('light');
            setFullscreenAsset(asset);
          }}
          onCommitDecision={handleCommitDecision}
          onToggleFavorite={handleToggleFavorite}
          onNavigateStep={handleNavigateStep}
          onAssetSizeResolved={handleAssetSizeResolved}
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
          effectiveThemeMode={effectiveThemeMode}
          language={language}
          hideSorted={hideSorted}
          swipeActionEnabled={swipeActionEnabled}
          videoMode={videoMode}
          hapticsEnabled={hapticsEnabled}
          confirmDeleteEnabled={confirmDeleteEnabled}
          newestFirst={newestFirst}
          showPhotoFrameEnabled={showPhotoFrameEnabled}
          showWorkButtonEnabled={showWorkButtonEnabled}
          showProgressBarEnabled={showProgressBarEnabled}
          onChangeThemeMode={handleChangeThemeMode}
          onChangeLanguage={handleChangeLanguage}
          onToggleHideSorted={handleToggleHideSorted}
          onToggleSwipeAction={handleToggleSwipeMode}
          onChangeVideoMode={handleChangeVideoMode}
          onToggleHaptics={handleToggleHaptics}
          onToggleConfirmDelete={handleToggleConfirmDelete}
          onToggleNewestFirst={handleToggleNewestFirst}
          onToggleShowPhotoFrame={handleToggleShowPhotoFrame}
          onToggleShowWorkButton={handleToggleShowWorkButton}
          onToggleShowProgressBar={handleToggleShowProgressBar}
          onExportJson={exportProgressJson}
          onImportJson={importProgressJson}
          onResetPress={handleConfirmReset}
          onClose={() => setSettingsModalVisible(false)}
        />
      ) : null}

      {fullscreenAsset ? (
        <FullscreenPhotoModal
          asset={fullscreenAsset}
          onClose={() => {
            notifyHaptic('light');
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
  title: { fontSize: 26, fontWeight: '800', marginBottom: 8 },
  subtitle: { fontSize: 15, textAlign: 'center', marginBottom: 20 },
  primaryIconBtn: {
    backgroundColor: '#5337AD',
    width: 52,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#7C5DFA',
  },
});