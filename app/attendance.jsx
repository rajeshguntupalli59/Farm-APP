import { useState, useEffect } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, ActivityIndicator,
} from 'react-native'
import * as SecureStore from 'expo-secure-store'
import { router } from 'expo-router'
import { strings } from '../lib/lang'
import { getEmployees, getAttendanceSummary, getAttendance, markAttendance } from './api'

const STATUS_META = {
  PRESENT:  { color: '#16a34a', bg: '#dcfce7', dot: '#16a34a', label: 'present' },
  ABSENT:   { color: '#dc2626', bg: '#fee2e2', dot: '#dc2626', label: 'absent' },
  HALF_DAY: { color: '#ea580c', bg: '#ffedd5', dot: '#ea580c', label: 'halfDay' },
  LEAVE:    { color: '#2563eb', bg: '#dbeafe', dot: '#2563eb', label: 'leave' },
}

const WEEKDAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

function daysInMonth(month, year) {
  return new Date(year, month, 0).getDate()
}

function getWeekday(day, month, year) {
  return new Date(year, month - 1, day).getDay()
}

function toDateStr(day, month, year) {
  const mm = String(month).padStart(2, '0')
  const dd = String(day).padStart(2, '0')
  return `${year}-${mm}-${dd}`
}

const MONTHS = [
  'January','February','March','April','May','June',
  'July','August','September','October','November','December',
]

