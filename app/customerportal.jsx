import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, Linking, Modal, TextInput, ActivityIndicator
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { getMyOrders, cancelMyOrder, savePushToken, placeCustomerOrder, getMyBookings, cancelBooking, addReview } from './api'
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

const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED', 'PROCESSING', 'SHIPPED']
const HISTORY_STATUSES = ['COMPLETED', 'CANCELLED']

const PROGRESS_STEPS = [
  { key: 'PENDING',    label: 'Placed' },
  { key: 'CONFIRMED',  label: 'Confirmed' },
  { key: 'PROCESSING', label: 'Preparing' },
  { key: 'SHIPPED',    label: 'Shipped' },
  { key: 'COMPLETED',  label: 'Delivered' },
]

function OrderProgressBar({ status }) {
  if (status === 'CANCELLED') return (
    <View style={{ backgroundColor: '#fee2e2', borderRadius: 8, padding: 8, marginBottom: 10, alignItems: 'center' }}>
      <Text style={{ color: '#dc2626', fontWeight: '700', fontSize: 12 }}>✕ Order Cancelled</Text>
    </View>
  )
  const currentIdx = PROGRESS_STEPS.findIndex(s => s.key === status)
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
        {PROGRESS_STEPS.map((step, idx) => {
          const done = idx <= currentIdx
          const isLast = idx === PROGRESS_STEPS.length - 1
          return (
            <View key={step.key} style={{ flex: isLast ? 0 : 1, flexDirection: 'row', alignItems: 'flex-start' }}>
              <View style={{ alignItems: 'center' }}>
                <View style={{
                  width: 22, height: 22, borderRadius: 11,
                  backgroundColor: done ? '#166534' : '#e5e7eb',
                  alignItems: 'center', justifyContent: 'center',
                }}>
                  <Text style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{done ? '✓' : ''}</Text>
                </View>
                <Text style={{ fontSize: 8, color: done ? '#166534' : '#9ca3af', marginTop: 3, fontWeight: done ? '700' : '400', textAlign: 'center', width: 44 }}>
                  {step.label}
                </Text>
              </View>
              {!isLast && (
                <View style={{ flex: 1, height: 2, backgroundColor: idx < currentIdx ? '#166534' : '#e5e7eb', marginTop: 10 }} />
              )}
            </View>
          )
        })}
      </View>
    </View>
  )
}

