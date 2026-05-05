import { Tabs } from 'expo-router'
import { Platform, Text } from 'react-native'
import { useState, useEffect } from 'react'
import * as SecureStore from 'expo-secure-store'

export default function TabsLayout() {
  const [isStaff, setIsStaff] = useState(true) // default true to avoid flash for staff

  useEffect(() => {
    SecureStore.getItemAsync('user').then(u => setIsStaff(!!u))
  }, [])

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: '#166534',
        tabBarInactiveTintColor: '#9ca3af',
        tabBarStyle: {
          backgroundColor: '#fff',
          borderTopColor: '#e5e7eb',
          borderTopWidth: 1,
          paddingBottom: Platform.OS === 'ios' ? 16 : 6,
          paddingTop: 6,
          height: Platform.OS === 'ios' ? 80 : 60,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Dashboard',
          href: isStaff ? undefined : null,
          tabBarIcon: ({ color }) => <TabIcon emoji="🏠" color={color} />,
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: 'Products',
          href: isStaff ? undefined : null,
          tabBarIcon: ({ color }) => <TabIcon emoji="📦" color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: 'Orders',
          href: isStaff ? undefined : null,
          tabBarIcon: ({ color }) => <TabIcon emoji="🛒" color={color} />,
        }}
      />
      <Tabs.Screen
        name="catalog"
        options={{
          title: 'Catalog',
          tabBarIcon: ({ color }) => <TabIcon emoji="🌐" color={color} />,
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: 'More',
          href: isStaff ? undefined : null,
          tabBarIcon: ({ color }) => <TabIcon emoji="☰" color={color} />,
        }}
      />
    </Tabs>
  )
}

function TabIcon({ emoji, color }) {
  return <Text style={{ fontSize: 22, opacity: color === '#166534' ? 1 : 0.5 }}>{emoji}</Text>
}
