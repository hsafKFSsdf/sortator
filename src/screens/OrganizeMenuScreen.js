import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { t } from '../constants/i18n';

const MIN_MONTH_ITEMS = 15;

export default function OrganizeMenuScreen({
  themeMode = 'amoled',
  language = 'ro',
  videoMode = 'include',
  videosCount = 0,
  largeFilesSizeLabel = '0 MB',
  trashCount = 0,
  memoriesCount = 0,
  workCount = 0,
  exactAllCount = 0,
  last24hCount = 0,
  screenshotsCount = 0,
  monthsList = [],
  hasNextPage = false,
  loadingMore = false,
  onOpenSettings,
  onOpenTrash,
  onSelectFilter,
  onLoadAllRemaining,
  onRefreshGallery,
}) {
  const isWhite = themeMode === 'white';
  const isIos6 = themeMode === 'ios6';

  const bg = isWhite ? '#FFFFFF' : isIos6 ? '#3A3F47' : '#000000';
  const surface = isWhite ? '#F3F4F6' : isIos6 ? '#2C323A' : '#0A0A0A';
  const border = isWhite ? '#D1D5DB' : isIos6 ? '#55606E' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : isIos6 ? '#C0C8D1' : '#A3A3A3';
  const isEn = language === 'en';

  const videoLabel =
    videoMode === 'exclude'
      ? isEn
        ? 'Excluded'
        : 'Exclus'
      : videoMode === 'only'
      ? isEn
        ? 'Video only'
        : 'Doar video'
      : isEn
      ? 'Included'
      : 'Inclus';

  const { majorMonths, mergedSmallCount } = useMemo(() => {
    const major = [];
    let smallSum = 0;

    (monthsList || []).forEach((m) => {
      if ((m?.count || 0) >= MIN_MONTH_ITEMS) {
        major.push(m);
      } else {
        smallSum += m?.count || 0;
      }
    });

    return { majorMonths: major, mergedSmallCount: smallSum };
  }, [monthsList]);

  const renderRow = ({
    key,
    title,
    count,
    rowBg,
    textColor,
    badgeBg,
    iconName,
    onPress,
  }) => (
    <TouchableOpacity
      key={key}
      activeOpacity={0.8}
      style={[
        styles.menuRow,
        { backgroundColor: rowBg },
        isIos6 && styles.ios6Row,
      ]}
      onPress={onPress}
    >
      <View style={styles.rowLeft}>
        {iconName ? (
          <Ionicons name={iconName} size={18} color={textColor} />
        ) : null}
        <Text style={[styles.rowTitle, { color: textColor }]} numberOfLines={1}>
          {title}
        </Text>
      </View>
      <View style={[styles.countPill, { backgroundColor: badgeBg }]}>
        <Text style={[styles.rowCount, { color: textColor }]}>{count}</Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View
        style={[
          styles.topHeader,
          isIos6 && styles.ios6Header,
        ]}
      >
        <View style={styles.headerLeft}>
          <Text style={[styles.screenTitle, { color: textMain }]} numberOfLines={1}>
            {isEn ? 'Organize' : 'Organize'}
          </Text>
          <Text style={[styles.summaryLine, { color: textSub }]} numberOfLines={2}>
            {t(language, 'memory')}: {memoriesCount} · {t(language, 'work')}: {workCount} · {t(language, 'trash')}: {trashCount} · Video: {videoLabel}
          </Text>
        </View>

        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Btn,
            ]}
            onPress={onRefreshGallery}
            disabled={loadingMore}
            accessibilityLabel={isEn ? 'Refresh gallery' : 'Reîncarcă galeria'}
          >
            {loadingMore ? (
              <ActivityIndicator size="small" color={textMain} />
            ) : (
              <Ionicons name="refresh-outline" size={18} color={textMain} />
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.headerIconBtn,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Btn,
            ]}
            onPress={onOpenSettings}
            accessibilityLabel={t(language, 'settings')}
          >
            <Ionicons name="settings-outline" size={18} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.trashIconBtn, isIos6 && styles.ios6Btn]}
            onPress={onOpenTrash}
            accessibilityLabel={t(language, 'trash')}
          >
            <Ionicons name="trash-outline" size={16} color="#FFFFFF" />
            <Text style={styles.trashBtnText}>{trashCount}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollBody}
        bounces={false}
        alwaysBounceVertical={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <Text style={[styles.sectionLabel, { color: textSub }]}>
          {isEn ? 'SEPARATE CATEGORIES' : 'CATEGORII SEPARATE'}
        </Text>
        <View style={styles.groupStack}>
          {renderRow({
            key: 'MEMORIES',
            title: t(language, 'memory'),
            count: memoriesCount,
            rowBg: '#1D4ED8',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            iconName: 'bookmark-outline',
            onPress: () => onSelectFilter('MEMORIES'),
          })}

          {renderRow({
            key: 'WORK',
            title: t(language, 'work'),
            count: workCount,
            rowBg: '#B45309',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            iconName: 'briefcase-outline',
            onPress: () => onSelectFilter('WORK'),
          })}
        </View>

        <Text style={[styles.sectionLabel, { color: textSub }]}>
          {isEn ? 'MAIN SECTIONS' : 'SECȚIUNI PRINCIPALE'}
        </Text>
        <View style={styles.groupStack}>
          {renderRow({
            key: 'ALL',
            title:
              videoMode === 'exclude'
                ? isEn
                  ? 'Photos only'
                  : 'Doar poze'
                : isEn
                ? 'All'
                : 'Toate',
            count: exactAllCount,
            rowBg: '#F3F4F6',
            textColor: '#111827',
            badgeBg: 'rgba(17, 24, 39, 0.12)',
            iconName: videoMode === 'exclude' ? 'image-outline' : 'albums-outline',
            onPress: () => onSelectFilter('ALL'),
          })}

          {renderRow({
            key: 'LARGE_FILES',
            title: isEn ? 'Large files' : 'Fișiere mari',
            count: largeFilesSizeLabel,
            rowBg: '#7F1D1D',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.28)',
            iconName: 'server-outline',
            onPress: () => onSelectFilter('LARGE_FILES'),
          })}

          {renderRow({
            key: 'VIDEOS',
            title: isEn ? 'Videos only' : 'Doar videouri',
            count: videosCount,
            rowBg: '#92400E',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.26)',
            iconName: 'videocam-outline',
            onPress: () => onSelectFilter('VIDEOS'),
          })}

          {renderRow({
            key: 'LAST_24H',
            title: isEn ? 'Last 24h' : 'Ultimele 24h',
            count: last24hCount,
            rowBg: '#115E59',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            iconName: 'time-outline',
            onPress: () => onSelectFilter('LAST_24H'),
          })}

          {renderRow({
            key: 'RANDOM',
            title: 'Random',
            count: exactAllCount,
            rowBg: '#5B21B6',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            iconName: 'shuffle-outline',
            onPress: () => onSelectFilter('RANDOM'),
          })}

          {renderRow({
            key: 'SCREENSHOTS',
            title: isEn ? 'Screenshots' : 'Capturi de ecran',
            count: screenshotsCount,
            rowBg: '#E5E7EB',
            textColor: '#111827',
            badgeBg: 'rgba(17, 24, 39, 0.12)',
            iconName: 'phone-portrait-outline',
            onPress: () => onSelectFilter('SCREENSHOTS'),
          })}
        </View>

        {majorMonths.length > 0 || mergedSmallCount > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: textSub }]}>
              {isEn ? 'BY MONTH' : 'PE LUNI'}
            </Text>
            <View style={styles.groupStack}>
              {majorMonths.map((m, idx) => {
                const colors = ['#BBF7D0', '#FECACA', '#FDE68A', '#BFDBFE'];
                return renderRow({
                  key: `MONTH:${m.key}`,
                  title: m.key,
                  count: m.count,
                  rowBg: colors[idx % colors.length],
                  textColor: '#111827',
                  badgeBg: 'rgba(17, 24, 39, 0.12)',
                  iconName: 'calendar-outline',
                  onPress: () => onSelectFilter(`MONTH:${m.key}`),
                });
              })}

              {mergedSmallCount > 0
                ? renderRow({
                    key: 'SMALL_MONTHS',
                    title: isEn ? 'Other months (<15)' : 'Alte luni (<15)',
                    count: mergedSmallCount,
                    rowBg: '#CBD5E1',
                    textColor: '#111827',
                    badgeBg: 'rgba(17, 24, 39, 0.14)',
                    iconName: 'folder-outline',
                    onPress: () => onSelectFilter('SMALL_MONTHS'),
                  })
                : null}
            </View>
          </>
        ) : null}

        {hasNextPage ? (
          <TouchableOpacity
            style={[
              styles.loadMoreBtn,
              { backgroundColor: surface, borderColor: border },
              isIos6 && styles.ios6Btn,
            ]}
            onPress={onLoadAllRemaining}
            disabled={loadingMore}
            accessibilityLabel={isEn ? 'Load remaining items' : 'Încarcă restul elementelor'}
          >
            {loadingMore ? (
              <ActivityIndicator size="small" color={textMain} />
            ) : (
              <Ionicons name="cloud-download-outline" size={20} color={textMain} />
            )}
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    gap: 8,
  },
  headerLeft: {
    flex: 1,
    flexShrink: 1,
  },
  screenTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.3 },
  summaryLine: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  headerIconBtn: {
    width: 38,
    height: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DC2626',
    paddingHorizontal: 10,
    height: 34,
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  trashBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  scrollBody: { paddingHorizontal: 14, paddingBottom: 28 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 14,
    marginBottom: 8,
  },
  groupStack: { gap: 8 },
  menuRow: {
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  rowTitle: { fontSize: 16, fontWeight: '800', flex: 1 },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    minWidth: 38,
    alignItems: 'center',
  },
  rowCount: { fontSize: 14, fontWeight: '800' },
  loadMoreBtn: {
    marginTop: 14,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  ios6Header: {
    backgroundColor: '#324A64',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1B2A3A',
  },
  ios6Row: {
    borderRadius: 8,
    borderWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(0,0,0,0.45)',
    borderLeftColor: 'rgba(255,255,255,0.12)',
    borderRightColor: 'rgba(0,0,0,0.25)',
  },
  ios6Btn: {
    borderRadius: 6,
    borderTopColor: 'rgba(255,255,255,0.35)',
    borderBottomColor: 'rgba(0,0,0,0.5)',
  },
});