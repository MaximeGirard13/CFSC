import { Check, Eye, EyeOff, Circle } from 'lucide-react'
import { useState } from 'react'
import { passwordRules } from '@/domain/password'
import { Field, Input } from './forms'

type Props = {
  label: string
  value: string
  onChange: (value: string) => void
  /** Création ou changement : affiche les règles et autorise le nouveau mot de passe */
  creating?: boolean
  /** Champ de confirmation : nouveau mot de passe attendu, mais sans rappeler les règles */
  confirming?: boolean
}

/** Champ mot de passe avec bouton afficher/masquer et, à la création, la liste des règles */
export function PasswordField({ label, value, onChange, creating = false, confirming = false }: Props) {
  const [visible, setVisible] = useState(false)
  const rules = passwordRules(value)

  return (
    <div className="space-y-2">
      <Field label={label}>
        <div className="relative">
          <Input
            type={visible ? 'text' : 'password'} required className="pr-12"
            autoComplete={creating || confirming ? 'new-password' : 'current-password'}
            value={value} onChange={(e) => onChange(e.target.value)}
          />
          <button type="button" onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-200">
            {visible ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
      </Field>
      {creating && (
        <ul className="grid gap-1 text-xs" aria-live="polite">
          {rules.map((rule) => (
            <li key={rule.id} className={`flex items-center gap-1.5 ${rule.ok ? 'text-emerald-400' : 'text-slate-500'}`}>
              {rule.ok ? <Check className="size-3.5" /> : <Circle className="size-3.5" />}
              {rule.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
