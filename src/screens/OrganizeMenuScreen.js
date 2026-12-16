import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MONTH_CARD_COLORS } from '../constants/sortator';

export default function OrganizeMenuScreen({
  themeMode = 'amoled',
  hideSorted = false,
  videoMode = 'include',
  videosCount = 0,
  keptCount,
  favCount,
  trashCount,
  memoriesCount,
  workCount,
  exactAllCount,
  loadedCount,
  last24hCount,
  screenshotsCount,
  monthsList,
  hasNextPage,
  loadingMore,
  onOpenSettings,
  onOpenTrash,
  onSelectFilter,
  onChangeVideoMode,
  onLoadAllRemaining,
}) {
  const isWhite = themeMode === 'white';
  const bg = isWhite ? '#FFFFFF' : '#000000';
  const panelBg = isWhite ? '#F3F4F6' : '#0A0A0A';
  const borderCol = isWhite ? '#D1D5DB' : '#262626';
  const textMain = isWhite ? '#000000' : '#FFFFFF';
  const textSub = isWhite ? '#4B5563' : '#A3A3A3';

  const videoStatusLabel =
    videoMode === 'exclude'
      ? 'Video: Exclus'
      : videoMode === 'only'
      ? 'Video: Doar'
      : 'Video: Inclus';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: bg }]}>
      <View style={styles.menuHeader}>
        <Text style={[styles.menuTitle, { color: textMain }]}>Organize</Text>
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
        <Text style={[styles.statText, { color: textSub }]}>Amintiri: {memoriesCount}</Text>
        <Text style={[styles.statText, { color: textSub }]}>Muncă/Foi: {workCount}</Text>
        <Text style={[styles.statText, { color: textSub }]}>În coș: {trashCount}</Text>
        <Text style={[styles.statText, { color: textSub }]}>{videoStatusLabel}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.menuList}>
        <Text style={[styles.sectionLabel, { color: textSub }]}>Categorii separate</Text>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardMemories]}
          onPress={() => onSelectFilter('MEMORIES')}
        >
          <Text style={styles.menuCardTitleLight}>Amintiri</Text>
          <Text style={styles.menuCardCountLight}>{memoriesCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardWork]}
          onPress={() => onSelectFilter('WORK')}
        >
          <Text style={styles.menuCardTitleLight}>Muncă / Foi</Text>
          <Text style={styles.menuCardCountLight}>{workCount}</Text>
        </TouchableOpacity>

        <Text style={[styles.sectionLabel, { color: textSub }]}>Secțiuni principale</Text>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardPrimary]}
          onPress={() => onSelectFilter('ALL')}
        >
          <Text style={styles.menuCardTitle}>
            {videoMode === 'exclude' ? 'Toate (fără video)' : 'Toate'}
          </Text>
          <Text style={styles.menuCardCount}>{exactAllCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardVideos]}
          onPress={() => onSelectFilter('VIDEOS')}
        >
          <Text style={styles.menuCardTitleLight}>Doar videouri</Text>
          <Text style={styles.menuCardCountLight}>{videosCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardRecent]}
          onPress={() => onSelectFilter('LAST_24H')}
        >
          <Text style={styles.menuCardTitleLight}>Ultimele 24h</Text>
          <Text style={styles.menuCardCountLight}>{last24hCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardAccent]}
          onPress={() => onSelectFilter('RANDOM')}
        >
          <Text style={styles.menuCardTitleLight}>Random</Text>
          <Text style={styles.menuCardCountLight}>{loadedCount}</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardMuted]}
          onPress={() => onSelectFilter('SCREENSHOTS')}
        >
          <Text style={styles.menuCardTitle}>Capturi de ecran</Text>
          <Text style={styles.menuCardCount}>{screenshotsCount}</Text>
        </TouchableOpacity>

        {hasNextPage ? (
          <TouchableOpacity
            style={[styles.loadMoreBtn, { backgroundColor: panelBg, borderColor: borderCol }]}
            onPress={onLoadAllRemaining}
            disabled={loadingMore}
          >
            <Text style={[styles.loadMoreText, { color: textMain }]}>
              {loadingMore
                ? 'Se încarcă restul galeriei...'
                : `Reîncarcă restul galeriei (${loadedCount} / ${exactAllCount})`}
            </Text>
          </TouchableOpacity>
        ) : null}

        <Text style={[styles.sectionLabel, { color: textSub }]}>Pe luni</Text>

        {monthsList.map((m, idx) => {
          const bgCard = MONTH_CARD_COLORS[idx % MONTH_CARD_COLORS.length];
          return (
            <TouchableOpacity
              key={m.key}
              style={[styles.menuCard, { backgroundColor: bgCard }]}
              onPress={() => onSelectFilter(`MONTH:${m.key}`)}
            >
              <Text style={styles.menuCardTitle}>{m.key}</Text>
              <Text style={styles.menuCardCount}>{m.count}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between' },
  menuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  menuTitle: { fontSize: 24, fontWeight: '800', letterSpacing: 0.5 },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settingsBtn: { paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
  settingsBtnText: { fontWeight: '600', fontSize: 12 },
  trashBadge: { backgroundColor: '#DC2626', paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderColor: '#EF4444' },
  trashBadgeText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  statsStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  statText: { fontSize: 11, fontWeight: '600' },
  menuList: { padding: 16, paddingBottom: 32, gap: 8 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginTop: 6,
  },
  menuCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  menuCardMemories: { backgroundColor: '#1D4ED8' },
  menuCardWork: { backgroundColor: '#B45309' },
  menuCardPrimary: { backgroundColor: '#E5E7EB' },
  menuCardVideos: { backgroundColor: '#92400E' },
  menuCardRecent: { backgroundColor: '#0F766E' },
  menuCardAccent: { backgroundColor: '#6D28D9' },
  menuCardMuted: { backgroundColor: '#D1D5DB' },
  menuCardTitle: { color: '#000000', fontSize: 15, fontWeight: '700' },
  menuCardCount: { color: '#000000', fontSize: 15, fontWeight: '800' },
  menuCardTitleLight: { color: '#FFFFFF', fontSize: 15, fontWeight: '700' },
  menuCardCountLight: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
  loadMoreBtn: {
    marginTop: 6,
    paddingVertical: 12,
    alignItems: 'center',
    borderWidth: 1,
  },
  loadMoreText: { fontSize: 13, fontWeight: '600' },
  disabledBtn: { opacity: 0.35 },
});