import { useState, useEffect } from 'react'
import {
  View, Text, ScrollView, StyleSheet, RefreshControl,
  TouchableOpacity, TextInput, Modal, Alert,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getCustomers, addCustomer } from './api'

export default function CustomersScreen() {
  const [customers, setCustomers] = useState([])
  const [search, setSearch]       = useState('')
  const [lang, setLang]           = useState('en')
  const [user, setUser]           = useState(null)
  const [refreshing, setRefreshing] = useState(false)
  const [showAdd, setShowAdd]     = useState(false)
  const [form, setForm]           = useState({ name: '', phone: '', address: '' })
  const [saving, setSaving]       = useState(false)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    fetchCustomers()
  }

  const fetchCustomers = async () => {
    try {
      const res = await getCustomers()
      setCustomers(res.data.customers || [])
    } catch (err) {
      if (err.response?.status === 401) { router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const handleAdd = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      Alert.alert('Error', 'Name and phone are required')
      return
    }
    setSaving(true)
    try {
      await addCustomer({ name: form.name.trim(), phone: form.phone.trim(), address: form.address.trim() || undefined })
      setShowAdd(false)
      setForm({ name: '', phone: '', address: '' })
      fetchCustomers()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add customer')
    } finally { setSaving(false) }
  }

  const filtered = search.trim()
    ? customers.filter(c =>
        c.name.toLowerCase().includes(search.toLowerCase()) ||
        c.phone.includes(search.trim()))
    : customers

  const totalDue = customers.reduce((sum, c) =>
    sum + (c.orders || [])
      .filter(o => o.status !== 'CANCELLED')
      .reduce((s, o) => s + Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0)), 0), 0)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>👥 {t.customers}</Text>
          <Text style={s.headerSub}>{customers.length} total</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={() => setShowAdd(true)} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Summary */}
      {totalDue > 0 && (
        <View style={s.dueBanner}>
          <Text style={s.dueText}>💰 Total outstanding: ₹{totalDue.toLocaleString('en-IN')}</Text>
        </View>
      )}

      {/* Search */}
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
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchCustomers() }} tintColor="#166534" />}>

        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>👥</Text>
            <Text style={s.emptyText}>{search ? 'No matches' : t.noCustomers}</Text>
          </View>
        ) : filtered.map(customer => {
          const due = (customer.orders || [])
            .filter(o => o.status !== 'CANCELLED')
            .reduce((s, o) => s + Math.max(0, (o.totalPrice || 0) - (o.paidAmount || 0)), 0)
          const orderCount = customer.orders?.length || 0
          return (
            <TouchableOpacity
              key={customer.id}
              style={s.card}
              onPress={() => router.push({ pathname: '/customerdetail', params: { id: customer.id } })}>
              <View style={s.avatar}>
                <Text style={s.avatarText}>{customer.name.charAt(0).toUpperCase()}</Text>
              </View>
              <View style={s.info}>
                <Text style={s.name}>{customer.name}</Text>
                <Text style={s.phone}>📱 {customer.phone}</Text>
                {customer.address ? <Text style={s.address}>📍 {customer.address}</Text> : null}
                <View style={s.statsRow}>
                  <Text style={s.orderCount}>{orderCount} orders</Text>
                  {due > 0 && <Text style={s.dueAmount}>₹{due.toLocaleString('en-IN')} due</Text>}
                </View>
              </View>
              <Text style={s.arrow}>›</Text>
            </TouchableOpacity>
          )
        })}
        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Add Customer Modal */}
      <Modal visible={showAdd} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalRoot}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>👤 Add Customer</Text>
            <TouchableOpacity onPress={() => setShowAdd(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={s.modalBody}>
            <Text style={s.fieldLabel}>{t.name} *</Text>
            <TextInput
              style={s.input}
              value={form.name}
              onChangeText={v => setForm(f => ({ ...f, name: v }))}
              placeholder="Customer name"
              placeholderTextColor="#9ca3af"
            />
            <Text style={s.fieldLabel}>{t.phone} *</Text>
            <TextInput
              style={s.input}
              value={form.phone}
              onChangeText={v => setForm(f => ({ ...f, phone: v }))}
              placeholder="10-digit mobile number"
              placeholderTextColor="#9ca3af"
              keyboardType="phone-pad"
              maxLength={10}
            />
            <Text style={s.fieldLabel}>Address (optional)</Text>
            <TextInput
              style={[s.input, { height: 72, textAlignVertical: 'top' }]}
              value={form.address}
              onChangeText={v => setForm(f => ({ ...f, address: v }))}
              placeholder="Village / area"
              placeholderTextColor="#9ca3af"
              multiline
            />
            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowAdd(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={handleAdd} disabled={saving}>
                <Text style={s.saveBtnText}>{saving ? t.saving : t.save}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', paddingTop: 50, paddingBottom: 16, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  dueBanner: { backgroundColor: '#fef3c7', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#fde68a' },
  dueText: { fontSize: 13, color: '#92400e', fontWeight: '600' },
  searchBar: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  searchInput: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827' },
  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#dcfce7', alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  avatarText: { fontSize: 20, fontWeight: '800', color: '#166534' },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: '#111827' },
  phone: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  address: { fontSize: 12, color: '#9ca3af', marginTop: 1 },
  statsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  orderCount: { fontSize: 12, color: '#166534', fontWeight: '600' },
  dueAmount: { fontSize: 12, color: '#dc2626', fontWeight: '700' },
  arrow: { fontSize: 22, color: '#9ca3af' },
  // Modal
  modalRoot: { flex: 1, backgroundColor: '#fff' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  modalBody: { padding: 20, paddingBottom: 40 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', marginBottom: 14 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
