import { useState, useEffect, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, RefreshControl,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getEmployees, addEmployee, updateEmployee, deleteEmployee } from './api'

const ROLE_STYLE = {
  OWNER:    { bg: '#ede9fe', color: '#7c3aed' },
  MANAGER:  { bg: '#dbeafe', color: '#1d4ed8' },
  EMPLOYEE: { bg: '#dcfce7', color: '#166534' },
}

const BLANK_FORM = { name: '', phone: '', password: '', role: 'EMPLOYEE' }

export default function EmployeesScreen() {
  const [lang, setLang]             = useState('en')
  const [user, setUser]             = useState(null)
  const [employees, setEmployees]   = useState([])
  const [refreshing, setRefreshing] = useState(false)
  const [showModal, setShowModal]   = useState(false)
  const [editingId, setEditingId]   = useState(null)
  const [form, setForm]             = useState(BLANK_FORM)
  const [saving, setSaving]         = useState(false)

  const t = strings[lang]
  const isOwner = user?.role === 'OWNER'

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const u = JSON.parse(userData)
    if (!['OWNER', 'MANAGER'].includes(u.role)) { router.replace('/'); return }
    setUser(u)
    fetchEmployees()
  }

  const fetchEmployees = async () => {
    try {
      const res = await getEmployees()
      setEmployees(res.data.employees || [])
    } catch (err) {
      if (err.response?.status === 401) { router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchEmployees() }, [])

  const openAdd = () => {
    setEditingId(null)
    setForm(BLANK_FORM)
    setShowModal(true)
  }

  const openEdit = (emp) => {
    setEditingId(emp.id)
    setForm({ name: emp.name, phone: emp.phone, password: '', role: emp.role })
    setShowModal(true)
  }

  const handleSave = async () => {
    if (!form.name.trim() || !form.phone.trim()) {
      Alert.alert('Error', `${t.name} and ${t.phone} are required`)
      return
    }
    if (!editingId && !form.password.trim()) {
      Alert.alert('Error', `${t.password} is required`)
      return
    }
    if (!editingId && form.password.length < 6) {
      Alert.alert('Error', 'Password must be at least 6 characters')
      return
    }
    setSaving(true)
    try {
      if (editingId) {
        const payload = { name: form.name.trim(), phone: form.phone.trim(), role: form.role }
        await updateEmployee(editingId, payload)
      } else {
        await addEmployee({
          name: form.name.trim(),
          phone: form.phone.trim(),
          password: form.password,
          role: form.role,
        })
      }
      setShowModal(false)
      fetchEmployees()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = (emp) => {
    if (emp.id === user?.id) {
      Alert.alert('Error', "You can't delete yourself")
      return
    }
    Alert.alert(t.deleteConfirm, `Remove ${emp.name}?`, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete, style: 'destructive', onPress: async () => {
          try { await deleteEmployee(emp.id); fetchEmployees() }
          catch (err) { Alert.alert('Error', err.response?.data?.message || 'Failed to delete') }
        }
      }
    ])
  }

  const roleOptions = isOwner ? ['EMPLOYEE', 'MANAGER', 'OWNER'] : ['EMPLOYEE']

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>👷 Staff</Text>
          <Text style={s.headerSub}>{employees.length} members</Text>
        </View>
        <TouchableOpacity onPress={openAdd} style={s.addBtn}>
          <Text style={s.addText}>+ {t.add}</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>

        {employees.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>👷</Text>
            <Text style={s.emptyText}>No staff yet</Text>
          </View>
        ) : employees.map(emp => {
          const rs = ROLE_STYLE[emp.role] || ROLE_STYLE.EMPLOYEE
          const isSelf = emp.id === user?.id
          return (
            <View key={emp.id} style={s.card}>
              <View style={s.cardLeft}>
                <View style={[s.avatar, { backgroundColor: rs.bg }]}>
                  <Text style={[s.avatarText, { color: rs.color }]}>
                    {emp.name?.charAt(0)?.toUpperCase()}
                  </Text>
                </View>
              </View>
              <View style={s.cardInfo}>
                <View style={s.nameRow}>
                  <Text style={s.empName}>{emp.name}{isSelf ? ' (You)' : ''}</Text>
                  <View style={[s.roleBadge, { backgroundColor: rs.bg }]}>
                    <Text style={[s.roleText, { color: rs.color }]}>{emp.role}</Text>
                  </View>
                </View>
                <Text style={s.empPhone}>📱 {emp.phone}</Text>
                <Text style={s.empDate}>
                  Joined {new Date(emp.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
              </View>
              {!isSelf && (
                <View style={s.cardActions}>
                  {isOwner && (
                    <TouchableOpacity style={s.editBtn} onPress={() => openEdit(emp)}>
                      <Text style={s.editText}>✏️</Text>
                    </TouchableOpacity>
                  )}
                  {isOwner && (
                    <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(emp)}>
                      <Text style={s.deleteText}>🗑️</Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          )
        })}
        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Add / Edit Modal */}
      <Modal visible={showModal} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalRoot}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>
              {editingId ? '✏️ Edit Staff' : '👷 Add Staff'}
            </Text>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={s.modalBody}>
            <Text style={s.fieldLabel}>{t.name} *</Text>
            <TextInput
              style={s.input}
              value={form.name}
              onChangeText={v => setForm(f => ({ ...f, name: v }))}
              placeholder="Full name"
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

            {!editingId && (
              <>
                <Text style={s.fieldLabel}>{t.password} *</Text>
                <TextInput
                  style={s.input}
                  value={form.password}
                  onChangeText={v => setForm(f => ({ ...f, password: v }))}
                  placeholder="Min 6 characters"
                  placeholderTextColor="#9ca3af"
                  secureTextEntry
                />
              </>
            )}

            <Text style={s.fieldLabel}>Role</Text>
            <View style={s.roleRow}>
              {roleOptions.map(r => {
                const rs = ROLE_STYLE[r]
                return (
                  <TouchableOpacity
                    key={r}
                    onPress={() => setForm(f => ({ ...f, role: r }))}
                    style={[s.roleBtn,
                      form.role === r && { backgroundColor: rs.bg, borderColor: rs.color }]}>
                    <Text style={[s.roleBtnText, form.role === r && { color: rs.color }]}>{r}</Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowModal(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.saveBtn, saving && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={saving}>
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
  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardLeft: {},
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 20, fontWeight: '800' },
  cardInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 3 },
  empName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  roleText: { fontSize: 10, fontWeight: '700' },
  empPhone: { fontSize: 13, color: '#6b7280', marginBottom: 2 },
  empDate: { fontSize: 11, color: '#9ca3af' },
  cardActions: { flexDirection: 'row', gap: 6 },
  editBtn: { padding: 6 },
  editText: { fontSize: 16 },
  deleteBtn: { padding: 6 },
  deleteText: { fontSize: 16 },
  // Modal
  modalRoot: { flex: 1, backgroundColor: '#fff' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, paddingTop: 24, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },
  modalBody: { padding: 20, paddingBottom: 40 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', marginBottom: 14 },
  roleRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  roleBtn: { flex: 1, padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', backgroundColor: '#f9fafb', alignItems: 'center' },
  roleBtnText: { fontSize: 12, fontWeight: '700', color: '#374151' },
  modalBtns: { flexDirection: 'row', gap: 10 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
