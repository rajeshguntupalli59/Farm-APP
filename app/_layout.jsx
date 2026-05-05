import { Stack } from 'expo-router'

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="customerlogin" />
      <Stack.Screen name="customerportal" />
      <Stack.Screen name="addproduct" />
      <Stack.Screen name="customers" />
      <Stack.Screen name="inventory" />
      <Stack.Screen name="tasks" />
      <Stack.Screen name="attendance" />
      <Stack.Screen name="health" />
      <Stack.Screen name="expenses" />
      <Stack.Screen name="reports" />
      <Stack.Screen name="delivery" />
      <Stack.Screen name="track" />
      <Stack.Screen name="animals" />
      <Stack.Screen name="customerdetail" />
      <Stack.Screen name="employees" />
    </Stack>
  )
}
