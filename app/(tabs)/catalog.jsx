import { useState, useEffect, useCallback, useRef } from 'react'
import { useFocusEffect } from 'expo-router'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Image, Linking, Alert, Modal, TextInput, ActivityIndicator,
  KeyboardAvoidingView, Platform, AppState,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import {
  getPublicProducts, getPublicAnimals,
  getProducts, getCategories,
  addCategory, deleteCategory, deleteProduct, toggleProductAvailability,
  placeCustomerOrder
} from '../api'
import { strings } from '../../lib/lang'
import { suggestTelugu } from '../../lib/teluguDict'

const ANIMAL_EMOJI = { GOAT: '🐐', SHEEP: '🐑', CHICKEN: '🐓', HEN: '🐔' }

export default function CatalogTab() {
  const [products, setProducts] = useState([])
  const [animals, setAnimals] = useState([])
  const [categories, setCategories] = useState([])
  const [catFilter, setCatFilter] = useState('')
  const [lang, setLang] = useState('en')
  const [refreshing, setRefreshing] = useState(false)
  const [user, setUser] = useState(null)
  const [customerUser, setCustomerUser] = useState(null)

  // Add category modal
  const [showAddCat, setShowAddCat] = useState(false)
  const [catForm, setCatForm] = useState({ name: '', nameTelugu: '', emoji: '📦' })
  const [savingCat, setSavingCat] = useState(false)

  // Order modal (for logged-in customers)
  const [orderModal, setOrderModal] = useState(null)
  const [orderQty, setOrderQty] = useState('1')
  const [orderNote, setOrderNote] = useState('')
  const [placingOrder, setPlacingOrder] = useState(false)
  const [checkoutStep, setCheckoutStep] = useState(null) // null | 'checkout' | 'upi'

  const t = strings[lang]
  const isManager = ['OWNER', 'MANAGER'].includes(user?.role)
  const isOwner = user?.role === 'OWNER'
  const isCustomer = !isManager && !!customerUser

  const mountedRef = useRef(false)
  const upiPendingRef = useRef(false)
  const upiOrderDataRef = useRef(null)

  // When customer returns from UPI app, place the order automatically
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active' && upiPendingRef.current) {
        upiPendingRef.current = false
        const data = upiOrderDataRef.current
        upiOrderDataRef.current = null
        if (!data) return
        setPlacingOrder(true)
        try {
          await placeCustomerOrder(data.payload)
          closeOrderModal()
          Alert.alert(
            '✅ Order Placed!',
            `Order for ${data.productName} placed! We'll confirm once payment is verified.`,
            [
              { text: 'View Orders', onPress: () => router.push('/customerportal') },
              { text: 'OK', style: 'cancel' },
            ]
          )
        } catch (err) {
          Alert.alert('Error', err.response?.data?.message || 'Failed to place order.')
        } finally {
          setPlacingOrder(false)
        }
      }
    })
    return () => sub.remove()
  }, [])

  useFocusEffect(useCallback(() => {
    init()
  }, []))

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLang(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    const parsedUser = userData ? JSON.parse(userData) : null
    setUser(parsedUser)
    const custData = await SecureStore.getItemAsync('customerUser')
    setCustomerUser(custData ? JSON.parse(custData) : null)
    if (!mountedRef.current) {
      mountedRef.current = true
      fetchData(parsedUser)
    }
  }

  const fetchData = async (u) => {
    const isMgr = ['OWNER', 'MANAGER'].includes(u?.role)
    try {
      if (isMgr) {
        // Owner/manager sees all products + all categories (auth'd)
        const [prodRes, catRes, animalRes] = await Promise.all([
          getProducts(),
          getCategories({ flat: 'true' }),
          getPublicAnimals().catch(() => ({ data: { animals: [] } })),
        ])
        setProducts(prodRes.data.products || [])
        setCategories((catRes.data.categories || []).filter(c => !c.parentId))
        setAnimals((animalRes.data.animals || []).filter(a => a.status === 'AVAILABLE'))
      } else {
        // Public: only available products
        const [prodRes, animalRes] = await Promise.all([
          getPublicProducts(),
          getPublicAnimals().catch(() => ({ data: { animals: [] } })),
        ])
        const available = (prodRes.data.products || []).filter(p => p.isAvailable)
        setProducts(available)
        setAnimals((animalRes.data.animals || []).filter(a => a.status === 'AVAILABLE'))
        const cats = []
        const seen = new Set()
        available.forEach(p => {
          const cat = p.category
          if (cat && !seen.has(cat.id)) { seen.add(cat.id); cats.push(cat) }
        })
        setCategories(cats)
      }
    } catch (err) {
      console.error(err)
    } finally { setRefreshing(false) }
  }

  const onRefresh = useCallback(() => {
    setRefreshing(true)
    fetchData(user)
  }, [user])

  const openOrderModal = (p) => {
    setOrderModal(p)
    setOrderQty('1')
    setOrderNote('')
    setCheckoutStep(null)
  }

  const closeOrderModal = () => {
    setOrderModal(null)
    setCheckoutStep(null)
    upiPendingRef.current = false
    upiOrderDataRef.current = null
  }

  const handlePlaceOrder = async (paymentMethod) => {
    if (!orderQty || parseFloat(orderQty) <= 0) return
    setPlacingOrder(true)
    const noteParts = [orderNote.trim(), 'Payment: Cash on Delivery']
    const finalNote = noteParts.filter(Boolean).join(' | ')
    const productName = orderModal.name
    const total = (orderModal.price * parseFloat(orderQty)).toFixed(0)
    try {
      await placeCustomerOrder({ productId: orderModal.id, quantity: parseFloat(orderQty), note: finalNote })
      closeOrderModal()
      Alert.alert(
        '✅ Order Placed!',
        `Order for ${productName} placed! Pay ₹${total} on delivery.`,
        [
          { text: 'View Orders', onPress: () => router.push('/customerportal') },
          { text: 'Continue Shopping', style: 'cancel' },
        ]
      )
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to place order. Try again.')
    } finally {
      setPlacingOrder(false)
    }
  }

  const handleUPIAppPress = (scheme) => {
    if (placingOrder) return
    const noteParts = [orderNote.trim(), 'Payment: UPI']
    upiOrderDataRef.current = {
      payload: {
        productId: orderModal.id,
        quantity: parseFloat(orderQty),
        note: noteParts.filter(Boolean).join(' | '),
      },
      productName: orderModal.name,
    }
    upiPendingRef.current = true
    Linking.openURL(scheme).catch(() => {
      upiPendingRef.current = false
      upiOrderDataRef.current = null
      Alert.alert('App not found', 'Pay manually to UPI ID: 8897132032@sbi')
    })
  }

  const callUs = () => Linking.openURL('tel:8897132032')
  const whatsAppProduct = (p) => {
    const name = lang === 'te' && p.nameTelugu ? p.nameTelugu : p.name
    Linking.openURL(`https://wa.me/918897132032?text=Hi, I want to order: ${name} at ₹${p.price}/${p.unit}`)
  }
  const whatsAppAnimal = (a) => {
    Linking.openURL(`https://wa.me/918897132032?text=Hi, I am interested in ${a.name} (${a.type}) at ₹${a.price}`)
  }

  const handleToggleAvailability = async (p) => {
    try {
      await toggleProductAvailability(p.id)
      fetchData(user)
    } catch { Alert.alert('Error', 'Failed to update product') }
  }

  const handleDeleteProduct = (p) => {
    Alert.alert(
      'Delete Product',
      `Delete "${p.name}" permanently?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              await deleteProduct(p.id)
              fetchData(user)
            } catch { Alert.alert('Error', 'Failed to delete product') }
          }
        }
      ]
    )
  }

  const handleDeleteCategory = (cat) => {
    Alert.alert(
      'Delete Category',
      `Delete "${cat.name}" and hide all its products?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete', style: 'destructive',
          onPress: async () => {
            try {
              await deleteCategory(cat.id)
              fetchData(user)
            } catch { Alert.alert('Error', 'Failed to delete category') }
          }
        }
      ]
    )
  }

  const handleAddCategory = async () => {
    if (!catForm.name.trim()) return
    setSavingCat(true)
    try {
      await addCategory({ name: catForm.name.trim(), nameTelugu: catForm.nameTelugu.trim(), emoji: catForm.emoji || '📦' })
      setShowAddCat(false)
      setCatForm({ name: '', nameTelugu: '', emoji: '📦' })
      fetchData(user)
    } catch { Alert.alert('Error', 'Failed to add category') }
    finally { setSavingCat(false) }
  }

  // Group products by category
  const filteredProducts = catFilter
    ? products.filter(p => p.category?.id?.toString() === catFilter)
    : products

  const groupedByCategory = categories.reduce((acc, cat) => {
    const items = filteredProducts.filter(p => p.categoryId === cat.id || p.category?.id === cat.id)
    if (items.length > 0) acc[cat.id] = { cat, items }
    return acc
  }, {})

  // Products with no matching category
  const uncategorized = filteredProducts.filter(p => !p.categoryId && !p.category)

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>🐐 {t.catalog}</Text>
          <Text style={s.headerSub}>{products.length} {t.available}</Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {isManager && (
            <TouchableOpacity onPress={() => setShowAddCat(true)} style={s.addCatBtn}>
              <Text style={s.addCatText}>+ Category</Text>
            </TouchableOpacity>
          )}
          {isManager && (
            <TouchableOpacity
              onPress={() => router.push('/addproduct')}
              style={s.addProductBtn}
            >
              <Text style={s.addProductText}>+ Product</Text>
            </TouchableOpacity>
          )}
          {!isManager && isCustomer && (
            <TouchableOpacity onPress={() => router.push('/customerportal')} style={s.callBtn}>
              <Text style={s.callText}>📦 My Orders</Text>
            </TouchableOpacity>
          )}
          {!isManager && !isCustomer && (
            <TouchableOpacity onPress={() => router.push('/customerlogin')} style={s.callBtn}>
              <Text style={s.callText}>🔑 Login</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Category filter tabs */}
      {categories.length > 0 && (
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
                  {cat.emoji} {lang === 'te' && cat.nameTelugu ? cat.nameTelugu : cat.name}
                </Text>
              </TouchableOpacity>
            )
          })}
        </ScrollView>
      )}

      <ScrollView
        style={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#166534" />}
      >
        {filteredProducts.length === 0 && animals.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.emptyEmoji}>🛒</Text>
            <Text style={s.emptyText}>No items available</Text>
            {isManager && (
              <TouchableOpacity onPress={() => router.push('/addproduct')} style={s.emptyAddBtn}>
                <Text style={s.emptyAddText}>+ Add First Product</Text>
              </TouchableOpacity>
            )}
          </View>
        ) : (
          <>
            {/* Products grouped by category */}
            {Object.values(groupedByCategory).map(({ cat, items }) => (
              <View key={cat.id}>
                {/* Category header */}
                <View style={s.catHeader}>
                  <Text style={s.catHeaderText}>{cat.emoji} {lang === 'te' && cat.nameTelugu ? cat.nameTelugu : cat.name}</Text>
                  <Text style={s.catCount}>{items.length} items</Text>
                  {isOwner && (
                    <TouchableOpacity onPress={() => handleDeleteCategory(cat)} style={s.deleteCatBtn}>
                      <Text style={s.deleteCatText}>🗑 Remove Category</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {items.map(p => (
                  <ProductCard
                    key={p.id}
                    p={p}
                    lang={lang}
                    t={t}
                    isManager={isManager}
                    isCustomer={isCustomer}
                    onWhatsApp={() => whatsAppProduct(p)}
                    onOrder={() => openOrderModal(p)}
                    onEdit={() => router.push({ pathname: '/addproduct', params: { productId: p.id } })}
                    onToggle={() => handleToggleAvailability(p)}
                    onDelete={() => handleDeleteProduct(p)}
                  />
                ))}
              </View>
            ))}

            {/* Uncategorized products */}
            {uncategorized.map(p => (
              <ProductCard
                key={p.id}
                p={p}
                lang={lang}
                t={t}
                isManager={isManager}
                isCustomer={isCustomer}
                onWhatsApp={() => whatsAppProduct(p)}
                onOrder={() => openOrderModal(p)}
                onEdit={() => router.push({ pathname: '/addproduct', params: { productId: p.id } })}
                onToggle={() => handleToggleAvailability(p)}
                onDelete={() => handleDeleteProduct(p)}
              />
            ))}

            {/* Animals section */}
            {animals.length > 0 && (
              <>
                <View style={s.catHeader}>
                  <Text style={s.catHeaderText}>🐐 {t.animals}</Text>
                  <Text style={s.catCount}>{animals.length} items</Text>
                </View>
                {animals.map(a => (
                  <View key={a.id} style={s.card}>
                    {a.photoUrl ? (
                      <Image source={{ uri: a.photoUrl }} style={s.photo} />
                    ) : (
                      <View style={s.photoPlaceholder}>
                        <Text style={s.photoEmoji}>{ANIMAL_EMOJI[a.type] || '🐐'}</Text>
                      </View>
                    )}
                    <View style={s.info}>
                      <View style={s.infoTop}>
                        <View style={{ flex: 1 }}>
                          <Text style={s.name}>{a.name}</Text>
                          <Text style={s.catLabel}>
                            {ANIMAL_EMOJI[a.type]} {t[a.type?.toLowerCase()] || a.type}
                            {a.breed ? ` • ${a.breed}` : ''}
                            {a.weight ? ` • ${a.weight}kg` : ''}
                          </Text>
                        </View>
                        <Text style={s.price}>₹{a.price}</Text>
                      </View>
                      {a.description ? <Text style={s.desc} numberOfLines={2}>{a.description}</Text> : null}
                      <TouchableOpacity style={s.waBtn} onPress={() => whatsAppAnimal(a)}>
                        <Text style={s.waBtnText}>💬 {t.whatsapp}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </>
            )}
          </>
        )}
        <View style={{ height: 30 }} />
      </ScrollView>

      {/* Order Modal — 3-step checkout */}
      <Modal visible={!!orderModal} animationType="slide" transparent onRequestClose={closeOrderModal}>
        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            {orderModal && checkoutStep === null && (
              /* ── Step 1: Quantity ── */
              <>
                <View style={s.modalHeaderRow}>
                  <Text style={s.modalTitle}>{orderModal.category?.emoji || '📦'} {orderModal.name}</Text>
                  <TouchableOpacity onPress={closeOrderModal}><Text style={s.modalX}>✕</Text></TouchableOpacity>
                </View>
                <Text style={s.modalPrice}>₹{orderModal.price} / {orderModal.unit}</Text>

                <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
                  <Text style={s.label}>Quantity ({orderModal.unit}) *</Text>
                  <TextInput style={s.input} value={orderQty} onChangeText={setOrderQty}
                    keyboardType="numeric" placeholder="1" />

                  <Text style={s.label}>Note (optional)</Text>
                  <TextInput style={s.input} value={orderNote} onChangeText={setOrderNote}
                    placeholder="Any special instructions..." />

                  <View style={s.totalRow}>
                    <Text style={s.totalLabel}>Total</Text>
                    <Text style={s.totalVal}>₹{(orderModal.price * (parseFloat(orderQty) || 0)).toFixed(2)}</Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 4, marginBottom: 8 }}>
                    <TouchableOpacity style={s.cancelBtn} onPress={closeOrderModal}>
                      <Text style={s.cancelText}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[s.saveBtn, (!orderQty || parseFloat(orderQty) <= 0) && { opacity: 0.5 }]}
                      onPress={() => setCheckoutStep('checkout')}
                      disabled={!orderQty || parseFloat(orderQty) <= 0}>
                      <Text style={s.saveText}>Checkout →</Text>
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </>
            )}

            {orderModal && checkoutStep === 'checkout' && (
              /* ── Step 2: Payment method ── */
              <>
                <View style={s.modalHeaderRow}>
                  <TouchableOpacity onPress={() => setCheckoutStep(null)}>
                    <Text style={{ fontSize: 22, color: '#166534' }}>←</Text>
                  </TouchableOpacity>
                  <Text style={[s.modalTitle, { marginBottom: 0, flex: 1, marginLeft: 10 }]}>Checkout</Text>
                </View>

                {/* Order summary */}
                <View style={s.summaryBox}>
                  <Text style={s.summaryHeading}>ORDER SUMMARY</Text>
                  <View style={s.summaryRow}>
                    <Text style={s.summaryItem}>{orderModal.name}</Text>
                    <Text style={s.summaryItem}>× {orderQty} {orderModal.unit}</Text>
                  </View>
                  <View style={s.summaryDivider} />
                  <View style={s.summaryRow}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: '#111827' }}>Total</Text>
                    <Text style={{ fontSize: 22, fontWeight: '800', color: '#166534' }}>
                      ₹{(orderModal.price * (parseFloat(orderQty) || 0)).toFixed(2)}
                    </Text>
                  </View>
                  {orderNote.trim() ? <Text style={s.summaryNote}>📝 {orderNote}</Text> : null}
                </View>

                <Text style={s.payHeading}>Choose Payment Method</Text>

                <TouchableOpacity style={s.payUPI} onPress={() => setCheckoutStep('upi')}>
                  <Text style={{ fontSize: 28 }}>📱</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.payUPITitle}>Pay via UPI</Text>
                    <Text style={s.payUPISub}>Google Pay · PhonePe · Paytm</Text>
                  </View>
                  <Text style={{ fontSize: 20, color: '#166534' }}>›</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[s.payCOD, placingOrder && { opacity: 0.6 }]}
                  onPress={() => handlePlaceOrder('COD')}
                  disabled={placingOrder}>
                  <Text style={{ fontSize: 28 }}>💵</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={s.payCODTitle}>Cash on Delivery</Text>
                    <Text style={s.payCODSub}>Pay when you receive</Text>
                  </View>
                  {placingOrder
                    ? <ActivityIndicator color="#374151" size="small" />
                    : <Text style={{ fontSize: 20, color: '#9ca3af' }}>›</Text>}
                </TouchableOpacity>
              </>
            )}

            {orderModal && checkoutStep === 'upi' && (
              /* ── Step 3: UPI payment ── */
              <>
                <View style={s.modalHeaderRow}>
                  <TouchableOpacity onPress={() => setCheckoutStep('checkout')}>
                    <Text style={{ fontSize: 22, color: '#166534' }}>←</Text>
                  </TouchableOpacity>
                  <Text style={[s.modalTitle, { marginBottom: 0, flex: 1, marginLeft: 10 }]}>Pay via UPI</Text>
                </View>

                <View style={s.upiAmountBox}>
                  <Text style={{ color: '#86efac', fontSize: 12, marginBottom: 4 }}>Amount to Pay</Text>
                  <Text style={{ color: '#fff', fontSize: 34, fontWeight: '800' }}>
                    ₹{(orderModal.price * (parseFloat(orderQty) || 0)).toFixed(2)}
                  </Text>
                </View>

                <View style={s.upiIdBox}>
                  <Text style={s.upiLabel}>UPI ID</Text>
                  <Text style={s.upiId}>8897132032@sbi</Text>
                  <Text style={s.upiName}>Kruthik Farm · Rajesh</Text>
                </View>

                <Text style={s.payHeading}>Pay with</Text>
                <View style={s.upiAppRow}>
                  {(() => {
                    const amt = (orderModal.price * (parseFloat(orderQty) || 0)).toFixed(2)
                    const pa = '8897132032@sbi'
                    const pn = 'Kruthik%20Farm'
                    const tn = 'Order'
                    return [
                      { label: 'GPay',    scheme: `tez://upi/pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}` },
                      { label: 'PhonePe', scheme: `phonepe://pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}` },
                      { label: 'Paytm',   scheme: `paytmmp://upi/pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}` },
                      { label: 'BHIM',    scheme: `bhim://upi/pay?pa=${pa}&pn=${pn}&am=${amt}&cu=INR&tn=${tn}` },
                    ]
                  })().map(app => (
                    <TouchableOpacity
                      key={app.label}
                      style={[s.upiAppBtn, placingOrder && { opacity: 0.5 }]}
                      onPress={() => handleUPIAppPress(app.scheme)}
                      disabled={placingOrder}>
                      {placingOrder
                        ? <ActivityIndicator size="small" color="#166534" />
                        : <UpiIcon name={app.label} />}
                      <Text style={s.upiAppLabel}>{app.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={s.upiNote}>
                  Tap your UPI app, complete payment, then come back — your order will be placed automatically
                </Text>
              </>
            )}
          </View>
        </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Add Category Modal */}
      <Modal visible={showAddCat} animationType="slide" transparent onRequestClose={() => setShowAddCat(false)}>
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <Text style={s.modalTitle}>➕ Add Category</Text>

            <Text style={s.label}>Name *</Text>
            <TextInput
              style={s.input}
              value={catForm.name}
              onChangeText={v => {
                const suggested = suggestTelugu(v)
                setCatForm(f => ({ ...f, name: v, nameTelugu: f.nameTelugu || suggested }))
              }}
              placeholder="e.g. Dairy"
            />

            <Text style={s.label}>Telugu Name</Text>
            <TextInput
              style={s.input}
              value={catForm.nameTelugu}
              onChangeText={v => setCatForm(f => ({ ...f, nameTelugu: v }))}
              placeholder="e.g. పాల ఉత్పత్తులు"
            />

            <Text style={s.label}>Emoji</Text>
            <TextInput
              style={s.input}
              value={catForm.emoji}
              onChangeText={v => setCatForm(f => ({ ...f, emoji: v }))}
              placeholder="📦"
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity style={s.cancelBtn} onPress={() => setShowAddCat(false)}>
                <Text style={s.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.saveBtn, (!catForm.name.trim() || savingCat) && { opacity: 0.5 }]}
                onPress={handleAddCategory}
                disabled={!catForm.name.trim() || savingCat}
              >
                {savingCat
                  ? <ActivityIndicator color="#fff" size="small" />
                  : <Text style={s.saveText}>Save</Text>
                }
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  )
}

