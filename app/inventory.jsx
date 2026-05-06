import { useState, useEffect } from 'react'
import { View, Text, ScrollView, StyleSheet, RefreshControl, TouchableOpacity, TextInput, Modal, Alert, KeyboardAvoidingView, Platform } from 'react-native'
import { router } from 'expo-router'
import { getInventory, addInventoryItem, updateInventoryStock } from './api'

const CATEGORIES = ['FEED', 'MEDICINE', 'EQUIPMENT']
const CATEGORY_EMOJI = { FEED: '🌾', MEDICINE: '💊', EQUIPMENT: '🔧' }

export default function InventoryScreen() {
  const [items, setItems] = useState([])
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState('')
  const [modalVisible, setModalVisible] = useState(false)
  const [adjustModal, setAdjustModal] = useState(null)
  const [adjustQty, setAdjustQty] = useState('')
  const [adjustNote, setAdjustNote] = useState('')
  const [form, setForm] = useState({ name: '', category: 'FEED', unit: 'KG', quantity: '', minQuantity: '', costPerUnit: '', supplier: '' })
  const [saving, setSaving] = useState(false)

  useEffect(() => { fetchInventory() }, [])

  const fetchInventory = async () => {
    try {
      const res = await getInventory()
      setItems(res.data.inventory || res.data.items || [])
    } catch (err) {
      if (err.response?.status === 401) { router.replace('/') }
    } finally {
      setRefreshing(false)
    }
  }

  const handleAdd = async () => {
    if (!form.name || !form.quantity || !form.costPerUnit || !form.minQuantity) {
      Alert.alert('Error', 'Name, quantity, min quantity and cost are required')
      return
    }
    try {
      setSaving(true)
      await addInventoryItem({
        name: form.name,
        category: form.category,
        unit: form.unit,
        quantity: parseFloat(form.quantity),
        minQuantity: parseFloat(form.minQuantity),
        costPerUnit: parseFloat(form.costPerUnit),
        supplier: form.supplier,
      })
      setModalVisible(false)
      setForm({ name: '', category: 'FEED', unit: 'KG', quantity: '', minQuantity: '', costPerUnit: '', supplier: '' })
      fetchInventory()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to add item')
    } finally {
      setSaving(false)
    }
  }

  const handleAdjust = async (action) => {
    if (!adjustQty || isNaN(parseFloat(adjustQty))) {
      Alert.alert('Error', 'Enter a valid quantity')
      return
    }
    try {
      await updateInventoryStock(adjustModal.id, { action, quantity: parseFloat(adjustQty), note: adjustNote })
      setAdjustModal(null)
      setAdjustQty('')
      setAdjustNote('')
      fetchInventory()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to update')
    }
  }

  const filtered = filter ? items.filter(i => i.category === filter) : items
  const lowStock = items.filter(i => i.quantity <= i.minQuantity)

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.container}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); fetchInventory() }} tintColor="#166534" />}
      >
        <View style={styles.header}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Inventory ({items.length})</Text>
          <TouchableOpacity onPress={() => setModalVisible(true)} style={styles.addBtn}>
            <Text style={styles.addText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {lowStock.length > 0 && (
          <View style={styles.alert}>
            <Text style={styles.alertText}>⚠️ {lowStock.length} item{lowStock.length > 1 ? 's' : ''} low on stock</Text>
          </View>
        )}

        <View style={styles.filterRow}>
          {['', ...CATEGORIES].map(cat => (
            <TouchableOpacity
              key={cat}
              onPress={() => setFilter(cat)}
              style={[styles.filterBtn, filter === cat && styles.filterBtnActive]}
            >
              <Text style={[styles.filterText, filter === cat && styles.filterTextActive]}>
                {cat ? `${CATEGORY_EMOJI[cat]} ${cat}` : 'All'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.content}>
          {filtered.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyEmoji}>📦</Text>
              <Text style={styles.emptyText}>No inventory items</Text>
            </View>
          ) : filtered.map(item => {
            const isLow = item.quantity <= item.minQuantity
            return (
              <View key={item.id} style={[styles.card, isLow && styles.cardLow]}>
                <View style={styles.cardTop}>
                  <View style={styles.cardLeft}>
                    <Text style={styles.itemEmoji}>{CATEGORY_EMOJI[item.category]}</Text>
                    <View>
                      <Text style={styles.itemName}>{item.name}</Text>
                      <Text style={styles.itemCat}>{item.category}</Text>
                      {item.supplier && <Text style={styles.itemSupplier}>📦 {item.supplier}</Text>}
                    </View>
                  </View>
                  <View style={styles.cardRight}>
                    <Text style={[styles.itemQty, isLow && { color: '#dc2626' }]}>
                      {item.quantity} {item.unit}
                    </Text>
                    {isLow && <Text style={styles.lowBadge}>LOW STOCK</Text>}
                    <Text style={styles.itemCost}>Rs.{item.costPerUnit}/{item.unit}</Text>
                  </View>
                </View>
                <View style={styles.cardBottom}>
                  <Text style={styles.minStock}>Min: {item.minQuantity} {item.unit}</Text>
                  <View style={styles.adjBtns}>
                    <TouchableOpacity style={styles.adjAdd} onPress={() => setAdjustModal({ ...item, adjAction: 'ADD' })}>
                      <Text style={styles.adjAddText}>+ Add Stock</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={styles.adjRemove} onPress={() => setAdjustModal({ ...item, adjAction: 'REMOVE' })}>
                      <Text style={styles.adjRemoveText}>- Use</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            )
          })}
        </View>
      </ScrollView>

      {/* Add Item Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'flex-end' }} keyboardShouldPersistTaps="handled">
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Add Inventory Item</Text>
            <TextInput style={styles.input} placeholder="Item Name *" placeholderTextColor="#9ca3af" value={form.name} onChangeText={v => setForm(f => ({ ...f, name: v }))} />
            <Text style={styles.fieldLabel}>Category</Text>
            <View style={styles.chipRow}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity key={cat} onPress={() => setForm(f => ({ ...f, category: cat }))} style={[styles.chip, form.category === cat && styles.chipActive]}>
                  <Text style={[styles.chipText, form.category === cat && styles.chipTextActive]}>{CATEGORY_EMOJI[cat]} {cat}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <Text style={styles.fieldLabel}>Unit</Text>
            <View style={styles.chipRow}>
              {['KG', 'Litre', 'Bag', 'Bottle', 'Piece'].map(u => (
                <TouchableOpacity key={u} onPress={() => setForm(f => ({ ...f, unit: u }))} style={[styles.chip, form.unit === u && styles.chipActive]}>
                  <Text style={[styles.chipText, form.unit === u && styles.chipTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.row}>
              <TextInput style={[styles.input, { flex: 1, marginRight: 6 }]} placeholder="Qty *" placeholderTextColor="#9ca3af" keyboardType="numeric" value={form.quantity} onChangeText={v => setForm(f => ({ ...f, quantity: v }))} />
              <TextInput style={[styles.input, { flex: 1 }]} placeholder="Min Qty *" placeholderTextColor="#9ca3af" keyboardType="numeric" value={form.minQuantity} onChangeText={v => setForm(f => ({ ...f, minQuantity: v }))} />
            </View>
            <TextInput style={styles.input} placeholder="Cost per unit (Rs.) *" placeholderTextColor="#9ca3af" keyboardType="numeric" value={form.costPerUnit} onChangeText={v => setForm(f => ({ ...f, costPerUnit: v }))} />
            <TextInput style={styles.input} placeholder="Supplier (optional)" placeholderTextColor="#9ca3af" value={form.supplier} onChangeText={v => setForm(f => ({ ...f, supplier: v }))} />
            <View style={styles.modalBtns}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalVisible(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleAdd} disabled={saving}>
                <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save'}</Text>
              </TouchableOpacity>
            </View>
          </View>
          </ScrollView>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Adjust Stock Modal */}
      {adjustModal && (
        <Modal visible={!!adjustModal} animationType="slide" transparent>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>
                {adjustModal.adjAction === 'ADD' ? '+ Add Stock' : '- Use Stock'}
              </Text>
              <Text style={styles.adjustItem}>{adjustModal.name} — current: {adjustModal.quantity} {adjustModal.unit}</Text>
              <TextInput style={styles.input} placeholder={`Quantity (${adjustModal.unit})`} placeholderTextColor="#9ca3af" keyboardType="numeric" value={adjustQty} onChangeText={setAdjustQty} autoFocus />
              <TextInput style={styles.input} placeholder="Note (optional)" placeholderTextColor="#9ca3af" value={adjustNote} onChangeText={setAdjustNote} />
              <View style={styles.modalBtns}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => { setAdjustModal(null); setAdjustQty(''); setAdjustNote('') }}>
                  <Text style={styles.cancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, { backgroundColor: adjustModal.adjAction === 'ADD' ? '#166534' : '#dc2626' }]}
                  onPress={() => handleAdjust(adjustModal.adjAction)}
                >
                  <Text style={styles.saveBtnText}>{adjustModal.adjAction === 'ADD' ? 'Add' : 'Use'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  container: { flex: 1 },
  header: { backgroundColor: '#166534', padding: 20, paddingTop: 60, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 16 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold', flex: 1 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  alert: { backgroundColor: '#fef3c7', borderLeftWidth: 4, borderLeftColor: '#f59e0b', padding: 12, marginHorizontal: 16, marginTop: 12, borderRadius: 8 },
  alertText: { color: '#92400e', fontWeight: '600' },
  filterRow: { flexDirection: 'row', padding: 12, gap: 8 },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db' },
  filterBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  filterText: { fontSize: 12, color: '#374151' },
  filterTextActive: { color: '#fff', fontWeight: '600' },
  content: { paddingHorizontal: 16, paddingBottom: 16 },
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 16, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardLow: { borderWidth: 1, borderColor: '#fca5a5' },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 },
  cardLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  itemEmoji: { fontSize: 28 },
  itemName: { fontSize: 15, fontWeight: 'bold', color: '#111827' },
  itemCat: { fontSize: 12, color: '#6b7280' },
  itemSupplier: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  cardRight: { alignItems: 'flex-end' },
  itemQty: { fontSize: 18, fontWeight: 'bold', color: '#166534' },
  lowBadge: { backgroundColor: '#fee2e2', color: '#dc2626', fontSize: 9, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 10, marginTop: 2 },
  itemCost: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  cardBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: '#f3f4f6', paddingTop: 10 },
  minStock: { fontSize: 12, color: '#9ca3af' },
  adjBtns: { flexDirection: 'row', gap: 8 },
  adjAdd: { backgroundColor: '#dcfce7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  adjAddText: { color: '#166534', fontSize: 12, fontWeight: '600' },
  adjRemove: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  adjRemoveText: { color: '#dc2626', fontSize: 12, fontWeight: '600' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 40 },
  modalTitle: { fontSize: 18, fontWeight: 'bold', color: '#14532d', marginBottom: 16 },
  adjustItem: { fontSize: 14, color: '#6b7280', marginBottom: 12 },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 4 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db' },
  chipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  chipText: { fontSize: 13, color: '#374151' },
  chipTextActive: { color: '#fff' },
  row: { flexDirection: 'row', marginBottom: 0 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827', marginBottom: 10 },
  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
})
