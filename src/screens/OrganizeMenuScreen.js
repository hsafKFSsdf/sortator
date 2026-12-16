import React from 'react';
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

export default function OrganizeMenuScreen({
  themeMode = 'amoled',
  videoMode = 'include',
  videosCount = 0,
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
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const surface = isWhite ? '#F3F4F6' : '#0A0A0A';
  const border = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const videoLabel =
    videoMode === 'exclude'
      ? 'Exclus'
      : videoMode === 'only'
      ? 'Doar video'
      : 'Inclus';

  const renderRow = ({ key, icon, title, count, rowBg, textColor, badgeBg, onPress }) => (
    <TouchableOpacity
      key={key}
      activeOpacity={0.8}
      style={[styles.menuRow, { backgroundColor: rowBg }]}
      onPress={onPress}
    >
      <View style={styles.rowLeft}>
        <Ionicons name={icon} size={18} color={textColor} />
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
      <View style={styles.topHeader}>
        <View style={styles.headerLeft}>
          <Text style={[styles.screenTitle, { color: textMain }]} numberOfLines={1}>
            Organize
          </Text>
          <Text style={[styles.summaryLine, { color: textSub }]} numberOfLines={1}>
            {memoriesCount} amintiri · {workCount} muncă · Video: {videoLabel}
          </Text>
        </View>

        <View style={styles.headerButtons}>
          <TouchableOpacity
            style={[styles.iconHeaderBtn, { backgroundColor: surface, borderColor: border }]}
            onPress={onOpenSettings}
          >
            <Ionicons name="settings-outline" size={17} color={textMain} />
          </TouchableOpacity>

          <TouchableOpacity style={styles.trashBtn} onPress={onOpenTrash}>
            <Ionicons name="trash-outline" size={15} color="#FFFFFF" />
            <Text style={styles.trashBtnText}>{trashCount}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.scrollBody}>
        <Text style={[styles.sectionLabel, { color: textSub }]}>
          CATEGORII SEPARATE
        </Text>
        <View style={styles.groupStack}>
          {renderRow({
            key: 'MEMORIES',
            icon: 'heart-outline',
            title: 'Amintiri',
            count: memoriesCount,
            rowBg: '#1D4ED8',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            onPress: () => onSelectFilter('MEMORIES'),
          })}

          {renderRow({
            key: 'WORK',
            icon: 'briefcase-outline',
            title: 'Muncă / Foi',
            count: workCount,
            rowBg: '#B45309',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            onPress: () => onSelectFilter('WORK'),
          })}
        </View>

        <Text style={[styles.sectionLabel, { color: textSub }]}>
          SECȚIUNI PRINCIPALE
        </Text>
        <View style={styles.groupStack}>
          {renderRow({
            key: 'ALL',
            icon: 'images-outline',
            title: videoMode === 'exclude' ? 'Doar poze' : 'Toate',
            count: exactAllCount,
            rowBg: '#F3F4F6',
            textColor: '#111827',
            badgeBg: 'rgba(17, 24, 39, 0.12)',
            onPress: () => onSelectFilter('ALL'),
          })}

          {renderRow({
            key: 'VIDEOS',
            icon: 'videocam-outline',
            title: 'Doar videouri',
            count: videosCount,
            rowBg: '#92400E',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.26)',
            onPress: () => onSelectFilter('VIDEOS'),
          })}

          {renderRow({
            key: 'LAST_24H',
            icon: 'time-outline',
            title: 'Ultimele 24h',
            count: last24hCount,
            rowBg: '#115E59',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            onPress: () => onSelectFilter('LAST_24H'),
          })}

          {renderRow({
            key: 'RANDOM',
            icon: 'shuffle-outline',
            title: 'Random',
            count: exactAllCount,
            rowBg: '#5B21B6',
            textColor: '#FFFFFF',
            badgeBg: 'rgba(0, 0, 0, 0.24)',
            onPress: () => onSelectFilter('RANDOM'),
          })}

          {renderRow({
            key: 'SCREENSHOTS',
            icon: 'phone-portrait-outline',
            title: 'Capturi de ecran',
            count: screenshotsCount,
            rowBg: '#E5E7EB',
            textColor: '#111827',
            badgeBg: 'rgba(17, 24, 39, 0.12)',
            onPress: () => onSelectFilter('SCREENSHOTS'),
          })}
        </View>

        {monthsList.length > 0 ? (
          <>
            <Text style={[styles.sectionLabel, { color: textSub }]}>PE LUNI</Text>
            <View style={styles.groupStack}>
              {monthsList.map((m, idx) => {
                const colors = ['#BBF7D0', '#FECACA', '#FDE68A', '#BFDBFE'];
                return renderRow({
                  key: `MONTH:${m.key}`,
                  icon: 'calendar-outline',
                  title: m.key,
                  count: m.count,
                  rowBg: colors[idx % colors.length],
                  textColor: '#111827',
                  badgeBg: 'rgba(17, 24, 39, 0.12)',
                  onPress: () => onSelectFilter(`MONTH:${m.key}`),
                });
              })}
            </View>
          </>
        ) : null}

        {hasNextPage ? (
          <TouchableOpacity
            style={[styles.loadMoreBtn, { backgroundColor: surface, borderColor: border }]}
            onPress={onLoadAllRemaining}
            disabled={loadingMore}
          >
            {loadingMore ? (
              <ActivityIndicator size="small" />
            ) : (
              <Text style={[styles.loadMoreText, { color: textMain }]}>
                Încarcă restul elementelor din galerie
              </Text>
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
    alignItems: 'center',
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
  summaryLine: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  headerButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  iconHeaderBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trashBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#DC2626',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  trashBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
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
  rowTitle: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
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
  loadMoreText: { fontSize: 12, fontWeight: '700' },
});