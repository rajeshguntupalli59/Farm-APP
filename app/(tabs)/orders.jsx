import { useState, useEffect, useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router'
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, RefreshControl, Modal, Alert, ActivityIndicator } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import { getOrders, createOrder, updateOrder, getCustomers, getProducts } from '../api'
import { strings } from '../../lib/lang'

const STATUS_BG = { PENDING: '#fef9c3', CONFIRMED: '#dbeafe', COMPLETED: '#dcfce7', CANCELLED: '#fee2e2' }
const STATUS_COLOR = { PENDING: '#854d0e', CONFIRMED: '#1d4ed8', COMPLETED: '#166534', CANCELLED: '#dc2626' }
const STATUSES = ['ALL', 'PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']

export default function OrdersTab() {
  const [orders, setOrders] = useState([])
  const [customers, setCustomers] = useState([])
  const [products, setProducts] = useState([])
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [form, setForm] = useState({ customerId: '', productId: '', quantity: '1', paidAmount: '' })
  const [saving, setSaving] = useState(false)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  const mountedRef = useRef(false)
  useFocusEffect(useCallback(() => {
    if (!mountedRef.current) { mountedRef.current = true; init() }
    else { fetchOrders(); fetchMeta() }
  }, []))

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    fetchOrders()
    if (['OWNER', 'MANAGER'].includes(JSON.parse(userData).role)) {
      fetchMeta()
    }
  }

  const fetchOrders = async () => {
    try {
      const res = await getOrders()
      setOrders(res.data.orders || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false); setLoading(false) }
  }

  const fetchMeta = async () => {
    try {
      const [custRes, prodRes] = await Promise.all([getCustomers(), getProducts()])
      setCustomers(custRes.data.customers || [])
      setProducts(prodRes.data.products || [])
    } catch {}
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchOrders() }, [])

  const handleCreate = async () => {
    if (!form.customerId || !form.productId || !form.quantity) {
      Alert.alert('Error', 'Customer, product and quantity are required')
      return
    }
    setSaving(true)
    try {
      await createOrder({
        customerId: parseInt(form.customerId),
        productId: parseInt(form.productId),
        quantity: parseFloat(form.quantity),
        totalPrice: estimatedTotal,
        paidAmount: parseFloat(form.paidAmount || 0),
      })
      setShowCreate(false)
      setForm({ customerId: '', productId: '', quantity: '1', paidAmount: '' })
      fetchOrders()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to create order')
    } finally { setSaving(false) }
  }

  const handleUpdateStatus = async (id, status) => {
    try {
      await updateOrder(id, { status })
      fetchOrders()
    } catch {
      Alert.alert('Error', 'Failed to update order')
    }
  }

  const shareReceipt = async (o) => {
    try {
      const balance = Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0))
      const date = new Date(o.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
      const html = `
        <html><body style="font-family:sans-serif;padding:24px;max-width:400px;margin:auto">
          <h2 style="color:#166534;margin:0">KRUTHIK FARM</h2>
          <p style="color:#6b7280;margin:4px 0 20px">Receipt #${o.id} &nbsp;·&nbsp; ${date}</p>
          <hr style="border:none;border-top:1px solid #e5e7eb"/>
          <table style="width:100%;margin:16px 0;border-collapse:collapse">
            <tr><td style="color:#6b7280;padding:6px 0">Customer</td><td style="text-align:right;font-weight:600">${o.customer?.name || ''}</td></tr>
            <tr><td style="color:#6b7280;padding:6px 0">Phone</td><td style="text-align:right">${o.customer?.phone || ''}</td></tr>
            <tr><td style="color:#6b7280;padding:6px 0">Product</td><td style="text-align:right;font-weight:600">${o.product?.name || ''}</td></tr>
            <tr><td style="color:#6b7280;padding:6px 0">Quantity</td><td style="text-align:right">${o.quantity} ${o.product?.unit || ''}</td></tr>
          </table>
          <hr style="border:none;border-top:1px solid #e5e7eb"/>
          <table style="width:100%;margin:16px 0;border-collapse:collapse">
            <tr><td style="color:#6b7280;padding:6px 0">Total Amount</td><td style="text-align:right;font-weight:600">₹${(o.totalPrice || 0).toLocaleString('en-IN')}</td></tr>
            <tr><td style="color:#6b7280;padding:6px 0">Paid</td><td style="text-align:right;color:#166534;font-weight:600">₹${(o.paidAmount || 0).toLocaleString('en-IN')}</td></tr>
            <tr><td style="color:#6b7280;padding:6px 0">Balance Due</td><td style="text-align:right;color:${balance > 0 ? '#dc2626' : '#166534'};font-weight:700">₹${balance.toLocaleString('en-IN')}</td></tr>
          </table>
          <hr style="border:none;border-top:1px solid #e5e7eb"/>
          <p style="background:${o.status === 'COMPLETED' ? '#dcfce7' : '#fef9c3'};color:${o.status === 'COMPLETED' ? '#166534' : '#854d0e'};padding:10px 16px;border-radius:8px;font-weight:700;text-align:center;margin-top:16px">${o.status}</p>
          ${o.note ? `<p style="color:#9ca3af;font-size:13px;margin-top:12px">Note: ${o.note}</p>` : ''}
          <p style="color:#d1d5db;font-size:11px;text-align:center;margin-top:24px">Thank you for your business 🙏</p>
        </body></html>`
      const { uri } = await Print.printToFileAsync({ html, base64: false })
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Receipt #${o.id}` })
    } catch {
      Alert.alert('Error', 'Could not generate receipt')
    }
  }

  const byStatus = statusFilter === 'ALL' ? orders : orders.filter(o => o.status === statusFilter)
  const filtered = search.trim()
    ? byStatus.filter(o =>
        o.customer?.name?.toLowerCase().includes(search.toLowerCase()) ||
        o.product?.name?.toLowerCase().includes(search.toLowerCase()) ||
        String(o.id).includes(search.trim()))
    : byStatus

  const selectedProduct = products.find(p => p.id?.toString() === form.productId)
  const estimatedTotal = selectedProduct ? (parseFloat(selectedProduct.price) * parseFloat(form.quantity || 1)) : 0

  return (
    <View style={s.root}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🛒 {t.orders}</Text>
          <Text style={s.headerSub}>{filtered.length} orders</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={() => setShowCreate(true)} style={s.addBtn}>
            <Text style={s.addText}>+ New</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={s.searchBar}>
        <TextInput
          style={s.searchInput}
          value={search}
          onChangeText={setSearch}
          placeholder={t.search}
          placeholderTextColor="#9ca3af"
          clearButtonMode="while-editing"
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.statusScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}
      >
        {STATUSES.map(st => (
          <TouchableOpacity
            key={st}
            onPress={() => setStatusFilter(st)}
            style={[s.statusBtn, statusFilter === st && s.statusBtnActive]}
          >
            <Text style={[s.statusBtnText, statusFilter === st && s.statusBtnTextActive]}>
              {st === 'ALL' ? t.all : t[st.toLowerCase()] || st}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
      >
        {loading ? (
          <View style={s.loadingBox}><ActivityIndicator size="large" color="#166534" /></View>
        ) : filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>🛒</Text>
            <Text style={s.emptyText}>{t.noOrders}</Text>
          </View>
        ) : filtered.map(o => (
          <View key={o.id} style={s.card}>
            <View style={s.cardTop}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={s.productName}>{o.product?.category?.emoji} {o.product?.name}</Text>
                <Text style={s.customerName}>👤 {o.customer?.name} — {o.customer?.phone}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <Text style={s.qty}>Qty: {o.quantity} {o.product?.unit}</Text>
                  {o.note?.includes('Payment: UPI') && (
                    <View style={s.upiTag}><Text style={s.upiTagText}>UPI</Text></View>
                  )}
                  {o.note?.includes('Cash on Delivery') && (
                    <View style={s.codTag}><Text style={s.codTagText}>COD</Text></View>
                  )}
                </View>
              </View>
              <View style={[s.badge, { backgroundColor: STATUS_BG[o.status] || '#f3f4f6' }]}>
                <Text style={[s.badgeText, { color: STATUS_COLOR[o.status] || '#374151' }]}>
                  {t[o.status?.toLowerCase()] || o.status}
                </Text>
              </View>
            </View>

            <View style={s.payRow}>
              <View style={s.payItem}>
                <Text style={s.payLabel}>{t.totalAmount}</Text>
                <Text style={s.payVal}>₹{o.totalPrice?.toLocaleString('en-IN')}</Text>
              </View>
              <View style={s.payItem}>
                <Text style={s.payLabel}>{t.paidAmount}</Text>
                <Text style={[s.payVal, { color: '#166534' }]}>₹{o.paidAmount?.toLocaleString('en-IN')}</Text>
              </View>
              <View style={s.payItem}>
                <Text style={s.payLabel}>{t.balance}</Text>
                <Text style={[s.payVal, { color: '#dc2626' }]}>₹{((o.totalPrice || 0) - (o.paidAmount || 0)).toLocaleString('en-IN')}</Text>
              </View>
            </View>

            {isManager && o.status === 'PENDING' && (
              <View style={s.actions}>
                <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#dbeafe' }]} onPress={() => handleUpdateStatus(o.id, 'CONFIRMED')}>
                  <Text style={[s.actionText, { color: '#1d4ed8' }]}>{t.confirmed}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#dcfce7' }]} onPress={() => handleUpdateStatus(o.id, 'COMPLETED')}>
                  <Text style={[s.actionText, { color: '#166534' }]}>{t.completed}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#fee2e2' }]} onPress={() => handleUpdateStatus(o.id, 'CANCELLED')}>
                  <Text style={[s.actionText, { color: '#dc2626' }]}>{t.cancelled}</Text>
                </TouchableOpacity>
              </View>
            )}
            {isManager && o.status === 'CONFIRMED' && (
              <View style={s.actions}>
                <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#dcfce7', flex: 1 }]} onPress={() => handleUpdateStatus(o.id, 'COMPLETED')}>
                  <Text style={[s.actionText, { color: '#166534' }]}>{t.completed}</Text>
                </TouchableOpacity>
              </View>
            )}
            {o.status === 'COMPLETED' && (
              <TouchableOpacity style={s.receiptBtn} onPress={() => shareReceipt(o)}>
                <Text style={s.receiptBtnText}>🧾 Share Receipt</Text>
              </TouchableOpacity>
            )}
          </View>
        ))}
        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Create Order Modal */}
      <Modal visible={showCreate} animationType="slide" transparent>
        <View style={s.overlay}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>🛒 New Order</Text>
              <TouchableOpacity onPress={() => setShowCreate(false)}>
                <Text style={s.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.fieldLabel}>{t.customers} *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              {customers.map(c => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setForm(f => ({ ...f, customerId: c.id.toString() }))}
                  style={[s.selectChip, form.customerId === c.id.toString() && s.selectChipActive]}
                >
                  <Text style={[s.selectChipText, form.customerId === c.id.toString() && s.selectChipTextActive]}>
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={s.fieldLabel}>{t.products} *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              {products.filter(p => p.isAvailable).map(p => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setForm(f => ({ ...f, productId: p.id.toString() }))}
                  style={[s.selectChip, form.productId === p.id.toString() && s.selectChipActive]}
                >
                  <Text style={[s.selectChipText, form.productId === p.id.toString() && s.selectChipTextActive]}>
                    {p.category?.emoji} {p.name} (₹{p.price}/{p.unit})
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={s.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={s.fieldLabel}>Quantity *</Text>
                <TextInput
                  style={s.input}
                  keyboardType="numeric"
                  value={form.quantity}
                  onChangeText={v => setForm(f => ({ ...f, quantity: v }))}
                  placeholderTextColor="#9ca3af"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>{t.paidAmount} (₹)</Text>
                <TextInput
                  style={s.input}
                  keyboardType="numeric"
                  value={form.paidAmount}
                  onChangeText={v => setForm(f => ({ ...f, paidAmount: v }))}
                  placeholder="0"
                  placeholderTextColor="#9ca3af"
                />
              </View>
            </View>

            {estimatedTotal > 0 && (
              <View style={s.totalBadge}>
                <Text style={s.totalText}>{t.totalAmount}: ₹{estimatedTotal.toLocaleString('en-IN')}</Text>
              </View>
            )}

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowCreate(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={handleCreate} disabled={saving}>
                <Text style={s.saveBtnText}>{saving ? t.saving : t.save}</Text>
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
  header: { backgroundColor: '#166534', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  searchBar: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  searchInput: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827' },
  statusScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  statusBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  statusBtnActive: { backgroundColor: '#166534' },
  statusBtnText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  statusBtnTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  loadingBox: { paddingVertical: 60, alignItems: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  productName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  customerName: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  qty: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  payRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#f9fafb', borderRadius: 8, padding: 10, marginBottom: 10 },
  payItem: { alignItems: 'center' },
  payLabel: { fontSize: 10, color: '#9ca3af' },
  payVal: { fontSize: 13, fontWeight: '700', color: '#111827', marginTop: 2 },
  actions: { flexDirection: 'row', gap: 6 },
  actionBtn: { flex: 1, padding: 8, borderRadius: 8, alignItems: 'center' },
  actionText: { fontSize: 12, fontWeight: '600' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 40, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  selectChip: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  selectChipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  selectChipText: { fontSize: 13, color: '#374151' },
  selectChipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', marginBottom: 12 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827' },
  totalBadge: { backgroundColor: '#dcfce7', borderRadius: 8, padding: 10, marginBottom: 12, alignItems: 'center' },
  totalText: { color: '#166534', fontWeight: '700', fontSize: 15 },
  modalBtns: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  upiTag: { backgroundColor: '#dbeafe', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  upiTagText: { fontSize: 10, fontWeight: '700', color: '#1e40af' },
  codTag: { backgroundColor: '#fef3c7', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6 },
  codTagText: { fontSize: 10, fontWeight: '700', color: '#92400e' },
  receiptBtn: { marginTop: 8, backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#86efac', borderRadius: 8, paddingVertical: 8, alignItems: 'center' },
  receiptBtnText: { fontSize: 13, fontWeight: '600', color: '#166534' },
})
