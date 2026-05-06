import axios from 'axios'
import * as SecureStore from 'expo-secure-store'

// ⚠️ CHANGE THIS LINE WHEN GOING LIVE:
// DEV (home WiFi): 'http://192.168.0.16:5000/api'
// LIVE (after hosting): 'https://your-app.railway.app/api'
const API_URL = 'http://192.168.0.16:5000/api'

const api = axios.create({ baseURL: API_URL, timeout: 10000 })

api.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const login = (data) => api.post('/auth/login', data)
export const saveStaffPushToken = (pushToken) => api.post('/auth/push-token', { pushToken })
export const forgotPassword = (phone) => axios.post(`${API_URL}/auth/forgot-password`, { phone })
export const resetPassword = (data) => axios.post(`${API_URL}/auth/reset-password`, data)

export const getCategories = (params) => api.get('/categories', { params })
export const addCategory = (data) => api.post('/categories', data)
export const updateCategory = (id, data) => api.put(`/categories/${id}`, data)
export const deleteCategory = (id) => api.delete(`/categories/${id}`)

export const getProducts = (params) => api.get('/products', { params })
export const getProductById = (id) => api.get(`/products/${id}`)
export const getPublicProducts = () => api.get('/products/public')
export const addProduct = (data) => api.post('/products', data, { headers: { 'Content-Type': 'multipart/form-data' } })
export const updateProduct = (id, data) => api.put(`/products/${id}`, data, { headers: { 'Content-Type': 'multipart/form-data' } })
export const deleteProduct = (id) => api.delete(`/products/${id}`)
export const toggleProductAvailability = (id) => api.put(`/products/${id}/toggle`)

export const getOrders = (params) => api.get('/orders', { params })
export const createOrder = (data) => api.post('/orders', data)
export const updateOrder = (id, data) => api.put(`/orders/${id}`, data)

export const getCustomers = (params) => api.get('/customers', { params })
export const getCustomerById = (id) => api.get(`/customers/${id}`)
export const addCustomer = (data) => api.post('/customers', data)
export const updateCustomer = (id, data) => api.put(`/customers/${id}`, data)

export const getDashboard = () => api.get('/dashboard')

export const getInventory = () => api.get('/inventory')
export const addInventoryItem = (data) => api.post('/inventory', data)
export const updateInventoryStock = (id, data) => api.put(`/inventory/${id}`, data)
export const deleteInventoryItem = (id) => api.delete(`/inventory/${id}`)

export const getAnimals = (params) => api.get('/animals', { params })
export const getPublicAnimals = () => api.get('/animals/public')
export const addAnimal = (data) => api.post('/animals', data, { headers: { 'Content-Type': 'multipart/form-data' } })
export const addAnimalJson = (data) => api.post('/animals', data)
export const updateAnimal = (id, data) => api.put(`/animals/${id}`, data, { headers: { 'Content-Type': 'multipart/form-data' } })
export const updateAnimalJson = (id, data) => api.put(`/animals/${id}`, data)
export const deleteAnimal = (id) => api.delete(`/animals/${id}`)

export const getEmployees = () => api.get('/employees')
export const addEmployee = (data) => api.post('/employees', data)
export const updateEmployee = (id, data) => api.put(`/employees/${id}`, data)
export const deleteEmployee = (id) => api.delete(`/employees/${id}`)

// HEALTH
export const getHealthRecords = (animalId) => api.get('/health', { params: { animalId } })
export const getAllHealthRecords = (params) => api.get('/health', { params })
export const addHealthRecord = (data) => api.post('/health', data)
export const updateHealthRecord = (id, data) => api.put(`/health/${id}`, data)
export const deleteHealthRecord = (id) => api.delete(`/health/${id}`)

// WEIGHT
export const getWeightLogs = (animalId) => api.get(`/weight/${animalId}`)
export const addWeightLog = (data) => api.post('/weight', data)
export const deleteWeightLog = (id) => api.delete(`/weight/${id}`)

