import * as LocalAuthentication from 'expo-local-authentication'
import * as SecureStore from 'expo-secure-store'

export const isAvailable = async () => {
  try {
    const hasHardware = await LocalAuthentication.hasHardwareAsync()
    const isEnrolled = await LocalAuthentication.isEnrolledAsync()
    return hasHardware && isEnrolled
  } catch {
    return false
  }
}

export const getBiometricLabel = async () => {
  try {
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync()
    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)
    if (hasFace && hasFingerprint) return 'Face ID / Fingerprint'
    if (hasFace) return 'Face ID'
    if (hasFingerprint) return 'Fingerprint'
    return 'Biometric'
  } catch {
    return 'Biometric'
  }
}

export const authenticate = async (reason = 'Verify your identity') => {
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: reason,
      fallbackLabel: 'Use PIN',
      cancelLabel: 'Cancel',
      disableDeviceFallback: false,
    })
    return result.success
  } catch {
    return false
  }
}

export const enableForCustomer = async (customer) => {
  await SecureStore.setItemAsync('biometricEnabled', 'true')
  await SecureStore.setItemAsync('biometricCustomerName', customer.name)
  await SecureStore.setItemAsync('biometricCustomerPhone', customer.phone)
}

export const disableBiometric = async () => {
  await SecureStore.deleteItemAsync('biometricEnabled')
  await SecureStore.deleteItemAsync('biometricCustomerName')
  await SecureStore.deleteItemAsync('biometricCustomerPhone')
}

export const getBiometricCustomer = async () => {
  try {
    const enabled = await SecureStore.getItemAsync('biometricEnabled')
    if (enabled !== 'true') return null
    const name = await SecureStore.getItemAsync('biometricCustomerName')
    const phone = await SecureStore.getItemAsync('biometricCustomerPhone')
    const token = await SecureStore.getItemAsync('customerToken')
    if (!token || !name) return null
    return { name, phone }
  } catch {
    return null
  }
}
