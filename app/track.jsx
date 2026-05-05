import { useState, useEffect } from 'react'
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator, StyleSheet, Linking } from 'react-native'
import { router, useLocalSearchParams } from 'expo-router'
import { trackShipmentPublic } from './api'

const STATUS_META = {
  PREPARING:        { emoji: '📦', label: 'Preparing',         color: '#f59e0b' },
  DISPATCHED:       { emoji: '🚚', label: 'Dispatched',        color: '#3b82f6' },
  OUT_FOR_DELIVERY: { emoji: '🛵', label: 'Out for Delivery',  color: '#8b5cf6' },
  DELIVERED:        { emoji: '✅', label: 'Delivered',          color: '#16a34a' },
  FAILED:           { emoji: '❌', label: 'Failed',             color: '#dc2626' },
  RETURNED:         { emoji: '↩️', label: 'Returned',           color: '#9ca3af' },
}

const STEPS = ['PREPARING', 'DISPATCHED', 'OUT_FOR_DELIVERY', 'DELIVERED']

const VEHICLE_EMOJI = { BIKE: '🏍️', AUTO: '🛺', CAR: '🚗', TRUCK: '🚛', CYCLE: '🚲' }

function fmt(dt) {
  if (!dt) return null
  return new Date(dt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
}

export default function TrackScreen() {
  const params = useLocalSearchParams()
  const [code, setCode] = useState(params.code ? String(params.code).toUpperCase() : '')
  const [shipment, setShipment] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (params.code) handleTrackCode(String(params.code).toUpperCase())
  }, [])

  const handleTrackCode = async (trackingCode) => {
    const trimmed = trackingCode.trim().toUpperCase()
    if (!trimmed) return
    setCode(trimmed)
    setLoading(true)
    setError('')
    setShipment(null)
    try {
      const res = await trackShipmentPublic(trimmed)
      setShipment(res.data.shipment)
    } catch (err) {
      setError(err.response?.status === 404
        ? 'Tracking code not found. Please check and try again.'
        : 'Could not fetch tracking info. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleTrack = () => handleTrackCode(code)

  const meta = shipment ? (STATUS_META[shipment.status] || STATUS_META.PREPARING) : null
  const stepIndex = shipment ? STEPS.indexOf(shipment.status) : -1

  return (
    <ScrollView style={s.container} keyboardShouldPersistTaps="handled">
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>📦 Track Order</Text>
        <Text style={s.headerSub}>Enter your tracking code below</Text>
        <View style={s.searchRow}>
          <TextInput
            style={s.input}
            value={code}
            onChangeText={t => setCode(t.toUpperCase())}
            placeholder="e.g. PBA1B2C3"
            placeholderTextColor="#86efac"
            autoCapitalize="characters"
            returnKeyType="search"
            onSubmitEditing={handleTrack}
          />
          <TouchableOpacity style={s.trackBtn} onPress={handleTrack} disabled={loading}>
            <Text style={s.trackBtnText}>Track</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={s.content}>
        {loading && (
          <View style={s.center}>
            <ActivityIndicator size="large" color="#166534" />
            <Text style={s.loadingText}>Looking up your shipment…</Text>
          </View>
        )}

        {!!error && (
          <View style={s.errorBox}>
            <Text style={s.errorText}>{error}</Text>
          </View>
        )}

        {!loading && shipment && meta && (
          <>
            {/* Status badge */}
            <View style={[s.statusCard, { borderColor: meta.color }]}>
              <Text style={s.statusEmoji}>{meta.emoji}</Text>
              <View style={{ flex: 1 }}>
                <Text style={[s.statusLabel, { color: meta.color }]}>{meta.label}</Text>
                <Text style={s.trackingCodeText}>{shipment.trackingCode}</Text>
              </View>
            </View>

            {/* Progress steps */}
            {!['FAILED', 'RETURNED'].includes(shipment.status) && (
              <View style={s.card}>
                <Text style={s.cardTitle}>PROGRESS</Text>
                <View style={s.stepsRow}>
                  {STEPS.map((step, i) => {
                    const m = STATUS_META[step]
                    const done = stepIndex >= i
                    const current = stepIndex === i
                    return (
                      <View key={step} style={s.stepCol}>
                        {i < STEPS.length - 1 && (
                          <View style={[s.stepLine, { backgroundColor: stepIndex > i ? '#16a34a' : '#e5e7eb' }]} />
                        )}
                        <View style={[s.stepDot, {
                          backgroundColor: done ? (current ? meta.color : '#16a34a') : '#e5e7eb',
                          borderWidth: current ? 3 : 0,
                          borderColor: current ? meta.color : 'transparent',
                        }]}>
                          <Text style={{ fontSize: 14 }}>{done ? m.emoji : ''}</Text>
                        </View>
                        <Text style={[s.stepLabel, { color: done ? (current ? meta.color : '#16a34a') : '#9ca3af' }]}>
                          {m.label}
                        </Text>
                      </View>
                    )
                  })}
                </View>
              </View>
            )}

            {/* Order details */}
            {shipment.order && (
              <View style={s.card}>
                <Text style={s.cardTitle}>ORDER DETAILS</Text>
                <Row label="Product" value={shipment.order.product?.name} />
                <Row label="Customer" value={shipment.order.customer?.name} />
                <Row label="Quantity" value={`${shipment.order.quantity} ${shipment.order.product?.unit || ''}`} />
                <Row label="Amount" value={`₹${shipment.order.totalPrice}`} />
                <Row label="Payment" value={
                  shipment.paymentType === 'COD'
                    ? `COD — ₹${shipment.codAmount}${shipment.codCollected ? ' (Collected)' : ''}`
                    : 'Prepaid'
                } />
                {shipment.deliveryAddress && <Row label="Address" value={shipment.deliveryAddress} />}
                {shipment.estimatedDelivery && (
                  <Row label="Est. Delivery" value={fmt(shipment.estimatedDelivery)} highlight />
                )}
              </View>
            )}

            {/* Timeline */}
            <View style={s.card}>
              <Text style={s.cardTitle}>TIMELINE</Text>
              {[
                { label: 'Order Placed', time: shipment.order?.createdAt },
                { label: 'Shipment Created', time: shipment.createdAt },
                { label: 'Picked Up', time: shipment.pickedAt },
                { label: 'Delivered', time: shipment.deliveredAt },
              ].filter(t => t.time).map((t, i) => (
                <View key={i} style={s.timelineRow}>
                  <View style={s.timelineDot} />
                  <View>
                    <Text style={s.timelineLabel}>{t.label}</Text>
                    <Text style={s.timelineTime}>{fmt(t.time)}</Text>
                  </View>
                </View>
              ))}
            </View>

            {/* Delivery partner */}
            {shipment.deliveryPartner && (
              <View style={s.card}>
                <Text style={s.cardTitle}>DELIVERY PARTNER</Text>
                <View style={s.partnerRow}>
                  <Text style={s.partnerVehicle}>
                    {VEHICLE_EMOJI[shipment.deliveryPartner.vehicle] || '🚚'}
                  </Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.partnerName}>{shipment.deliveryPartner.name}</Text>
                    <Text style={s.partnerVehicleLabel}>{shipment.deliveryPartner.vehicle}</Text>
                  </View>
                  {shipment.deliveryPartner.phone && (
                    <TouchableOpacity
                      style={s.callBtn}
                      onPress={() => Linking.openURL(`tel:${shipment.deliveryPartner.phone}`)}
                    >
                      <Text style={s.callBtnText}>📞 Call</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            )}
          </>
        )}

        {!loading && !shipment && !error && (
          <View style={s.emptyState}>
            <Text style={{ fontSize: 64 }}>📦</Text>
            <Text style={s.emptyTitle}>Track your order</Text>
            <Text style={s.emptySubtitle}>Enter the tracking code you received in your order confirmation</Text>
          </View>
        )}
      </View>
    </ScrollView>
  )
}

function Row({ label, value, highlight }) {
  if (!value) return null
  return (
    <View style={s.row}>
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={[s.rowValue, highlight && { color: '#16a34a' }]}>{value}</Text>
    </View>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', padding: 20, paddingTop: 60 },
  backBtn: { marginBottom: 12 },
  backText: { color: '#86efac', fontSize: 14, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 22, fontWeight: '900', marginBottom: 4 },
  headerSub: { color: '#86efac', fontSize: 13, marginBottom: 16 },
  searchRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.15)', borderRadius: 10,
    padding: 12, color: '#fff', fontSize: 16, fontWeight: '700', letterSpacing: 1,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)'
  },
  trackBtn: { backgroundColor: '#22c55e', borderRadius: 10, padding: 12, justifyContent: 'center' },
  trackBtnText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  content: { padding: 16 },
  center: { alignItems: 'center', padding: 40 },
  loadingText: { marginTop: 12, color: '#6b7280', fontSize: 14 },
  errorBox: { backgroundColor: '#fef2f2', borderWidth: 1, borderColor: '#fecaca', borderRadius: 12, padding: 16 },
  errorText: { color: '#dc2626', fontWeight: '600', fontSize: 14 },
  statusCard: {
    backgroundColor: '#fff', borderWidth: 2, borderRadius: 16,
    padding: 16, marginBottom: 12, flexDirection: 'row', alignItems: 'center', gap: 14
  },
  statusEmoji: { fontSize: 42 },
  statusLabel: { fontSize: 20, fontWeight: '900' },
  trackingCodeText: { fontSize: 13, color: '#6b7280', marginTop: 2, fontFamily: 'monospace', letterSpacing: 1 },
  card: {
    backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2
  },
  cardTitle: { fontSize: 11, fontWeight: '700', color: '#9ca3af', letterSpacing: 0.5, marginBottom: 12 },
  stepsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  stepCol: { flex: 1, alignItems: 'center', position: 'relative' },
  stepLine: {
    position: 'absolute', top: 20, left: '50%', right: '-50%', height: 3, zIndex: 0
  },
  stepDot: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 6, zIndex: 1 },
  stepLabel: { fontSize: 9, fontWeight: '600', textAlign: 'center', lineHeight: 13 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  rowLabel: { fontSize: 13, color: '#6b7280', flexShrink: 0 },
  rowValue: { fontSize: 13, fontWeight: '600', color: '#111827', textAlign: 'right', flex: 1, marginLeft: 8 },
  timelineRow: { flexDirection: 'row', gap: 12, marginBottom: 10, alignItems: 'flex-start' },
  timelineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#16a34a', marginTop: 4 },
  timelineLabel: { fontSize: 13, fontWeight: '700', color: '#111827' },
  timelineTime: { fontSize: 12, color: '#9ca3af', marginTop: 2 },
  partnerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  partnerVehicle: { fontSize: 32 },
  partnerName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  partnerVehicleLabel: { fontSize: 12, color: '#6b7280' },
  callBtn: { backgroundColor: '#166534', borderRadius: 8, padding: 10 },
  callBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  emptyState: { alignItems: 'center', padding: 40, gap: 8 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#374151', marginTop: 8 },
  emptySubtitle: { fontSize: 14, color: '#9ca3af', textAlign: 'center', lineHeight: 20 },
})
