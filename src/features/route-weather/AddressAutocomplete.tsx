import { useEffect, useState } from 'react'
import { Input } from '@/components/ui/forms'
import { searchAddress, type Address } from '@/services/geoRoutingApi'

/** Suggestions d'adresses françaises, actives seulement avec consentement */
export function AddressAutocomplete({ value, suggest, onChange, onSelect }: {
  value: string; suggest: boolean
  onChange: (value: string) => void; onSelect: (address: Address) => void
}) {
  const [results, setResults] = useState<Address[]>([])
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!suggest || !typing || value.trim().length < 4) {
      setResults([])
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      searchAddress(value, controller.signal).then(setResults).catch(() => setResults([]))
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [value, suggest, typing])

  return (
    <div className="relative">
      <Input aria-label="Adresse" autoComplete="street-address" maxLength={200} value={value}
        placeholder="12 rue des Lilas, Toulouse"
        onChange={(e) => {
          setTyping(true)
          onChange(e.target.value)
        }} />
      {results.length > 0 && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-xl border border-slate-700 bg-slate-800 shadow-xl">
          {results.map((address) => (
            <li key={address.label}>
              <button type="button" className="w-full px-3 py-3 text-left text-sm hover:bg-slate-700"
                onClick={() => {
                  setTyping(false)
                  setResults([])
                  onSelect(address)
                }}>
                {address.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
