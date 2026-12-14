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
  swipeActionEnabled,
  onOpenSettings,
  onOpenTrash,
  onSelectFilter,
  onLoadAllRemaining,
}) {
  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.menuHeader}>
        <Text style={styles.menuTitle}>Organize</Text>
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
        <Text style={styles.statText}>Amintiri: {memoriesCount}</Text>
        <Text style={styles.statText}>Muncă/Foi: {workCount}</Text>
        <Text style={styles.statText}>În coș: {trashCount}</Text>
        <Text style={styles.statText}>
          {loadingMore ? 'Se încarcă...' : `Swipe: ${swipeActionEnabled ? 'Acțiune' : 'Navigare'}`}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.menuList}>
        <Text style={styles.sectionLabel}>Categorii separate</Text>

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

        <Text style={styles.sectionLabel}>Secțiuni principale</Text>

        <TouchableOpacity
          style={[styles.menuCard, styles.menuCardPrimary]}
          onPress={() => onSelectFilter('ALL')}
        >
          <Text style={styles.menuCardTitle}>Toate</Text>
          <Text style={styles.menuCardCount}>{exactAllCount}</Text>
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
            style={styles.loadMoreBtn}
            onPress={onLoadAllRemaining}
            disabled={loadingMore}
          >
            <Text style={styles.loadMoreText}>
              {loadingMore
                ? 'Se încarcă restul galeriei...'
                : `Reîncarcă restul galeriei (${loadedCount} / ${exactAllCount})`}
            </Text>
          </TouchableOpacity>
        ) : null}

        <Text style={styles.sectionLabel}>Pe luni</Text>

        {monthsList.map((m, idx) => {
          const bg = MONTH_CARD_COLORS[idx % MONTH_CARD_COLORS.length];
          return (
            <TouchableOpacity
              key={m.key}
              style={[styles.menuCard, { backgroundColor: bg }]}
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
  container: { flex: 1, backgroundColor: '#111317', justifyContent: 'space-between' },
  menuHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  menuTitle: { color: '#FFF', fontSize: 26, fontWeight: '800' },
  topBadges: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settingsBtn: { backgroundColor: '#272B33', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
  settingsBtnText: { color: '#E5E7EB', fontWeight: '600', fontSize: 12 },
  trashBadge: { backgroundColor: '#DC2626', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  trashBadgeText: { color: '#FFF', fontWeight: '700', fontSize: 13 },
  statsStrip: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 6, paddingBottom: 4 },
  statText: { color: '#9CA3AF', fontSize: 11, fontWeight: '500' },
  menuList: { padding: 16, paddingBottom: 32, gap: 10 },
  sectionLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 6,
  },
  menuCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 16,
    borderRadius: 16,
  },
  menuCardMemories: { backgroundColor: '#1D4ED8' },
  menuCardWork: { backgroundColor: '#B45309' },
  menuCardPrimary: { backgroundColor: '#E5E7EB' },
  menuCardRecent: { backgroundColor: '#0F766E' },
  menuCardAccent: { backgroundColor: '#6D28D9' },
  menuCardMuted: { backgroundColor: '#D1D5DB' },
  menuCardTitle: { color: '#111317', fontSize: 16, fontWeight: '700' },
  menuCardCount: { color: '#111317', fontSize: 16, fontWeight: '800' },
  menuCardTitleLight: { color: '#FFF', fontSize: 16, fontWeight: '700' },
  menuCardCountLight: { color: '#FFF', fontSize: 16, fontWeight: '800' },
  loadMoreBtn: {
    marginTop: 6,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#1B1E24',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2A2F3A',
  },
  loadMoreText: { color: '#CBD5E1', fontSize: 13, fontWeight: '600' },
  disabledBtn: { opacity: 0.4 },
});