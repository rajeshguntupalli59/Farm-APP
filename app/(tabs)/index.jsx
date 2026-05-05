import { useState, useCallback, useRef } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, RefreshControl, Alert, ActivityIndicator } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router, useNavigation, useFocusEffect } from 'expo-router'
import { CommonActions } from '@react-navigation/native'
import { getDashboard } from '../api'
import { strings } from '../../lib/lang'

export default function DashboardTab() {
  const navigation = useNavigation()
  const [summary, setSummary] = useState(null)
  const [recentOrders, setRecentOrders] = useState([])
  const [lowStock, setLowStock] = useState([])
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [loading, setLoading] = useState(true)

  const t = strings[lang]

  const mountedRef = useRef(false)
  useFocusEffect(useCallback(() => {
    if (!mountedRef.current) { mountedRef.current = true; init() }
    else { fetch() }
  }, []))

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    fetch()
  }

  const fetch = async () => {
    try {
      const res = await getDashboard()
      setSummary(res.data.summary)
      setRecentOrders(res.data.recentOrders || [])
      setLowStock(res.data.lowStockProducts || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false); setLoading(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetch() }, [])

  const toggleLang = async () => {
    const next = lang === 'en' ? 'te' : 'en'
    setLang(next)
    await SecureStore.setItemAsync('lang', next)
  }

  const handleLogout = async () => {
    await SecureStore.deleteItemAsync('token')
    await SecureStore.deleteItemAsync('user')
    await SecureStore.deleteItemAsync('customerToken')
    await SecureStore.deleteItemAsync('customerUser')
    navigation.getParent()?.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name: 'index' }] })
    )
  }

  const isOwner = user?.role === 'OWNER'
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  const STAT_COLOR = { OWNER: '#7c3aed', MANAGER: '#1d4ed8', EMPLOYEE: '#166534' }
  const roleColor = STAT_COLOR[user?.role] || '#166534'

  return (
    <ScrollView
      style={s.container}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
    >
      {/* Header */}
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🐐 {t.appName}</Text>
          <Text style={s.headerSub}>{t.welcome}, {user?.name}</Text>
          <View style={[s.roleBadge, { backgroundColor: roleColor }]}>
            <Text style={s.roleText}>{user?.role}</Text>
          </View>
        </View>
        <View style={{ gap: 8 }}>
          <TouchableOpacity onPress={toggleLang} style={s.langBtn}>
            <Text style={s.langText}>{lang === 'en' ? 'తె' : 'EN'}</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleLogout} style={s.logoutBtn}>
            <Text style={s.logoutText}>{t.logout}</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.content}>
        {loading ? (
          <View style={s.loadingBox}>
            <ActivityIndicator size="large" color="#166534" />
          </View>
        ) : (<>

        {/* Stats */}
        {isManager && (
          <>
            <Text style={s.sectionTitle}>{t.farmSummary}</Text>
            <View style={s.statsGrid}>
              {[
                { emoji: '📦', val: summary?.totalProducts, label: t.totalProducts },
                { emoji: '✅', val: summary?.availableProducts, label: t.available },
                { emoji: '🛒', val: summary?.totalOrders, label: t.orders },
                { emoji: '👥', val: summary?.totalCustomers, label: t.customers },
              ].map(item => (
                <View key={item.label} style={s.statCard}>
                  <Text style={s.statEmoji}>{item.emoji}</Text>
                  <Text style={s.statNum}>{item.val ?? 0}</Text>
                  <Text style={s.statLabel}>{item.label}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Inventory value — owner only */}
        {isOwner && (
          <View style={s.valueCard}>
            <Text style={s.valueLabel}>{t.inventoryValue}</Text>
            <Text style={s.valueAmount}>₹{(summary?.totalInventoryValue || 0).toLocaleString('en-IN')}</Text>
          </View>
        )}

        {/* Low stock alert */}
        {lowStock.length > 0 && (
          <View style={s.lowStockSection}>
            <View style={s.lowStockHeader}>
              <Text style={s.lowStockTitle}>⚠️ Low Stock Alert</Text>
              <Text style={s.lowStockCount}>{lowStock.length} item{lowStock.length > 1 ? 's' : ''}</Text>
            </View>
            {lowStock.map((p, i) => {
              const isOut = p.stock <= 0
              return (
                <View key={i} style={s.lowStockCard}>
                  <Text style={s.lowStockEmoji}>{p.category?.emoji || '📦'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.lowStockName}>{p.name}</Text>
                    <Text style={s.lowStockMeta}>Stock: {p.stock} · Min: {p.minStock}</Text>
                  </View>
                  <View style={[s.lowStockBadge, { backgroundColor: isOut ? '#fee2e2' : '#fef3c7' }]}>
                    <Text style={[s.lowStockBadgeText, { color: isOut ? '#dc2626' : '#92400e' }]}>
                      {isOut ? 'OUT' : 'LOW'}
                    </Text>
                  </View>
                </View>
              )
            })}
          </View>
        )}

        {/* Recent orders */}
        {isManager && recentOrders.length > 0 && (
          <View style={s.section}>
            <Text style={s.sectionTitle}>Recent Orders</Text>
            {recentOrders.map(o => (
              <View key={o.id} style={s.orderRow}>
                <Text style={s.orderProduct}>{o.product?.category?.emoji} {o.product?.name}</Text>
                <Text style={s.orderCustomer}>→ {o.customer?.name}</Text>
                <View style={[s.orderBadge, { backgroundColor: STATUS_BG[o.status] || '#f3f4f6' }]}>
                  <Text style={[s.orderBadgeText, { color: STATUS_COLOR[o.status] || '#374151' }]}>{o.status}</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Quick actions */}
        <Text style={s.sectionTitle}>{t.quickActions}</Text>
        <View style={s.actionsGrid}>
          {[
            { emoji: '📦', label: t.products, route: '/(tabs)/products', roles: ['OWNER','MANAGER','EMPLOYEE'] },
            { emoji: '🛒', label: t.orders, route: '/(tabs)/orders', roles: ['OWNER','MANAGER','EMPLOYEE'] },
            { emoji: '🌐', label: t.catalog, route: '/(tabs)/catalog', roles: ['OWNER','MANAGER','EMPLOYEE'] },
            { emoji: '👥', label: t.customers, route: '/customers', roles: ['OWNER','MANAGER'] },
            { emoji: '🌾', label: t.inventory, route: '/inventory', roles: ['OWNER','MANAGER'] },
            { emoji: '➕', label: t.addProduct, route: '/addproduct', roles: ['OWNER','MANAGER'] },
          ].filter(a => a.roles.includes(user?.role)).map(a => (
            <TouchableOpacity key={a.route} style={s.actionBtn} onPress={() => router.push(a.route)}>
              <Text style={s.actionEmoji}>{a.emoji}</Text>
              <Text style={s.actionLabel}>{a.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        </>)}
      </View>
    </ScrollView>
  )
}

const STATUS_BG = { PENDING: '#fef9c3', CONFIRMED: '#dbeafe', COMPLETED: '#dcfce7', CANCELLED: '#fee2e2' }
const STATUS_COLOR = { PENDING: '#854d0e', CONFIRMED: '#1d4ed8', COMPLETED: '#166534', CANCELLED: '#dc2626' }

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0fdf4' },
  loadingBox: { paddingVertical: 60, alignItems: 'center' },
  header: { backgroundColor: '#166534', padding: 20, paddingTop: 60, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 13, marginTop: 2 },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20, marginTop: 6 },
  roleText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  langBtn: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 6, alignItems: 'center' },
  langText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  logoutBtn: { backgroundColor: 'rgba(255,255,255,0.15)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6, alignItems: 'center' },
  logoutText: { color: '#fff', fontSize: 12, fontWeight: '600' },
  content: { padding: 16 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#14532d', marginBottom: 10, marginTop: 16 },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, alignItems: 'center', width: '47%', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  statEmoji: { fontSize: 26, marginBottom: 5 },
  statNum: { fontSize: 24, fontWeight: '800', color: '#166534' },
  statLabel: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  valueCard: { backgroundColor: '#166534', borderRadius: 12, padding: 18, alignItems: 'center', marginTop: 12 },
  valueLabel: { color: '#86efac', fontSize: 12, marginBottom: 4 },
  valueAmount: { color: '#fff', fontSize: 26, fontWeight: '800' },
  lowStockSection: { backgroundColor: '#fff', borderRadius: 12, marginTop: 12, overflow: 'hidden', borderWidth: 1, borderColor: '#fbbf24' },
  lowStockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#fef3c7', paddingHorizontal: 14, paddingVertical: 10 },
  lowStockTitle: { fontSize: 13, fontWeight: '700', color: '#92400e' },
  lowStockCount: { fontSize: 12, color: '#b45309', fontWeight: '600' },
  lowStockCard: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: '#fef3c7', gap: 10 },
  lowStockEmoji: { fontSize: 22 },
  lowStockName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  lowStockMeta: { fontSize: 12, color: '#9ca3af', marginTop: 1 },
  lowStockBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  lowStockBadgeText: { fontSize: 11, fontWeight: '800' },
  section: { backgroundColor: '#fff', borderRadius: 12, padding: 12, marginTop: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  orderRow: { paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6', flexDirection: 'row', alignItems: 'center' },
  orderProduct: { flex: 1, fontSize: 14, fontWeight: '600', color: '#111827' },
  orderCustomer: { fontSize: 12, color: '#9ca3af', marginRight: 8 },
  orderBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  orderBadgeText: { fontSize: 10, fontWeight: '700' },
  actionsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  actionBtn: { backgroundColor: '#fff', borderRadius: 12, padding: 16, alignItems: 'center', width: '47%', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  actionEmoji: { fontSize: 30, marginBottom: 6 },
  actionLabel: { fontSize: 13, fontWeight: '600', color: '#14532d', textAlign: 'center' },
})
