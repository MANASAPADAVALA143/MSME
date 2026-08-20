import { useParams } from 'react-router-dom'
import { useEffect, useState } from 'react'
import { passcodeKey, checkPasscode } from './api'
import Dashboard from './pages/Dashboard.jsx'

export default function App() {
  const { slug } = useParams()
  const [unlocked, setUnlocked] = useState(() => !!sessionStorage.getItem(passcodeKey(slug)))
  const [passcode, setPasscode] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    setUnlocked(!!sessionStorage.getItem(passcodeKey(slug)))
  }, [slug])

  async function submit(e) {
    e.preventDefault()
    setError('')
    setChecking(true)
    try {
      await checkPasscode(slug, passcode)
      setUnlocked(true)
    } catch (err) {
      if (err?.response?.status === 404) {
        setError('This link is not valid.')
      } else {
        setError('Incorrect passcode.')
      }
    } finally {
      setChecking(false)
    }
  }

  if (unlocked) {
    return <Dashboard slug={slug} />
  }

  return (
    <div className="gate-wrap">
      <div className="gate-card">
        <div className="logo">VC</div>
        <h1>Victory Construction</h1>
        <p>Dashboard — enter the shared passcode to continue.</p>
        <form onSubmit={submit}>
          <input
            type="password"
            placeholder="Passcode"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            autoFocus
          />
          {error && <div className="gate-error">{error}</div>}
          <button type="submit" disabled={checking || !passcode}>
            {checking ? 'Checking…' : 'Enter'}
          </button>
        </form>
      </div>
    </div>
  )
}
