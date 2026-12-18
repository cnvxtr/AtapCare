import { createContext, useContext, useState, useEffect, useRef, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { stripDark } from '../lib/theme'
import { setAuditActor } from '../services/master-data'

interface UserProfile {
    id: string
    email: string
    full_name: string
    username: string
    role: string
    roles: string
    last_login: string | null
    avatar_url?: string | null
    wa_number?: string | null
    customer_id?: string | null
    site_id?: string | null
    unit_id?: string | null
    status: string
    is_deleted?: boolean
}

interface AuthContextType {
    isAuthenticated: boolean
    user: UserProfile | null
    lastLoginTime: string | null
    loading: boolean
    login: (username: string, password: string) => Promise<{ error: string | null }>
    register: (name: string, email: string, phone: string, password: string, companyCode?: string) => Promise<{ error: string | null; ok?: boolean }>
    logout: () => Promise<void>
    switchRole: (role: string) => Promise<{ error: string | null }>
    applyRole: (role: string) => void
    refreshUser: () => Promise<void>
    roleVersion: number
    manualSwitching: boolean
    setManualSwitching: (value: boolean) => void
    manualSwitchRef: { current: boolean }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

const AUTH_ERRORS: Record<string, string> = {
    'Invalid login credentials': 'Nama pengguna atau kata sandi salah.',
    'Email not confirmed': 'Email belum dikonfirmasi. Cek kotak masuk Anda.',
    'User already registered': 'Email sudah terdaftar. Silakan masuk atau gunakan email lain.',
    'Password should be at least 6 characters': 'Kata sandi minimal 6 karakter.',
    'New password should be different from the old password.': 'Kata sandi baru harus berbeda dari yang lama.',
}
// eslint-disable-next-line react-refresh/only-export-components
export const authErrorMessage = (message?: string | null): string =>
    (message && AUTH_ERRORS[message]) || 'Terjadi kesalahan. Silakan coba lagi.'

export const AuthProvider = ({ children }: { children: ReactNode }) => {
    const [isAuthenticated, setIsAuthenticated] = useState(false)
    const [user, setUser] = useState<UserProfile | null>(null)
    const [lastLoginTime, setLastLoginTime] = useState<string | null>(null)
    const [loading, setLoading] = useState(true)
    const [roleVersion, setRoleVersion] = useState(0)
    const [manualSwitching, setManualSwitching] = useState(false)
    const manualSwitchRef = useRef(false)
    const navigate = useNavigate()
    const registeringRef = useRef(false)

    const isDeactivated = (p: UserProfile) => p.status === 'nonaktif' || !!p.is_deleted

    const fetchUserProfile = async (userId: string) => {
        const { data, error } = await supabase
            .from('users')
            .select('*')
            .eq('id', userId)
            .single()

        if (error) {
            console.error('Error fetching user profile:', error)
            return null
        }
        return data as UserProfile
    }

    useEffect(() => {
        const getSession = async () => {
            const { data: { session } } = await supabase.auth.getSession()
            if (session?.user) {
                const profile = await fetchUserProfile(session.user.id)
                if (profile && !isDeactivated(profile)) {
                    setUser(profile)
                    setAuditActor(profile.full_name)
                    setIsAuthenticated(true)
                    if (profile.last_login) {
                        const date = new Date(profile.last_login)
                        setLastLoginTime(`${date.getDate()} ${date.toLocaleString('id-ID', { month: 'short' })} ${date.getFullYear()}, ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`)
                    }
                } else if (profile) {
                    await supabase.auth.signOut()
                }
            }
            setLoading(false)
        }
        getSession()

        const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
            if (registeringRef.current) return
            if (session?.user) {
                const profile = await fetchUserProfile(session.user.id)
                if (profile && !isDeactivated(profile)) {
                    setUser(profile)
                    setAuditActor(profile.full_name)
                    setIsAuthenticated(true)
                } else if (profile) {
                    await supabase.auth.signOut()
                }
            } else {
                setUser(null)
                setAuditActor(null)
                setIsAuthenticated(false)
                setLastLoginTime(null)
            }
        })

        return () => subscription.unsubscribe()
    }, [])

    const login = async (username: string, password: string) => {
        const invoke = await supabase.functions.invoke<{ email?: string; error?: string }>('login-email', {
            body: { identifier: username, password },
        })
        let body = invoke.data as { email?: string; error?: string } | null
        if (!body && invoke.error) {
            try {
                const ctx = (invoke.error as { context?: Response }).context
                if (ctx && typeof (ctx as Response).json === 'function') body = await (ctx as Response).clone().json()
            } catch { /* ignore */ }
        }
        if (body?.error === 'too_many_attempts') {
            return { error: 'Terlalu banyak percobaan gagal. Coba lagi 15 menit lagi.' }
        }
        const userEmail = body?.email || null

        if (!userEmail) {
            return { error: 'Nama pengguna atau kata sandi salah.' }
        }

        const { data, error } = await supabase.auth.signInWithPassword({
            email: userEmail,
            password,
        })

        if (error) {
            return { error: authErrorMessage(error.message) }
        }

        if (data.user) {
            const profile = await fetchUserProfile(data.user.id)
            if (profile && isDeactivated(profile)) {
                await supabase.auth.signOut()
                return { error: 'Akun Anda dinonaktifkan. Hubungi administrator.' }
            }

            const now = new Date()
            const timeString = `${now.getDate()} ${now.toLocaleString('id-ID', { month: 'short' })} ${now.getFullYear()}, ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
            await supabase.from('users').update({ last_login: new Date().toISOString() }).eq('id', data.user.id)

            setLastLoginTime(timeString)
            if (profile) setAuditActor(profile.full_name)
            return { error: null }
        }
        return { error: 'Login gagal' }
    }

    const logout = async () => {
        await supabase.auth.signOut()
        stripDark()
        setUser(null)
        setAuditActor(null)
        setIsAuthenticated(false)
        setLastLoginTime(null)
        navigate('/')
    }

    const register = async (name: string, email: string, phone: string, password: string, companyCode?: string) => {
        registeringRef.current = true
        try {
            const pre = await supabase.rpc('precheck_register', {
                p_name: name,
                p_email: email,
                p_company_code: companyCode || null,
            })
            if (pre.error) return { error: authErrorMessage(pre.error.message) }
            const pv = pre.data as { error?: string; ok?: boolean }
            if (pv?.error) return { error: pv.error }

            const { data: authData, error: authError } = await supabase.auth.signUp({
                email,
                password,
            })
            if (authError) return { error: authErrorMessage(authError.message) }
            if (!authData.user) return { error: 'Gagal membuat akun.' }

            if (authData.session) await supabase.auth.signOut()

            const { data, error } = await supabase.rpc('register_customer', {
                p_name: name,
                p_email: email,
                p_phone: phone,
                p_user_id: authData.user.id,
                p_company_code: companyCode || null,
            })
            if (error) return { error: authErrorMessage(error.message) }
            const res = data as { error?: string; ok?: boolean }
            if (res?.error) return { error: res.error }

            return { error: null }
        } finally {
            registeringRef.current = false
        }
    }

    const refreshUser = async () => {
        if (!user) return
        const profile = await fetchUserProfile(user.id)
        if (profile && !isDeactivated(profile)) {
            setUser(profile)
            setAuditActor(profile.full_name)
        }
    }

    const switchRole = async (role: string) => {
        if (!user) return { error: 'Tidak ada sesi' }
        const target = role.trim()
        setUser((prev) => (prev ? { ...prev, role: target } : prev))
        const { data, error } = await supabase.rpc('switch_role', { p_role: target })
        if (error) {
            setUser((prev) => (prev ? { ...prev, role: user.role } : prev))
            return { error: error.message }
        }
        const res = data as { ok?: boolean; error?: string } | null
        if (res?.error) {
            setUser((prev) => (prev ? { ...prev, role: user.role } : prev))
            return { error: res.error }
        }
        setRoleVersion((v) => v + 1)
        return { error: null }
    }

    const applyRole = (role: string) => {
        const target = role.trim()
        flushSync(() => {
            setUser((prev) => (prev ? { ...prev, role: target } : prev))
        })
    }

    if (loading) {
        return (
            <div className="flex h-screen items-center justify-center bg-muted">
                <div className="h-12 w-12 rounded-full border-2 border-foreground/20 border-t-foreground animate-spin" role="status" aria-label="Memuat" />
            </div>
        )
    }

    return (
        <AuthContext.Provider value={{ isAuthenticated, user, lastLoginTime, loading, login, register, logout, switchRole, applyRole, refreshUser, roleVersion, manualSwitching, setManualSwitching, manualSwitchRef }}>
            {children}
        </AuthContext.Provider>
    )
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
    const context = useContext(AuthContext)
    if (!context) throw new Error('useAuth harus dipakai di dalam AuthProvider')
    return context
}