export default function AttendanceScreen() {
  const now = new Date()
  const [lang, setLangState] = useState('en')
  const [user, setUser] = useState(null)
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year, setYear] = useState(now.getFullYear())

  const [employees, setEmployees] = useState([])
  const [summary, setSummary] = useState([])
  const [loading, setLoading] = useState(true)

  // Modal state
  const [modalVisible, setModalVisible] = useState(false)
  const [modalEmployee, setModalEmployee] = useState(null)
  const [modalDate, setModalDate] = useState('')
  const [modalStatus, setModalStatus] = useState('PRESENT')
  const [modalNotes, setModalNotes] = useState('')
  const [saving, setSaving] = useState(false)

  // Daily grid: { [userId]: { [dateStr]: status } }
  const [dailyMap, setDailyMap] = useState({})
  const [gridLoading, setGridLoading] = useState(false)

  const t = strings[lang]

  useEffect(() => { init() }, [])

  useEffect(() => {
    if (user) fetchData()
  }, [month, year, user])

  const init = async () => {
    const savedLang = await SecureStore.getItemAsync('lang')
    if (savedLang) setLangState(savedLang)
    const userData = await SecureStore.getItemAsync('user')
    if (!userData) { router.replace('/'); return }
    const u = JSON.parse(userData)
    if (u.role === 'EMPLOYEE') { router.replace('/'); return }
    setUser(u)
  }

  const fetchData = async () => {
    setLoading(true)
    try {
      const [empRes, sumRes] = await Promise.all([
        getEmployees(),
        getAttendanceSummary({ month, year }),
      ])
      const emps = empRes.data.employees || []
      setEmployees(emps)
      setSummary(sumRes.data.summary || [])
      await fetchDailyGrid(emps)
    } catch (err) {
      if (err.response?.status === 401) {
        await SecureStore.deleteItemAsync('token')
        router.replace('/')
      }
    } finally {
      setLoading(false)
    }
  }

  const fetchDailyGrid = async (emps) => {
    setGridLoading(true)
    try {
      const results = await Promise.all(
        emps.map(emp =>
          getAttendance({ userId: emp.id, month, year })
            .then(res => ({ userId: emp.id, records: res.data.records || [] }))
            .catch(() => ({ userId: emp.id, records: [] }))
        )
      )
      const map = {}
      results.forEach(({ userId, records }) => {
        map[userId] = {}
        records.forEach(r => {
          const d = r.date ? r.date.slice(0, 10) : null
          if (d) map[userId][d] = r.status
        })
      })
      setDailyMap(map)
    } finally {
      setGridLoading(false)
    }
  }

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear(y => y - 1) }
    else setMonth(m => m - 1)
  }

  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear(y => y + 1) }
    else setMonth(m => m + 1)
  }

  const openMark = (employee, dateStr) => {
    setModalEmployee(employee)
    setModalDate(dateStr)
    const existing = dailyMap[employee.id]?.[dateStr]
    setModalStatus(existing || 'PRESENT')
    setModalNotes('')
    setModalVisible(true)
  }

  const openMarkToday = (employee) => {
    const todayStr = toDateStr(now.getDate(), now.getMonth() + 1, now.getFullYear())
    openMark(employee, todayStr)
  }

  const handleMark = async () => {
    if (!modalEmployee || !modalDate) return
    setSaving(true)
    try {
      await markAttendance({
        userId: modalEmployee.id,
        date: modalDate,
        status: modalStatus,
        notes: modalNotes,
      })
      setModalVisible(false)
      setModalNotes('')
      fetchData()
    } catch (err) {
      Alert.alert('Error', err.response?.data?.message || 'Failed to mark attendance')
    } finally {
      setSaving(false)
    }
  }

  const getSummaryForEmployee = (empId) =>
    summary.find(s => s.userId === empId) || { present: 0, absent: 0, halfDay: 0, leave: 0, total: 0 }

  const totalDays = daysInMonth(month, year)
  const days = Array.from({ length: totalDays }, (_, i) => i + 1)

  const isTodayInView =
    now.getMonth() + 1 === month && now.getFullYear() === year

  return (
    <View style={s.root}>
      {/* Header */}
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.back()} style={s.backBtn}>
          <Text style={s.backText}>←</Text>
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={s.headerTitle}>{t.attendance}</Text>
          <View style={s.monthRow}>
            <TouchableOpacity onPress={prevMonth} style={s.monthArrow}>
              <Text style={s.monthArrowText}>←</Text>
            </TouchableOpacity>
            <Text style={s.monthLabel}>{MONTHS[month - 1]} {year}</Text>
            <TouchableOpacity onPress={nextMonth} style={s.monthArrow}>
              <Text style={s.monthArrowText}>→</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {loading ? (
        <View style={s.centered}>
          <ActivityIndicator size="large" color="#166534" />
        </View>
      ) : employees.length === 0 ? (
        <View style={s.centered}>
          <Text style={{ fontSize: 40, marginBottom: 8 }}>👤</Text>
          <Text style={s.emptyText}>No employees found</Text>
        </View>
      ) : (
        <ScrollView style={s.scroll} contentContainerStyle={{ paddingBottom: 32 }}>

          {/* Summary Cards */}
          <Text style={s.sectionTitle}>Monthly Summary</Text>
          {employees.map(emp => {
            const sum = getSummaryForEmployee(emp.id)
            return (
              <View key={emp.id} style={s.card}>
                <View style={s.cardHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.empName}>{emp.name}</Text>
                    <View style={s.roleBadge}>
                      <Text style={s.roleBadgeText}>{emp.role}</Text>
                    </View>
                  </View>
                  {isTodayInView && (
                    <TouchableOpacity
                      style={s.markTodayBtn}
                      onPress={() => openMarkToday(emp)}
                    >
                      <Text style={s.markTodayText}>Mark Today</Text>
                    </TouchableOpacity>
                  )}
                </View>
                <View style={s.countRow}>
                  <View style={[s.countBadge, { backgroundColor: STATUS_META.PRESENT.bg }]}>
                    <Text style={[s.countNum, { color: STATUS_META.PRESENT.color }]}>{sum.present}</Text>
                    <Text style={[s.countLabel, { color: STATUS_META.PRESENT.color }]}>{t.present}</Text>
                  </View>
                  <View style={[s.countBadge, { backgroundColor: STATUS_META.ABSENT.bg }]}>
                    <Text style={[s.countNum, { color: STATUS_META.ABSENT.color }]}>{sum.absent}</Text>
                    <Text style={[s.countLabel, { color: STATUS_META.ABSENT.color }]}>{t.absent}</Text>
                  </View>
                  <View style={[s.countBadge, { backgroundColor: STATUS_META.HALF_DAY.bg }]}>
                    <Text style={[s.countNum, { color: STATUS_META.HALF_DAY.color }]}>{sum.halfDay}</Text>
                    <Text style={[s.countLabel, { color: STATUS_META.HALF_DAY.color }]}>{t.halfDay}</Text>
                  </View>
                  <View style={[s.countBadge, { backgroundColor: STATUS_META.LEAVE.bg }]}>
                    <Text style={[s.countNum, { color: STATUS_META.LEAVE.color }]}>{sum.leave}</Text>
                    <Text style={[s.countLabel, { color: STATUS_META.LEAVE.color }]}>{t.leave}</Text>
                  </View>
                </View>
              </View>
            )
          })}

          {/* Calendar Grid */}
          <Text style={s.sectionTitle}>Daily Grid</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View>
              {/* Column headers */}
              <View style={s.gridHeaderRow}>
                <View style={s.gridNameCell}>
                  <Text style={s.gridNameHeaderText}>Employee</Text>
                </View>
                {days.map(d => {
                  const wd = getWeekday(d, month, year)
                  const isSun = wd === 0
                  return (
                    <View key={d} style={s.gridDayCell}>
                      <Text style={[s.gridDayNum, isSun && s.gridSunText]}>{d}</Text>
                      <Text style={[s.gridWeekLetter, isSun && s.gridSunText]}>
                        {WEEKDAY_LETTERS[wd]}
                      </Text>
                    </View>
                  )
                })}
              </View>

              {/* Employee rows */}
              {gridLoading ? (
                <View style={{ padding: 20, alignItems: 'center' }}>
                  <ActivityIndicator size="small" color="#166534" />
                </View>
              ) : employees.map((emp, idx) => (
                <View key={emp.id} style={[s.gridRow, idx % 2 === 1 && s.gridRowAlt]}>
                  <View style={s.gridNameCell}>
                    <Text style={s.gridEmpName} numberOfLines={1}>{emp.name}</Text>
                  </View>
                  {days.map(d => {
                    const dateStr = toDateStr(d, month, year)
                    const status = dailyMap[emp.id]?.[dateStr]
                    const meta = status ? STATUS_META[status] : null
                    const isToday =
                      d === now.getDate() &&
                      month === now.getMonth() + 1 &&
                      year === now.getFullYear()
                    return (
                      <TouchableOpacity
                        key={d}
                        style={[s.gridCell, isToday && s.gridCellToday]}
                        onPress={() => openMark(emp, dateStr)}
                      >
                        <View style={[
                          s.dot,
                          { backgroundColor: meta ? meta.dot : '#d1d5db' }
                        ]} />
                      </TouchableOpacity>
                    )
                  })}
                </View>
              ))}
            </View>
          </ScrollView>

          {/* Legend */}
          <View style={s.legend}>
            {Object.entries(STATUS_META).map(([key, meta]) => (
              <View key={key} style={s.legendItem}>
                <View style={[s.dot, { backgroundColor: meta.dot }]} />
                <Text style={s.legendLabel}>{t[meta.label]}</Text>
              </View>
            ))}
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#d1d5db' }]} />
              <Text style={s.legendLabel}>Unmarked</Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* Mark Attendance Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={s.modalContainer}>
          <View style={s.modalHandleBar} />

          <View style={s.modalHeader}>
            <View>
              <Text style={s.modalTitle}>Mark Attendance</Text>
              {modalEmployee && (
                <Text style={s.modalSub}>{modalEmployee.name}</Text>
              )}
              {modalDate ? (
                <Text style={s.modalSub}>
                  {new Date(modalDate + 'T00:00:00').toLocaleDateString('en-IN', {
                    weekday: 'short', day: 'numeric', month: 'short', year: 'numeric'
                  })}
                </Text>
              ) : null}
            </View>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Text style={s.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          {/* 2x2 status grid */}
          <View style={s.statusGrid}>
            {['PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE'].map(st => {
              const meta = STATUS_META[st]
              const active = modalStatus === st
              return (
                <TouchableOpacity
                  key={st}
                  style={[
                    s.statusBtn,
                    { borderColor: meta.color },
                    active && { backgroundColor: meta.bg },
                  ]}
                  onPress={() => setModalStatus(st)}
                >
                  <View style={[s.dot, { backgroundColor: meta.dot, width: 12, height: 12 }]} />
                  <Text style={[s.statusBtnText, { color: meta.color }]}>
                    {t[meta.label]}
                  </Text>
                  {active && <Text style={[s.statusCheck, { color: meta.color }]}>✓</Text>}
                </TouchableOpacity>
              )
            })}
          </View>

          <Text style={s.fieldLabel}>Notes (optional)</Text>
          <TextInput
            style={s.input}
            value={modalNotes}
            onChangeText={setModalNotes}
            placeholder="Any remarks..."
            placeholderTextColor="#9ca3af"
            multiline
            numberOfLines={3}
          />

          <View style={s.modalBtns}>
            <TouchableOpacity style={s.cancelBtn} onPress={() => setModalVisible(false)}>
              <Text style={s.cancelText}>{t.cancel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[s.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleMark}
              disabled={saving}
            >
              <Text style={s.saveBtnText}>{saving ? t.saving : t.save}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  )
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f0fdf4' },

  // Header
  header: {
    backgroundColor: '#166534',
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  backBtn: { padding: 4, marginTop: 2 },
  backText: { color: '#86efac', fontSize: 20 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '800' },
  monthRow: { flexDirection: 'row', alignItems: 'center', marginTop: 6, gap: 10 },
  monthArrow: { padding: 4 },
  monthArrowText: { color: '#86efac', fontSize: 16, fontWeight: '700' },
  monthLabel: { color: '#fff', fontSize: 14, fontWeight: '600', minWidth: 120, textAlign: 'center' },

  scroll: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 80 },
  emptyText: { fontSize: 15, color: '#9ca3af' },

  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#166534',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 8,
  },

  // Summary card
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    marginHorizontal: 12,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  empName: { fontSize: 15, fontWeight: '700', color: '#111827' },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#f3f4f6',
    borderRadius: 20,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 4,
  },
  roleBadgeText: { fontSize: 10, fontWeight: '700', color: '#6b7280' },
  markTodayBtn: {
    backgroundColor: '#166534',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 8,
  },
  markTodayText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  countRow: { flexDirection: 'row', gap: 8 },
  countBadge: {
    flex: 1,
    borderRadius: 8,
    paddingVertical: 8,
    alignItems: 'center',
  },
  countNum: { fontSize: 18, fontWeight: '800' },
  countLabel: { fontSize: 10, fontWeight: '600', marginTop: 2 },

  // Grid
  gridHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#166534',
    paddingVertical: 6,
  },
  gridNameCell: {
    width: 100,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  gridNameHeaderText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  gridDayCell: {
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  gridDayNum: { color: '#fff', fontSize: 11, fontWeight: '700' },
  gridWeekLetter: { color: '#86efac', fontSize: 9 },
  gridSunText: { color: '#fca5a5' },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    backgroundColor: '#fff',
  },
  gridRowAlt: { backgroundColor: '#f0fdf4' },
  gridEmpName: { fontSize: 11, fontWeight: '600', color: '#374151' },
  gridCell: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridCellToday: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#166534',
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  // Legend
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 4,
  },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendLabel: { fontSize: 11, color: '#6b7280', fontWeight: '500' },

  // Modal
  modalContainer: {
    flex: 1,
    backgroundColor: '#fff',
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
  modalHandleBar: {
    width: 40,
    height: 4,
    backgroundColor: '#d1d5db',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 20,
    marginTop: 8,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#14532d' },
  modalSub: { fontSize: 13, color: '#6b7280', marginTop: 3 },
  modalClose: { fontSize: 22, color: '#9ca3af', padding: 4 },

  statusGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statusBtn: {
    width: '47%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#d1d5db',
    backgroundColor: '#f9fafb',
  },
  statusBtnText: { fontSize: 14, fontWeight: '700', flex: 1 },
  statusCheck: { fontSize: 16, fontWeight: '700' },

  fieldLabel: { fontSize: 13, fontWeight: '600', color: '#374151', marginBottom: 6 },
  input: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#111827',
    marginBottom: 20,
    textAlignVertical: 'top',
    minHeight: 80,
  },
  modalBtns: { flexDirection: 'row', gap: 10 },
  cancelBtn: {
    flex: 1,
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#d1d5db',
    alignItems: 'center',
  },
  cancelText: { color: '#374151', fontWeight: '600' },
  saveBtn: {
    flex: 1,
    backgroundColor: '#166534',
    padding: 14,
    borderRadius: 10,
    alignItems: 'center',
  },
  saveBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
