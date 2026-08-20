import axios from 'axios'

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

export function passcodeKey(slug) {
  return `victory-ocr-passcode-${slug}`
}

export function makeClient(slug) {
  const passcode = sessionStorage.getItem(passcodeKey(slug)) || ''
  const client = axios.create({
    baseURL: `${API_BASE}/api/${slug}`,
    headers: { 'X-App-Passcode': passcode },
  })
  return client
}

export async function checkPasscode(slug, passcode) {
  const client = axios.create({
    baseURL: `${API_BASE}/api/${slug}`,
    headers: { 'X-App-Passcode': passcode },
  })
  await client.get('/invoices')
  sessionStorage.setItem(passcodeKey(slug), passcode)
}