function UpiIcon({ name }) {
  const icons = {
    GPay:    { bg: '#fff',    border: '#dadce0', letter: 'G', color: '#4285F4' },
    PhonePe: { bg: '#5f259f', border: '#5f259f', letter: 'P', color: '#fff' },
    Paytm:   { bg: '#002970', border: '#002970', letter: 'P', color: '#00b9f5' },
    BHIM:    { bg: '#00a651', border: '#00a651', letter: 'B', color: '#fff' },
  }
  const ic = icons[name] || { bg: '#e5e7eb', border: '#d1d5db', letter: name[0], color: '#374151' }
  return (
    <View style={{
      width: 44, height: 44, borderRadius: 10,
      backgroundColor: ic.bg, borderWidth: 1.5, borderColor: ic.border,
      alignItems: 'center', justifyContent: 'center',
      shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 2, elevation: 2,
    }}>
      <Text style={{ fontSize: 22, fontWeight: '900', color: ic.color }}>{ic.letter}</Text>
    </View>
  )
}

function ProductCard({ p, lang, t, isManager, isCustomer, onWhatsApp, onOrder, onEdit, onToggle, onDelete }) {
  const isUnavailable = !p.isAvailable
  return (
    <View style={[s.card, isUnavailable && s.cardUnavailable]}>
      {p.photoUrl ? (
        <Image source={{ uri: p.photoUrl }} style={s.photo} />
      ) : (
        <View style={s.photoPlaceholder}>
          <Text style={s.photoEmoji}>{p.category?.emoji || '📦'}</Text>
        </View>
      )}
      {isUnavailable && (
        <View style={s.unavailableBanner}>
          <Text style={s.unavailableBannerText}>Unavailable</Text>
        </View>
      )}
      <View style={s.info}>
        <View style={s.infoTop}>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{lang === 'te' && p.nameTelugu ? p.nameTelugu : p.name}</Text>
            {lang === 'te' && p.nameTelugu && <Text style={s.nameSecondary}>{p.name}</Text>}
            <Text style={s.catLabel}>{p.category?.emoji} {lang === 'te' && p.category?.nameTelugu ? p.category.nameTelugu : p.category?.name}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={s.price}>₹{p.price}/{p.unit}</Text>
            {isManager && (
              <Text style={[s.stockBadge, { color: p.stock > 0 ? '#166534' : '#dc2626' }]}>
                Stock: {p.stock}
              </Text>
            )}
          </View>
        </View>

        {p.description ? <Text style={s.desc} numberOfLines={2}>{p.description}</Text> : null}

        {/* Action buttons */}
        {isManager ? (
          <View style={s.actionRow}>
            <TouchableOpacity style={s.waBtn} onPress={onWhatsApp}>
              <Text style={s.waBtnText}>💬</Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.editBtn} onPress={onEdit}>
              <Text style={s.editText}>✏️ Edit</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.toggleBtn, { backgroundColor: isUnavailable ? '#dcfce7' : '#fef9c3' }]}
              onPress={onToggle}
            >
              <Text style={{ fontSize: 12, fontWeight: '700', color: isUnavailable ? '#166534' : '#92400e' }}>
                {isUnavailable ? '✓ Enable' : '⊘ Disable'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={s.deleteBtn} onPress={onDelete}>
              <Text style={s.deleteBtnText}>🗑</Text>
            </TouchableOpacity>
          </View>
        ) : isCustomer ? (
          <View style={s.actionRow}>
            {isUnavailable ? (
              <View style={s.outOfStockBtn}>
                <Text style={s.outOfStockText}>Out of Stock</Text>
              </View>
            ) : (
              <TouchableOpacity style={s.orderBtn} onPress={onOrder}>
                <Text style={s.orderBtnText}>🛒 Order Now</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={[s.waBtn, { flex: 0, paddingHorizontal: 16 }]} onPress={onWhatsApp}>
              <Text style={s.waBtnText}>💬</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={s.actionRow}>
            <TouchableOpacity style={s.waBtn} onPress={onWhatsApp}>
              <Text style={s.waBtnText}>💬 {t.whatsapp}</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[s.loginPromptBtn]} onPress={() => router.push('/customerlogin')}>
              <Text style={s.loginPromptText}>🔑 Login to Order</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },
  header: { backgroundColor: '#166534', paddingHorizontal: 16, paddingTop: 60, paddingBottom: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  headerSub: { color: '#86efac', fontSize: 12, marginTop: 2 },
  callBtn: { backgroundColor: '#15803d', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  callText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  addCatBtn: { backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' },
  addCatText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  addProductBtn: { backgroundColor: '#22c55e', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 8 },
  addProductText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  catScroll: { maxHeight: 48, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  catBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, backgroundColor: '#f3f4f6', borderWidth: 1, borderColor: '#e5e7eb' },
  catBtnActive: { backgroundColor: '#166534', borderColor: '#166534' },
  catText: { fontSize: 12, color: '#374151', fontWeight: '600' },
  catTextActive: { color: '#fff' },
  list: { flex: 1, padding: 12 },
  catHeader: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 4, marginTop: 4, gap: 8 },
  catHeaderText: { fontSize: 15, fontWeight: '800', color: '#14532d', flex: 1 },
  catCount: { fontSize: 12, color: '#9ca3af', fontWeight: '600' },
  deleteCatBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  deleteCatText: { fontSize: 11, color: '#dc2626', fontWeight: '700' },
  empty: { alignItems: 'center', paddingVertical: 48 },
  emptyEmoji: { fontSize: 48, marginBottom: 8 },
  emptyText: { fontSize: 15, color: '#9ca3af' },
  emptyAddBtn: { marginTop: 16, backgroundColor: '#166534', paddingHorizontal: 20, paddingVertical: 10, borderRadius: 10 },
  emptyAddText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  card: { backgroundColor: '#fff', borderRadius: 14, marginBottom: 14, overflow: 'hidden', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 4, elevation: 2 },
  cardUnavailable: { opacity: 0.65 },
  unavailableBanner: { position: 'absolute', top: 12, right: 12, backgroundColor: '#dc2626', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, zIndex: 1 },
  unavailableBannerText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  photo: { width: '100%', height: 160, resizeMode: 'cover' },
  photoPlaceholder: { width: '100%', height: 130, backgroundColor: '#f0fdf4', alignItems: 'center', justifyContent: 'center' },
  photoEmoji: { fontSize: 52 },
  info: { padding: 14 },
  infoTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 },
  name: { fontSize: 16, fontWeight: '700', color: '#111827' },
  nameSecondary: { fontSize: 12, color: '#6b7280', marginTop: 1 },
  catLabel: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  price: { fontSize: 18, fontWeight: '800', color: '#166534' },
  stockBadge: { fontSize: 11, fontWeight: '600', marginTop: 3 },
  desc: { fontSize: 13, color: '#6b7280', marginBottom: 10 },
  actionRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  waBtn: { backgroundColor: '#dcfce7', padding: 10, borderRadius: 10, alignItems: 'center', flex: 1 },
  waBtnText: { color: '#166534', fontWeight: '700', fontSize: 13 },
  editBtn: { backgroundColor: '#eff6ff', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  editText: { color: '#1d4ed8', fontWeight: '700', fontSize: 12 },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 10, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  deleteBtn: { backgroundColor: '#fee2e2', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 10, alignItems: 'center' },
  deleteBtnText: { fontSize: 16 },
  orderBtn: { backgroundColor: '#166534', padding: 10, borderRadius: 10, alignItems: 'center', flex: 1 },
  orderBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  loginPromptBtn: { backgroundColor: '#f0fdf4', padding: 10, borderRadius: 10, alignItems: 'center', flex: 1, borderWidth: 1, borderColor: '#bbf7d0' },
  loginPromptText: { color: '#166534', fontWeight: '600', fontSize: 13 },
  outOfStockBtn: { backgroundColor: '#f3f4f6', padding: 10, borderRadius: 10, alignItems: 'center', flex: 1 },
  outOfStockText: { color: '#9ca3af', fontWeight: '700', fontSize: 13 },
  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalBox: { backgroundColor: '#fff', borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 24, paddingBottom: 44, maxHeight: '90%' },
  modalHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d', marginBottom: 4 },
  modalX: { fontSize: 22, color: '#9ca3af' },
  modalPrice: { color: '#166534', fontWeight: '700', fontSize: 16, marginBottom: 14 },
  label: { fontSize: 12, fontWeight: '600', color: '#374151', marginBottom: 4, marginTop: 8 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827', marginBottom: 4 },
  totalRow: { backgroundColor: '#f0fdf4', borderRadius: 10, padding: 14, marginVertical: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  totalLabel: { color: '#374151', fontSize: 14, fontWeight: '600' },
  totalVal: { color: '#166534', fontSize: 22, fontWeight: '800' },
  cancelBtn: { flex: 1, backgroundColor: '#f3f4f6', borderRadius: 10, padding: 14, alignItems: 'center' },
  cancelText: { color: '#374151', fontWeight: '600', fontSize: 15 },
  saveBtn: { flex: 2, backgroundColor: '#166534', borderRadius: 10, padding: 14, alignItems: 'center' },
  saveText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  // Checkout step
  summaryBox: { backgroundColor: '#f9fafb', borderRadius: 12, padding: 14, marginBottom: 16, marginTop: 12 },
  summaryHeading: { fontSize: 11, color: '#9ca3af', fontWeight: '700', marginBottom: 10, letterSpacing: 0.5 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  summaryItem: { fontSize: 14, color: '#374151', fontWeight: '600' },
  summaryDivider: { height: 1, backgroundColor: '#e5e7eb', marginVertical: 10 },
  summaryNote: { fontSize: 12, color: '#9ca3af', marginTop: 8 },
  payHeading: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 12 },
  payUPI: { backgroundColor: '#f0fdf4', borderRadius: 14, padding: 16, marginBottom: 10, borderWidth: 2, borderColor: '#166534', flexDirection: 'row', alignItems: 'center', gap: 12 },
  payUPITitle: { fontSize: 15, fontWeight: '700', color: '#166534' },
  payUPISub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  payCOD: { backgroundColor: '#f9fafb', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#d1d5db', flexDirection: 'row', alignItems: 'center', gap: 12 },
  payCODTitle: { fontSize: 15, fontWeight: '700', color: '#374151' },
  payCODSub: { fontSize: 12, color: '#6b7280', marginTop: 2 },
  // UPI step
  upiAmountBox: { backgroundColor: '#166534', borderRadius: 14, padding: 20, alignItems: 'center', marginBottom: 14, marginTop: 10 },
  upiIdBox: { backgroundColor: '#f9fafb', borderRadius: 12, padding: 14, marginBottom: 14, alignItems: 'center' },
  upiLabel: { fontSize: 11, color: '#9ca3af', marginBottom: 4 },
  upiId: { fontSize: 20, fontWeight: '800', color: '#111827', letterSpacing: 0.5 },
  upiName: { fontSize: 12, color: '#9ca3af', marginTop: 4 },
  upiAppRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  upiAppBtn: { flex: 1, backgroundColor: '#f9fafb', borderRadius: 12, paddingVertical: 14, alignItems: 'center', gap: 6, borderWidth: 1, borderColor: '#e5e7eb' },
  upiAppLabel: { fontSize: 11, fontWeight: '700', color: '#374151' },
  openUPIBtn: { backgroundColor: '#166534', borderRadius: 14, padding: 16, alignItems: 'center', marginBottom: 10 },
  paidBtn: { backgroundColor: '#dcfce7', borderRadius: 14, padding: 16, alignItems: 'center', borderWidth: 1, borderColor: '#86efac' },
  upiNote: { textAlign: 'center', fontSize: 11, color: '#9ca3af', marginTop: 10 },
})
