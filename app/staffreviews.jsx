import { useState, useCallback } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Alert, ActivityIndicator,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { getAllReviews, hideReview, restoreReview } from './api'

export default function StaffReviewsScreen() {
  const [reviews, setReviews] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [filter, setFilter] = useState('ALL') // 'ALL' | 'VISIBLE' | 'HIDDEN'

  useFocusEffect(useCallback(() => {
    checkAuth()
  }, []))

  const checkAuth = async () => {
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const user = JSON.parse(userData)
    if (!['OWNER', 'MANAGER'].includes(user.role)) { router.back(); return }
    fetchReviews()
  }

  const fetchReviews = async () => {
    try {
      const res = await getAllReviews()
      setReviews(res.data.reviews || [])
    } catch {
    } finally { setLoading(false); setRefreshing(false) }
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchReviews()
  }, [])

  const handleHide = (review) => {
    Alert.alert('Hide Review', `Hide this ${review.rating}⭐ review by ${review.customer?.name}?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Hide', style: 'destructive',
        onPress: async () => {
          try {
            await hideReview(review.id)
            setReviews(prev => prev.map(r => r.id === review.id ? { ...r, isVisible: false } : r))
          } catch (err) {
            Alert.alert('Error', err.response?.data?.message || 'Failed to hide review')
          }
        },
      },
    ])
  }

  const handleRestore = async (review) => {
    try {
      await restoreReview(review.id)
      setReviews(prev => prev.map(r => r.id === review.id ? { ...r, isVisible: true } : r))
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to restore review')
    }
  }

  const visibleCount = reviews.filter(r => r.isVisible).length
  const hiddenCount = reviews.filter(r => !r.isVisible).length
  const avgRating = visibleCount > 0
    ? (reviews.filter(r => r.isVisible).reduce((s, r) => s + r.rating, 0) / visibleCount).toFixed(1)
    : '—'

  const filteredReviews = filter === 'ALL'
    ? reviews
    : filter === 'VISIBLE'
    ? reviews.filter(r => r.isVisible)
    : reviews.filter(r => !r.isVisible)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.canGoBack() ? router.back() : router.replace('/(tabs)/more')} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>⭐ Customer Reviews</Text>
          <Text style={s.headerSub}>
            {visibleCount} visible · {hiddenCount} hidden · Avg {avgRating} ⭐
          </Text>
        </View>
      </View>

      {/* Filter tabs */}
      <View style={s.filterRow}>
        {[
          { key: 'ALL',     label: `All (${reviews.length})` },
          { key: 'VISIBLE', label: `Visible (${visibleCount})` },
          { key: 'HIDDEN',  label: `Hidden (${hiddenCount})` },
        ].map(f => (
          <TouchableOpacity
            key={f.key}
            onPress={() => setFilter(f.key)}
            style={[s.filterBtn, filter === f.key && s.filterBtnActive]}
          >
            <Text style={[s.filterText, filter === f.key && s.filterTextActive]}>{f.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator size="large" color="#166534" />
        </View>
      ) : (
        <ScrollView
          style={s.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
        >
          {filteredReviews.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.emptyEmoji}>⭐</Text>
              <Text style={s.emptyText}>No reviews to show</Text>
            </View>
          ) : filteredReviews.map(review => (
            <View
              key={review.id}
              style={[s.card, !review.isVisible && s.cardHidden]}
            >
              {/* Product + hidden badge */}
              <View style={s.cardTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.productName}>
                    {review.product?.category?.emoji || '📦'} {review.product?.name}
                  </Text>
                  <Text style={s.customerName}>
                    By {review.customer?.name || review.customer?.phone || 'Customer'}
                  </Text>
                </View>
                {!review.isVisible && (
                  <View style={s.hiddenBadge}>
                    <Text style={s.hiddenBadgeText}>Hidden</Text>
                  </View>
                )}
              </View>

              {/* Stars */}
              <Text style={s.stars}>
                {'⭐'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}
                <Text style={s.ratingNum}>  {review.rating}/5</Text>
              </Text>

              {/* Comment */}
              {review.comment ? (
                <Text style={s.comment}>"{review.comment}"</Text>
              ) : null}

              {/* Date + actions */}
              <View style={s.cardFooter}>
                <Text style={s.dateText}>
                  {new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                </Text>
                {review.isVisible ? (
                  <TouchableOpacity style={s.hideBtn} onPress={() => handleHide(review)}>
                    <Text style={s.hideBtnText}>🚫 Hide</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity style={s.restoreBtn} onPress={() => handleRestore(review)}>
                    <Text style={s.restoreBtnText}>✓ Restore</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
          <View style={{ height: 30 }} />
        </ScrollView>
      )}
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
  filterRow: { backgroundColor: '#fff', flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8, gap: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  filterBtn: { flex: 1, paddingVertical: 7, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb', alignItems: 'center' },
  filterBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  filterText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  filterTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 60 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  cardHidden: { opacity: 0.7, borderColor: '#fecaca', borderWidth: 1 },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 8 },
  productName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  customerName: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  hiddenBadge: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  hiddenBadgeText: { fontSize: 11, color: '#dc2626', fontWeight: '700' },
  stars: { fontSize: 20, marginBottom: 8, letterSpacing: 1 },
  ratingNum: { fontSize: 13, color: '#9ca3af' },
  comment: { fontSize: 14, color: '#374151', fontStyle: 'italic', marginBottom: 10 },
  cardFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 10, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  dateText: { fontSize: 12, color: '#9ca3af' },
  hideBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  hideBtnText: { fontSize: 12, color: '#dc2626', fontWeight: '700' },
  restoreBtn: { backgroundColor: '#dcfce7', paddingHorizontal: 14, paddingVertical: 6, borderRadius: 8 },
  restoreBtnText: { fontSize: 12, color: '#166534', fontWeight: '700' },
})
