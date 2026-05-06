import { useState, useEffect, useRef } from 'react'
import { View, Text, ScrollView, TextInput, TouchableOpacity, StyleSheet, Alert, Image, KeyboardAvoidingView, Platform } from 'react-native'
import * as ImagePicker from 'expo-image-picker'
import * as SecureStore from 'expo-secure-store'
import { router, useLocalSearchParams } from 'expo-router'
import { getCategories, getProductById, addProduct, updateProduct } from './api'
import { strings } from '../lib/lang'
import { suggestTelugu } from '../lib/teluguDict'

const UNITS = ['KG', 'piece', 'animal', 'dozen', 'litre', 'packet', 'bag']

export default function AddProductScreen() {
  const { productId } = useLocalSearchParams()
  const isEdit = !!productId

  const [categories, setCategories] = useState([])
  const [lang, setLang] = useState('en')
  const [name, setName] = useState('')
  const [nameTelugu, setNameTelugu] = useState('')
  const [categoryId, setCategoryId] = useState('')
  const [unit, setUnit] = useState('KG')
  const [price, setPrice] = useState('')
  const [stock, setStock] = useState('')
  const [minStock, setMinStock] = useState('')
  const [description, setDescription] = useState('')
  const [photo, setPhoto] = useState(null)
  const [existingPhotoUrl, setExistingPhotoUrl] = useState(null)
  const [saving, setSaving] = useState(false)
  const [translating, setTranslating] = useState(false)
  const translateTimer = useRef(null)

  const t = strings[lang]

  useEffect(() => { init() }, [])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    await fetchCategories()
    if (isEdit) await fetchProduct()
  }

  const fetchCategories = async () => {
    try {
      const res = await getCategories()
      setCategories(res.data.categories || [])
    } catch {}
  }

  const fetchProduct = async () => {
    try {
      const res = await getProductById(productId)
      const p = res.data.product
      setName(p.name || '')
      setNameTelugu(p.nameTelugu || '')
      setCategoryId(p.categoryId?.toString() || '')
      setUnit(p.unit || 'KG')
      setPrice(p.price?.toString() || '')
      setStock(p.stock?.toString() || '')
      setMinStock(p.minStock?.toString() || '')
      setDescription(p.description || '')
      setExistingPhotoUrl(p.photoUrl || null)
    } catch {
      Alert.alert('Error', 'Failed to load product')
      router.back()
    }
  }

  const handleNameChange = (val) => {
    setName(val)
    // 1. Try local dictionary first (instant)
    const dictResult = suggestTelugu(val)
    if (dictResult) {
      setNameTelugu(prev => prev || dictResult)
      return
    }
    // 2. Debounce API translation for anything not in dictionary
    if (translateTimer.current) clearTimeout(translateTimer.current)
    if (val.trim().length < 3) return
    translateTimer.current = setTimeout(async () => {
      setTranslating(true)
      try {
        const res = await fetch(`https://api.mymemory.translated.net/get?q=${encodeURIComponent(val.trim())}&langpair=en|te`)
        const data = await res.json()
        const translated = data.responseData?.translatedText
        if (data.responseStatus === 200 && translated && translated.toLowerCase() !== val.toLowerCase()) {
          setNameTelugu(prev => prev || translated)
        }
      } catch {}
      finally { setTranslating(false) }
    }, 700)
  }

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [4, 3],
      quality: 0.8,
    })
    if (!result.canceled) setPhoto(result.assets[0])
  }

  const handleSave = async () => {
    if (!name || !categoryId || !price || !unit) {
      Alert.alert('Error', 'Name, category, unit and price are required')
      return
    }
    try {
      setSaving(true)
      const formData = new FormData()
      formData.append('name', name)
      formData.append('nameTelugu', nameTelugu)
      formData.append('categoryId', categoryId)
      formData.append('unit', unit)
      formData.append('price', price)
      formData.append('stock', stock || '0')
      formData.append('minStock', minStock || '0')
      formData.append('description', description)
      if (photo) {
        formData.append('photo', { uri: photo.uri, type: 'image/jpeg', name: 'photo.jpg' })
      }
      if (isEdit) {
        await updateProduct(productId, formData)
        Alert.alert('Success', 'Product updated!', [{ text: 'OK', onPress: () => router.back() }])
      } else {
        await addProduct(formData)
        Alert.alert('Success', 'Product added!', [{ text: 'OK', onPress: () => router.back() }])
      }
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to save product')
    } finally { setSaving(false) }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEdit ? t.editProduct : t.addProduct}</Text>
      </View>

      <View style={styles.content}>
        <View style={styles.field}>
          <Text style={styles.label}>{t.name} (English) *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={handleNameChange}
            placeholder="e.g. Fresh Goat Meat"
            placeholderTextColor="#9ca3af"
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>
            {t.name} (Telugu){translating ? '  🔄 translating...' : ''}
          </Text>
          <TextInput style={styles.input} value={nameTelugu} onChangeText={setNameTelugu} placeholder="auto-filled or type manually" placeholderTextColor="#9ca3af" />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.category} *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {categories.map(cat => (
              <TouchableOpacity
                key={cat.id}
                onPress={() => setCategoryId(cat.id.toString())}
                style={[styles.categoryBtn, categoryId === cat.id.toString() && styles.categoryBtnActive]}
              >
                <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                <Text style={[styles.categoryText, categoryId === cat.id.toString() && styles.categoryTextActive]}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.unit} *</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipScroll}>
            {UNITS.map(u => (
              <TouchableOpacity
                key={u}
                onPress={() => setUnit(u)}
                style={[styles.unitBtn, unit === u && styles.unitBtnActive]}
              >
                <Text style={[styles.unitText, unit === u && styles.unitTextActive]}>{u}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        <View style={styles.row}>
          <View style={[styles.field, { flex: 1, marginRight: 8 }]}>
            <Text style={styles.label}>{t.price} (₹) *</Text>
            <TextInput style={styles.input} value={price} onChangeText={setPrice} placeholder="0" keyboardType="numeric" placeholderTextColor="#9ca3af" />
          </View>
          <View style={[styles.field, { flex: 1 }]}>
            <Text style={styles.label}>{t.stock}</Text>
            <TextInput style={styles.input} value={stock} onChangeText={setStock} placeholder="0" keyboardType="numeric" placeholderTextColor="#9ca3af" />
          </View>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>Min Stock Alert</Text>
          <TextInput style={styles.input} value={minStock} onChangeText={setMinStock} placeholder="0" keyboardType="numeric" placeholderTextColor="#9ca3af" />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.description}</Text>
          <TextInput style={[styles.input, styles.textarea]} value={description} onChangeText={setDescription} placeholder="Product description" placeholderTextColor="#9ca3af" multiline numberOfLines={3} />
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>{t.photo}</Text>
          <TouchableOpacity style={styles.photoBtn} onPress={pickImage}>
            {photo ? (
              <Image source={{ uri: photo.uri }} style={styles.photoPreview} />
            ) : existingPhotoUrl ? (
              <Image source={{ uri: existingPhotoUrl }} style={styles.photoPreview} />
            ) : (
              <View style={styles.photoPlaceholder}>
                <Text style={styles.photoIcon}>📸</Text>
                <Text style={styles.photoText}>{t.tapToSelectPhoto}</Text>
              </View>
            )}
          </TouchableOpacity>
          {existingPhotoUrl && !photo && (
            <Text style={styles.photoHint}>Tap to replace current photo</Text>
          )}
        </View>

        <TouchableOpacity style={[styles.saveBtn, saving && { opacity: 0.6 }]} onPress={handleSave} disabled={saving}>
          <Text style={styles.saveBtnText}>{saving ? t.saving : (isEdit ? t.save : t.addProduct)}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', padding: 20, paddingTop: 60, flexDirection: 'row', alignItems: 'center', gap: 12 },
  backBtn: { padding: 4 },
  backText: { color: '#86efac', fontSize: 16 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  content: { padding: 16 },
  field: { marginBottom: 16 },
  label: { fontSize: 14, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827' },
  textarea: { height: 80, textAlignVertical: 'top' },
  row: { flexDirection: 'row' },
  chipScroll: { marginTop: 4 },
  categoryBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 10, marginRight: 8, alignItems: 'center', minWidth: 80 },
  categoryBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  categoryEmoji: { fontSize: 20, marginBottom: 4 },
  categoryText: { fontSize: 12, color: '#374151' },
  categoryTextActive: { color: '#fff' },
  unitBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 8, paddingHorizontal: 14, paddingVertical: 8, marginRight: 8 },
  unitBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  unitText: { fontSize: 13, color: '#374151' },
  unitTextActive: { color: '#fff' },
  photoBtn: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, overflow: 'hidden' },
  photoPlaceholder: { height: 140, alignItems: 'center', justifyContent: 'center' },
  photoIcon: { fontSize: 36, marginBottom: 8 },
  photoText: { fontSize: 14, color: '#9ca3af' },
  photoPreview: { width: '100%', height: 140, resizeMode: 'cover' },
  photoHint: { fontSize: 12, color: '#9ca3af', marginTop: 4, textAlign: 'center' },
  saveBtn: { backgroundColor: '#166534', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 8, marginBottom: 40 },
  saveBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
})