// BREEDING
export const getBreedingRecords = (params) => api.get('/breeding', { params })
export const addBreedingRecord = (data) => api.post('/breeding', data)
export const updateBreedingRecord = (id, data) => api.put(`/breeding/${id}`, data)
export const deleteBreedingRecord = (id) => api.delete(`/breeding/${id}`)

// EXPENSES
export const getExpenses = (params) => api.get('/expenses', { params })
export const addExpense = (data) => api.post('/expenses', data)
export const updateExpense = (id, data) => api.put(`/expenses/${id}`, data)
export const deleteExpense = (id) => api.delete(`/expenses/${id}`)

// TASKS
export const getTasks = (params) => api.get('/tasks', { params })
export const createTask = (data) => api.post('/tasks', data)
export const updateTask = (id, data) => api.put(`/tasks/${id}`, data)
export const deleteTask = (id) => api.delete(`/tasks/${id}`)

// ATTENDANCE
export const getAttendance = (params) => api.get('/attendance', { params })
export const getAttendanceSummary = (params) => api.get('/attendance/summary', { params })
export const markAttendance = (data) => api.post('/attendance', data)

// REPORTS
export const getReports = (period) => api.get('/reports', { params: { period } })
export const placePublicOrder = (data) => api.post('/reports/public-order', data)

// DELIVERY
export const getShipments = (params) => api.get('/delivery/shipments', { params })
export const createShipment = (data) => api.post('/delivery/shipments', data)
export const updateShipment = (id, data) => api.put(`/delivery/shipments/${id}`, data)
export const getDeliveryPartners = () => api.get('/delivery/partners')
export const addDeliveryPartner = (data) => api.post('/delivery/partners', data)
export const updateDeliveryPartner = (id, data) => api.put(`/delivery/partners/${id}`, data)
export const deleteDeliveryPartner = (id) => api.delete(`/delivery/partners/${id}`)

// PUBLIC TRACKING — no auth needed
export const trackShipmentPublic = (code) => axios.get(`${API_URL}/delivery/shipments/track/${code}`)

// CUSTOMER PORTAL — public OTP auth
export const sendCustomerOtp = (phone) => axios.post(`${API_URL}/customers/send-otp`, { phone })
export const verifyCustomerOtp = (data) => axios.post(`${API_URL}/customers/verify-otp`, data)

// CUSTOMER PORTAL — customer token
const customerApi = axios.create({ baseURL: API_URL, timeout: 10000 })
customerApi.interceptors.request.use(async (config) => {
  const token = await SecureStore.getItemAsync('customerToken')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})
export const getMyOrders = () => customerApi.get('/customers/me/orders')
export const placeCustomerOrder = (data) => customerApi.post('/customers/me/orders', data)
export const cancelMyOrder = (id) => customerApi.patch(`/customers/me/orders/${id}/cancel`)
export const savePushToken = (pushToken) => customerApi.post('/customers/me/push-token', { pushToken })

// SETTINGS
export const getSettings = () => axios.get(`${API_URL}/settings`)
export const updateSettings = (data) => api.put('/settings', data)

// REVIEWS
export const getProductReviews = (productId) => axios.get(`${API_URL}/reviews/product/${productId}`)
export const addReview = (data) => customerApi.post('/reviews', data)
export const getAllReviews = () => api.get('/reviews')
export const hideReview = (id) => api.patch(`/reviews/${id}/hide`)
export const restoreReview = (id) => api.patch(`/reviews/${id}/restore`)

// BOOKINGS
export const placeBooking = (data) => customerApi.post('/bookings', data)
export const getMyBookings = () => customerApi.get('/bookings/me')
export const cancelBooking = (id) => customerApi.patch(`/bookings/me/${id}/cancel`)
export const getAllBookings = () => api.get('/bookings')
export const updateBooking = (id, data) => api.put(`/bookings/${id}`, data)

export default api
