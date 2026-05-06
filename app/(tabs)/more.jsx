import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router, useNavigation } from 'expo-router'
import { CommonActions } from '@react-navigation/native'
import { strings } from '../../lib/lang'

export default function MoreTab() {
  const navigation = useNavigation()
  const [user, setUser] = useState(null)
  const [lang, setLang] = useState('en')

  const t = strings[lang]

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    setUser(JSON.parse(userData))
  }

  const handleLogout = async () => {
    await SecureStore.deleteItemAsync('token')
    await SecureStore.deleteItemAsync('user')
    await SecureStore.deleteItemAsync('customerToken')
    await SecureStore.deleteItemAsync('customerUser')
    navigation.getParent()?.dispatch(
      CommonActions.reset({ index: 0, routes: [{ name: 'index' }] })
    )
  }

  const isOwner = user?.role === 'OWNER'
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)

  const ROLE_COLOR = { OWNER: '#7c3aed', MANAGER: '#1d4ed8', EMPLOYEE: '#166534' }
  const roleColor = ROLE_COLOR[user?.role] || '#166534'

  const sections = [
    {
      title: 'Daily',
      items: [
        { emoji: '✅', label: t.tasks, route: '/tasks', show: true },
        { emoji: '📋', label: t.attendance, route: '/attendance', show: isManager },
        { emoji: '👷', label: 'Staff', route: '/employees', show: isManager },
      ]
    },
    {
      title: 'Farm',
      items: [
        { emoji: '👥', label: t.customers, route: '/customers', show: isManager },
        { emoji: '🌾', label: t.inventory, route: '/inventory', show: isManager },
        { emoji: '🐄', label: t.animals, route: '/animals', show: isManager },
        { emoji: '💉', label: t.healthRecords, route: '/health', show: isManager },
        { emoji: '🚚', label: t.delivery, route: '/delivery', show: isManager },
        { emoji: '🔍', label: t.trackOrder, route: '/track', show: true },
      ]
    },
    {
      title: 'Finance',
      items: [
        { emoji: '💸', label: t.expenses, route: '/expenses', show: isManager },
        { emoji: '📊', label: t.reports, route: '/reports', show: isOwner },
      ]
    },
    {
      title: 'Customers',
      items: [
        { emoji: '📅', label: 'Animal Bookings', route: '/staffbookings', show: isManager },
        { emoji: '⭐', label: 'Reviews', route: '/staffreviews', show: isManager },
      ]
    },
    {
      title: 'App',
      items: [
        { emoji: '⚙️', label: 'Settings', route: '/settings', show: isOwner },
      ]
    },
  ]

  return (
    <ScrollView style={s.container}>
      {/* User card */}
      <View style={s.userCard}>
        <View style={[s.avatar, { backgroundColor: roleColor }]}>
          <Text style={s.avatarText}>{user?.name?.charAt(0)?.toUpperCase() || '?'}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={s.userName}>{user?.name}</Text>
          <Text style={s.userPhone}>{user?.phone}</Text>
          <View style={[s.roleBadge, { backgroundColor: roleColor }]}>
            <Text style={s.roleText}>{user?.role}</Text>
          </View>
        </View>
      </View>

      <View style={s.content}>
        {sections.map(section => {
          const visibleItems = section.items.filter(i => i.show)
          if (visibleItems.length === 0) return null
          return (
            <View key={section.title} style={s.section}>
              {visibleItems.map(item => (
                <TouchableOpacity
                  key={item.route}
                  style={s.menuItem}
                  onPress={() => router.push(item.route)}
                >
                  <Text style={s.menuEmoji}>{item.emoji}</Text>
                  <Text style={s.menuLabel}>{item.label}</Text>
                  <Text style={s.menuArrow}>›</Text>
                </TouchableOpacity>
              ))}
            </View>
          )
        })}

        {/* Language toggle */}
        <View style={s.section}>
          <TouchableOpacity
            style={s.menuItem}
            onPress={async () => {
              const next = lang === 'en' ? 'te' : 'en'
              setLang(next)
              await SecureStore.setItemAsync('lang', next)
            }}
          >
            <Text style={s.menuEmoji}>🌐</Text>
            <Text style={s.menuLabel}>Language / భాష</Text>
            <Text style={s.langValue}>{lang === 'en' ? 'English' : 'తెలుగు'}</Text>
            <Text style={s.menuArrow}>›</Text>
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity style={s.logoutBtn} onPress={handleLogout}>
          <Text style={s.logoutText}>🚪 {t.logout}</Text>
        </TouchableOpacity>

        <Text style={s.version}>KRUTHIK FARM v1.0</Text>
      </View>
    </ScrollView>
  )
}

const s = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0fdf4' },
  userCard: { backgroundColor: '#166534', paddingHorizontal: 20, paddingTop: 60, paddingBottom: 24, flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  userName: { color: '#fff', fontSize: 17, fontWeight: '700' },
  userPhone: { color: '#86efac', fontSize: 13, marginTop: 2 },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 20, marginTop: 6, opacity: 0.85 },
  roleText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  content: { padding: 16 },
  section: { backgroundColor: '#fff', borderRadius: 14, marginBottom: 12, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  menuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 15, borderBottomWidth: 1, borderBottomColor: '#f9fafb' },
  menuEmoji: { fontSize: 20, marginRight: 14, width: 28, textAlign: 'center' },
  menuLabel: { flex: 1, fontSize: 15, fontWeight: '600', color: '#111827' },
  menuArrow: { fontSize: 20, color: '#9ca3af', fontWeight: '300' },
  langValue: { fontSize: 13, color: '#6b7280', marginRight: 8 },
  logoutBtn: { backgroundColor: '#fee2e2', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 4, marginBottom: 12 },
  logoutText: { color: '#dc2626', fontSize: 15, fontWeight: '700' },
  version: { textAlign: 'center', color: '#9ca3af', fontSize: 12, marginBottom: 20 },
})
