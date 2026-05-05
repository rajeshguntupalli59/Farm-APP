import { useState, useEffect, useCallback } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, Linking, RefreshControl,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import {
  getShipments, createShipment, updateShipment,
  getDeliveryPartners, addDeliveryPartner, updateDeliveryPartner, deleteDeliveryPartner,
  getOrders,
} from './api'

// ─── Status colours ──────────────────────────────────────────────────────────
const STATUS_STYLE = {
  PREPARING:        { bg: '#fef3c7', color: '#d97706' },
  DISPATCHED:       { bg: '#dbeafe', color: '#1d4ed8' },
  OUT_FOR_DELIVERY: { bg: '#ffedd5', color: '#ea580c' },
  DELIVERED:        { bg: '#dcfce7', color: '#166534' },
  FAILED:           { bg: '#fee2e2', color: '#dc2626' },
  RETURNED:         { bg: '#f3f4f6', color: '#374151' },
}

const VEHICLE_OPTIONS = [
  { value: 'BIKE',  emoji: '🏍️' },
  { value: 'AUTO',  emoji: '🛺' },
  { value: 'VAN',   emoji: '🚐' },
  { value: 'CYCLE', emoji: '🚲' },
]

const STATUS_FILTERS = ['ALL', 'PREPARING', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED']

const BLANK_SHIPMENT = {
  orderId: '',
  address: '',
  pincode: '',
  paymentType: 'PREPAID',
  codAmount: '',
  partnerId: '',
  estimatedDelivery: '',
}

const BLANK_PARTNER = { name: '', phone: '', vehicleType: 'BIKE', areas: '' }

// ─── Helpers ─────────────────────────────────────────────────────────────────
const statusLabel = (status, t) => {
  const map = {
    PREPARING: t.preparing,
    DISPATCHED: t.dispatched,
    OUT_FOR_DELIVERY: t.outForDelivery,
    DELIVERED: t.delivered,
    FAILED: t.failed,
    RETURNED: t.returned,
  }
  return map[status] || status
}

export default function DeliveryScreen() {
  const [lang, setLang] = useState('en')
  const [user, setUser] = useState(null)

  // tab: 'shipments' | 'partners'
  const [tab, setTab] = useState('shipments')

  // shipments state
  const [shipments, setShipments] = useState([])
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [refreshing, setRefreshing] = useState(false)

  // create-shipment modal
  const [showCreate, setShowCreate] = useState(false)
  const [orders, setOrders] = useState([])
  const [shipForm, setShipForm] = useState(BLANK_SHIPMENT)
  const [saving, setSaving] = useState(false)

  // assign-dispatch modal
  const [showAssign, setShowAssign] = useState(null) // shipment object
  const [assignPartnerId, setAssignPartnerId] = useState('')

  // partners state
  const [partners, setPartners] = useState([])
  const [showPartnerModal, setShowPartnerModal] = useState(false)
  const [editingPartner, setEditingPartner] = useState(null) // null = add, object = edit
  const [partnerForm, setPartnerForm] = useState(BLANK_PARTNER)
  const [partnerSaving, setPartnerSaving] = useState(false)

  const t = strings[lang]

  // ── Init ──────────────────────────────────────────────────────────────────
  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const u = JSON.parse(userData)
    if (!['OWNER', 'MANAGER'].includes(u.role)) { router.replace('/'); return }
    setUser(u)
    fetchShipments()
    fetchPartners()
  }

  // ── Shipments ─────────────────────────────────────────────────────────────
  const fetchShipments = async () => {
    try {
      const res = await getShipments()
      setShipments(res.data.shipments || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    if (tab === 'shipments') fetchShipments()
    else fetchPartners()
  }, [tab])

  const handleStatusUpdate = async (id, status, extra = {}) => {
    try {
      await updateShipment(id, { status, ...extra })
      fetchShipments()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to update')
    }
  }

  const handleAssignDispatch = async () => {
    if (!showAssign) return
    setSaving(true)
    try {
      await updateShipment(showAssign.id, {
        status: 'DISPATCHED',
        deliveryPartnerId: assignPartnerId ? parseInt(assignPartnerId) : undefined,
      })
      setShowAssign(null)
      setAssignPartnerId('')
      fetchShipments()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed')
    } finally { setSaving(false) }
  }

  const openCreateShipment = async () => {
    try {
      const res = await getOrders({ status: 'CONFIRMED' })
      setOrders(res.data.orders || [])
    } catch {}
    setShipForm(BLANK_SHIPMENT)
    setShowCreate(true)
  }

  const handleCreateShipment = async () => {
    if (!shipForm.orderId) { Alert.alert('Error', 'Select an order'); return }
    if (!shipForm.address) { Alert.alert('Error', 'Enter delivery address'); return }
    setSaving(true)
    try {
      await createShipment({
        orderId: parseInt(shipForm.orderId),
        deliveryAddress: shipForm.address,
        deliveryPincode: shipForm.pincode || undefined,
        paymentType: shipForm.paymentType,
        codAmount: shipForm.codAmount ? parseFloat(shipForm.codAmount) : undefined,
        deliveryPartnerId: shipForm.partnerId ? parseInt(shipForm.partnerId) : undefined,
        estimatedDelivery: shipForm.estimatedDelivery || undefined,
      })
      setShowCreate(false)
      setShipForm(BLANK_SHIPMENT)
      fetchShipments()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to create shipment')
    } finally { setSaving(false) }
  }

  const openWhatsApp = (phone, trackingCode, status) => {
    const msg = `Hello! Your Kruthik Farm order (Tracking: ${trackingCode}) is now ${status}. Thank you!`
    Linking.openURL(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`)
  }

  const filtered = statusFilter === 'ALL'
    ? shipments
    : shipments.filter(s => s.status === statusFilter)

  // ── Partners ──────────────────────────────────────────────────────────────
  const fetchPartners = async () => {
    try {
      const res = await getDeliveryPartners()
      setPartners(res.data.partners || [])
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false) }
  }

  const openAddPartner = () => {
    setEditingPartner(null)
    setPartnerForm(BLANK_PARTNER)
    setShowPartnerModal(true)
  }

  const openEditPartner = (p) => {
    setEditingPartner(p)
    setPartnerForm({
      name: p.name,
      phone: p.phone,
      vehicleType: p.vehicle || 'BIKE',
      areas: (p.areas || []).join(', '),
    })
    setShowPartnerModal(true)
  }

  const handleSavePartner = async () => {
    if (!partnerForm.name || !partnerForm.phone) {
      Alert.alert('Error', 'Name and phone are required')
      return
    }
    setPartnerSaving(true)
    const payload = {
      name: partnerForm.name,
      phone: partnerForm.phone,
      vehicle: partnerForm.vehicleType,
      areas: partnerForm.areas ? partnerForm.areas.split(',').map(a => a.trim()).filter(Boolean) : [],
    }
    try {
      if (editingPartner) {
        await updateDeliveryPartner(editingPartner.id, payload)
      } else {
        await addDeliveryPartner(payload)
      }
      setShowPartnerModal(false)
      fetchPartners()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save')
    } finally { setPartnerSaving(false) }
  }

  const handleDeletePartner = (p) => {
    Alert.alert(
      'Delete Partner',
      `Remove ${p.name}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive', onPress: async () => {
            try { await deleteDeliveryPartner(p.id); fetchPartners() } catch {
              Alert.alert('Error', 'Failed to delete')
            }
          }
        },
      ]
    )
  }

  const togglePartnerAvailable = async (p) => {
    try {
      await updateDeliveryPartner(p.id, { isAvailable: !p.isAvailable })
      fetchPartners()
    } catch {}
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🚚 {t.delivery}</Text>
          <Text style={s.headerSub}>
            {tab === 'shipments'
              ? `${filtered.length} ${t.shipments.toLowerCase()}`
              : `${partners.length} ${t.deliveryPartners.toLowerCase()}`}
          </Text>
        </View>
        {tab === 'shipments' && (
          <TouchableOpacity onPress={openCreateShipment} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
        {tab === 'partners' && (
          <TouchableOpacity onPress={openAddPartner} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Top tabs */}
      <View style={s.tabBar}>
        <TouchableOpacity
          style={[s.tabBtn, tab === 'shipments' && s.tabBtnActive]}
          onPress={() => setTab('shipments')}
        >
          <Text style={[s.tabText, tab === 'shipments' && s.tabTextActive]}>
            📦 {t.shipments}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[s.tabBtn, tab === 'partners' && s.tabBtnActive]}
          onPress={() => setTab('partners')}
        >
          <Text style={[s.tabText, tab === 'partners' && s.tabTextActive]}>
            🧑‍🚀 {t.deliveryPartners}
          </Text>
        </TouchableOpacity>
      </View>

      {/* ── SHIPMENTS TAB ── */}
      {tab === 'shipments' && (
        <>
          {/* Status filter chips */}
          <ScrollView
            horizontal showsHorizontalScrollIndicator={false}
            style={s.filterScroll}
            contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 8 }}
          >
            {STATUS_FILTERS.map(st => (
              <TouchableOpacity
                key={st}
                onPress={() => setStatusFilter(st)}
                style={[s.filterBtn, statusFilter === st && s.filterBtnActive]}
              >
                <Text style={[s.filterText, statusFilter === st && s.filterTextActive]}>
                  {st === 'ALL' ? t.all : statusLabel(st, t)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView
            style={s.list}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />
            }
          >
            {filtered.length === 0 ? (
              <View style={s.empty}>
                <Text style={s.emptyEmoji}>🚚</Text>
                <Text style={s.emptyText}>{t.noShipments}</Text>
              </View>
            ) : (
              filtered.map(ship => {
                const ss = STATUS_STYLE[ship.status] || STATUS_STYLE.PREPARING
                const isCOD = ship.paymentType === 'COD'
                const phone = ship.order?.customer?.phone || ''
                return (
                  <View key={ship.id} style={s.card}>
                    {/* Row 1: tracking + status */}
                    <View style={s.cardTop}>
                      <Text style={s.tracking}>{ship.trackingCode || `#${ship.id}`}</Text>
                      <View style={[s.badge, { backgroundColor: ss.bg }]}>
                        <Text style={[s.badgeText, { color: ss.color }]}>
                          {statusLabel(ship.status, t)}
                        </Text>
                      </View>
                    </View>

                    {/* Customer */}
                    <View style={s.infoRow}>
                      <Text style={s.infoLabel}>👤</Text>
                      <Text style={s.infoVal}>
                        {ship.order?.customer?.name || '—'}
                      </Text>
                      {phone ? (
                        <TouchableOpacity onPress={() => Linking.openURL(`tel:${phone}`)}>
                          <Text style={s.phoneLink}> 📞 {phone}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>

                    {/* Product + qty */}
                    {(ship.order?.items || []).slice(0, 2).map((item, i) => (
                      <View key={i} style={s.infoRow}>
                        <Text style={s.infoLabel}>🛍️</Text>
                        <Text style={s.infoVal}>
                          {item.product?.name || item.animal?.name || '—'} × {item.quantity}
                        </Text>
                      </View>
                    ))}

                    {/* Address */}
                    <View style={s.infoRow}>
                      <Text style={s.infoLabel}>📍</Text>
                      <Text style={[s.infoVal, { flex: 1 }]} numberOfLines={2}>
                        {ship.address}{ship.pincode ? ` - ${ship.pincode}` : ''}
                      </Text>
                    </View>

                    {/* Partner */}
                    <View style={s.infoRow}>
                      <Text style={s.infoLabel}>🧑‍🚀</Text>
                      <Text style={s.infoVal}>
                        {ship.partner?.name || 'Unassigned'}
                      </Text>
                      {/* Payment badge */}
                      <View style={[s.badge, { backgroundColor: isCOD ? '#fef3c7' : '#dcfce7', marginLeft: 8 }]}>
                        <Text style={[s.badgeText, { color: isCOD ? '#d97706' : '#166534' }]}>
                          {ship.paymentType}
                        </Text>
                      </View>
                    </View>

                    {/* COD row */}
                    {isCOD && (
                      <View style={s.infoRow}>
                        <Text style={s.infoLabel}>💵</Text>
                        <Text style={s.infoVal}>
                          {t.codAmount}: ₹{ship.codAmount ?? 0}
                          {'  '}
                          {ship.codCollected
                            ? <Text style={{ color: '#166534' }}>✓ {t.codCollected}</Text>
                            : <Text style={{ color: '#d97706' }}>Pending</Text>}
                        </Text>
                      </View>
                    )}

                    {/* Action buttons */}
                    <View style={s.cardActions}>
                      {ship.status === 'PREPARING' && (
                        <TouchableOpacity
                          style={[s.actionBtn, { backgroundColor: '#dbeafe' }]}
                          onPress={() => { setShowAssign(ship); setAssignPartnerId(ship.partnerId?.toString() || '') }}
                        >
                          <Text style={[s.actionText, { color: '#1d4ed8' }]}>
                            🚀 {t.assignPartner} & {t.markDispatched}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {ship.status === 'DISPATCHED' && (
                        <TouchableOpacity
                          style={[s.actionBtn, { backgroundColor: '#ffedd5' }]}
                          onPress={() => handleStatusUpdate(ship.id, 'OUT_FOR_DELIVERY')}
                        >
                          <Text style={[s.actionText, { color: '#ea580c' }]}>
                            🏃 {t.outForDelivery}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {ship.status === 'OUT_FOR_DELIVERY' && (
                        <>
                          <TouchableOpacity
                            style={[s.actionBtn, { backgroundColor: '#dcfce7' }]}
                            onPress={() => handleStatusUpdate(ship.id, 'DELIVERED')}
                          >
                            <Text style={[s.actionText, { color: '#166534' }]}>✓ {t.markDelivered}</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={[s.actionBtn, { backgroundColor: '#fee2e2' }]}
                            onPress={() => handleStatusUpdate(ship.id, 'FAILED')}
                          >
                            <Text style={[s.actionText, { color: '#dc2626' }]}>✕ {t.failed}</Text>
                          </TouchableOpacity>
                        </>
                      )}

                      {ship.status === 'DELIVERED' && isCOD && !ship.codCollected && (
                        <TouchableOpacity
                          style={[s.actionBtn, { backgroundColor: '#fef3c7' }]}
                          onPress={() => handleStatusUpdate(ship.id, 'DELIVERED', { codCollected: true })}
                        >
                          <Text style={[s.actionText, { color: '#d97706' }]}>💵 Mark COD Collected</Text>
                        </TouchableOpacity>
                      )}

                      {/* WhatsApp share */}
                      {phone ? (
                        <TouchableOpacity
                          style={[s.actionBtn, { backgroundColor: '#f0fdf4', marginLeft: 'auto' }]}
                          onPress={() => openWhatsApp(phone, ship.trackingCode || ship.id, ship.status)}
                        >
                          <Text style={[s.actionText, { color: '#166534' }]}>💬</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>
                )
              })
            )}
            <View style={{ height: 80 }} />
          </ScrollView>
        </>
      )}

      {/* ── PARTNERS TAB ── */}
      {tab === 'partners' && (
        <ScrollView
          style={s.list}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />
          }
        >
          {partners.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.emptyEmoji}>🧑‍🚀</Text>
              <Text style={s.emptyText}>No delivery partners yet</Text>
            </View>
          ) : (
            partners.map(p => {
              const vehicle = VEHICLE_OPTIONS.find(v => v.value === p.vehicle) || VEHICLE_OPTIONS[0]
              return (
                <View key={p.id} style={s.card}>
                  <View style={s.cardTop}>
                    <View style={{ flex: 1 }}>
                      <Text style={s.tracking}>{p.name}</Text>
                      <TouchableOpacity onPress={() => Linking.openURL(`tel:${p.phone}`)}>
                        <Text style={s.phoneLink}>📞 {p.phone}</Text>
                      </TouchableOpacity>
                    </View>
                    <Text style={{ fontSize: 28 }}>{vehicle.emoji}</Text>
                  </View>

                  {/* Vehicle type */}
                  <View style={s.infoRow}>
                    <Text style={s.infoLabel}>{vehicle.emoji}</Text>
                    <Text style={s.infoVal}>{p.vehicleType}</Text>
                  </View>

                  {/* Areas */}
                  {(p.areas || []).length > 0 && (
                    <View style={[s.infoRow, { flexWrap: 'wrap', gap: 6 }]}>
                      <Text style={s.infoLabel}>📌</Text>
                      {(p.areas || []).map((area, i) => (
                        <View key={i} style={s.areaChip}>
                          <Text style={s.areaChipText}>{area}</Text>
                        </View>
                      ))}
                    </View>
                  )}

                  <View style={s.cardActions}>
                    {/* Available toggle */}
                    <TouchableOpacity
                      style={[s.actionBtn, { backgroundColor: p.isAvailable ? '#dcfce7' : '#f3f4f6' }]}
                      onPress={() => togglePartnerAvailable(p)}
                    >
                      <Text style={[s.actionText, { color: p.isAvailable ? '#166534' : '#6b7280' }]}>
                        {p.isAvailable ? '● Available' : '○ Unavailable'}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.actionBtn, { backgroundColor: '#dbeafe' }]}
                      onPress={() => openEditPartner(p)}
                    >
                      <Text style={[s.actionText, { color: '#1d4ed8' }]}>{t.edit}</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.actionBtn, { backgroundColor: '#fee2e2' }]}
                      onPress={() => handleDeletePartner(p)}
                    >
                      <Text style={[s.actionText, { color: '#dc2626' }]}>🗑️</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )
            })
          )}
          <View style={{ height: 80 }} />
        </ScrollView>
      )}

      {/* ── MODAL: Create Shipment ── */}
      <Modal visible={showCreate} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalWrap}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>📦 New Shipment</Text>
            <TouchableOpacity onPress={() => setShowCreate(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
            <Text style={s.fieldLabel}>Order * (Confirmed orders)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              {orders.length === 0
                ? <Text style={s.emptyText}>No confirmed orders</Text>
                : orders.map(o => (
                  <TouchableOpacity
                    key={o.id}
                    onPress={() => setShipForm(f => ({ ...f, orderId: o.id.toString() }))}
                    style={[s.chip, shipForm.orderId === o.id.toString() && s.chipActive]}
                  >
                    <Text style={[s.chipText, shipForm.orderId === o.id.toString() && s.chipTextActive]}>
                      #{o.id} – {o.customer?.name}
                    </Text>
                  </TouchableOpacity>
                ))
              }
            </ScrollView>

            <Text style={s.fieldLabel}>{t.deliveryAddress} *</Text>
            <TextInput
              style={[s.input, { height: 72, textAlignVertical: 'top' }]}
              value={shipForm.address}
              onChangeText={v => setShipForm(f => ({ ...f, address: v }))}
              placeholder="Full delivery address"
              placeholderTextColor="#9ca3af"
              multiline
            />

            <Text style={s.fieldLabel}>Pincode</Text>
            <TextInput
              style={s.input}
              value={shipForm.pincode}
              onChangeText={v => setShipForm(f => ({ ...f, pincode: v }))}
              placeholder="e.g. 500001"
              placeholderTextColor="#9ca3af"
              keyboardType="number-pad"
            />

            <Text style={s.fieldLabel}>Payment Type</Text>
            <View style={s.row}>
              {['PREPAID', 'COD'].map(pt => (
                <TouchableOpacity
                  key={pt}
                  onPress={() => setShipForm(f => ({ ...f, paymentType: pt }))}
                  style={[s.priorityBtn, shipForm.paymentType === pt && {
                    backgroundColor: pt === 'COD' ? '#fef3c7' : '#dcfce7',
                    borderColor: pt === 'COD' ? '#d97706' : '#166534',
                  }]}
                >
                  <Text style={[s.priorityText, shipForm.paymentType === pt && {
                    color: pt === 'COD' ? '#d97706' : '#166534',
                  }]}>
                    {pt}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {shipForm.paymentType === 'COD' && (
              <>
                <Text style={s.fieldLabel}>{t.codAmount} (₹)</Text>
                <TextInput
                  style={s.input}
                  value={shipForm.codAmount}
                  onChangeText={v => setShipForm(f => ({ ...f, codAmount: v }))}
                  placeholder="e.g. 500"
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                />
              </>
            )}

            <Text style={s.fieldLabel}>{t.assignPartner} (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                onPress={() => setShipForm(f => ({ ...f, partnerId: '' }))}
                style={[s.chip, shipForm.partnerId === '' && s.chipActive]}
              >
                <Text style={[s.chipText, shipForm.partnerId === '' && s.chipTextActive]}>None</Text>
              </TouchableOpacity>
              {partners.map(p => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setShipForm(f => ({ ...f, partnerId: p.id.toString() }))}
                  style={[s.chip, shipForm.partnerId === p.id.toString() && s.chipActive]}
                >
                  <Text style={[s.chipText, shipForm.partnerId === p.id.toString() && s.chipTextActive]}>
                    {p.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={s.fieldLabel}>Est. Delivery Date (optional)</Text>
            <TextInput
              style={s.input}
              value={shipForm.estimatedDelivery}
              onChangeText={v => setShipForm(f => ({ ...f, estimatedDelivery: v }))}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#9ca3af"
            />

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowCreate(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.saveBtn, saving && { opacity: 0.6 }]}
                onPress={handleCreateShipment}
                disabled={saving}
              >
                <Text style={s.saveBtnText}>{saving ? t.saving : t.save}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── MODAL: Assign & Dispatch ── */}
      <Modal visible={!!showAssign} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalWrap}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>🚀 {t.assignPartner} & {t.markDispatched}</Text>
            <TouchableOpacity onPress={() => setShowAssign(null)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
            <Text style={s.fieldLabel}>{t.assignPartner} (optional)</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}
              contentContainerStyle={{ gap: 8 }}>
              <TouchableOpacity
                onPress={() => setAssignPartnerId('')}
                style={[s.chip, assignPartnerId === '' && s.chipActive]}
              >
                <Text style={[s.chipText, assignPartnerId === '' && s.chipTextActive]}>None</Text>
              </TouchableOpacity>
              {partners.map(p => (
                <TouchableOpacity
                  key={p.id}
                  onPress={() => setAssignPartnerId(p.id.toString())}
                  style={[s.chip, assignPartnerId === p.id.toString() && s.chipActive]}
                >
                  <Text style={[s.chipText, assignPartnerId === p.id.toString() && s.chipTextActive]}>
                    {p.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowAssign(null)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.saveBtn, saving && { opacity: 0.6 }]}
                onPress={handleAssignDispatch}
                disabled={saving}
              >
                <Text style={s.saveBtnText}>{saving ? t.saving : `🚀 ${t.markDispatched}`}</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* ── MODAL: Add / Edit Partner ── */}
      <Modal visible={showPartnerModal} animationType="slide" presentationStyle="pageSheet">
        <View style={s.modalWrap}>
          <View style={s.modalHeader}>
            <Text style={s.modalTitle}>
              🧑‍🚀 {editingPartner ? t.edit : t.add} Partner
            </Text>
            <TouchableOpacity onPress={() => setShowPartnerModal(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 20 }}>
            <Text style={s.fieldLabel}>{t.name} *</Text>
            <TextInput
              style={s.input}
              value={partnerForm.name}
              onChangeText={v => setPartnerForm(f => ({ ...f, name: v }))}
              placeholder="Partner name"
              placeholderTextColor="#9ca3af"
            />

            <Text style={s.fieldLabel}>{t.phone} *</Text>
            <TextInput
              style={s.input}
              value={partnerForm.phone}
              onChangeText={v => setPartnerForm(f => ({ ...f, phone: v }))}
              placeholder="e.g. 91XXXXXXXXXX"
              placeholderTextColor="#9ca3af"
              keyboardType="phone-pad"
            />

            <Text style={s.fieldLabel}>Vehicle</Text>
            <View style={[s.row, { flexWrap: 'wrap' }]}>
              {VEHICLE_OPTIONS.map(v => (
                <TouchableOpacity
                  key={v.value}
                  onPress={() => setPartnerForm(f => ({ ...f, vehicleType: v.value }))}
                  style={[
                    s.priorityBtn,
                    { minWidth: 72 },
                    partnerForm.vehicleType === v.value && {
                      backgroundColor: '#dbeafe', borderColor: '#1d4ed8',
                    }
                  ]}
                >
                  <Text style={{ fontSize: 22 }}>{v.emoji}</Text>
                  <Text style={[s.priorityText, partnerForm.vehicleType === v.value && { color: '#1d4ed8' }]}>
                    {v.value}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={s.fieldLabel}>Service Areas (comma-separated)</Text>
            <TextInput
              style={s.input}
              value={partnerForm.areas}
              onChangeText={v => setPartnerForm(f => ({ ...f, areas: v }))}
              placeholder="e.g. Hyderabad, Secunderabad"
              placeholderTextColor="#9ca3af"
            />

            <View style={s.modalBtns}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowPartnerModal(false)}>
                <Text style={s.cancelText}>{t.cancel}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.saveBtn, partnerSaving && { opacity: 0.6 }]}
                onPress={handleSavePartner}
                disabled={partnerSaving}
              >
                <Text style={s.saveBtnText}>{partnerSaving ? t.saving : t.save}</Text>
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
  header: {
    backgroundColor: '#166534',
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },

  // Tab bar
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
  },
  tabBtn: { flex: 1, paddingVertical: 12, alignItems: 'center' },
  tabBtnActive: { borderBottomWidth: 2, borderBottomColor: '#166534' },
  tabText: { fontSize: 13, fontWeight: '600', color: '#6b7280' },
  tabTextActive: { color: '#166534' },

  // Filter chips
  filterScroll: { maxHeight: 52, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6' },
  filterBtnActive: { backgroundColor: '#166534' },
  filterText: { fontSize: 11, color: '#374151', fontWeight: '600' },
  filterTextActive: { color: '#fff' },

  // List / cards
  list: { flex: 1, padding: 12 },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },

  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },

  tracking: { fontSize: 15, fontWeight: '800', color: '#111827', fontVariant: ['tabular-nums'] },

  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },

  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  infoLabel: { fontSize: 13, width: 22, textAlign: 'center' },
  infoVal: { fontSize: 13, color: '#374151', marginLeft: 4 },
  phoneLink: { fontSize: 13, color: '#1d4ed8' },

  areaChip: { backgroundColor: '#f0fdf4', borderRadius: 20, paddingHorizontal: 10, paddingVertical: 3, borderWidth: 1, borderColor: '#86efac' },
  areaChipText: { fontSize: 11, color: '#166534', fontWeight: '600' },

  cardActions: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, alignItems: 'center' },
  actionText: { fontSize: 12, fontWeight: '600' },

  // Modal
  modalWrap: { flex: 1, backgroundColor: '#fff' },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalClose: { fontSize: 22, color: '#9ca3af' },

  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#111827',
    marginBottom: 12,
  },
  chip: {
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20,
    backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#d1d5db',
  },
  chipActive: { backgroundColor: '#166534', borderColor: '#166534' },
  chipText: { fontSize: 13, color: '#374151' },
  chipTextActive: { color: '#fff' },

  row: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  priorityBtn: {
    flex: 1, padding: 9, borderRadius: 8,
    borderWidth: 1, borderColor: '#d1d5db',
    alignItems: 'center', backgroundColor: '#f9fafb',
  },
  priorityText: { fontSize: 13, fontWeight: '600', color: '#374151' },

  modalBtns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  cancelBtn: { flex: 1, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#d1d5db', alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: { flex: 1, backgroundColor: '#166534', padding: 14, borderRadius: 10, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
