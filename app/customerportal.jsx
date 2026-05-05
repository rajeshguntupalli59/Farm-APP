import { useState, useEffect, useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, Linking
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { getMyOrders, cancelMyOrder, savePushToken } from './api'
import * as Biometric from '../lib/biometric'
import { getPushToken } from '../lib/notifications'

const STATUS = {
  PENDING:    { label: 'Pending',    color: '#92400e', bg: '#fef3c7' },
  CONFIRMED:  { label: 'Confirmed',  color: '#1e40af', bg: '#dbeafe' },
  PROCESSING: { label: 'Processing', color: '#6b21a8', bg: '#f3e8ff' },
  SHIPPED:    { label: 'Shipped',    color: '#1e3a8a', bg: '#e0e7ff' },
  COMPLETED:  { label: 'Completed',  color: '#166534', bg: '#dcfce7' },
  CANCELLED:  { label: 'Cancelled',  color: '#991b1b', bg: '#fee2e2' },
}

export default function CustomerPortalScreen() {
  const [customer, setCustomer] = useState(null)
  const [orders, setOrders] = useState([])
  const [refreshing, setRefreshing] = useState(false)

  const mountedRef = useRef(false)
  useFocusEffect(useCallback(() => {
    if (!mountedRef.current) { mountedRef.current = true; init() }
    else { fetchOrders() }
  }, []))

  const init = async () => {
    const data = await SecureStore.getItemAsync('customerUser')
    if (!data) { router.replace('/customerlogin'); return }
    setCustomer(JSON.parse(data))
    fetchOrders()
    getPushToken().then(pt => { if (pt) savePushToken(pt).catch(() => {}) })
  }

  const fetchOrders = async () => {
    try {
      const res = await getMyOrders()
      setOrders(res.data.orders || [])
    } catch (err) {
      if (err.response?.status === 401) {
        await SecureStore.deleteItemAsync('customerToken')
        await SecureStore.deleteItemAsync('customerUser')
        router.replace('/customerlogin')
      }
    } finally {
      setRefreshing(false)
    }
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchOrders()
  }, [])

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout', style: 'destructive',
        onPress: async () => {
          await SecureStore.deleteItemAsync('customerToken')
          await SecureStore.deleteItemAsync('customerUser')
          await Biometric.disableBiometric()
          router.replace('/')
        }
      }
    ])
  }

  const handleCancel = (order) => {
    Alert.alert('Cancel Order', `Cancel order for ${order.product?.name}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel', style: 'destructive',
        onPress: async () => {
          try {
            await cancelMyOrder(order.id)
            fetchOrders()
          } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to cancel order')
          }
        }
      }
    ])
  }

  const whatsApp = (order) => {
    const msg = `Hi, I'm ${customer?.name} (${customer?.phone}). Query about order #${order.id} for ${order.product?.name}. Status: ${order.status}`
    Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(msg)}`)
  }

  if (!customer) return null

  const totalSpent = orders.reduce((s, o) => s + (o.paidAmount || 0), 0)
  const totalBalance = orders
    .filter(o => o.status !== 'CANCELLED')
    .reduce((s, o) => s + Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0)), 0)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        {router.canGoBack() && (
          <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
            <Text style={s.backText}>←</Text>
          </TouchableOpacity>
        )}
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🐐 Kruthik Farm</Text>
          <Text style={s.headerSub}>Customer Portal</Text>
        </View>
        <TouchableOpacity onPress={handleLogout} style={s.logoutBtn}>
          <Text style={s.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={s.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
      >
        {/* Profile card */}
        <View style={s.profileCard}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{customer.name?.[0]?.toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.profileName}>{customer.name}</Text>
            <Text style={s.profileDetail}>📱 {customer.phone}</Text>
            {customer.address && <Text style={s.profileDetail}>📍 {customer.address}</Text>}
          </View>
        </View>

        {/* Stats */}
        <View style={s.statsRow}>
          <View style={s.stat}>
            <Text style={s.statVal}>{orders.length}</Text>
            <Text style={s.statLabel}>Orders</Text>
          </View>
          <View style={[s.stat, s.statBorder]}>
            <Text style={s.statVal}>₹{totalSpent.toLocaleString('en-IN')}</Text>
            <Text style={s.statLabel}>Paid</Text>
          </View>
          <View style={s.stat}>
            <Text style={[s.statVal, totalBalance > 0 && { color: '#dc2626' }]}>
              ₹{totalBalance.toLocaleString('en-IN')}
            </Text>
            <Text style={s.statLabel}>Balance</Text>
          </View>
        </View>

        {/* Action buttons */}
        <View style={s.actionRow}>
          <TouchableOpacity style={s.shopBtn} onPress={() => router.push('/(tabs)/catalog')}>
            <Text style={s.shopBtnText}>🛒 Shop Now</Text>
          </TouchableOpacity>
          <TouchableOpacity style={s.callBtn} onPress={() => Linking.openURL('tel:8897132032')}>
            <Text style={s.callBtnText}>📞 Call</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={s.waBtn}
            onPress={() => Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(`Hi, I'm ${customer.name}. Need help.`)}`)}
          >
            <Text style={s.waBtnText}>💬</Text>
          </TouchableOpacity>
        </View>

        {/* Orders */}
        <Text style={s.sectionTitle}>Your Orders ({orders.length})</Text>

        {orders.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>📦</Text>
            <Text style={s.emptyText}>No orders yet</Text>
            <TouchableOpacity style={s.emptyBtn} onPress={() => router.push('/(tabs)/catalog')}>
              <Text style={s.emptyBtnText}>🛒 Browse Products</Text>
            </TouchableOpacity>
          </View>
        ) : orders.map(order => {
          const st = STATUS[order.status] || STATUS.PENDING
          const balance = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
          return (
            <View key={order.id} style={s.orderCard}>
              <View style={s.orderTop}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Text style={{ fontSize: 20 }}>{order.product?.category?.emoji || '📦'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.orderName}>{order.product?.name}</Text>
                    {order.product?.nameTelugu && <Text style={s.orderNameTe}>{order.product.nameTelugu}</Text>}
                  </View>
                </View>
                <View style={[s.statusBadge, { backgroundColor: st.bg }]}>
                  <Text style={[s.statusText, { color: st.color }]}>{st.label}</Text>
                </View>
              </View>

              <View style={s.orderGrid}>
                <View style={s.orderGridItem}>
                  <Text style={s.gridLabel}>Qty</Text>
                  <Text style={s.gridVal}>{order.quantity} {order.product?.unit}</Text>
                </View>
                <View style={s.orderGridItem}>
                  <Text style={s.gridLabel}>Total</Text>
                  <Text style={s.gridVal}>₹{(order.totalPrice || 0).toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.orderGridItem}>
                  <Text style={s.gridLabel}>Paid</Text>
                  <Text style={[s.gridVal, { color: '#166534' }]}>₹{(order.paidAmount || 0).toLocaleString('en-IN')}</Text>
                </View>
                <View style={s.orderGridItem}>
                  <Text style={s.gridLabel}>Balance</Text>
                  <Text style={[s.gridVal, { color: balance > 0 ? '#dc2626' : '#166534' }]}>
                    {balance > 0 ? `₹${balance.toLocaleString('en-IN')}` : '✓ Cleared'}
                  </Text>
                </View>
              </View>

              {order.note ? (
                <Text style={s.noteText}>📝 {order.note}</Text>
              ) : null}

              <View style={s.orderFooter}>
                <Text style={s.orderDate}>
                  {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {['PENDING', 'CONFIRMED'].includes(order.status) && (
                    <TouchableOpacity style={s.cancelOrderBtn} onPress={() => handleCancel(order)}>
                      <Text style={s.cancelOrderText}>✕ Cancel</Text>
                    </TouchableOpacity>
                  )}
                  {order.shipment?.trackingCode && (
                    <TouchableOpacity style={s.trackOrderBtn}
                      onPress={() => router.push({ pathname: '/track', params: { code: order.shipment.trackingCode } })}>
                      <Text style={s.trackOrderText}>🚚 Track</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity style={s.queryBtn} onPress={() => whatsApp(order)}>
                    <Text style={s.queryBtnText}>💬 Query</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          )
        })}
        <View style={{ height: 30 }} />
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 22, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  logoutBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 10 },
  logoutText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  scroll: { flex: 1, padding: 16 },
  profileCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#166534' },
  profileName: { fontSize: 18, fontWeight: '800', color: '#111827' },
  profileDetail: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  statsRow: { backgroundColor: '#fff', borderRadius: 16, flexDirection: 'row', marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  statBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#f3f4f6' },
  statVal: { fontSize: 18, fontWeight: '800', color: '#166534' },
  statLabel: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
  shopBtn: { flex: 2, backgroundColor: '#166534', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  shopBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  callBtn: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  callBtnText: { fontSize: 15 },
  waBtn: { flex: 1, backgroundColor: '#dcfce7', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  waBtnText: { fontSize: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#374151', marginBottom: 10 },
  empty: { backgroundColor: '#fff', borderRadius: 16, padding: 32, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  emptyEmoji: { fontSize: 40, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af', marginBottom: 16 },
  emptyBtn: { backgroundColor: '#166534', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 },
  emptyBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  orderCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  orderTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 },
  orderName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  orderNameTe: { fontSize: 12, color: '#6b7280', marginTop: 1 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 11, fontWeight: '700' },
  orderGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  orderGridItem: { width: '47%' },
  gridLabel: { fontSize: 11, color: '#9ca3af', marginBottom: 2 },
  gridVal: { fontSize: 14, fontWeight: '600', color: '#111827' },
  noteText: { fontSize: 12, color: '#6b7280', backgroundColor: '#f9fafb', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginBottom: 8 },
  orderFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  orderDate: { fontSize: 12, color: '#9ca3af' },
  queryBtn: { backgroundColor: '#dcfce7', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  queryBtnText: { fontSize: 12, color: '#166534', fontWeight: '700' },
  cancelOrderBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  cancelOrderText: { fontSize: 12, color: '#dc2626', fontWeight: '700' },
  trackOrderBtn: { backgroundColor: '#dbeafe', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  trackOrderText: { fontSize: 12, color: '#1e40af', fontWeight: '700' },
})