export default function CustomerPortalScreen() {
  const [customer, setCustomer] = useState(null)
  const [orders, setOrders] = useState([])
  const [bookings, setBookings] = useState([])
  const [refreshing, setRefreshing] = useState(false)
  const [reviewModal, setReviewModal] = useState(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewComment, setReviewComment] = useState('')
  const [submittingReview, setSubmittingReview] = useState(false)
  const [tab, setTab] = useState('active')
  const [search, setSearch] = useState('')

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
      const [ordersRes, bookingsRes] = await Promise.all([
        getMyOrders(),
        getMyBookings().catch(() => ({ data: { bookings: [] } })),
      ])
      setOrders(ordersRes.data.orders || [])
      setBookings(bookingsRes.data.bookings || [])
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

  const handleTrack = (order) => {
    if (order.shipment?.trackingCode) {
      router.push({ pathname: '/track', params: { code: order.shipment.trackingCode } })
    } else {
      Alert.alert('Not Shipped Yet', 'Your order is being prepared. Tracking details will be available once it is dispatched.')
    }
  }

  const handleCancelBooking = (booking) => {
    Alert.alert('Cancel Booking', `Cancel booking for ${booking.animal?.name}?`, [
      { text: 'No', style: 'cancel' },
      {
        text: 'Yes, Cancel', style: 'destructive',
        onPress: async () => {
          try {
            await cancelBooking(booking.id)
            setBookings(prev => prev.map(b => b.id === booking.id ? { ...b, status: 'CANCELLED' } : b))
          } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to cancel booking')
          }
        },
      },
    ])
  }

  const handleSubmitReview = async () => {
    if (!reviewModal) return
    setSubmittingReview(true)
    try {
      await addReview({ productId: reviewModal.product.id, rating: reviewRating, comment: reviewComment })
      setReviewModal(null)
      setReviewRating(5)
      setReviewComment('')
      Alert.alert('✅ Review Submitted!', 'Thank you for your feedback.')
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to submit review')
    } finally {
      setSubmittingReview(false)
    }
  }

  const handleReorder = (order) => {
    Alert.alert(
      'Repeat Order',
      `Order ${order.quantity} ${order.product?.unit} of ${order.product?.name} again?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reorder', style: 'default',
          onPress: async () => {
            try {
              await placeCustomerOrder({ productId: order.product.id, quantity: order.quantity, note: 'Repeat order' })
              Alert.alert('✅ Order Placed!', `Reorder for ${order.product?.name} placed!`)
              fetchOrders()
            } catch (err) {
              Alert.alert('Error', err.response?.data?.message || 'Failed to reorder.')
            }
          },
        },
      ]
    )
  }

  const whatsApp = (order) => {
    const msg = `Hi, I'm ${customer?.name} (${customer?.phone}). Query about order #${order.id} for ${order.product?.name}. Status: ${order.status}`
    Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(msg)}`)
  }

  if (!customer) return null

  const totalSpent = orders.reduce((s, o) => s + (o.paidAmount || 0), 0)
  const totalBalance = orders.filter(o => o.status !== 'CANCELLED').reduce((s, o) => s + Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0)), 0)
  const pendingBalanceOrders = orders.filter(o => o.status !== 'CANCELLED' && (o.totalPrice || 0) - (o.paidAmount || 0) > 0)

  const buyAgainProducts = useMemo(() => {
    const freq = {}
    orders.filter(o => o.status === 'COMPLETED' && o.product?.id).forEach(o => {
      const id = o.product.id
      if (!freq[id]) freq[id] = { product: o.product, count: 0, lastOrder: o }
      freq[id].count++
    })
    return Object.values(freq).sort((a, b) => b.count - a.count).slice(0, 4)
  }, [orders])

  const tabFiltered = orders.filter(o =>
    tab === 'active' ? ACTIVE_STATUSES.includes(o.status) :
    tab === 'history' ? HISTORY_STATUSES.includes(o.status) : true
  )
  const filteredOrders = search.trim()
    ? tabFiltered.filter(o => o.product?.name?.toLowerCase().includes(search.toLowerCase()))
    : tabFiltered

  const activeCount = orders.filter(o => ACTIVE_STATUSES.includes(o.status)).length
  const historyCount = orders.filter(o => HISTORY_STATUSES.includes(o.status)).length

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
          <Text style={s.headerTitle}>🐐 KRUTHIK FARM</Text>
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
          <TouchableOpacity style={s.waBtn} onPress={() => Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(`Hi, I'm ${customer.name}. Need help.`)}`)}>
            <Text style={s.waBtnText}>💬</Text>
          </TouchableOpacity>
        </View>

        {/* Pay All Balance */}
        {totalBalance > 0 && (
          <View style={s.balanceCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={s.balanceTitle}>💳 Outstanding Balance</Text>
              <Text style={s.balanceAmount}>₹{totalBalance.toLocaleString('en-IN')}</Text>
            </View>
            {pendingBalanceOrders.map(o => (
              <View key={o.id} style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                <Text style={{ fontSize: 12, color: '#92400e' }}>{o.product?.name || `Order #${o.id}`}</Text>
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#dc2626' }}>₹{((o.totalPrice || 0) - (o.paidAmount || 0)).toLocaleString('en-IN')}</Text>
              </View>
            ))}
            <TouchableOpacity style={s.payAllBtn} onPress={() => Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(`Hi, I'm ${customer.name} (${customer.phone}). I'd like to clear my outstanding balance of ₹${totalBalance.toLocaleString('en-IN')}.`)}`)}>
              <Text style={s.payAllBtnText}>💬 Pay All Balance →</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Buy Again */}
        {buyAgainProducts.length > 0 && (
          <View style={s.buyAgainCard}>
            <Text style={s.sectionTitle}>🔁 Buy Again</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -4 }}>
              {buyAgainProducts.map(({ product, count, lastOrder }) => (
                <TouchableOpacity key={product.id} style={s.buyAgainItem} onPress={() => handleReorder(lastOrder)}>
                  <Text style={{ fontSize: 20 }}>{product.category?.emoji || '📦'}</Text>
                  <Text style={s.buyAgainName}>{product.name}</Text>
                  <Text style={s.buyAgainCount}>Ordered {count}×</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Search bar */}
        <TextInput
          style={s.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder="🔍 Search orders..."
          placeholderTextColor="#9ca3af"
        />

        {/* Tabs */}
        <View style={s.tabRow}>
          {[
            { key: 'active', label: 'Active', count: activeCount },
            { key: 'history', label: 'History', count: historyCount },
            { key: 'all', label: 'All', count: orders.length },
          ].map(t => (
            <TouchableOpacity key={t.key} style={[s.tabBtn, tab === t.key && s.tabBtnActive]} onPress={() => setTab(t.key)}>
              <Text style={[s.tabBtnText, tab === t.key && s.tabBtnTextActive]}>{t.label} ({t.count})</Text>
            </TouchableOpacity>
          ))}
        </View>

        {filteredOrders.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>📦</Text>
            <Text style={s.emptyText}>{search ? 'No matching orders' : 'No orders here'}</Text>
            {!search && <TouchableOpacity style={s.emptyBtn} onPress={() => router.push('/(tabs)/catalog')}>
              <Text style={s.emptyBtnText}>🛒 Browse Products</Text>
            </TouchableOpacity>}
          </View>
        ) : filteredOrders.map(order => {
          const st = STATUS[order.status] || STATUS.PENDING
          const balance = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
          return (
            <View key={order.id} style={s.orderCard}>
              <OrderProgressBar status={order.status} />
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
                  {!['PENDING', 'CANCELLED'].includes(order.status) && (
                    <TouchableOpacity style={s.trackOrderBtn} onPress={() => handleTrack(order)}>
                      <Text style={s.trackOrderText}>🚚 Track</Text>
                    </TouchableOpacity>
                  )}
                  {order.status === 'COMPLETED' && (
                    <TouchableOpacity style={s.reorderBtn} onPress={() => handleReorder(order)}>
                      <Text style={s.reorderBtnText}>🔁 Reorder</Text>
                    </TouchableOpacity>
                  )}
                  {order.status === 'COMPLETED' && order.product?.id && (
                    <TouchableOpacity style={s.reviewBtn} onPress={() => { setReviewModal(order); setReviewRating(5); setReviewComment('') }}>
                      <Text style={s.reviewBtnText}>⭐ Review</Text>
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
        {/* Bookings */}
        {bookings.length > 0 && (
          <>
            <Text style={[s.sectionTitle, { marginTop: 8 }]}>📅 My Animal Bookings ({bookings.length})</Text>
            {bookings.map(b => {
              const bSt = {
                PENDING:   { label: 'Pending',   color: '#92400e', bg: '#fef3c7' },
                CONFIRMED: { label: 'Confirmed', color: '#1e40af', bg: '#dbeafe' },
                COMPLETED: { label: 'Completed', color: '#166534', bg: '#dcfce7' },
                CANCELLED: { label: 'Cancelled', color: '#991b1b', bg: '#fee2e2' },
              }[b.status] || { label: b.status, color: '#374151', bg: '#f3f4f6' }
              return (
                <View key={b.id} style={s.orderCard}>
                  <View style={s.orderTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.orderName}>🐐 {b.animal?.name}</Text>
                      <Text style={s.orderNameTe}>{b.animal?.type}{b.animal?.breed ? ` · ${b.animal.breed}` : ''}</Text>
                    </View>
                    <View style={[s.statusBadge, { backgroundColor: bSt.bg }]}>
                      <Text style={[s.statusText, { color: bSt.color }]}>{bSt.label}</Text>
                    </View>
                  </View>
                  <Text style={{ fontSize: 13, color: '#374151', marginBottom: 6 }}>
                    📅 Event: <Text style={{ fontWeight: '700' }}>{new Date(b.eventDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>
                  </Text>
                  {b.notes ? <Text style={s.noteText}>📝 {b.notes}</Text> : null}
                  {['PENDING', 'CONFIRMED'].includes(b.status) && (
                    <View style={s.orderFooter}>
                      <Text style={s.orderDate}></Text>
                      <TouchableOpacity style={s.cancelOrderBtn} onPress={() => handleCancelBooking(b)}>
                        <Text style={s.cancelOrderText}>✕ Cancel Booking</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )
            })}
          </>
        )}

        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Review Modal */}
      <Modal visible={!!reviewModal} animationType="slide" transparent onRequestClose={() => setReviewModal(null)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            {reviewModal && (
              <>
                <View style={s.modalHeaderRow}>
                  <Text style={s.modalTitle}>⭐ Leave a Review</Text>
                  <TouchableOpacity onPress={() => setReviewModal(null)}>
                    <Text style={s.modalX}>✕</Text>
                  </TouchableOpacity>
                </View>
                <Text style={{ fontSize: 14, color: '#374151', marginBottom: 14 }}>
                  {reviewModal.product?.category?.emoji || '📦'} {reviewModal.product?.name}
                </Text>
                <Text style={s.label}>Your Rating *</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                  {[1,2,3,4,5].map(n => (
                    <TouchableOpacity key={n} onPress={() => setReviewRating(n)}>
                      <Text style={{ fontSize: 30, opacity: n <= reviewRating ? 1 : 0.25 }}>⭐</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <Text style={s.label}>Comment (optional)</Text>
                <TextInput
                  style={[s.input, { height: 80, textAlignVertical: 'top' }]}
                  value={reviewComment}
                  onChangeText={setReviewComment}
                  placeholder="How was your experience?"
                  multiline
                />
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                  <TouchableOpacity style={s.cancelBtn} onPress={() => setReviewModal(null)}>
                    <Text style={s.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.saveBtn, submittingReview && { opacity: 0.6 }]}
                    onPress={handleSubmitReview}
                    disabled={submittingReview}
                  >
                    {submittingReview
                      ? <ActivityIndicator color="#fff" size="small" />
                      : <Text style={s.saveText}>Submit Review</Text>}
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>
      </Modal>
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
  reorderBtn: { backgroundColor: '#ede9fe', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  reorderBtnText: { fontSize: 12, color: '#6b21a8', fontWeight: '700' },
  reviewBtn: { backgroundColor: '#fef9c3', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  reviewBtnText: { fontSize: 12, color: '#92400e', fontWeight: '700' },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 44, maxHeight: '85%' },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalX: { fontSize: 22, color: '#9ca3af' },
  label: { fontSize: 12, fontWeight: '600', color: '#374151', marginBottom: 4, marginTop: 4 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827', marginBottom: 4 },
  cancelBtn: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600', fontSize: 15 },
  saveBtn: { flex: 2, backgroundColor: '#166534', borderRadius: 10, padding: 14, alignItems: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  // Balance
  balanceCard: { backgroundColor: '#fff7ed', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#fed7aa' },
  balanceTitle: { fontSize: 13, fontWeight: '700', color: '#92400e' },
  balanceAmount: { fontSize: 22, fontWeight: '900', color: '#dc2626' },
  payAllBtn: { backgroundColor: '#dc2626', borderRadius: 10, padding: 12, alignItems: 'center', marginTop: 10 },
  payAllBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  // Buy Again
  buyAgainCard: { backgroundColor: '#fff', borderRadius: 16, padding: 14, marginBottom: 12, borderWidth: 1, borderColor: '#e5e7eb', elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  buyAgainItem: { backgroundColor: '#f0fdf4', borderRadius: 12, padding: 12, marginRight: 10, alignItems: 'center', minWidth: 90, borderWidth: 1, borderColor: '#bbf7d0' },
  buyAgainName: { fontSize: 12, fontWeight: '700', color: '#14532d', marginTop: 4, textAlign: 'center' },
  buyAgainCount: { fontSize: 11, color: '#6b7280', marginTop: 2 },
  // Search
  searchInput: { backgroundColor: '#fff', borderRadius: 12, padding: 12, fontSize: 14, color: '#111827', borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 10 },
  // Tabs
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tabBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f3f4f6', alignItems: 'center' },
  tabBtnActive: { backgroundColor: '#166534' },
  tabBtnText: { fontSize: 12, fontWeight: '600', color: '#6b7280' },
  tabBtnTextActive: { color: '#fff' },
})
