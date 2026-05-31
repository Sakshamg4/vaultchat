'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Shield, Mail, Lock, User } from 'lucide-react'
import { api } from '@/lib/api'
import { useAuthStore } from '@/store/auth'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'

export function AuthForm() {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({ email: '', password: '', displayName: '' })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { setAuth } = useAuthStore()
  const router = useRouter()
  const { toast } = useToast()

  function validate() {
    const e: Record<string, string> = {}
    if (!form.email.includes('@')) e.email = 'Valid email required'
    if (form.password.length < 8) e.password = 'Min 8 characters'
    if (mode === 'register' && !form.displayName.trim()) e.displayName = 'Name required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!validate()) return
    setLoading(true)
    try {
      const result = mode === 'login'
        ? await api.auth.login({ email: form.email, password: form.password })
        : await api.auth.register({ email: form.email, password: form.password, displayName: form.displayName })
      setAuth(result.token, result.user)
      toast(`Welcome${mode === 'register' ? ', ' + result.user.displayName : ' back'}! 🔐`, 'ok')
      router.push('/')
    } catch (err: any) {
      toast(err.message, 'err')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -left-40 w-96 h-96 bg-indigo-600/8 rounded-full blur-[100px]" />
        <div className="absolute bottom-0 right-0 w-80 h-80 bg-violet-600/6 rounded-full blur-[100px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgba(255,255,255,0.015)_1px,transparent_0)] bg-[size:32px_32px]" />
      </div>
      <div className="w-full max-w-sm relative z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="w-14 h-14 bg-gradient-to-br from-indigo-500 to-violet-500 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-xl shadow-indigo-500/25">
            <Shield className="w-7 h-7 text-white" strokeWidth={2} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight">VaultChat</h1>
          <p className="text-sm text-white/40 mt-1">End-to-end encrypted developer chat</p>
        </div>

        {/* Card */}
        <div className="bg-white/[0.03] border border-white/8 rounded-2xl p-6">
          {/* Tabs */}
          <div className="flex bg-white/5 rounded-xl p-1 mb-6">
            {(['login','register'] as const).map(m => (
              <button key={m} onClick={() => { setMode(m); setErrors({}) }}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all capitalize ${mode === m ? 'bg-indigo-500 text-white shadow-sm' : 'text-white/40 hover:text-white/70'}`}>
                {m === 'login' ? 'Sign in' : 'Sign up'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-4">
            {mode === 'register' && (
              <Input label="Full name" placeholder="Rahul Kumar" value={form.displayName}
                onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} error={errors.displayName} />
            )}
            <Input label="Email" type="email" placeholder="you@company.com" value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))} error={errors.email} />
            <Input label="Password" type="password" placeholder="min 8 characters" value={form.password}
              onChange={e => setForm(f => ({ ...f, password: e.target.value }))} error={errors.password} />
            <Button type="submit" loading={loading} className="w-full mt-2" size="lg">
              {mode === 'login' ? 'Sign in →' : 'Create account →'}
            </Button>
          </form>

          <p className="text-center text-xs text-white/25 mt-5">
            Your keys are generated in the browser. We never see your secrets.
          </p>
        </div>
      </div>
    </div>
  )
}
