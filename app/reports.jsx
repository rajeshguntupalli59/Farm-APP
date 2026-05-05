import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getReports } from './api'

const EXPENSE_CAT_COLORS = {
  FEED:      { color: '#166534', bg: '#dcfce7', emoji: '🌾' },
  MEDICINE:  { color: '#7c3aed', bg: '#ede9fe', emoji: '💊' },
  LABOUR:    { color: '#1d4ed8', bg: '#dbeafe', emoji: '👷' },
  TRANSPORT: { color: '#d97706', bg: '#fef3c7', emoji: '🚛' },
  EQUIPMENT: { color: '#374151', bg: '#f3f4f6', emoji: '🔧' },
  OTHER:     { color: '#6b7280', bg: '#f9fafb', emoji: '📦' },
}

export default function ReportsScreen() {
  const [user, setUser]   = useState(null)
  const [lang, setLang]   = useState('en')
  const [period, setPeriod] = useState('month')
  const [data, setData]   = useState(null)
  const [loading, setLoading] = useState(true)

  const t = strings[lang]

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const u = JSON.parse(userData)
    if (u.role !== 'OWNER') { router.replace('/'); return }
    setUser(u)
    await fetchReports('month')
  }

  const fetchReports = async (p = period) => {
    setLoading(true)
    try {
      const res = await getReports(p)
      setData(res.data)
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setLoading(false) }
  }

  const onPeriodChange = (p) => {
    setPeriod(p)
    fetchReports(p)
  }

  // Compute max value for bar chart scaling
  const chartMax = (() => {
    if (!data?.monthlyData?.length) return 1
    return Math.max(...data.monthlyData.flatMap(m => [m.revenue || 0, m.expenses || 0]), 1)
  })()

  const topProductsMax = (() => {
    if (!data?.topProducts?.length) return 1
    return Math.max(...data.topProducts.map(p => p.revenue || 0), 1)
  })()

  const netProfit = data?.netProfit ?? 0
  const netProfitPositive = netProfit >= 0

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>📊 {t.reports}</Text>
          <Text style={s.headerSub}>Analytics Dashboard</Text>
        </View>
      </View>

      {/* Period tabs */}
      <View style={s.tabRow}>
        {[['week', 'Week'], ['month', 'Month'], ['year', 'Year']].map(([key, label]) => (
          <TouchableOpacity key={key} onPress={() => onPeriodChange(key)}
            style={[s.tab, period === key && s.tabActive]}>
            <Text style={[s.tabText, period === key && s.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={s.loadingContainer}>
          <Text style={s.loadingText}>Loading reports...</Text>
        </View>
      ) : !data ? (
        <View style={s.loadingContainer}>
          <Text style={s.loadingText}>No data available</Text>
        </View>
      ) : (
        <ScrollView style={s.scroll} contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>

          {/* 4 Summary cards in 2x2 grid */}
          <View style={s.gridRow}>
            <View style={[s.summaryCard, s.cardGreen]}>
              <Text style={s.summaryCardIcon}>💵</Text>
              <Text style={s.summaryCardLabel}>Revenue</Text>
              <Text style={[s.summaryCardValue, { color: '#166534' }]}>
                ₹{(data.totalRevenue || 0).toFixed(2)}
              </Text>
            </View>
            <View style={[s.summaryCard, s.cardRed]}>
              <Text style={s.summaryCardIcon}>💸</Text>
              <Text style={s.summaryCardLabel}>Expenses</Text>
              <Text style={[s.summaryCardValue, { color: '#dc2626' }]}>
                ₹{(data.totalExpenses || 0).toFixed(2)}
              </Text>
            </View>
          </View>

          <View style={s.gridRow}>
            <View style={[s.summaryCard, netProfitPositive ? s.cardGreen : s.cardRed]}>
              <Text style={s.summaryCardIcon}>{netProfitPositive ? '📈' : '📉'}</Text>
              <Text style={s.summaryCardLabel}>Net Profit</Text>
              <Text style={[s.summaryCardValue, { color: netProfitPositive ? '#166534' : '#dc2626' }]}>
                ₹{Math.abs(netProfit).toFixed(2)}
              </Text>
              {!netProfitPositive && <Text style={s.lossLabel}>Loss</Text>}
            </View>
            <View style={[s.summaryCard, s.cardBlue]}>
              <Text style={s.summaryCardIcon}>🛒</Text>
              <Text style={s.summaryCardLabel}>{t.totalOrders}</Text>
              <Text style={[s.summaryCardValue, { color: '#1d4ed8' }]}>
                {data.totalOrders || 0}
              </Text>
            </View>
          </View>

          {/* Pending Revenue card */}
          {data.pendingRevenue > 0 && (
            <View style={s.pendingCard}>
              <View style={{ flex: 1 }}>
                <Text style={s.pendingLabel}>⏳ Pending Revenue</Text>
                <Text style={s.pendingNote}>Awaiting collection</Text>
              </View>
              <Text style={s.pendingAmount}>₹{(data.pendingRevenue).toFixed(2)}</Text>
            </View>
          )}

          {/* Monthly Revenue vs Expenses bar chart */}
          {data.monthlyData?.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>📅 Monthly Revenue vs Expenses</Text>
              {data.monthlyData.map((m, i) => {
                const revW  = ((m.revenue  || 0) / chartMax) * 100
                const expW  = ((m.expenses || 0) / chartMax) * 100
                return (
                  <View key={i} style={s.barRow}>
                    <Text style={s.barMonth}>{m.month}</Text>
                    <View style={s.barGroup}>
                      <View style={s.barLineWrap}>
                        <View style={[s.barFill, s.barRevenue, { width: `${revW}%` }]} />
                        <Text style={s.barValueLabel}>₹{(m.revenue || 0).toFixed(0)}</Text>
                      </View>
                      <View style={s.barLineWrap}>
                        <View style={[s.barFill, s.barExpense, { width: `${expW}%` }]} />
                        <Text style={s.barValueLabel}>₹{(m.expenses || 0).toFixed(0)}</Text>
                      </View>
                    </View>
                  </View>
                )
              })}
              <View style={s.legendRow}>
                <View style={s.legendItem}>
                  <View style={[s.legendDot, { backgroundColor: '#16a34a' }]} />
                  <Text style={s.legendText}>Revenue</Text>
                </View>
                <View style={s.legendItem}>
                  <View style={[s.legendDot, { backgroundColor: '#dc2626' }]} />
                  <Text style={s.legendText}>Expenses</Text>
                </View>
              </View>
            </View>
          )}

          {/* Top Products */}
          {data.topProducts?.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>🏆 Top Products</Text>
              {data.topProducts.map((p, i) => {
                const pct = Math.round(((p.revenue || 0) / topProductsMax) * 100)
                return (
                  <View key={i} style={s.topProductRow}>
                    <View style={s.topProductRank}>
                      <Text style={s.topProductRankText}>{i + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={s.topProductMeta}>
                        <Text style={s.topProductName}>{p.name}</Text>
                        <Text style={s.topProductRevenue}>₹{(p.revenue || 0).toFixed(2)}</Text>
                      </View>
                      <View style={s.progressTrack}>
                        <View style={[s.progressFill, { width: `${pct}%` }]} />
                      </View>
                      <Text style={s.topProductCount}>{p.count} sold</Text>
                    </View>
                  </View>
                )
              })}
            </View>
          )}

          {/* Expense Breakdown */}
          {data.expenseBreakdown && Object.keys(data.expenseBreakdown).length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>💰 Expense Breakdown</Text>
              {Object.entries(data.expenseBreakdown).map(([cat, amount]) => {
                const style = EXPENSE_CAT_COLORS[cat] || EXPENSE_CAT_COLORS.OTHER
                const totalExp = data.totalExpenses || 1
                const pct = Math.round((amount / totalExp) * 100)
                return (
                  <View key={cat} style={s.breakdownRow}>
                    <View style={[s.breakdownBadge, { backgroundColor: style.bg }]}>
                      <Text style={[s.breakdownBadgeText, { color: style.color }]}>
                        {style.emoji} {cat}
                      </Text>
                    </View>
                    <View style={{ flex: 1, marginHorizontal: 10 }}>
                      <View style={s.progressTrack}>
                        <View style={[s.progressFill, { width: `${pct}%`, backgroundColor: style.color }]} />
                      </View>
                    </View>
                    <Text style={s.breakdownPct}>{pct}%</Text>
                    <Text style={s.breakdownAmount}>₹{(amount || 0).toFixed(2)}</Text>
                  </View>
                )
              })}
            </View>
          )}

          {/* Animal Summary */}
          {data.animalSummary?.length > 0 && (
            <View style={s.section}>
              <Text style={s.sectionTitle}>🐄 Animal Summary</Text>
              <View style={s.animalHeaderRow}>
                <Text style={[s.animalCol, s.animalHeaderText]}>Type</Text>
                <Text style={[s.animalCol, s.animalHeaderText, s.textCenter]}>Available</Text>
                <Text style={[s.animalCol, s.animalHeaderText, s.textCenter]}>Sold</Text>
                <Text style={[s.animalCol, s.animalHeaderText, s.textCenter]}>Dead</Text>
              </View>
              {data.animalSummary.map((a, i) => (
                <View key={i} style={[s.animalRow, i % 2 === 0 && s.animalRowAlt]}>
                  <Text style={s.animalCol}>{a.type}</Text>
                  <Text style={[s.animalCol, s.textCenter, s.animalAvail]}>{a.available ?? 0}</Text>
                  <Text style={[s.animalCol, s.textCenter, s.animalSold]}>{a.sold ?? 0}</Text>
                  <Text style={[s.animalCol, s.textCenter, s.animalDead]}>{a.dead ?? 0}</Text>
                </View>
              ))}
            </View>
          )}

        </ScrollView>
      )}
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },

  // Header
  header: { backgroundColor: '#166534', paddingTop: 50, paddingBottom: 16, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 22 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },

  // Tabs
  tabRow: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 3, borderBottomColor: '#166534' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6b7280' },
  tabTextActive: { color: '#166534' },

  // Loading
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { fontSize: 15, color: '#9ca3af' },

  scroll: { flex: 1 },

  // 2x2 summary grid
  gridRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  summaryCard: { flex: 1, borderRadius: 12, padding: 14, elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardGreen: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0' },
  cardRed:   { backgroundColor: '#fff1f2', borderWidth: 1, borderColor: '#fecaca' },
  cardBlue:  { backgroundColor: '#eff6ff', borderWidth: 1, borderColor: '#bfdbfe' },
  summaryCardIcon:  { fontSize: 20, marginBottom: 4 },
  summaryCardLabel: { fontSize: 11, color: '#6b7280', fontWeight: '600', marginBottom: 4 },
  summaryCardValue: { fontSize: 18, fontWeight: '800' },
  lossLabel: { fontSize: 10, color: '#dc2626', fontWeight: '700', marginTop: 2 },

  // Pending Revenue card
  pendingCard: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a', borderRadius: 12,
    padding: 14, flexDirection: 'row', alignItems: 'center', marginBottom: 10, elevation: 1 },
  pendingLabel: { fontSize: 14, fontWeight: '700', color: '#92400e' },
  pendingNote:  { fontSize: 12, color: '#b45309', marginTop: 2 },
  pendingAmount: { fontSize: 20, fontWeight: '800', color: '#d97706' },

  // Section
  section: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: '#14532d', marginBottom: 12 },

  // Bar chart
  barRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  barMonth: { width: 36, fontSize: 11, color: '#6b7280', fontWeight: '600' },
  barGroup: { flex: 1, gap: 4 },
  barLineWrap: { flexDirection: 'row', alignItems: 'center', height: 16 },
  barFill: { height: 12, borderRadius: 6, minWidth: 4 },
  barRevenue: { backgroundColor: '#16a34a' },
  barExpense: { backgroundColor: '#dc2626' },
  barValueLabel: { fontSize: 10, color: '#9ca3af', marginLeft: 6 },
  legendRow: { flexDirection: 'row', gap: 16, marginTop: 8 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendText: { fontSize: 12, color: '#6b7280' },

  // Top Products
  topProductRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  topProductRank: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#166534',
    alignItems: 'center', justifyContent: 'center' },
  topProductRankText: { color: '#fff', fontSize: 12, fontWeight: '800' },
  topProductMeta: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  topProductName: { fontSize: 13, fontWeight: '700', color: '#111827', flex: 1 },
  topProductRevenue: { fontSize: 13, fontWeight: '700', color: '#166534' },
  topProductCount: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  progressTrack: { height: 8, backgroundColor: '#f3f4f6', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 8, backgroundColor: '#166534', borderRadius: 4 },

  // Expense Breakdown
  breakdownRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  breakdownBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20, minWidth: 90 },
  breakdownBadgeText: { fontSize: 11, fontWeight: '700' },
  breakdownPct: { fontSize: 12, color: '#6b7280', fontWeight: '600', width: 36, textAlign: 'right' },
  breakdownAmount: { fontSize: 12, fontWeight: '700', color: '#374151', width: 72, textAlign: 'right' },

  // Animal Summary
  animalHeaderRow: { flexDirection: 'row', paddingBottom: 8,
    borderBottomWidth: 1, borderBottomColor: '#e5e7eb', marginBottom: 4 },
  animalHeaderText: { fontSize: 11, fontWeight: '700', color: '#6b7280' },
  animalRow: { flexDirection: 'row', paddingVertical: 8 },
  animalRowAlt: { backgroundColor: '#f9fafb' },
  animalCol: { flex: 1, fontSize: 13, color: '#374151', fontWeight: '500' },
  textCenter: { textAlign: 'center' },
  animalAvail: { color: '#166534', fontWeight: '700' },
  animalSold:  { color: '#1d4ed8', fontWeight: '700' },
  animalDead:  { color: '#dc2626', fontWeight: '700' },
})
