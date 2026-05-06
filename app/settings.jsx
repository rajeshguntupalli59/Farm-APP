import { useState, useEffect } from 'react'
import {
  View, Text, ScrollView, TextInput, TouchableOpacity,
  StyleSheet, Alert, ActivityIndicator
} from 'react-native'
import { router } from 'expo-router'
import * as SecureStore from 'expo-secure-store'
import { getSettings, updateSettings } from './api'

export default function SettingsScreen() {
  const [form, setForm] = useState({ business_phone: '', whatsapp_number: '', upi_id: '', upi_name: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const init = async () => {
      const data = await SecureStore.getItemAsync('userData')
      if (!data) { router.replace('/'); return }
      const user = JSON.parse(data)
      if (user.role !== 'OWNER') { Alert.alert('Access Denied', 'Only the owner can access settings.'); router.back(); return }
      try {
        const res = await getSettings()
        setForm({ business_phone: res.data.business_phone, whatsapp_number: res.data.whatsapp_number, upi_id: res.data.upi_id, upi_name: res.data.upi_name })
      } catch { Alert.alert('Error', 'Could not load settings') }
      finally { setLoading(false) }
    }
    init()
  }, [])

  const handleSave = async () => {
    setSaving(true)
    try {
      await updateSettings(form)
      Alert.alert('Saved', 'Settings updated successfully.')
    } catch {
      Alert.alert('Error', 'Failed to save settings.')
    } finally { setSaving(false) }
  }

  if (loading) return (
    <View style={s.center}>
      <ActivityIndicator size="large" color="#166534" />
    </View>
  )

  return (
    <View style={s.root}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <Text style={s.headerTitle}>⚙️ Settings</Text>
      </View>

      <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 40 }}>
        <Text style={s.subtitle}>Changes apply immediately across the entire app.</Text>

        <View style={s.card}>

          <View style={s.field}>
            <Text style={s.label}>📞 Business Phone Number</Text>
            <Text style={s.hint}>Shown to customers for call button</Text>
            <TextInput style={s.input} value={form.business_phone}
              onChangeText={v => setForm(f => ({ ...f, business_phone: v }))}
              placeholder="e.g. 8897132032" keyboardType="phone-pad" />
          </View>

          <View style={s.field}>
            <Text style={s.label}>💬 WhatsApp Number</Text>
            <Text style={s.hint}>Include country code — no + or spaces (e.g. 918897132032)</Text>
            <TextInput style={s.input} value={form.whatsapp_number}
              onChangeText={v => setForm(f => ({ ...f, whatsapp_number: v }))}
              placeholder="e.g. 918897132032" keyboardType="phone-pad" />
          </View>

          <View style={s.field}>
            <Text style={s.label}>💳 UPI ID</Text>
            <Text style={s.hint}>Must be active before saving</Text>
            <TextInput style={s.input} value={form.upi_id}
              onChangeText={v => setForm(f => ({ ...f, upi_id: v }))}
              placeholder="e.g. 8897132032@sbi" autoCapitalize="none" />
          </View>

          <View style={s.field}>
            <Text style={s.label}>🏷️ UPI Display Name</Text>
            <Text style={s.hint}>Name shown on customer's payment screen</Text>
            <TextInput style={s.input} value={form.upi_name}
              onChangeText={v => setForm(f => ({ ...f, upi_name: v }))}
              placeholder="e.g. Kruthik Farm" />
          </View>

          <TouchableOpacity style={[s.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
            {saving ? <ActivityIndicator color="#fff" /> : <Text style={s.saveBtnText}>Save Changes</Text>}
          </TouchableOpacity>
        </View>

        <View style={s.warning}>
          <Text style={s.warningTitle}>⚠️ Before changing UPI ID</Text>
          <Text style={s.warningText}>Make sure the new UPI ID is active in your bank app before saving. Customers can't pay if it's wrong.</Text>
        </View>
      </ScrollView>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: { backgroundColor: '#166534', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 22, fontWeight: '600' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  scroll: { flex: 1, padding: 16 },
  subtitle: { fontSize: 13, color: '#6b7280', marginBottom: 16 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 16, elevation: 2, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4 },
  field: { marginBottom: 18 },
  label: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 2 },
  hint: { fontSize: 12, color: '#9ca3af', marginBottom: 6 },
  input: { borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 10, padding: 12, fontSize: 14, color: '#111827', backgroundColor: '#fafafa' },
  saveBtn: { backgroundColor: '#166534', borderRadius: 12, padding: 14, alignItems: 'center', marginTop: 8 },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  warning: { backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fcd34d', borderRadius: 12, padding: 14 },
  warningTitle: { fontWeight: '700', color: '#92400e', marginBottom: 4 },
  warningText: { fontSize: 13, color: '#78350f' },
})
