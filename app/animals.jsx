import { useState, useEffect, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, RefreshControl, Image, Linking,
} from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getAnimals, addAnimal, updateAnimal, updateAnimalJson, deleteAnimal } from './api'

const ANIMAL_TYPES = ['GOAT', 'SHEEP', 'CHICKEN', 'HEN']
const ANIMAL_EMOJI = { GOAT: '🐐', SHEEP: '🐑', CHICKEN: '🐔', HEN: '🐓' }
const STATUS_STYLE = {
  AVAILABLE: { bg: '#dcfce7', color: '#166534' },
  SOLD:      { bg: '#fef3c7', color: '#d97706' },
  DEAD:      { bg: '#fee2e2', color: '#dc2626' },
}

const BLANK_FORM = {
  name: '', type: 'GOAT', breed: '', age: '', weight: '',
  price: '', description: '', status: 'AVAILABLE',
}

export default function AnimalsScreen() {
  const [lang, setLang]           = useState('en')
  const [user, setUser]           = useState(null)
  const [animals, setAnimals]     = useState([])
  const [typeFilter, setTypeFilter] = useState('')
  const [refreshing, setRefreshing] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm]           = useState(BLANK_FORM)
  const [photo, setPhoto]         = useState(null)
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(null)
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
    fetchAnimals()
  }

  const fetchAnimals = async () => {
    try {
      const res = await getAnimals()
      setAnimals(res.data.animals || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchAnimals() }, [])

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true, aspect: [4, 3], quality: 0.8,
    })
    if (!result.canceled) setPhoto(result.assets[0])
  }

  const openAdd = () => {
    setEditingId(null)
    setForm(BLANK_FORM)
    setPhoto(null)
    setExistingPhotoUrl(null)
    setShowModal(true)
  }

  const openEdit = (animal) => {
    setEditingId(animal.id)
    setPhoto(null)
    setExistingPhotoUrl(animal.photoUrl || null)
    setForm({
      name:        animal.name || '',
      type:        animal.type || 'GOAT',
      breed:       animal.breed || '',
      age:         animal.age || '',
      weight:      animal.weight != null ? String(animal.weight) : '',
      price:       animal.price != null ? String(animal.price) : '',
      description: animal.description || '',
      status:      animal.status || 'AVAILABLE',
    })
    setShowModal(true)
  }

  const handleSave = async () => {
    if (!form.name.trim()) { Alert.alert('Error', `${t.name} ${t.required}`); return }
    if (!form.price || isNaN(parseFloat(form.price))) { Alert.alert('Error', `${t.price} ${t.required}`); return }
    setSaving(true)
    try {
      const formData = new FormData()
      formData.append('name',        form.name.trim())
      formData.append('type',        form.type)
      formData.append('price',       parseFloat(form.price))
      formData.append('status',      form.status)
      if (form.breed.trim())       formData.append('breed',       form.breed.trim())
      if (form.age.trim())         formData.append('age',         form.age.trim())
      if (form.weight)             formData.append('weight',      parseFloat(form.weight))
      if (form.description.trim()) formData.append('description', form.description.trim())
      if (photo) formData.append('photo', { uri: photo.uri, type: 'image/jpeg', name: 'photo.jpg' })

      if (editingId) {
        await updateAnimal(editingId, formData)
      } else {
        await addAnimal(formData)
      }
      setShowModal(false)
      fetchAnimals()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setSaving(false) }
  }

  const handleDelete = (animal) => {
    Alert.alert(t.deleteConfirm, animal.name, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.delete, style: 'destructive', onPress: async () => {
          try { await deleteAnimal(animal.id); fetchAnimals() }
          catch { Alert.alert('Error', 'Failed to delete') }
        },
      },
    ])
  }

  const handleStatusCycle = async (animal) => {
    const next = { AVAILABLE: 'SOLD', SOLD: 'DEAD', DEAD: 'AVAILABLE' }
    try {
      await updateAnimalJson(animal.id, { status: next[animal.status] })
      fetchAnimals()
    } catch { Alert.alert('Error', 'Failed to update status') }
  }

  const displayed = typeFilter ? animals.filter(a => a.type === typeFilter) : animals
  const available = animals.filter(a => a.status === 'AVAILABLE').length

  const typeLabel = (type) => {
    const map = { GOAT: t.goat, SHEEP: t.sheep, CHICKEN: t.chicken, HEN: t.hen }
    return map[type] || type
  }

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🐄 {t.animals}</Text>
          <Text style={s.headerSub}>{available} {t.available.toLowerCase()} / {animals.length} total</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={openAdd} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Type filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        style={s.filterScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}>
        <TouchableOpacity
          onPress={() => setTypeFilter('')}
          style={[s.filterBtn, typeFilter === '' && s.filterBtnActive]}>
          <Text style={[s.filterText, typeFilter === '' && s.filterTextActive]}>{t.all}</Text>
        </TouchableOpacity>
        {ANIMAL_TYPES.map(type => (
          <TouchableOpacity
            key={type}
            onPress={() => setTypeFilter(type)}
            style={[s.filterBtn, typeFilter === type && s.filterBtnActive]}>
            <Text style={[s.filterText, typeFilter === type && s.filterTextActive]}>
              {ANIMAL_EMOJI[type]} {typeLabel(type)}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* List */}
      <ScrollView
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}>
        {displayed.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>🐄</Text>
            <Text style={s.emptyText}>{t.noAnimals}</Text>
          </View>
        ) : displayed.map(animal => {
          const ss = STATUS_STYLE[animal.status] || STATUS_STYLE.AVAILABLE
          return (
            <View key={animal.id} style={s.card}>
              {animal.photoUrl && (
                <Image source={{ uri: animal.photoUrl }} style={s.animalPhoto} />
              )}
              <View style={s.cardTop}>
                <Text style={s.animalEmoji}>{ANIMAL_EMOJI[animal.type] || '🐾'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={s.animalName}>{animal.name}</Text>
                  <Text style={s.animalMeta}>
                    {typeLabel(animal.type)}
                    {animal.breed ? ` • ${animal.breed}` : ''}
                    {animal.age ? ` • ${animal.age}` : ''}
                  </Text>
                </View>
                <View style={s.cardRightCol}>
                  <Text style={s.animalPrice}>₹{animal.price}</Text>
                  {animal.weight != null && (
                    <Text style={s.animalWeight}>{animal.weight} kg</Text>
                  )}
                </View>
              </View>

              {animal.description ? (
                <Text style={s.animalDesc} numberOfLines={2}>{animal.description}</Text>
              ) : null}

              <View style={s.cardActions}>
                {/* Status badge — tap to cycle (manager only) */}
                <TouchableOpacity
                  onPress={() => isManager && handleStatusCycle(animal)}
                  style={[s.statusBadge, { backgroundColor: ss.bg }]}
                  disabled={!isManager}>
                  <Text style={[s.statusText, { color: ss.color }]}>
                    {animal.status === 'AVAILABLE' ? t.available
                      : animal.status === 'SOLD' ? 'Sold'
                      : 'Dead'}
                  </Text>
                </TouchableOpacity>

                {animal.status === 'AVAILABLE' && (
                  <TouchableOpacity
                    style={s.waAnimalBtn}
                    onPress={() => {
                      const parts = [
                        `Hi! I'm interested in ${animal.name}`,
                        `Type: ${typeLabel(animal.type)}${animal.breed ? ` (${animal.breed})` : ''}`,
                        animal.age ? `Age: ${animal.age}` : null,
                        animal.weight != null ? `Weight: ${animal.weight} kg` : null,
                        `Price: ₹${animal.price}`,
                        'Please confirm availability.',
                      ].filter(Boolean)
                      Linking.openURL(`https://wa.me/918897132032?text=${encodeURIComponent(parts.join('\n'))}`)
                    }}>
                    <Text style={s.waAnimalText}>💬 Inquire</Text>
                  </TouchableOpacity>
                )}

                {isManager && (
                  <>
                    <TouchableOpacity style={s.editBtn} onPress={() => openEdit(animal)}>
                      <Text style={s.editText}>✏️</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={s.deleteBtn} onPress={() => handleDelete(animal)}>
                      <Text style={s.deleteText}>🗑️</Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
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
              {editingId ? `✏️ ${t.edit}` : `🐄 ${t.addAnimal}`}
            </Text>
            <TouchableOpacity onPress={() => setShowModal(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={s.modalBody}>
            {/* Type selector */}
            <Text style={s.fieldLabel}>{t.category} *</Text>
            <View style={s.chipRow}>
              {ANIMAL_TYPES.map(type => (
                <TouchableOpacity
                  key={type}
                  onPress={() => setForm(f => ({ ...f, type }))}
                  style={[s.chip, form.type === type && s.chipActive]}>
                  <Text style={[s.chipText, form.type === type && s.chipTextActive]}>
                    {ANIMAL_EMOJI[type]} {typeLabel(type)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.fieldLabel}>{t.name} *</Text>
            <TextInput
              style={s.input}
              value={form.name}
              onChangeText={v => setForm(f => ({ ...f, name: v }))}
              placeholder="e.g. Lakshmi" placeholderTextColor="#9ca3af" />

            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Breed</Text>
                <TextInput
                  style={s.input}
                  value={form.breed}
                  onChangeText={v => setForm(f => ({ ...f, breed: v }))}
                  placeholder="e.g. Boer" placeholderTextColor="#9ca3af" />
              </View>
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={s.fieldLabel}>Age</Text>
                <TextInput
                  style={s.input}
                  value={form.age}
                  onChangeText={v => setForm(f => ({ ...f, age: v }))}
                  placeholder="e.g. 6 months" placeholderTextColor="#9ca3af" />
              </View>
            </View>

            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Text style={s.fieldLabel}>Weight (kg)</Text>
                <TextInput
                  style={s.input}
                  value={form.weight}
                  onChangeText={v => setForm(f => ({ ...f, weight: v }))}
                  placeholder="0.0" placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad" />
              </View>
              <View style={{ flex: 1, marginLeft: 8 }}>
                <Text style={s.fieldLabel}>{t.price} (₹) *</Text>
                <TextInput
                  style={s.input}
                  value={form.price}
                  onChangeText={v => setForm(f => ({ ...f, price: v }))}
                  placeholder="0" placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad" />
              </View>
            </View>

            <Text style={s.fieldLabel}>{t.description}</Text>
            <TextInput
              style={[s.input, { height: 72, textAlignVertical: 'top' }]}
              value={form.description}
              onChangeText={v => setForm(f => ({ ...f, description: v }))}
              placeholder="Optional notes" placeholderTextColor="#9ca3af"
              multiline />

            {/* Photo */}
            <Text style={s.fieldLabel}>{t.photo}</Text>
            <TouchableOpacity style={s.photoBtn} onPress={pickImage}>
              {photo ? (
                <Image source={{ uri: photo.uri }} style={s.photoPreview} />
              ) : existingPhotoUrl ? (
                <Image source={{ uri: existingPhotoUrl }} style={s.photoPreview} />
              ) : (
                <View style={s.photoPlaceholder}>
                  <Text style={{ fontSize: 32, marginBottom: 6 }}>📸</Text>
                  <Text style={{ fontSize: 13, color: '#9ca3af' }}>{t.tapToSelectPhoto}</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* Status (edit only) */}
            {editingId && (
              <>
                <Text style={s.fieldLabel}>Status</Text>
                <View style={s.chipRow}>
                  {['AVAILABLE', 'SOLD', 'DEAD'].map(st => (
                    <TouchableOpacity
                      key={st}
                      onPress={() => setForm(f => ({ ...f, status: st }))}
                      style={[s.chip,
                        form.status === st && {
                          backgroundColor: STATUS_STYLE[st].bg,
                          borderColor: STATUS_STYLE[st].color,
                        }]}>
                      <Text style={[s.chipText, form.status === st && { color: STATUS_STYLE[st].color }]}>
                        {st === 'AVAILABLE' ? t.available : st === 'SOLD' ? 'Sold' : 'Dead'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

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
  filterScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  filterBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  filterText: { fontSize: 12, fontWeight: '600', color: '#374151' },
  filterTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, elevation: 1, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 6 },
  animalEmoji: { fontSize: 36 },
  animalName: { fontSize: 16, fontWeight: '800', color: '#111827' },
  animalMeta: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  cardRightCol: { alignItems: 'flex-end' },
  animalPrice: { fontSize: 16, fontWeight: '800', color: '#166534' },
  animalWeight: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  animalDesc: { fontSize: 13, color: '#6b7280', marginBottom: 8 },
  cardActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  statusBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  statusText: { fontSize: 12, fontWeight: '700' },
  waAnimalBtn: { backgroundColor: '#dcfce7', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  waAnimalText: { fontSize: 12, color: '#166534', fontWeight: '700' },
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
  row: { flexDirection: 'row', marginBottom: 0 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  chipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  chipText: { fontSize: 13, color: '#374151' },
  chipTextActive: { color: '#fff' },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  animalPhoto: { width: '100%', height: 140, borderRadius: 10, marginBottom: 8, resizeMode: 'cover' },
  photoBtn: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, overflow: 'hidden', marginBottom: 14 },
  photoPlaceholder: { height: 120, alignItems: 'center', justifyContent: 'center' },
  photoPreview: { width: '100%', height: 140, resizeMode: 'cover' },
})
