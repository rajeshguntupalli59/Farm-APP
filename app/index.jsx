import { useEffect, useState, useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ActivityIndicator, ScrollView, KeyboardAvoidingView, Platform
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { login, forgotPassword, resetPassword, saveStaffPushToken } from './api'
import { getPushToken } from '../lib/notifications'
import { strings } from '../lib/lang'
import axios from 'axios'
import * as Biometric from '../lib/biometric'

const API_URL = 'http://192.168.0.16:5000/api'
const setupOwnerApi = (data) => axios.post(`${API_URL}/auth/setup-owner`, data)

const getGreeting = () => {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

const BG_ICONS = [
  // left strip
  { icon: '🐐', top: 60,   left: 4,   size: 50, rotate: '-15deg' },
  { icon: '🌱', top: 130,  left: 20,  size: 28, rotate: '10deg'  },
  { icon: '🐓', top: 200,  left: 0,   size: 38, rotate: '-8deg'  },
  { icon: '🥕', top: 270,  left: 18,  size: 32, rotate: '20deg'  },
  { icon: '🐑', top: 340,  left: 0,   size: 44, rotate: '8deg'   },
  { icon: '🌽', top: 410,  left: 14,  size: 40, rotate: '-20deg' },
  { icon: '🐄', top: 480,  left: 0,   size: 48, rotate: '5deg'   },
  { icon: '🥬', top: 550,  left: 18,  size: 34, rotate: '-15deg' },
  { icon: '🐇', top: 620,  left: 0,   size: 38, rotate: '-10deg' },
  { icon: '🍅', top: 690,  left: 14,  size: 32, rotate: '14deg'  },
  { icon: '🐔', top: 760,  left: 0,   size: 40, rotate: '-5deg'  },
  { icon: '🥦', top: 830,  left: 18,  size: 36, rotate: '18deg'  },
  // right strip
  { icon: '🐑', top: 60,   right: 4,  size: 44, rotate: '12deg'  },
  { icon: '🍃', top: 130,  right: 20, size: 28, rotate: '-15deg' },
  { icon: '🥕', top: 200,  right: 0,  size: 34, rotate: '20deg'  },
  { icon: '🐐', top: 270,  right: 6,  size: 50, rotate: '-10deg' },
  { icon: '🫑', top: 340,  right: 18, size: 32, rotate: '-18deg' },
  { icon: '🐓', top: 410,  right: 0,  size: 40, rotate: '8deg'   },
  { icon: '🍆', top: 480,  right: 14, size: 36, rotate: '-8deg'  },
  { icon: '🐄', top: 550,  right: 0,  size: 48, rotate: '6deg'   },
  { icon: '🌿', top: 620,  right: 18, size: 30, rotate: '15deg'  },
  { icon: '🐇', top: 690,  right: 0,  size: 38, rotate: '-12deg' },
  { icon: '🥑', top: 760,  right: 14, size: 32, rotate: '20deg'  },
  { icon: '🌾', top: 830,  right: 0,  size: 44, rotate: '-6deg'  },
  // top & bottom
  { icon: '🥚', top: 20,   left: 100, size: 26, rotate: '-10deg' },
  { icon: '🌻', top: 20,   left: 200, size: 30, rotate: '8deg'   },
  { icon: '🍋', top: 20,   right: 100,size: 26, rotate: '12deg'  },
  { icon: '🐾', top: 900,  left: 80,  size: 24, rotate: '0deg'   },
  { icon: '🌻', top: 900,  left: 180, size: 30, rotate: '8deg'   },
  { icon: '🍋', top: 900,  right: 80, size: 26, rotate: '-8deg'  },
]

// SCREEN: 'welcome' | 'staffLogin' | 'ownerSetup' | 'forgotPassword' | 'resetPassword'
export default function WelcomeScreen() {
  const [screen, setScreen] = useState('welcome')
  const [checking, setChecking] = useState(true)
  const [lang, setLang] = useState('en')
  const [biometricCustomer, setBiometricCustomer] = useState(null)
  const [biometricLabel, setBiometricLabel] = useState('Biometric')
  const [greeting] = useState(getGreeting())

  // Staff login fields
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  // Owner setup fields
  const [setupForm, setSetupForm] = useState({ name: '', phone: '', password: '', confirm: '' })

  // Forgot / reset password fields
  const [resetPhone, setResetPhone] = useState('')
  const [resetOtp, setResetOtp] = useState('')
  const [resetNewPass, setResetNewPass] = useState('')
  const [resetConfirm, setResetConfirm] = useState('')
  const [resetCountdown, setResetCountdown] = useState(0)
  const timerRef = useRef(null)

  useEffect(() => {
    if (resetCountdown <= 0) { clearInterval(timerRef.current); return }
    timerRef.current = setInterval(() => setResetCountdown(c => c - 1), 1000)
    return () => clearInterval(timerRef.current)
  }, [resetCountdown])

  const t = strings[lang]

  useFocusEffect(useCallback(() => { init() }, []))

  const init = async () => {
    if (screen !== 'welcome') return
    setChecking(true)
    try {
      const savedLang = await SecureStore.getItemAsync('lang')
      if (savedLang) setLang(savedLang)

      // Already logged in as staff?
      const staffToken = await SecureStore.getItemAsync('token')
      if (staffToken) { router.replace('/(tabs)'); return }

      // Already logged in as customer?
      const custToken = await SecureStore.getItemAsync('customerToken')
      if (custToken) { router.replace('/customerportal'); return }

      // Check for biometric-enabled customer (not currently logged in but was before)
      const bioCustomer = await Biometric.getBiometricCustomer()
      if (bioCustomer) {
        setBiometricCustomer(bioCustomer)
        const label = await Biometric.getBiometricLabel()
        setBiometricLabel(label)
      }
    } catch {}
    finally { setChecking(false) }
  }

  const handleBiometricLogin = async () => {
    const success = await Biometric.authenticate(`Login as ${biometricCustomer.name}`)
    if (success) {
      router.replace('/customerportal')
    }
  }

  const toggleLang = async () => {
    const next = lang === 'en' ? 'te' : 'en'
    setLang(next)
    await SecureStore.setItemAsync('lang', next)
  }

  const handleStaffLogin = async () => {
    if (!phone || !password) return Alert.alert('Error', 'Phone and password required')
    setLoading(true)
    try {
      const res = await login({ phone, password })
      await SecureStore.setItemAsync('token', res.data.token)
      await SecureStore.setItemAsync('user', JSON.stringify(res.data.user))
      getPushToken().then(pt => { if (pt) saveStaffPushToken(pt).catch(() => {}) })
      router.replace('/(tabs)')
    } catch (err) {
      Alert.alert('Login Failed', err.response?.data?.message || 'Invalid phone or password')
    } finally { setLoading(false) }
  }

  const handleForgotPassword = async () => {
    if (!resetPhone.trim()) return Alert.alert('Required', 'Enter your registered phone number')
    setLoading(true)
    try {
      await forgotPassword(resetPhone.trim())
      setResetOtp('')
      setResetNewPass('')
      setResetConfirm('')
      setResetCountdown(30)
      setScreen('resetPassword')
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Something went wrong')
    } finally { setLoading(false) }
  }

  const handleResendForgotOtp = async () => {
    if (resetCountdown > 0) return
    setLoading(true)
    try {
      await forgotPassword(resetPhone.trim())
      setResetOtp('')
      setResetCountdown(30)
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to resend')
    } finally { setLoading(false) }
  }

  const handleResetPassword = async () => {
    if (resetOtp.length !== 6) return Alert.alert('Invalid OTP', 'Enter the 6-digit OTP')
    if (!resetNewPass) return Alert.alert('Required', 'Enter a new password')
    if (resetNewPass !== resetConfirm) return Alert.alert('Mismatch', 'Passwords do not match')
    if (resetNewPass.length < 6) return Alert.alert('Too short', 'Password must be at least 6 characters')
    setLoading(true)
    try {
      await resetPassword({ phone: resetPhone.trim(), code: resetOtp.trim(), password: resetNewPass })
      Alert.alert('✅ Password Reset!', 'Your password has been updated. Please login.', [
        { text: 'Login', onPress: () => { setPassword(''); setScreen('staffLogin') } }
      ])
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Something went wrong')
    } finally { setLoading(false) }
  }

  const handleOwnerSetup = async () => {
    const { name, phone: p, password: pw, confirm } = setupForm
    if (!name || !p || !pw) return Alert.alert('Error', 'All fields are required')
    if (pw !== confirm) return Alert.alert('Error', 'Passwords do not match')
    if (pw.length < 6) return Alert.alert('Error', 'Password must be at least 6 characters')
    setLoading(true)
    try {
      const res = await setupOwnerApi({ name, phone: p, password: pw })
      await SecureStore.setItemAsync('token', res.data.token)
      await SecureStore.setItemAsync('user', JSON.stringify(res.data.user))
      Alert.alert('✅ Owner Account Created!', `Welcome, ${res.data.user.name}!`, [
        { text: 'Continue', onPress: () => router.replace('/(tabs)') }
      ])
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Setup failed')
    } finally { setLoading(false) }
  }

  if (checking) {
    return (
      <View style={s.loadingScreen}>
        <ActivityIndicator size="large" color="#166534" />
      </View>
    )
  }

  // ── WELCOME SCREEN ──────────────────────────────────────────────────────────
  if (screen === 'welcome') {
    return (
      <View style={s.welcomeRoot}>

        {/* Decorative background icons */}
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          {BG_ICONS.map((item, i) => (
            <Text key={i} style={[s.bgIcon, {
              top: item.top, left: item.left, right: item.right, bottom: item.bottom,
              fontSize: item.size, transform: [{ rotate: item.rotate }],
            }]}>{item.icon}</Text>
          ))}
        </View>

        <TouchableOpacity onPress={toggleLang} style={s.langBtn}>
          <Text style={s.langText}>{lang === 'en' ? 'తె' : 'EN'}</Text>
        </TouchableOpacity>

        <View style={s.welcomeCenter}>
          <Text style={s.greetingText}>{greeting} 👋</Text>
          <Text style={s.welcomeEmoji}>🐐</Text>
          <Text style={s.welcomeTitle}>{t.appName || 'KRUTHIK FARM'}</Text>
          <Text style={s.welcomeSub}>కృతిక్ ఫార్మ్ · Goat Farm</Text>

          {/* Biometric quick-login if previously set up */}
          {biometricCustomer && (
            <TouchableOpacity style={s.biometricBtn} onPress={handleBiometricLogin}>
              <Text style={s.biometricEmoji}>🔓</Text>
              <View style={{ flex: 1 }}>
                <Text style={s.biometricTitle}>Continue as {biometricCustomer.name}</Text>
                <Text style={s.biometricSub}>{biometricLabel} login</Text>
              </View>
              <Text style={s.biometricArrow}>›</Text>
            </TouchableOpacity>
          )}

          <TouchableOpacity style={s.customerBtn} onPress={() => router.push('/customerlogin')}>
            <Text style={s.customerBtnEmoji}>🛒</Text>
            <Text style={s.customerBtnTitle}>{biometricCustomer ? 'Login as Different Customer' : 'Customer Portal'}</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setScreen('staffLogin')} style={s.staffLink}>
            <Text style={s.staffLinkText}>Staff Login</Text>
          </TouchableOpacity>
        </View>
      </View>
    )
  }

  // ── STAFF LOGIN ─────────────────────────────────────────────────────────────
  if (screen === 'staffLogin') {
    return (
      <KeyboardAvoidingView style={s.formRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.formScroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => setScreen('welcome')} style={s.backBtn}>
            <Text style={s.backText}>← Back</Text>
          </TouchableOpacity>
          <View style={s.formCard}>
            <Text style={s.formEmoji}>🐐</Text>
            <Text style={s.formTitle}>KRUTHIK FARM</Text>
            <Text style={s.formSub}>Staff Login</Text>
            <Text style={s.label}>{t.phone || 'Phone'}</Text>
            <TextInput style={s.input} value={phone} onChangeText={setPhone}
              keyboardType="phone-pad" maxLength={10}
              placeholder="10-digit mobile number" placeholderTextColor="#9ca3af" />

            <Text style={s.label}>{t.password || 'Password'}</Text>
            <TextInput style={s.input} value={password} onChangeText={setPassword}
              secureTextEntry placeholder="Password" placeholderTextColor="#9ca3af" />

            <TouchableOpacity style={[s.primaryBtn, loading && s.btnDisabled]}
              onPress={handleStaffLogin} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text style={s.primaryBtnText}>Login</Text>
              }
            </TouchableOpacity>

            <TouchableOpacity onPress={() => { setResetPhone(phone); setScreen('forgotPassword') }} style={s.forgotLink}>
              <Text style={s.forgotLinkText}>Forgot Password?</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  // ── FORGOT PASSWORD ─────────────────────────────────────────────────────────
  if (screen === 'forgotPassword') {
    return (
      <KeyboardAvoidingView style={s.formRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.formScroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => setScreen('staffLogin')} style={s.backBtn}>
            <Text style={s.backText}>← Back</Text>
          </TouchableOpacity>
          <View style={s.formCard}>
            <Text style={s.formEmoji}>🔒</Text>
            <Text style={s.formTitle}>Forgot Password</Text>
            <Text style={s.formSub}>Enter your registered phone number and we'll send an OTP</Text>

            <Text style={s.label}>Phone Number</Text>
            <TextInput style={s.input} value={resetPhone} onChangeText={setResetPhone}
              keyboardType="phone-pad" maxLength={10}
              placeholder="10-digit mobile number" placeholderTextColor="#9ca3af" />

            <TouchableOpacity style={[s.primaryBtn, loading && s.btnDisabled]}
              onPress={handleForgotPassword} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryBtnText}>Send OTP →</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  // ── RESET PASSWORD ──────────────────────────────────────────────────────────
  if (screen === 'resetPassword') {
    return (
      <KeyboardAvoidingView style={s.formRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.formScroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => setScreen('forgotPassword')} style={s.backBtn}>
            <Text style={s.backText}>← Back</Text>
          </TouchableOpacity>
          <View style={s.formCard}>
            <Text style={s.formEmoji}>🔓</Text>
            <Text style={s.formTitle}>Reset Password</Text>
            <Text style={s.formSub}>OTP sent to {resetPhone}</Text>

            <Text style={s.label}>OTP</Text>
            <TextInput style={[s.input, { letterSpacing: 6, fontSize: 20, textAlign: 'center' }]}
              value={resetOtp} onChangeText={v => setResetOtp(v.replace(/\D/g, '').slice(0, 6))}
              keyboardType="number-pad" maxLength={6} placeholder="- - - - - -"
              placeholderTextColor="#d1d5db" autoFocus />

            <TouchableOpacity style={s.resendRow} onPress={handleResendForgotOtp} disabled={resetCountdown > 0 || loading}>
              <Text style={[s.resendText, resetCountdown > 0 && { color: '#9ca3af' }]}>
                {resetCountdown > 0 ? `Resend OTP in ${resetCountdown}s` : 'Resend OTP'}
              </Text>
            </TouchableOpacity>

            <Text style={s.label}>New Password</Text>
            <TextInput style={s.input} value={resetNewPass} onChangeText={setResetNewPass}
              secureTextEntry placeholder="Min 6 characters" placeholderTextColor="#9ca3af" />

            <Text style={s.label}>Confirm Password</Text>
            <TextInput style={s.input} value={resetConfirm} onChangeText={setResetConfirm}
              secureTextEntry placeholder="Re-enter password" placeholderTextColor="#9ca3af" />

            <TouchableOpacity style={[s.primaryBtn, loading && s.btnDisabled]}
              onPress={handleResetPassword} disabled={loading}>
              {loading ? <ActivityIndicator color="#fff" /> : <Text style={s.primaryBtnText}>Reset Password →</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  // ── OWNER SETUP (one-time) ──────────────────────────────────────────────────
  if (screen === 'ownerSetup') {
    const sf = (k, v) => setSetupForm(f => ({ ...f, [k]: v }))
    return (
      <KeyboardAvoidingView style={s.formRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={s.formScroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => setScreen('staffLogin')} style={s.backBtn}>
            <Text style={s.backText}>← Back</Text>
          </TouchableOpacity>

          <View style={s.formCard}>
            <Text style={s.formEmoji}>👑</Text>
            <Text style={s.formTitle}>Owner Setup</Text>
            <Text style={s.formSub}>One-time setup · Automatically blocked once created</Text>

            <Text style={s.label}>Your Name *</Text>
            <TextInput style={s.input} value={setupForm.name} onChangeText={v => sf('name', v)}
              placeholder="e.g. Rajesh" placeholderTextColor="#9ca3af" />

            <Text style={s.label}>Phone Number *</Text>
            <TextInput style={s.input} value={setupForm.phone} onChangeText={v => sf('phone', v)}
              keyboardType="phone-pad" maxLength={10}
              placeholder="10-digit mobile number" placeholderTextColor="#9ca3af" />

            <Text style={s.label}>Password *</Text>
            <TextInput style={s.input} value={setupForm.password} onChangeText={v => sf('password', v)}
              secureTextEntry placeholder="Min 6 characters" placeholderTextColor="#9ca3af" />

            <Text style={s.label}>Confirm Password *</Text>
            <TextInput style={s.input} value={setupForm.confirm} onChangeText={v => sf('confirm', v)}
              secureTextEntry placeholder="Re-enter password" placeholderTextColor="#9ca3af" />

            <TouchableOpacity style={[s.ownerBtn, loading && s.btnDisabled]}
              onPress={handleOwnerSetup} disabled={loading}>
              {loading
                ? <ActivityIndicator color="#fff" />
                : <Text style={s.primaryBtnText}>Create Owner Account →</Text>
              }
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    )
  }

  return null
}

const s = StyleSheet.create({
  loadingScreen: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f0fdf4' },

  // Welcome
  welcomeRoot: { flex: 1, backgroundColor: '#dcfce7', justifyContent: 'center', alignItems: 'center', padding: 24 },
  bgIcon: { position: 'absolute', opacity: 0.35 },
  langBtn: { position: 'absolute', top: 56, right: 24, backgroundColor: 'rgba(22,101,52,0.12)', paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20 },
  langText: { color: '#166534', fontWeight: '700', fontSize: 14 },
  welcomeCenter: { width: '100%', alignItems: 'center' },
  greetingText: { fontSize: 13, color: '#166534', fontWeight: '600', marginBottom: 16, letterSpacing: 0.5 },
  welcomeEmoji: { fontSize: 64, marginBottom: 10 },
  welcomeTitle: { fontSize: 28, fontWeight: '800', color: '#14532d', marginBottom: 4 },
  welcomeSub: { fontSize: 14, color: '#6b7280', marginBottom: 40 },

  biometricBtn: { width: '100%', backgroundColor: '#14532d', borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14, borderWidth: 2, borderColor: '#4ade80' },
  biometricEmoji: { fontSize: 32 },
  biometricTitle: { fontSize: 16, fontWeight: '800', color: '#fff' },
  biometricSub: { fontSize: 12, color: '#86efac', marginTop: 2 },
  biometricArrow: { color: '#4ade80', fontSize: 28, fontWeight: '300' },
  customerBtn: { width: '100%', backgroundColor: '#166534', borderRadius: 16, padding: 18, flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 8, elevation: 4 },
  customerBtnEmoji: { fontSize: 32 },
  customerBtnTitle: { fontSize: 16, fontWeight: '800', color: '#fff' },
  customerBtnSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },

  staffLink: { marginTop: 28, paddingVertical: 8, paddingHorizontal: 20 },
  staffLinkText: { color: 'rgba(0,0,0,0.3)', fontSize: 13, fontWeight: '500', textAlign: 'center' },

  // Form screens
  formRoot: { flex: 1, backgroundColor: '#f0fdf4' },
  formScroll: { flexGrow: 1, padding: 24, paddingTop: 60 },
  backBtn: { marginBottom: 16 },
  backText: { color: '#166534', fontSize: 15, fontWeight: '600' },
  formCard: { backgroundColor: '#fff', borderRadius: 20, padding: 24, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 8, elevation: 3 },
  formEmoji: { fontSize: 44, textAlign: 'center', marginBottom: 8 },
  formTitle: { fontSize: 22, fontWeight: '800', color: '#14532d', textAlign: 'center', marginBottom: 4 },
  formSub: { fontSize: 13, color: '#6b7280', textAlign: 'center', marginBottom: 24 },
  label: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 14, fontSize: 15, color: '#111827' },
  primaryBtn: { backgroundColor: '#166534', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 24 },
  ownerBtn: { backgroundColor: '#92400e', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 24 },
  btnDisabled: { opacity: 0.55 },
  primaryBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  setupLink: { marginTop: 16, alignItems: 'center' },
  setupLinkText: { color: '#166534', fontSize: 13, fontWeight: '600' },
  forgotLink: { marginTop: 12, alignItems: 'center' },
  forgotLinkText: { color: '#6b7280', fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' },
  resendRow: { marginTop: 10, marginBottom: 4, alignItems: 'center' },
  resendText: { color: '#166534', fontSize: 13, fontWeight: '600' },
})
