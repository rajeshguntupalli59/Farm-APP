import { useState, useEffect, useCallback } from 'react'
import {
  View, Text, ScrollView, StyleSheet, RefreshControl,
  TouchableOpacity, Linking, Alert, ActivityIndicator,
  Modal, TextInput,
} from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { strings } from '../lib/lang'
import { getCustomerById, updateOrder, updateCustomer } from './api'

const STATUS_STYLE = {
  PENDING:   { bg: '#fef3c7', color: '#92400e' },
  CONFIRMED: { bg: '#dbeafe', color: '#1e40af' },
  COMPLETED: { bg: '#dcfce7', color: '#166534' },
  CANCELLED: { bg: '#fee2e2', color: '#991b1b' },
}

export default function CustomerDetailScreen() {
  const { id } = useLocalSearchParams()
  const [customer, setCustomer] = useState(null)
  const [lang, setLang] = useState('en')
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [user, setUser] = useState(null)
  const [payModal, setPayModal] = useState(null)
  const [payAmount, setPayAmount] = useState('')
  const [paying, setPaying] = useState(false)
  const [editModal, setEditModal] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', address: '' })
  const [saving, setSaving] = useState(false)
  const [completeModal, setCompleteModal] = useState(null)
  const [collectAmount, setCollectAmount] = useState('')
  const [completing, setCompleting] = useState(false)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    fetchCustomer()
  }

  const fetchCustomer = async () => {
    try {
      const res = await getCustomerById(parseInt(id))
      setCustomer(res.data.customer)
    } catch (err) {
      if (err.response?.status === 401) { router.replace('/') }
      else if (err.response?.status === 404) { Alert.alert('Error', 'Customer not found'); router.back() }
    } finally { setLoading(false); setRefreshing(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchCustomer() }, [])

  const handleUpdateStatus = async (orderId, status) => {
    try {
      await updateOrder(orderId, { status })
      fetchCustomer()
    } catch { Alert.alert('Error', 'Failed to update order') }
  }

  const openPayModal = (order) => {
    const balance = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
    setPayAmount(String(balance))
    setPayModal(order)
  }

  const handleRecordPayment = async () => {
    const amount = parseFloat(payAmount)
    if (!amount || amount <= 0) return Alert.alert('Invalid', 'Enter a valid amount')
    const newPaid = (payModal.paidAmount || 0) + amount
    if (newPaid > payModal.totalPrice) return Alert.alert('Invalid', 'Amount exceeds order total')
    setPaying(true)
    try {
      await updateOrder(payModal.id, { paidAmount: newPaid })
      setPayModal(null)
      fetchCustomer()
    } catch { Alert.alert('Error', 'Failed to record payment') }
    finally { setPaying(false) }
  }

  const openEditModal = () => {
    setEditForm({ name: customer.name, address: customer.address || '' })
    setEditModal(true)
  }

  const handleEditCustomer = async () => {
    if (!editForm.name.trim()) return Alert.alert('Error', 'Name is required')
    setSaving(true)
    try {
      await updateCustomer(customer.id, { name: editForm.name.trim(), address: editForm.address.trim() || null })
      setEditModal(false)
      fetchCustomer()
    } catch { Alert.alert('Error', 'Failed to update customer') }
    finally { setSaving(false) }
  }

  const openCompleteModal = (order) => {
    const balance = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
    setCollectAmount(String(balance))
    setCompleteModal(order)
  }

  const handleCompleteWithPayment = async () => {
    const amount = parseFloat(collectAmount)
    const newPaid = (completeModal.paidAmount || 0) + (amount || 0)
    if (newPaid > completeModal.totalPrice) return Alert.alert('Invalid', 'Amount exceeds order total')
    setCompleting(true)
    try {
      await updateOrder(completeModal.id, {
        status: 'COMPLETED',
        ...(amount > 0 && { paidAmount: newPaid })
      })
      setCompleteModal(null)
      fetchCustomer()
    } catch { Alert.alert('Error', 'Failed to complete order') }
    finally { setCompleting(false) }
  }

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>{customer?.name || 'Customer'}</Text>
          {customer && <Text style={s.headerSub}>{(customer.orders || []).length} orders</Text>}
        </View>
        {customer && (
          <>
            <TouchableOpacity onPress={() => Linking.openURL(`tel:${customer.phone}`)} style={s.callBtn}>
              <Text style={s.callBtnText}>📞</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => Linking.openURL(`https://wa.me/91${customer.phone}`)}
              style={s.waBtn}>
              <Text style={s.waBtnText}>💬</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {loading ? (
        <View style={s.loadingBox}>
          <ActivityIndicator size="large" color="#166534" />
        </View>
      ) : !customer ? null : (
        <ScrollView
          style={s.scroll}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>

          {/* Profile card */}
          <View style={s.profileCard}>
            <View style={s.avatar}>
              <Text style={s.avatarText}>{customer.name?.[0]?.toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.profileName}>{customer.name}</Text>
              <Text style={s.profilePhone}>📱 {customer.phone}</Text>
              {customer.address ? <Text style={s.profileAddress}>📍 {customer.address}</Text> : null}
            </View>
            {isManager && (
              <TouchableOpacity onPress={openEditModal} style={s.editProfileBtn}>
                <Text style={s.editProfileText}>✏️ Edit</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Stats */}
          {(() => {
            const orders = customer.orders || []
            const totalSpent = orders.reduce((sum, o) => sum + (o.paidAmount || 0), 0)
            const totalDue   = orders
              .filter(o => o.status !== 'CANCELLED')
              .reduce((sum, o) => sum + Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0)), 0)
            const activeOrders = orders.filter(o => ['PENDING', 'CONFIRMED'].includes(o.status)).length
            return (
              <>
                <View style={s.statsRow}>
                  <View style={s.stat}>
                    <Text style={s.statVal}>{orders.length}</Text>
                    <Text style={s.statLabel}>Total Orders</Text>
                  </View>
                  <View style={[s.stat, s.statBorder]}>
                    <Text style={s.statVal}>₹{totalSpent.toLocaleString('en-IN')}</Text>
                    <Text style={s.statLabel}>{t.paidAmount}</Text>
                  </View>
                  <View style={s.stat}>
                    <Text style={[s.statVal, totalDue > 0 && { color: '#dc2626' }]}>
                      ₹{totalDue.toLocaleString('en-IN')}
                    </Text>
                    <Text style={s.statLabel}>{t.totalDue}</Text>
                  </View>
                </View>

                {activeOrders > 0 && (
                  <View style={s.alertBanner}>
                    <Text style={s.alertText}>⚠️ {activeOrders} active order{activeOrders > 1 ? 's' : ''} pending</Text>
                  </View>
                )}

                <Text style={s.sectionTitle}>📦 Order History</Text>

                {orders.length === 0 ? (
                  <View style={s.empty}>
                    <Text style={s.emptyText}>{t.noOrders}</Text>
                  </View>
                ) : orders.map(order => {
                  const ss = STATUS_STYLE[order.status] || STATUS_STYLE.PENDING
                  const balance = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
                  return (
                    <View key={order.id} style={s.orderCard}>
                      <View style={s.orderTop}>
                        <Text style={s.orderProduct}>{order.product?.name || '—'}</Text>
                        <View style={[s.badge, { backgroundColor: ss.bg }]}>
                          <Text style={[s.badgeText, { color: ss.color }]}>{order.status}</Text>
                        </View>
                      </View>

                      <View style={s.orderRow}>
                        <Text style={s.orderMeta}>Qty: {order.quantity} {order.product?.unit}</Text>
                        <Text style={s.orderMeta}>Total: ₹{order.totalPrice}</Text>
                        <Text style={s.orderMeta}>Paid: ₹{order.paidAmount}</Text>
                        {balance > 0 && <Text style={[s.orderMeta, { color: '#dc2626', fontWeight: '700' }]}>Due: ₹{balance}</Text>}
                      </View>

                      <Text style={s.orderDate}>
                        {new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </Text>

                      {isManager && (
                        <View style={s.actionRow}>
                          {order.status === 'PENDING' && (
                            <>
                              <TouchableOpacity
                                style={[s.actionBtn, { backgroundColor: '#dbeafe' }]}
                                onPress={() => handleUpdateStatus(order.id, 'CONFIRMED')}>
                                <Text style={[s.actionText, { color: '#1d4ed8' }]}>✓ Confirm</Text>
                              </TouchableOpacity>
                              <TouchableOpacity
                                style={[s.actionBtn, { backgroundColor: '#fee2e2' }]}
                                onPress={() => handleUpdateStatus(order.id, 'CANCELLED')}>
                                <Text style={[s.actionText, { color: '#dc2626' }]}>✕ Cancel</Text>
                              </TouchableOpacity>
                            </>
                          )}
                          {order.status === 'CONFIRMED' && (
                            <TouchableOpacity
                              style={[s.actionBtn, { backgroundColor: '#dcfce7' }]}
                              onPress={() => {
                                const bal = Math.max(0, (order.totalPrice || 0) - (order.paidAmount || 0))
                                bal > 0 ? openCompleteModal(order) : handleUpdateStatus(order.id, 'COMPLETED')
                              }}>
                              <Text style={[s.actionText, { color: '#166534' }]}>✓ Mark Completed</Text>
                            </TouchableOpacity>
                          )}
                          {balance > 0 && order.status !== 'CANCELLED' && (
                            <TouchableOpacity
                              style={[s.actionBtn, { backgroundColor: '#fef3c7' }]}
                              onPress={() => openPayModal(order)}>
                              <Text style={[s.actionText, { color: '#d97706' }]}>💰 Record Payment</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      )}
                    </View>
                  )
                })}
              </>
            )
          })()}

          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* Edit customer modal */}
      <Modal visible={editModal} transparent animationType="fade" onRequestClose={() => setEditModal(false)}>
        <View style={s.overlay}>
          <View style={s.payCard}>
            <Text style={s.payTitle}>✏️ Edit Customer</Text>
            <Text style={s.payLabel}>Name *</Text>
            <TextInput
              style={s.payInput}
              value={editForm.name}
              onChangeText={v => setEditForm(f => ({ ...f, name: v }))}
              placeholder="Customer name"
              placeholderTextColor="#9ca3af"
              autoFocus
            />
            <Text style={s.payLabel}>Address</Text>
            <TextInput
              style={[s.payInput, { height: 72, textAlignVertical: 'top', fontSize: 14, fontWeight: '400', textAlign: 'left', paddingTop: 12 }]}
              value={editForm.address}
              onChangeText={v => setEditForm(f => ({ ...f, address: v }))}
              placeholder="Village / area (optional)"
              placeholderTextColor="#9ca3af"
              multiline
            />
            <View style={s.payBtns}>
              <TouchableOpacity style={s.payCancelBtn} onPress={() => setEditModal(false)}>
                <Text style={s.payCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.payConfirmBtn, saving && { opacity: 0.6 }]} onPress={handleEditCustomer} disabled={saving}>
                <Text style={s.payConfirmText}>{saving ? 'Saving…' : '✓ Save'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Complete order + collect payment modal */}
      <Modal visible={!!completeModal} transparent animationType="fade" onRequestClose={() => setCompleteModal(null)}>
        <View style={s.overlay}>
          <View style={s.payCard}>
            <Text style={s.payTitle}>✓ Complete Order</Text>
            <Text style={s.paySub}>{completeModal?.product?.name}</Text>
            <View style={s.payRow}>
              <Text style={s.payMeta}>Total: ₹{completeModal?.totalPrice}</Text>
              <Text style={s.payMeta}>Paid: ₹{completeModal?.paidAmount}</Text>
              <Text style={[s.payMeta, { color: '#dc2626', fontWeight: '700' }]}>
                Due: ₹{Math.max(0, (completeModal?.totalPrice || 0) - (completeModal?.paidAmount || 0))}
              </Text>
            </View>
            <Text style={s.payLabel}>Amount Collected Now (₹)</Text>
            <TextInput
              style={s.payInput}
              value={collectAmount}
              onChangeText={setCollectAmount}
              keyboardType="decimal-pad"
              placeholder="Enter amount"
              placeholderTextColor="#9ca3af"
              autoFocus
            />
            <View style={s.payBtns}>
              <TouchableOpacity style={s.payCancelBtn} onPress={() => setCompleteModal(null)}>
                <Text style={s.payCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.payConfirmBtn, completing && { opacity: 0.6 }]} onPress={handleCompleteWithPayment} disabled={completing}>
                <Text style={s.payConfirmText}>{completing ? 'Saving…' : '✓ Complete'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Payment modal */}
      <Modal visible={!!payModal} transparent animationType="fade" onRequestClose={() => setPayModal(null)}>
        <View style={s.overlay}>
          <View style={s.payCard}>
            <Text style={s.payTitle}>💰 Record Payment</Text>
            <Text style={s.paySub}>{payModal?.product?.name}</Text>
            <View style={s.payRow}>
              <Text style={s.payMeta}>Total: ₹{payModal?.totalPrice}</Text>
              <Text style={s.payMeta}>Paid: ₹{payModal?.paidAmount}</Text>
              <Text style={[s.payMeta, { color: '#dc2626', fontWeight: '700' }]}>
                Due: ₹{Math.max(0, (payModal?.totalPrice || 0) - (payModal?.paidAmount || 0))}
              </Text>
            </View>
            <Text style={s.payLabel}>Amount Received (₹)</Text>
            <TextInput
              style={s.payInput}
              value={payAmount}
              onChangeText={setPayAmount}
              keyboardType="decimal-pad"
              placeholder="Enter amount"
              placeholderTextColor="#9ca3af"
              autoFocus
            />
            <View style={s.payBtns}>
              <TouchableOpacity style={s.payCancelBtn} onPress={() => setPayModal(null)}>
                <Text style={s.payCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.payConfirmBtn, paying && { opacity: 0.6 }]}
                onPress={handleRecordPayment}
                disabled={paying}>
                <Text style={s.payConfirmText}>{paying ? 'Saving…' : '✓ Record'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', paddingTop: 50, paddingBottom: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 17, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 1 },
  callBtn: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 8, padding: 8 },
  callBtnText: { fontSize: 18 },
  waBtn: { backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 8, padding: 8 },
  waBtnText: { fontSize: 18 },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1, padding: 14 },
  profileCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 22, fontWeight: '800', color: '#166534' },
  profileName: { fontSize: 17, fontWeight: '800', color: '#111827' },
  profilePhone: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  profileAddress: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  editProfileBtn: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  editProfileText: { fontSize: 12, color: '#166534', fontWeight: '700' },
  statsRow: { backgroundColor: '#fff', borderRadius: 14, flexDirection: 'row', marginBottom: 12, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  stat: { flex: 1, alignItems: 'center', paddingVertical: 14 },
  statBorder: { borderLeftWidth: 1, borderRightWidth: 1, borderColor: '#f3f4f6' },
  statVal: { fontSize: 17, fontWeight: '800', color: '#166534' },
  statLabel: { fontSize: 11, color: '#9ca3af', marginTop: 2 },
  alertBanner: { backgroundColor: '#fef3c7', borderRadius: 10, padding: 12, marginBottom: 12, borderLeftWidth: 3, borderLeftColor: '#d97706' },
  alertText: { fontSize: 13, color: '#92400e', fontWeight: '600' },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 10 },
  empty: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { fontSize: 14, color: '#9ca3af' },
  orderCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  orderProduct: { fontSize: 14, fontWeight: '700', color: '#111827', flex: 1 },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  orderRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 6 },
  orderMeta: { fontSize: 12, color: '#6b7280' },
  orderDate: { fontSize: 11, color: '#9ca3af', marginBottom: 8 },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 4, flexWrap: 'wrap' },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8 },
  actionText: { fontSize: 12, fontWeight: '700' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  payCard: { backgroundColor: '#fff', borderRadius: 16, padding: 20, width: '100%', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 8 },
  payTitle: { fontSize: 18, fontWeight: '800', color: '#111827', marginBottom: 4 },
  paySub: { fontSize: 14, color: '#6b7280', marginBottom: 12 },
  payRow: { flexDirection: 'row', gap: 12, marginBottom: 16, flexWrap: 'wrap' },
  payMeta: { fontSize: 13, color: '#6b7280' },
  payLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  payInput: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 14, fontSize: 18, fontWeight: '700', color: '#111827', marginBottom: 16, textAlign: 'center' },
  payBtns: { flexDirection: 'row', gap: 10 },
  payCancelBtn: { flex: 1, padding: 13, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  payCancelText: { color: '#374151', fontWeight: '600' },
  payConfirmBtn: { flex: 1, backgroundColor: '#166534', padding: 13, borderRadius: 10, alignItems: 'center' },
  payConfirmText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
