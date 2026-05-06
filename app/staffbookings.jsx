import { useState, useCallback } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, Modal, TextInput, ActivityIndicator,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { getAllBookings, updateBooking } from './api'

const STATUS_OPTS = ['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED']
const STATUS_STYLE = {
  PENDING:   { color: '#92400e', bg: '#fef3c7' },
  CONFIRMED: { color: '#1e40af', bg: '#dbeafe' },
  COMPLETED: { color: '#166534', bg: '#dcfce7' },
  CANCELLED: { color: '#991b1b', bg: '#fee2e2' },
}

export default function StaffBookingsScreen() {
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState('ALL')
  const [editModal, setEditModal] = useState(null)
  const [editForm, setEditForm] = useState({ status: '', depositAmount: '', paidDeposit: '', notes: '' })
  const [saving, setSaving] = useState(false)

  useFocusEffect(useCallback(() => {
    checkAuth()
  }, []))

  const checkAuth = async () => {
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const user = JSON.parse(userData)
    if (!['OWNER', 'MANAGER'].includes(user.role)) { router.back(); return }
    fetchBookings()
  }

  const fetchBookings = async () => {
    try {
      const res = await getAllBookings()
      setBookings(res.data.bookings || [])
    } catch {
    } finally { setLoading(false); setRefreshing(false) }
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchBookings()
  }, [])

  const openEdit = (b) => {
    setEditModal(b)
    setEditForm({
      status: b.status,
      depositAmount: b.depositAmount?.toString() || '0',
      paidDeposit: b.paidDeposit?.toString() || '0',
      notes: b.notes || '',
    })
  }

  const handleSave = async () => {
    if (!editModal) return
    setSaving(true)
    try {
      const res = await updateBooking(editModal.id, {
        status: editForm.status,
        depositAmount: parseFloat(editForm.depositAmount) || 0,
        paidDeposit: parseFloat(editForm.paidDeposit) || 0,
        notes: editForm.notes,
      })
      setBookings(prev => prev.map(b => b.id === editModal.id ? res.data.booking : b))
      setEditModal(null)
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const filteredBookings = filter === 'ALL'
    ? bookings
    : bookings.filter(b => b.status === filter)

  const counts = STATUS_OPTS.reduce((acc, s) => ({
    ...acc, [s]: bookings.filter(b => b.status === s).length
  }), {})

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/more')} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>📅 Animal Bookings</Text>
          <Text style={s.headerSub}>
            {bookings.length} total · {counts.PENDING || 0} pending · {counts.CONFIRMED || 0} confirmed
          </Text>
        </View>
      </View>

      {/* Filter tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.filterScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}
      >
        {[{ key: 'ALL', label: `All (${bookings.length})` },
          ...STATUS_OPTS.map(s => ({ key: s, label: `${s[0] + s.slice(1).toLowerCase()} (${counts[s] || 0})` }))
        ].map(f => (
          <TouchableOpacity
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={[s.filterBtn, filter === f.key && s.filterBtnActive]}
          >
            <Text style={[s.filterText, filter === f.key && s.filterTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* List */}
      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color="#166534" />
        </View>
      ) : (
        <ScrollView
          style={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
        >
          {filteredBookings.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.emptyEmoji}>📅</Text>
              <Text style={s.emptyText}>No bookings found</Text>
            </View>
          ) : filteredBookings.map(b => {
            const st = STATUS_STYLE[b.status] || STATUS_STYLE.PENDING
            const eventDate = new Date(b.eventDate)
            const daysUntil = Math.ceil((eventDate - new Date()) / (1000 * 60 * 60 * 24))
            const isUpcoming = daysUntil >= 0 && b.status !== 'CANCELLED'

            return (
              <View key={b.id} style={s.card}>
                {/* Animal + customer */}
                <View style={s.cardTop}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.animalName}>🐐 {b.animal?.name}</Text>
                    <Text style={s.animalSub}>
                      {b.animal?.type}{b.animal?.breed ? ` · ${b.animal.breed}` : ''}
                    </Text>
                    <Text style={s.customerLine}>👤 {b.customer?.name || 'Customer'} · 📱 {b.customer?.phone}</Text>
                  </View>
                  <View style={[s.statusBadge, { backgroundColor: st.bg }]}>
                    <Text style={[s.statusText, { color: st.color }]}>{b.status}</Text>
                  </View>
                </View>

                {/* Event date */}
                <View style={s.dateRow}>
                  <Text style={s.dateText}>
                    📅 {eventDate.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
                  </Text>
                  {isUpcoming && (
                    <View style={[s.countdownBadge, { backgroundColor: daysUntil <= 7 ? '#fef3c7' : '#f0fdf4' }]}>
                      <Text style={[s.countdownText, { color: daysUntil <= 7 ? '#92400e' : '#166534' }]}>
                        {daysUntil === 0 ? '⚠️ Today!' : `${daysUntil}d away`}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Deposit info */}
                {(b.depositAmount > 0 || b.paidDeposit > 0) && (
                  <View style={s.depositRow}>
                    <Text style={s.depositText}>Required: ₹{b.depositAmount}</Text>
                    <Text style={[s.depositText, { color: b.paidDeposit >= b.depositAmount ? '#166534' : '#dc2626', fontWeight: '700' }]}>
                      Paid: ₹{b.paidDeposit}
                    </Text>
                  </View>
                )}

                {b.notes ? <Text style={s.notesText}>📝 {b.notes}</Text> : null}

                {/* Update button */}
                <TouchableOpacity style={s.updateBtn} onPress={() => openEdit(b)}>
                  <Text style={s.updateBtnText}>✏️ Update Status / Deposit</Text>
                </TouchableOpacity>
              </View>
            )
          })}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}

      {/* Edit Modal */}
      <Modal visible={!!editModal} animationType="slide" transparent onRequestClose={() => setEditModal(null)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            {editModal && (
              <>
                <View style={s.modalHeader}>
                  <Text style={s.modalTitle}>Update Booking</Text>
                  <TouchableOpacity onPress={() => setEditModal(null)}>
                    <Text style={s.modalX}>✕</Text>
                  </TouchableOpacity>
                </View>

                <View style={s.modalInfo}>
                  <Text style={s.modalInfoText}>🐐 {editModal.animal?.name} · 👤 {editModal.customer?.name || editModal.customer?.phone}</Text>
                </View>

                <Text style={s.label}>Status</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                  <View style={{ flexDirection: 'row', gap: 8 }}>
                    {STATUS_OPTS.map(opt => (
                      <TouchableOpacity
                        key={opt}
                        onPress={() => setEditForm(f => ({ ...f, status: opt }))}
                        style={[s.statusOpt, editForm.status === opt && s.statusOptActive]}
                      >
                        <Text style={[s.statusOptText, editForm.status === opt && s.statusOptTextActive]}>
                          {opt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Deposit Required (₹)</Text>
                    <TextInput
                      style={s.input}
                      value={editForm.depositAmount}
                      onChangeText={v => setEditForm(f => ({ ...f, depositAmount: v }))}
                      keyboardType="numeric"
                      placeholder="0"
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={s.label}>Deposit Paid (₹)</Text>
                    <TextInput
                      style={s.input}
                      value={editForm.paidDeposit}
                      onChangeText={v => setEditForm(f => ({ ...f, paidDeposit: v }))}
                      keyboardType="numeric"
                      placeholder="0"
                    />
                  </View>
                </View>

                <Text style={s.label}>Notes</Text>
                <TextInput
                  style={[s.input, { height: 70, textAlignVertical: 'top', marginBottom: 16 }]}
                  value={editForm.notes}
                  onChangeText={v => setEditForm(f => ({ ...f, notes: v }))}
                  placeholder="Add notes..."
                  multiline
                />

                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <TouchableOpacity style={s.cancelBtn} onPress={() => setEditModal(null)}>
                    <Text style={s.cancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[s.saveBtn, saving && { opacity: 0.6 }]}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    {saving
                      ? <ActivityIndicator color="#fff" size="small" />
                      : <Text style={s.saveText}>Save Changes</Text>}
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
  header: { backgroundColor: '#166534', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 10 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 22, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  filterScroll: { backgroundColor: '#fff', maxHeight: 50, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb' },
  filterBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  filterText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 60 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 10 },
  animalName: { fontSize: 15, fontWeight: '800', color: '#111827' },
  animalSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  customerLine: { fontSize: 12, color: '#374151', marginTop: 4 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  statusText: { fontSize: 11, fontWeight: '700' },
  dateRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 8 },
  dateText: { fontSize: 13, color: '#374151' },
  countdownBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  countdownText: { fontSize: 11, fontWeight: '700' },
  depositRow: { flexDirection: 'row', gap: 16, marginBottom: 8 },
  depositText: { fontSize: 13, color: '#374151' },
  notesText: { fontSize: 12, color: '#6b7280', fontStyle: 'italic', marginBottom: 8 },
  updateBtn: { backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0', borderRadius: 10, padding: 10, alignItems: 'center', marginTop: 4 },
  updateBtnText: { color: '#166534', fontWeight: '700', fontSize: 13 },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 44, maxHeight: '88%' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalX: { fontSize: 22, color: '#9ca3af' },
  modalInfo: { backgroundColor: '#f0fdf4', borderRadius: 10, padding: 12, marginBottom: 14 },
  modalInfoText: { fontSize: 14, color: '#374151', fontWeight: '600' },
  label: { fontSize: 12, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 4 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', marginBottom: 4 },
  statusOpt: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb' },
  statusOptActive: { backgroundColor: '#166534', borderColor: '#166534' },
  statusOptText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  statusOptTextActive: { color: '#fff' },
  cancelBtn: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600', fontSize: 15 },
  saveBtn: { flex: 2, backgroundColor: '#166534', borderRadius: 10, padding: 14, alignItems: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
