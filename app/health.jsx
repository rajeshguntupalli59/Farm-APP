import { useState, useEffect, useCallback } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, TextInput, Modal, Alert, RefreshControl } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getAnimals, getAllHealthRecords, addHealthRecord, deleteHealthRecord } from './api'

const TYPE_STYLE = {
  VACCINATION: { bg: '#dcfce7', color: '#166534' },
  DEWORMING:   { bg: '#dbeafe', color: '#1d4ed8' },
  VET_VISIT:   { bg: '#ede9fe', color: '#7c3aed' },
  TREATMENT:   { bg: '#fee2e2', color: '#dc2626' },
}

const ANIMAL_EMOJI = {
  GOAT:    '🐐',
  SHEEP:   '🐑',
  CHICKEN: '🐔',
  HEN:     '🥚',
}

const TODAY = () => new Date().toISOString().slice(0, 10)

const daysDiff = (dateStr) => {
  if (!dateStr) return null
  const diff = Math.ceil((new Date(dateStr) - new Date()) / (1000 * 60 * 60 * 24))
  return diff
}

export default function HealthScreen() {
  const [animals, setAnimals] = useState([])
  const [records, setRecords] = useState([])
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    animalId: '',
    type: 'VACCINATION',
    medicine: '',
    dose: '',
    date: TODAY(),
    nextDueDate: '',
    notes: '',
  })

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
    fetchData()
  }

  const fetchData = async () => {
    try {
      const [animalsRes, recordsRes] = await Promise.all([
        getAnimals(),
        getAllHealthRecords(),
      ])
      setAnimals(animalsRes.data.animals || [])
      setRecords(recordsRes.data.records || recordsRes.data || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchData() }, [])

  const handleAdd = async () => {
    if (!form.animalId || !form.medicine) {
      Alert.alert('Error', 'Animal and medicine are required')
      return
    }
    setSaving(true)
    try {
      await addHealthRecord({
        animalId: parseInt(form.animalId),
        type: form.type,
        medicine: form.medicine,
        dose: form.dose || null,
        date: form.date,
        nextDueDate: form.nextDueDate || null,
        notes: form.notes || null,
      })
      setShowAdd(false)
      setForm({ animalId: '', type: 'VACCINATION', medicine: '', dose: '', date: TODAY(), nextDueDate: '', notes: '' })
      fetchData()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = (id) => {
    Alert.alert('Delete Record', t.deleteConfirm, [
      { text: t.cancel, style: 'cancel' },
      { text: t.delete, style: 'destructive', onPress: async () => {
        try { await deleteHealthRecord(id); fetchData() } catch {}
      }},
    ])
  }

  const getAnimalById = (id) => animals.find(a => a.id === id)

  const byType = typeFilter === 'ALL' ? records : records.filter(r => r.type === typeFilter)
  const filtered = search.trim()
    ? byType.filter(r =>
        r.animal?.name?.toLowerCase().includes(search.toLowerCase()) ||
        r.medicine?.toLowerCase().includes(search.toLowerCase()) ||
        r.notes?.toLowerCase().includes(search.toLowerCase()))
    : byType

  // Upcoming alerts: nextDueDate within 7 days (including overdue)
  const upcomingAlerts = records.filter(r => {
    if (!r.nextDueDate) return false
    const d = daysDiff(r.nextDueDate)
    return d !== null && d <= 7
  })

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>💉 {t.healthRecords}</Text>
          <Text style={s.headerSub}>{filtered.length} records</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={() => setShowAdd(true)} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Upcoming alerts banner */}
      {upcomingAlerts.length > 0 && (
        <View style={s.alertBanner}>
          <Text style={s.alertBannerText}>
            ⚠️ {upcomingAlerts.length} upcoming/overdue due date{upcomingAlerts.length > 1 ? 's' : ''}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}
            contentContainerStyle={{ gap: 8 }}>
            {upcomingAlerts.map(r => {
              const animal = getAnimalById(r.animalId)
              const d = daysDiff(r.nextDueDate)
              return (
                <View key={r.id} style={s.alertChip}>
                  <Text style={s.alertChipText}>
                    {ANIMAL_EMOJI[animal?.type] || '🐾'} {animal?.name} — {r.type}
                    {d < 0 ? ` (${Math.abs(d)}d overdue)` : d === 0 ? ' (today)' : ` (${d}d)`}
                  </Text>
                </View>
              )
            })}
          </ScrollView>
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

      {/* Type filter tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
        {['ALL', 'VACCINATION', 'DEWORMING', 'VET_VISIT', 'TREATMENT'].map(tp => (
          <TouchableOpacity key={tp} onPress={() => setTypeFilter(tp)}
            style={[s.filterBtn, typeFilter === tp && s.filterBtnActive]}>
            <Text style={[s.filterText, typeFilter === tp && s.filterTextActive]}>
              {tp === 'ALL' ? t.all : tp === 'VET_VISIT' ? 'Vet Visit' : tp.charAt(0) + tp.slice(1).toLowerCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Records list */}
      <ScrollView style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>
        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>💉</Text>
            <Text style={s.emptyText}>No health records yet</Text>
          </View>
        ) : filtered.map(record => {
          const animal = getAnimalById(record.animalId)
          const ts = TYPE_STYLE[record.type] || TYPE_STYLE.TREATMENT
          const dueDiff = daysDiff(record.nextDueDate)
          const isOverdue = dueDiff !== null && dueDiff < 0
          const isUpcoming = dueDiff !== null && dueDiff >= 0 && dueDiff <= 7

          return (
            <View key={record.id} style={[s.card, isOverdue && s.cardOverdue]}>
              <View style={s.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.animalName}>
                    {ANIMAL_EMOJI[animal?.type] || '🐾'} {animal?.name || 'Unknown Animal'}
                  </Text>
                  <Text style={s.medicineLine}>
                    💊 {record.medicine}{record.dose ? `  •  ${record.dose}` : ''}
                  </Text>
                  <Text style={s.dateLine}>
                    📅 {new Date(record.date).toLocaleDateString('en-IN')}
                  </Text>
                  {record.nextDueDate && (
                    <Text style={[s.nextDueLine, isOverdue && { color: '#dc2626' }, isUpcoming && !isOverdue && { color: '#d97706' }]}>
                      🔔 Next due: {new Date(record.nextDueDate).toLocaleDateString('en-IN')}
                      {isOverdue && `  ⚠️ ${Math.abs(dueDiff)}d overdue`}
                      {isUpcoming && !isOverdue && `  (${dueDiff === 0 ? 'today' : `${dueDiff}d`})`}
                    </Text>
                  )}
                  {record.notes ? <Text style={s.notes}>{record.notes}</Text> : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <View style={[s.badge, { backgroundColor: ts.bg }]}>
                    <Text style={[s.badgeText, { color: ts.color }]}>{record.type}</Text>
                  </View>
                </View>
              </View>

              {isManager && (
                <View style={s.cardActions}>
                  <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#fee2e2' }]}
                    onPress={() => handleDelete(record.id)}>
                    <Text style={[s.actionText, { color: '#dc2626' }]}>🗑️ {t.delete}</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          )
        })}
        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Add Health Record Modal */}
      <Modal visible={showAdd} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalRoot}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>💉 Add Health Record</Text>
            <TouchableOpacity onPress={() => setShowAdd(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            {/* Animal picker */}
            <Text style={s.fieldLabel}>Animal *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              {animals.map(a => (
                <TouchableOpacity key={a.id}
                  onPress={() => setForm(f => ({ ...f, animalId: a.id.toString() }))}
                  style={[s.chip, form.animalId === a.id.toString() && s.chipActive]}>
                  <Text style={[s.chipText, form.animalId === a.id.toString() && s.chipTextActive]}>
                    {ANIMAL_EMOJI[a.type] || '🐾'} {a.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {/* Type selector */}
            <Text style={s.fieldLabel}>Type *</Text>
            <View style={s.typeRow}>
              {['VACCINATION', 'DEWORMING', 'VET_VISIT', 'TREATMENT'].map(tp => {
                const ts = TYPE_STYLE[tp]
                const active = form.type === tp
                return (
                  <TouchableOpacity key={tp}
                    onPress={() => setForm(f => ({ ...f, type: tp }))}
                    style={[s.typeBtn, active && { backgroundColor: ts.bg, borderColor: ts.color }]}>
                    <Text style={[s.typeBtnText, active && { color: ts.color }]}>
                      {tp === 'VET_VISIT' ? 'Vet Visit' : tp.charAt(0) + tp.slice(1).toLowerCase()}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            <Text style={s.fieldLabel}>Medicine *</Text>
            <TextInput style={s.input} value={form.medicine}
              onChangeText={v => setForm(f => ({ ...f, medicine: v }))}
              placeholder="e.g. FMD Vaccine" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Dose</Text>
            <TextInput style={s.input} value={form.dose}
              onChangeText={v => setForm(f => ({ ...f, dose: v }))}
              placeholder="e.g. 2ml" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Date</Text>
            <TextInput style={s.input} value={form.date}
              onChangeText={v => setForm(f => ({ ...f, date: v }))}
              placeholder="YYYY-MM-DD" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Next Due Date</Text>
            <TextInput style={s.input} value={form.nextDueDate}
              onChangeText={v => setForm(f => ({ ...f, nextDueDate: v }))}
              placeholder="YYYY-MM-DD (optional)" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Notes</Text>
            <TextInput style={[s.input, { height: 70, textAlignVertical: 'top' }]}
              value={form.notes} onChangeText={v => setForm(f => ({ ...f, notes: v }))}
              placeholder="Optional notes" placeholderTextColor="#9ca3af" multiline />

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
  header: { backgroundColor: '#166534', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  alertBanner: { backgroundColor: '#fef3c7', borderLeftWidth: 4, borderLeftColor: '#f59e0b', padding: 12, marginHorizontal: 12, marginTop: 8, borderRadius: 8 },
  alertBannerText: { color: '#92400e', fontWeight: '700', fontSize: 13 },
  alertChip: { backgroundColor: '#fde68a', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 20 },
  alertChipText: { fontSize: 12, color: '#78350f', fontWeight: '600' },

  searchBar: { backgroundColor: '#fff', paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  searchInput: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: '#111827' },
  filterScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  filterBtnActive: { backgroundColor: '#166534' },
  filterText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  filterTextActive: { color: '#fff' },

  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },

  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  cardOverdue: { borderWidth: 1, borderColor: '#fca5a5' },
  cardTop: { flexDirection: 'row', marginBottom: 10 },
  animalName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  medicineLine: { fontSize: 13, color: '#374151', marginTop: 4 },
  dateLine: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  nextDueLine: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  notes: { fontSize: 12, color: '#9ca3af', marginTop: 4, fontStyle: 'italic' },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  cardActions: { flexDirection: 'row', gap: 8 },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  actionText: { fontSize: 13, fontWeight: '600' },

  modalRoot: { flex: 1, backgroundColor: '#fff', padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingTop: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', marginBottom: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  chipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  chipText: { fontSize: 13, color: '#374151' },
  chipTextActive: { color: '#fff' },
  typeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  typeBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#f9fafb' },
  typeBtnText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
