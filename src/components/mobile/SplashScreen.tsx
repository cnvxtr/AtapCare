import { useState, useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { Download, RefreshCw } from 'lucide-react'
import { LiveUpdate } from '@capawesome/capacitor-live-update'
import logo from '../../assets/logo.png'
import { isNativePlatform } from '../../lib/platform'
import { checkAppUpdate, setLocalBundleVersion, type AppUpdateRow } from '../../services/appUpdate'

interface SplashScreenProps {
  onFinish: () => void
}

type Step = 'splash' | 'checking' | 'ready' | 'available' | 'downloading' | 'error'

export default function SplashScreen({ onFinish }: SplashScreenProps) {
  const [phase, setPhase] = useState<'in' | 'out'>('in')
  const [barDone, setBarDone] = useState(false)
  const [step, setStep] = useState<Step>('splash')
  const [update, setUpdate] = useState<AppUpdateRow | null>(null)
  const [progress, setProgress] = useState(0)
  const [err, setErr] = useState('')
  const doneRef = useRef(false)
  const finish = () => { if (!doneRef.current) { doneRef.current = true; onFinish() } }

  useEffect(() => {
    const timer = setTimeout(() => setBarDone(true), 2050)
    return () => clearTimeout(timer)
  }, [])

  // Setelah animasi splash, tahan di splash lalu cek update (native saja).
  useEffect(() => {
    const timer = setTimeout(() => setPhase('out'), 2700)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (phase !== 'out') return
    let cancelled = false
    const run = async () => {
      if (!isNativePlatform()) { finish(); return }
      setStep('checking')
      try {
        // Tandai bundle saat ini siap (aman walau readyTimeout 0).
        await LiveUpdate.ready().catch(() => undefined)
        const next = await checkAppUpdate()
        if (cancelled) return
        if (!next) { finish(); return }
        setUpdate(next)
        setStep('available')
      } catch {
        if (!cancelled) finish()
      }
    }
    void run()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const startUpdate = async () => {
    if (!update) return
    setErr('')
    setStep('downloading')
    setProgress(0)
    let handle: { remove: () => Promise<void> } | null = null
    try {
      handle = await LiveUpdate.addListener('downloadBundleProgress', (e) => {
        const p = typeof e.progress === 'number' ? e.progress : 0
        setProgress(Math.max(0, Math.min(100, Math.round(p * 100))))
      })
      const bundleId = String(update.version)
      try {
        await LiveUpdate.downloadBundle({ url: update.bundle_url, bundleId })
      } catch (e: unknown) {
        // Bundle sudah ada di device: lanjut set+reload.
        const code = (e as { code?: string })?.code
        if (code !== 'BUNDLE_ALREADY_EXISTS') throw e
      }
      await LiveUpdate.setNextBundle({ bundleId })
      setLocalBundleVersion(update.version)
      await handle.remove()
      handle = null
      await LiveUpdate.reload()
    } catch (e) {
      if (handle) await handle.remove().catch(() => undefined)
      setErr(e instanceof Error ? e.message : 'Gagal mengunduh pembaruan.')
      setStep('error')
    }
  }

  const showCard = step === 'available' || step === 'downloading' || step === 'error'

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-white"
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <motion.div
        className="flex items-center gap-3"
        initial={{ opacity: 0, scale: 0.85 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 200, damping: 20, duration: 0.6 }}
      >
        <img src={logo} alt="Atap Care" className="h-16 w-16 object-contain" />
        <h1 className="text-3xl font-display font-bold tracking-tight text-neutral-900">Atap Care</h1>
      </motion.div>

      {!showCard && (
        <motion.div
          className="mt-8 h-0.5 w-32 rounded-full bg-neutral-200 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: barDone ? 0 : 1 }}
          transition={barDone ? { duration: 0.3 } : { delay: 0.5, duration: 0.2 }}
        >
          <motion.div
            className="h-full bg-neutral-400 rounded-full"
            initial={{ width: '0%' }}
            animate={{ width: '100%' }}
            transition={{ delay: 0.5, duration: 1.5, ease: 'easeInOut' }}
          />
        </motion.div>
      )}

      {showCard && (
        <motion.div
          className="mt-8 w-[min(320px,calc(100vw-48px))] rounded-xl border border-neutral-200 bg-white p-4 shadow-sm"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <p className="text-sm font-semibold text-neutral-900">Pembaruan tersedia</p>
          <p className="mt-1 text-xs text-neutral-500">
            {update?.notes?.trim() || 'Versi baru aplikasi tersedia. Perbarui untuk melanjutkan.'}
          </p>

          {step === 'downloading' && (
            <div className="mt-4">
              <div className="h-2 w-full rounded-full bg-neutral-100 overflow-hidden">
                <div className="h-full rounded-full bg-neutral-800 transition-[width] duration-200" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-neutral-500 text-right">{progress}%</p>
            </div>
          )}

          {step === 'error' && (
            <p className="mt-3 text-xs text-red-600">{err}</p>
          )}

          {step !== 'downloading' && (
            <button
              onClick={startUpdate}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-neutral-900 px-3 py-2.5 text-sm font-semibold text-white hover:bg-neutral-800 transition-colors"
            >
              {step === 'error' ? <RefreshCw className="h-4 w-4" /> : <Download className="h-4 w-4" />}
              {step === 'error' ? 'Coba Lagi' : 'Perbarui'}
            </button>
          )}
        </motion.div>
      )}

      {step === 'checking' && (
        <p className="mt-8 text-xs text-neutral-400">Memeriksa pembaruan...</p>
      )}

      <motion.p
        className="absolute bottom-8 text-[10px] uppercase tracking-[0.2em] text-neutral-400 font-medium"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.7, duration: 0.5 }}
      >
        PT Atap Teknologi Indonesia
      </motion.p>
    </motion.div>
  )
}
