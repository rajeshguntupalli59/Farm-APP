import { useState, useCallback, useRef } from 'react'
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, RefreshControl, Image, ActivityIndicator } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router, useFocusEffect } from 'expo-router'
import { getProducts, getCategories } from '../api'
import { strings } from '../../lib/lang'

export default function ProductsTab() {
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [search, setSearch] = useState('')
  const [catFilter, setCatFilter] = useState('')
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [loading, setLoading] = useState(true)

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  const mountedRef = useRef(false)
  useFocusEffect(useCallback(() => {
    if (!mountedRef.current) { mountedRef.current = true; init() }
    else { fetchData() }
  }, []))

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
      const [prodRes, catRes] = await Promise.all([getProducts(), getCategories()])
      setProducts(prodRes.data.products || [])
      setCategories((catRes.data.categories || []).filter(c => !c.parentId))
    } catch (err) {
      if (err.response?.status === 401) { await SecureStore.deleteItemAsync('token'); router.replace('/') }
    } finally { setRefreshing(false); setLoading(false) }
  }

  const onRefresh = useCallback(() => { setRefreshing(true); fetchData() }, [])

  const filtered = products.filter(p => {
    const matchCat = !catFilter || p.category?.id?.toString() === catFilter || p.category?.parentId?.toString() === catFilter
    const q = search.toLowerCase()
    const matchSearch = !search || p.name.toLowerCase().includes(q) || (p.nameTelugu || '').includes(q)
    return matchCat && matchSearch
  })

  return (
    <View style={s.root}>
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>📦 {t.products}</Text>
          <Text style={s.headerSub}>{filtered.length} items</Text>
        </View>
        {isManager && (
          <TouchableOpacity onPress={() => router.push('/addproduct')} style={s.addBtn}>
            <Text style={s.addText}>+ {t.add}</Text>
          </TouchableOpacity>
        )}
      </View>

      <View style={s.searchRow}>
        <TextInput
          style={s.searchInput}
          placeholder={t.search}
          placeholderTextColor="#9ca3af"
          value={search}
          onChangeText={setSearch}
        />
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.catScroll}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 6, gap: 8 }}
      >
        {[{ id: '', name: t.all, emoji: '🔹' }, ...categories].map(cat => {
          const key = cat.id?.toString() || ''
          return (
            <TouchableOpacity
              key={key}
              onPress={() => setCatFilter(key)}
              style={[s.catBtn, catFilter === key && s.catBtnActive]}
            >
              <Text style={[s.catText, catFilter === key && s.catTextActive]}>
                {cat.emoji} {cat.name}
              </Text>
            </TouchableOpacity>
          )
        })}
      </ScrollView>

      <ScrollView
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
      >
        {loading ? (
          <View style={s.loadingBox}><ActivityIndicator size="large" color="#166534" /></View>
        ) : filtered.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>📦</Text>
            <Text style={s.emptyText}>{t.noProducts}</Text>
            {isManager && (
              <TouchableOpacity onPress={() => router.push('/addproduct')} style={s.emptyBtn}>
                <Text style={s.emptyBtnText}>+ {t.addProduct}</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : filtered.map(p => (
          <View key={p.id} style={s.card}>
            {p.photoUrl ? (
              <Image source={{ uri: p.photoUrl }} style={s.photo} />
            ) : (
              <View style={s.photoPlaceholder}>
                <Text style={s.photoEmoji}>{p.category?.emoji || '📦'}</Text>
              </View>
            )}
            <View style={s.info}>
              <View style={s.infoTop}>
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{lang === 'te' && p.nameTelugu ? p.nameTelugu : p.name}</Text>
                  {lang === 'te' && p.nameTelugu && <Text style={s.nameSecondary}>{p.name}</Text>}
                  <Text style={s.catLabel}>{p.category?.emoji} {p.category?.name}</Text>
                </View>
                <View style={[s.badge, { backgroundColor: p.isAvailable ? '#dcfce7' : '#fee2e2' }]}>
                  <Text style={[s.badgeText, { color: p.isAvailable ? '#166534' : '#dc2626' }]}>
                    {p.isAvailable ? t.available : t.unavailable}
                  </Text>
                </View>
              </View>
              <View style={s.priceRow}>
                <Text style={s.price}>₹{p.price}/{p.unit}</Text>
                <Text style={s.stock}>{t.stock}: {p.stock} {p.unit}</Text>
              </View>
              {p.description ? <Text style={s.desc} numberOfLines={2}>{p.description}</Text> : null}
              {isManager && (
                <TouchableOpacity
                  style={s.editBtn}
                  onPress={() => router.push({ pathname: '/addproduct', params: { productId: p.id } })}
                >
                  <Text style={s.editBtnText}>✏️ {t.edit}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}
        <View style={{ height: 20 }} />
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  addBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  searchRow: { padding: 12, paddingBottom: 0 },
  searchInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: '#111827' },
  catScroll: { maxHeight: 48 },
  catBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db' },
  catBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  catText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  catTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  loadingBox: { paddingVertical: 60, alignItems: 'center' },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af', marginBottom: 16 },
  emptyBtn: { backgroundColor: '#166534', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 8 },
  emptyBtnText: { color: '#fff', fontWeight: '700' },
  card: { backgroundColor: '#fff', borderRadius: 12, marginBottom: 12, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  photo: { width: '100%', height: 160, resizeMode: 'cover' },
  photoPlaceholder: { width: '100%', height: 120, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' },
  photoEmoji: { fontSize: 48 },
  info: { padding: 12 },
  infoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  name: { fontSize: 16, fontWeight: '700', color: '#111827' },
  nameSecondary: { fontSize: 12, color: '#6b7280', marginTop: 1 },
  catLabel: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  badgeText: { fontSize: 10, fontWeight: '700' },
  priceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  price: { fontSize: 17, fontWeight: '800', color: '#166534' },
  stock: { fontSize: 12, color: '#6b7280' },
  desc: { fontSize: 12, color: '#9ca3af', marginTop: 4, marginBottom: 6 },
  editBtn: { backgroundColor: '#dbeafe', paddingVertical: 8, borderRadius: 8, alignItems: 'center', marginTop: 6 },
  editBtnText: { color: '#1d4ed8', fontSize: 13, fontWeight: '600' },
})
