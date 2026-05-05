import { useState, useEffect, useCallback } from 'react'
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, RefreshControl, Modal, Alert } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import api from './api'
import { strings } from '../lib/lang'

const PRIORITY_STYLE = {
  HIGH:   { bg: '#fee2e2', color: '#dc2626' },
  NORMAL: { bg: '#dbeafe', color: '#1d4ed8' },
  LOW:    { bg: '#f3f4f6', color: '#6b7280' },
}
const STATUS_STYLE = {
  PENDING:     { bg: '#fef9c3', color: '#854d0e' },
  IN_PROGRESS: { bg: '#dbeafe', color: '#1d4ed8' },
  DONE:        { bg: '#dcfce7', color: '#166534' },
}

export default function TasksScreen() {
  const [tasks, setTasks] = useState([])
  const [employees, setEmployees] = useState([])
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showAdd, setShowAdd] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', assignedToId: '', dueDate: '', priority: 'NORMAL' })
  const [saving, setSaving] = useState(false)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const u = JSON.parse(userData)
    setUser(u)
    fetchTasks()
    if (['OWNER', 'MANAGER'].includes(u.role)) fetchEmployees()
  }

  const fetchTasks = async () => {
    try {
      const res = await api.get('/tasks')
      setTasks(res.data.tasks || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const fetchEmployees = async () => {
    try {
      const res = await api.get('/employees')
      setEmployees(res.data.employees || [])
    } catch {}
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchTasks() }, [])

  const handleCreate = async () => {
    if (!form.title || !form.assignedToId) { Alert.alert('Error', 'Title and assignee are required'); return }
    setSaving(true)
    try {
      await api.post('/tasks', {
        title: form.title,
        description: form.description,
        assignedToId: parseInt(form.assignedToId),
        dueDate: form.dueDate || null,
        priority: form.priority,
      })
      setShowAdd(false)
      setForm({ title: '', description: '', assignedToId: '', dueDate: '', priority: 'NORMAL' })
      fetchTasks()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed')
    } finally { setSaving(false) }
  }

  const handleStatusUpdate = async (id, status) => {
    try {
      await api.put(`/tasks/${id}`, { status })
      fetchTasks()
    } catch { Alert.alert('Error', 'Failed to update') }
  }

  const handleDelete = async (id) => {
    Alert.alert('Delete Task', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: async () => {
        try { await api.delete(`/tasks/${id}`); fetchTasks() } catch {}
      }}
    ])
  }

  const filtered = statusFilter === 'ALL' ? tasks : tasks.filter(t => t.status === statusFilter)
  const myTasks = tasks.filter(t => t.assignedToId === user?.id)
  const overdueTasks = tasks.filter(t => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'DONE')

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>✅ {t.tasks}</Text>
          <Text style={s.headerSub}>{filtered.length} tasks</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={() => setShowAdd(true)} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      {overdueTasks.length > 0 && (
        <View style={s.alert}>
          <Text style={s.alertText}>⚠️ {overdueTasks.length} overdue task{overdueTasks.length > 1 ? 's' : ''}</Text>
        </View>
      )}

      {/* Status filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.filterScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
        {['ALL', 'PENDING', 'IN_PROGRESS', 'DONE'].map(st => (
          <TouchableOpacity key={st} onPress={() => setStatusFilter(st)}
            style={[s.filterBtn, statusFilter === st && s.filterBtnActive]}>
            <Text style={[s.filterText, statusFilter === st && s.filterTextActive]}>
              {st === 'ALL' ? t.all : st === 'IN_PROGRESS' ? t.inProgress : t[st.toLowerCase()] || st}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>
        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>✅</Text>
            <Text style={s.emptyText}>{t.noTasks}</Text>
          </View>
        ) : filtered.map(task => {
          const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && task.status !== 'DONE'
          const ps = PRIORITY_STYLE[task.priority] || PRIORITY_STYLE.NORMAL
          const ss = STATUS_STYLE[task.status] || STATUS_STYLE.PENDING
          return (
            <View key={task.id} style={[s.card, isOverdue && s.cardOverdue]}>
              <View style={s.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.taskTitle}>{task.title}</Text>
                  {task.description ? <Text style={s.taskDesc}>{task.description}</Text> : null}
                  <Text style={s.assignedTo}>→ {task.assignedTo?.name} ({task.assignedTo?.role})</Text>
                  {task.dueDate && (
                    <Text style={[s.dueDate, isOverdue && { color: '#dc2626' }]}>
                      📅 {new Date(task.dueDate).toLocaleDateString('en-IN')}
                      {isOverdue && ' ⚠️ OVERDUE'}
                    </Text>
                  )}
                </View>
                <View style={{ gap: 6, alignItems: 'flex-end' }}>
                  <View style={[s.badge, { backgroundColor: ps.bg }]}>
                    <Text style={[s.badgeText, { color: ps.color }]}>{task.priority}</Text>
                  </View>
                  <View style={[s.badge, { backgroundColor: ss.bg }]}>
                    <Text style={[s.badgeText, { color: ss.color }]}>{task.status}</Text>
                  </View>
                </View>
              </View>

              <View style={s.cardActions}>
                {task.status === 'PENDING' && (
                  <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#dbeafe' }]}
                    onPress={() => handleStatusUpdate(task.id, 'IN_PROGRESS')}>
                    <Text style={[s.actionText, { color: '#1d4ed8' }]}>▶ Start</Text>
                  </TouchableOpacity>
                )}
                {task.status === 'IN_PROGRESS' && (
                  <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#dcfce7' }]}
                    onPress={() => handleStatusUpdate(task.id, 'DONE')}>
                    <Text style={[s.actionText, { color: '#166534' }]}>✓ {t.done}</Text>
                  </TouchableOpacity>
                )}
                {task.status === 'DONE' && (
                  <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#f3f4f6' }]}
                    onPress={() => handleStatusUpdate(task.id, 'PENDING')}>
                    <Text style={[s.actionText, { color: '#6b7280' }]}>↩ Reopen</Text>
                  </TouchableOpacity>
                )}
                {isManager && (
                  <TouchableOpacity style={[s.actionBtn, { backgroundColor: '#fee2e2' }]}
                    onPress={() => handleDelete(task.id)}>
                    <Text style={[s.actionText, { color: '#dc2626' }]}>🗑️</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )
        })}
        <View style={{ height: 20 }} />
      </ScrollView>

      {/* Add Task Modal */}
      <Modal visible={showAdd} animationType="slide" transparent>
        <View style={s.overlay}>
          <View style={s.modal}>
            <View style={s.modalHeader}>
              <Text style={s.modalTitle}>✅ {t.addTask}</Text>
              <TouchableOpacity onPress={() => setShowAdd(false)}>
                <Text style={s.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>

            <Text style={s.fieldLabel}>Title *</Text>
            <TextInput style={s.input} value={form.title} onChangeText={v => setForm(f => ({ ...f, title: v }))}
              placeholder="e.g. Vaccinate pen 3 goats" placeholderTextColor="#9ca3af" />

            <Text style={s.fieldLabel}>Description</Text>
            <TextInput style={[s.input, { height: 70, textAlignVertical: 'top' }]}
              value={form.description} onChangeText={v => setForm(f => ({ ...f, description: v }))}
              placeholder="Optional details" placeholderTextColor="#9ca3af" multiline />

            <Text style={s.fieldLabel}>{t.assignTo} *</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              {[...employees, ...(user && !employees.find(e => e.id === user.id) ? [user] : [])].map(emp => (
                <TouchableOpacity key={emp.id}
                  onPress={() => setForm(f => ({ ...f, assignedToId: emp.id.toString() }))}
                  style={[s.chip, form.assignedToId === emp.id.toString() && s.chipActive]}>
                  <Text style={[s.chipText, form.assignedToId === emp.id.toString() && s.chipTextActive]}>
                    {emp.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={s.fieldLabel}>{t.priority}</Text>
            <View style={s.row}>
              {['HIGH', 'NORMAL', 'LOW'].map(p => (
                <TouchableOpacity key={p}
                  onPress={() => setForm(f => ({ ...f, priority: p }))}
                  style={[s.priorityBtn, form.priority === p && {
                    backgroundColor: PRIORITY_STYLE[p].bg,
                    borderColor: PRIORITY_STYLE[p].color
                  }]}>
                  <Text style={[s.priorityText, form.priority === p && { color: PRIORITY_STYLE[p].color }]}>
                    {t[p.toLowerCase()] || p}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.fieldLabel}>{t.dueDate} (optional)</Text>
            <TextInput style={s.input} value={form.dueDate}
              onChangeText={v => setForm(f => ({ ...f, dueDate: v }))}
              placeholder="YYYY-MM-DD" placeholderTextColor="#9ca3af" />

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowAdd(false)}>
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
  header: { backgroundColor: '#166534', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  alert: { backgroundColor: '#fef3c7', borderLeftWidth: 4, borderLeftColor: '#f59e0b', padding: 12, marginHorizontal: 12, marginTop: 8, borderRadius: 8 },
  alertText: { color: '#92400e', fontWeight: '600', fontSize: 13 },
  filterScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  filterBtnActive: { backgroundColor: '#166534' },
  filterText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardOverdue: { borderWidth: 1, borderColor: '#fca5a5' },
  cardTop: { flexDirection: 'row', marginBottom: 10 },
  taskTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  taskDesc: { fontSize: 13, color: '#6b7280', marginTop: 2 },
  assignedTo: { fontSize: 12, color: '#9ca3af', marginTop: 4 },
  dueDate: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  cardActions: { flexDirection: 'row', gap: 8 },
  actionBtn: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  actionText: { fontSize: 13, fontWeight: '600' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modal: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 40, maxHeight: '90%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', marginBottom: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  chipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  chipText: { fontSize: 13, color: '#374151' },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  priorityBtn: { flex: 1, padding: 9, borderRadius: 8, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center', backgroundColor: '#f9fafb' },
  priorityText: { fontSize: 13, fontWeight: '600', color: '#374151' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
