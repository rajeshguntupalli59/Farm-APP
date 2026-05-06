import { useState, useEffect, useRef } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform, ActivityIndicator, Alert
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { sendCustomerOtp, verifyCustomerOtp, savePushToken } from './api'
import axios from 'axios'
import * as Biometric from '../lib/biometric'
import { getPushToken } from '../lib/notifications'

const API_URL = 'http://192.168.0.16:5000/api'
const loginApi = (phone) => axios.post(`${API_URL}/customers/login`, { phone }, { timeout: 10000 })

const RESEND_WAIT = 30

export default function CustomerLoginScreen() {
  const [tab, setTab] = useState('login')
  const [step, setStep] = useState(1)
  const [form, setForm] = useState({ name: '', phone: '', address: '' })
  const [otp, setOtp] = useState('')
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState('')
  const [countdown, setCountdown] = useState(0)
  const timerRef = useRef(null)

  useEffect(() => {
    if (countdown <= 0) { clearInterval(timerRef.current); return }
    timerRef.current = setInterval(() => setCountdown(c => c - 1), 1000)
    return () => clearInterval(timerRef.current)
  }, [countdown])

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }))
  const switchTab = (t) => { setTab(t); setStep(1); setOtp(''); setInfo('') }

  const saveAndNavigate = async (token, customer) => {
    await SecureStore.setItemAsync('customerToken', token)
    await SecureStore.setItemAsync('customerUser', JSON.stringify(customer))
    // Register push token silently — won't throw if unavailable
    getPushToken().then(pt => { if (pt) savePushToken(pt).catch(() => {}) })
    // Offer biometric setup if device supports it
    const available = await Biometric.isAvailable()
    if (available) {
      const label = await Biometric.getBiometricLabel()
      Alert.alert(
        `Enable ${label}?`,
        `Next time you open the app, you can login with just your ${label} instead of entering your number.`,
        [
          {
            text: 'Enable',
            onPress: async () => {
              await Biometric.enableForCustomer(customer)
              router.replace('/customerportal')
            }
          },
          {
            text: 'Not now',
            style: 'cancel',
            onPress: () => router.replace('/customerportal')
          }
        ]
      )
    } else {
      router.replace('/customerportal')
    }
  }

  // LOGIN — phone only, no OTP
  const handleLogin = async () => {
    if (!form.phone.trim()) return Alert.alert('Required', 'Enter your phone number')
    setLoading(true)
    try {
      const res = await loginApi(form.phone.trim())
      await saveAndNavigate(res.data.token, res.data.customer)
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  // REGISTER step 1 — send OTP
  const handleSendOtp = async () => {
    if (!/^[6-9]\d{9}$/.test(form.phone.trim())) {
      return Alert.alert('Invalid Number', 'Enter a valid 10-digit Indian mobile number')
    }
    if (!form.name.trim()) return Alert.alert('Required', 'Please enter your name')
    setLoading(true)
    try {
      await sendCustomerOtp(form.phone.trim())
      setStep(2)
      setInfo(`OTP sent to ${form.phone}`)
      setCountdown(RESEND_WAIT)
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to send OTP. Try again.')
    } finally {
      setLoading(false)
    }
  }

  // REGISTER step 2 — verify OTP
  const handleVerify = async () => {
    if (otp.length !== 6) return Alert.alert('Invalid OTP', 'Please enter the 6-digit OTP')
    setLoading(true)
    try {
      const res = await verifyCustomerOtp({
        phone: form.phone.trim(), code: otp.trim(),
        name: form.name.trim(), address: form.address.trim()
      })
      await saveAndNavigate(res.data.token, res.data.customer)
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Invalid OTP. Try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleResend = async () => {
    if (countdown > 0) return
    setLoading(true)
    try {
      await sendCustomerOtp(form.phone.trim())
      setInfo('New OTP sent!')
      setCountdown(RESEND_WAIT)
      setOtp('')
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to resend.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <KeyboardAvoidingView style={s.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>← Back</Text>
        </TouchableOpacity>

        <View style={s.logoArea}>
          <Text style={s.logoEmoji}>🐐</Text>
          <Text style={s.logoTitle}>KRUTHIK FARM</Text>
          <Text style={s.logoSub}>కృతిక్ ఫార్మ్ · Customer Portal</Text>
        </View>

        <View style={s.tabs}>
          {['login', 'register'].map(t => (
            <TouchableOpacity key={t} style={[s.tab, tab === t && s.tabActive]} onPress={() => switchTab(t)}>
              <Text style={[s.tabText, tab === t && s.tabTextActive]}>
                {t === 'login' ? 'Login' : 'Create Account'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={s.form}>
          {/* LOGIN — phone only */}
          {tab === 'login' && (
            <>
              <Text style={s.label}>Phone Number</Text>
              <TextInput style={s.input} value={form.phone} onChangeText={v => set('phone', v)}
                placeholder="10-digit mobile number" placeholderTextColor="#9ca3af"
                keyboardType="phone-pad" maxLength={10} />
              <TouchableOpacity style={[s.btn, loading && s.btnDisabled]} onPress={handleLogin} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Login →</Text>}
              </TouchableOpacity>
            </>
          )}

          {/* REGISTER step 1 */}
          {tab === 'register' && step === 1 && (
            <>
              <Text style={s.label}>Full Name *</Text>
              <TextInput style={s.input} value={form.name} onChangeText={v => set('name', v)}
                placeholder="Your name" placeholderTextColor="#9ca3af" />

              <Text style={s.label}>Phone Number *</Text>
              <TextInput style={s.input} value={form.phone} onChangeText={v => set('phone', v)}
                placeholder="10-digit mobile number" placeholderTextColor="#9ca3af"
                keyboardType="phone-pad" maxLength={10} />

              <Text style={s.label}>Address (optional)</Text>
              <TextInput style={s.input} value={form.address} onChangeText={v => set('address', v)}
                placeholder="Village / town" placeholderTextColor="#9ca3af" />

              <TouchableOpacity style={[s.btn, loading && s.btnDisabled]} onPress={handleSendOtp} disabled={loading}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Get OTP to Verify →</Text>}
              </TouchableOpacity>
            </>
          )}

          {/* REGISTER step 2 — OTP */}
          {tab === 'register' && step === 2 && (
            <>
              <View style={s.otpHeader}>
                <Text style={s.otpEmoji}>📱</Text>
                <Text style={s.otpTitle}>Verify your number</Text>
                <Text style={s.otpSub}>
                  OTP sent to <Text style={{ fontWeight: '700', color: '#111827' }}>{form.phone}</Text>
                </Text>
                <TouchableOpacity onPress={() => { setStep(1); setOtp('') }}>
                  <Text style={s.changeLink}>Change number</Text>
                </TouchableOpacity>
              </View>

              {info ? (
                <View style={s.otpBanner}>
                  <Text style={s.otpBannerText}>✅ {info}</Text>
                </View>
              ) : null}

              <TextInput style={s.otpInput} value={otp}
                onChangeText={v => setOtp(v.replace(/\D/g, '').slice(0, 6))}
                placeholder="- - - - - -" placeholderTextColor="#d1d5db"
                keyboardType="number-pad" maxLength={6} autoFocus />

              <Text style={s.devHint}>💡 Dev mode: use OTP 123456</Text>

              <TouchableOpacity
                style={[s.btn, (loading || otp.length !== 6) && s.btnDisabled]}
                onPress={handleVerify} disabled={loading || otp.length !== 6}>
                {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.btnText}>Verify & Create Account</Text>}
              </TouchableOpacity>

              <TouchableOpacity style={s.resendBtn} onPress={handleResend} disabled={countdown > 0 || loading}>
                <Text style={[s.resendText, countdown > 0 && { color: '#9ca3af' }]}>
                  {countdown > 0 ? `Resend OTP in ${countdown}s` : 'Resend OTP'}
                </Text>
              </TouchableOpacity>
            </>
          )}
        </View>

        <Text style={s.help}>
          Need help? Call <Text style={{ color: '#166534', fontWeight: '700' }}>8897132032</Text>
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  scroll: { flexGrow: 1, padding: 24, paddingTop: 60 },
  backBtn: { marginBottom: 8 },
  backText: { color: '#166534', fontSize: 15, fontWeight: '600' },
  logoArea: { alignItems: 'center', marginBottom: 28, marginTop: 8 },
  logoEmoji: { fontSize: 52, marginBottom: 8 },
  logoTitle: { fontSize: 24, fontWeight: '800', color: '#14532d' },
  logoSub: { fontSize: 13, color: '#4ade80', marginTop: 2 },
  tabs: { flexDirection: 'row', backgroundColor: '#fff', borderRadius: 14, padding: 4, marginBottom: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  tab: { flex: 1, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  tabActive: { backgroundColor: '#166534' },
  tabText: { fontSize: 14, fontWeight: '600', color: '#6b7280' },
  tabTextActive: { color: '#fff' },
  form: { backgroundColor: '#fff', borderRadius: 16, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 14, fontSize: 15, color: '#111827' },
  btn: { backgroundColor: '#166534', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 20 },
  btnDisabled: { opacity: 0.55 },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  otpHeader: { alignItems: 'center', marginBottom: 16 },
  otpEmoji: { fontSize: 36, marginBottom: 8 },
  otpTitle: { fontSize: 18, fontWeight: '800', color: '#111827' },
  otpSub: { fontSize: 14, color: '#6b7280', marginTop: 4, textAlign: 'center' },
  changeLink: { color: '#166534', fontSize: 13, fontWeight: '600', marginTop: 6, textDecorationLine: 'underline' },
  otpInput: { backgroundColor: '#f9fafb', borderWidth: 2, borderColor: '#166534', borderRadius: 12, padding: 16, fontSize: 28, fontWeight: '800', color: '#111827', textAlign: 'center', letterSpacing: 8, marginBottom: 4 },
  infoText: { color: '#166534', fontSize: 13, textAlign: 'center' },
  otpBanner: { backgroundColor: '#dcfce7', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, marginBottom: 12, borderLeftWidth: 3, borderLeftColor: '#16a34a' },
  otpBannerText: { color: '#166534', fontWeight: '700', fontSize: 14 },
  devHint: { fontSize: 11, color: '#9ca3af', textAlign: 'center', marginBottom: 4 },
  resendBtn: { marginTop: 14, alignItems: 'center', padding: 8 },
  resendText: { fontSize: 14, color: '#166534', fontWeight: '600' },
  help: { textAlign: 'center', color: '#9ca3af', fontSize: 13, marginTop: 24 },
})
