import { useState, useEffect, useCallback } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Modal, Alert, RefreshControl } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getExpenses, addExpense, updateExpense, deleteExpense } from './api'

const CATEGORIES = [
  { key: 'FEED',      label: 'Feed',      emoji: '🌾', color: '#166534', bg: '#dcfce7' },
  { key: 'MEDICINE',  label: 'Medicine',  emoji: '💊', color: '#7c3aed', bg: '#ede9fe' },
  { key: 'LABOUR',    label: 'Labour',    emoji: '👷', color: '#1d4ed8', bg: '#dbeafe' },
  { key: 'TRANSPORT', label: 'Transport', emoji: '🚛', color: '#d97706', bg: '#fef3c7' },
  { key: 'EQUIPMENT', label: 'Equipment', emoji: '🔧', color: '#374151', bg: '#f3f4f6' },
  { key: 'OTHER',     label: 'Other',     emoji: '📦', color: '#6b7280', bg: '#f9fafb' },
]

const CAT_MAP = Object.fromEntries(CATEGORIES.map(c => [c.key, c]))

const todayStr = () => {
  const d = new Date()
  return d.toISOString().slice(0, 10)
}

const fmtDate = (iso) => {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}`
}

const BLANK_FORM = { category: 'FEED', description: '', amount: '', paidTo: '', date: todayStr() }

export default function ExpensesScreen() {
  const [user, setUser]             = useState(null)
  const [lang, setLang]             = useState('en')
  const [period, setPeriod]         = useState('month')
  const [catFilter, setCatFilter]   = useState('ALL')
  const [expenses, setExpenses]     = useState([])
  const [loading, setLoading]       = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showModal, setShowModal]   = useState(false)
  const [editId, setEditId]         = useState(null)
  const [form, setForm]             = useState(BLANK_FORM)
  const [saving, setSaving]         = useState(false)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)
  const isOwner   = user?.role === 'OWNER'

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    await fetchExpenses('month')
  }

  const fetchExpenses = async (p = period) => {
    try {
      const res = await getExpenses({ period: p })
      setExpenses(res.data.expenses || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setLoading(false); setRefreshing(false) }
  }

  const onPeriodChange = (p) => {
    setPeriod(p)
    setLoading(true)
    fetchExpenses(p)
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchExpenses() }, [period])

  const openAdd = () => {
    setEditId(null)
    setForm(BLANK_FORM)
    setShowModal(true)
  }

  const openEdit = (exp) => {
    setEditId(exp.id)
    setForm({
      category:    exp.category,
      description: exp.description || '',
      amount:      String(exp.amount),
      paidTo:      exp.paidTo || '',
      date:        exp.date ? exp.date.slice(0, 10) : todayStr(),
    })
    setShowModal(true)
  }

  const handleSave = async () => {
    if (!form.description.trim()) { Alert.alert('Error', 'Description is required'); return }
    if (!form.amount || isNaN(parseFloat(form.amount))) { Alert.alert('Error', 'Enter a valid amount'); return }
    setSaving(true)
    try {
      const payload = {
        category:    form.category,
        description: form.description.trim(),
        amount:      parseFloat(form.amount),
        paidTo:      form.paidTo.trim() || null,
        date:        form.date || todayStr(),
      }
      if (editId) {
        await updateExpense(editId, payload)
      } else {
        await addExpense(payload)
      }
      setShowModal(false)
      fetchExpenses()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = (id) => {
    Alert.alert('Delete Expense', t.deleteConfirm, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: async () => {
        try { await deleteExpense(id); fetchExpenses() } catch { Alert.alert('Error', 'Failed to delete') }
      }}
    ])
  }

  const filtered = catFilter === 'ALL' ? expenses : expenses.filter(e => e.category === catFilter)
  const total    = filtered.reduce((sum, e) => sum + (e.amount || 0), 0)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>💰 {t.expenses}</Text>
          <Text style={s.headerSub}>{filtered.length} records</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={openAdd} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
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

      {/* Summary card */}
      <View style={s.summaryCard}>
        <Text style={s.summaryLabel}>Total Expenses</Text>
        <Text style={s.summaryAmount}>₹{total.toFixed(2)}</Text>
        <Text style={s.summaryCount}>{filtered.length} expense{filtered.length !== 1 ? 's' : ''}</Text>
      </View>

      {/* Category filter chips */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.chipScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
        <TouchableOpacity onPress={() => setCatFilter('ALL')}
          style={[s.filterChip, catFilter === 'ALL' && s.filterChipActive]}>
          <Text style={[s.filterChipText, catFilter === 'ALL' && s.filterChipTextActive]}>All</Text>
        </TouchableOpacity>
        {CATEGORIES.map(cat => (
          <TouchableOpacity key={cat.key} onPress={() => setCatFilter(cat.key)}
            style={[s.filterChip, catFilter === cat.key && s.filterChipActive,
              catFilter === cat.key && { backgroundColor: cat.color, borderColor: cat.color }]}>
            <Text style={[s.filterChipText, catFilter === cat.key && { color: '#fff' }]}>
              {cat.emoji} {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Expense list */}
      <ScrollView style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>
        {loading ? (
          <Text style={s.loadingText}>Loading...</Text>
        ) : filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>💸</Text>
            <Text style={s.emptyText}>No expenses found</Text>
          </View>
        ) : filtered.map(exp => {
          const cat = CAT_MAP[exp.category] || CAT_MAP.OTHER
          return (
            <View key={exp.id} style={s.card}>
              <View style={s.cardRow}>
                <View style={{ flex: 1 }}>
                  <View style={s.cardTop}>
                    <View style={[s.catBadge, { backgroundColor: cat.bg }]}>
                      <Text style={[s.catBadgeText, { color: cat.color }]}>
                        {cat.emoji} {cat.label}
                      </Text>
                    </View>
                    <Text style={s.dateText}>{exp.date ? fmtDate(exp.date) : ''}</Text>
                  </View>
                  <Text style={s.descText}>{exp.description}</Text>
                  {exp.paidTo ? <Text style={s.paidToText}>→ {exp.paidTo}</Text> : null}
                </View>
                <View style={s.cardRight}>
                  <Text style={s.amountText}>₹{(exp.amount || 0).toFixed(2)}</Text>
                  <View style={s.iconRow}>
                    {isManager && (
                      <TouchableOpacity onPress={() => openEdit(exp)} style={s.iconBtn}>
                        <Text style={s.iconEdit}>✏️</Text>
                      </TouchableOpacity>
                    )}
                    {isOwner && (
                      <TouchableOpacity onPress={() => handleDelete(exp.id)} style={s.iconBtn}>
                        <Text style={s.iconDelete}>🗑️</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              </View>
            </View>
          )
        })}
        <View style={{ height: 24 }} />
      </ScrollView>

      {/* Add / Edit Modal */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalRoot}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>{editId ? '✏️ Edit Expense' : '💰 Add Expense'}</Text>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            {/* Category grid */}
            <Text style={s.fieldLabel}>{t.category} *</Text>
            <View style={s.catGrid}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity key={cat.key}
                  onPress={() => setForm(f => ({ ...f, category: cat.key }))}
                  style={[s.catBtn,
                    form.category === cat.key && { backgroundColor: cat.color, borderColor: cat.color }]}>
                  <Text style={s.catBtnEmoji}>{cat.emoji}</Text>
                  <Text style={[s.catBtnLabel, form.category === cat.key && { color: '#fff' }]}>
                    {cat.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.fieldLabel}>{t.description} *</Text>
            <TextInput style={s.input} value={form.description}
              onChangeText={v => setForm(f => ({ ...f, description: v }))}
              placeholder="e.g. Purchased feed bags" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Amount (₹) *</Text>
            <TextInput style={s.input} value={form.amount}
              onChangeText={v => setForm(f => ({ ...f, amount: v }))}
              placeholder="0.00" placeholderTextColor="#9ca3af" keyboardType="decimal-pad" />

            <Text style={s.fieldLabel}>Paid To (optional)</Text>
            <TextInput style={s.input} value={form.paidTo}
              onChangeText={v => setForm(f => ({ ...f, paidTo: v }))}
              placeholder="e.g. Ramu Feed Store" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Date</Text>
            <TextInput style={s.input} value={form.date}
              onChangeText={v => setForm(f => ({ ...f, date: v }))}
              placeholder="YYYY-MM-DD" placeholderTextColor="#9ca3af" />

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowModal(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]}
                onPress={handleSave} disabled={saving}>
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

  // Header
  header: { backgroundColor: '#166534', paddingTop: 50, paddingBottom: 16, paddingHorizontal: 16,
    flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 22 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Period tabs
  tabRow: { flexDirection: 'row', backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  tab: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabActive: { borderBottomWidth: 3, borderBottomColor: '#166534' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6b7280' },
  tabTextActive: { color: '#166534' },

  // Summary card
  summaryCard: { backgroundColor: '#fff', margin: 12, borderRadius: 14, padding: 16,
    alignItems: 'center', elevation: 2,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4 },
  summaryLabel: { fontSize: 13, color: '#6b7280', fontWeight: '600', marginBottom: 4 },
  summaryAmount: { fontSize: 32, fontWeight: '800', color: '#dc2626' },
  summaryCount: { fontSize: 12, color: '#9ca3af', marginTop: 4 },

  // Category filter chips
  chipScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20,
    backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  filterChipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  filterChipText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  filterChipTextActive: { color: '#fff' },

  // List
  list: { flex: 1, paddingHorizontal: 12, paddingTop: 8 },
  loadingText: { textAlign: 'center', color: '#9ca3af', marginTop: 40 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },

  // Card
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start' },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  catBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  catBadgeText: { fontSize: 11, fontWeight: '700' },
  dateText: { fontSize: 12, color: '#9ca3af' },
  descText: { fontSize: 14, fontWeight: '600', color: '#111827' },
  paidToText: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  cardRight: { alignItems: 'flex-end', gap: 6 },
  amountText: { fontSize: 16, fontWeight: '800', color: '#dc2626' },
  iconRow: { flexDirection: 'row', gap: 4 },
  iconBtn: { padding: 4 },
  iconEdit: { fontSize: 16 },
  iconDelete: { fontSize: 16 },

  // Modal
  modalRoot: { flex: 1, backgroundColor: '#fff', padding: 20, paddingTop: 24 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 8 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10,
    padding: 12, fontSize: 14, color: '#111827', marginBottom: 14 },

  // Category grid (2x3)
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  catBtn: { width: '31%', paddingVertical: 12, borderRadius: 10, borderWidth: 1,
    borderColor: '#d1d5db', backgroundColor: '#f9fafb', alignItems: 'center', gap: 4 },
  catBtnEmoji: { fontSize: 20 },
  catBtnLabel: { fontSize: 11, fontWeight: '600', color: '#374151' },

  // Modal buttons
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
