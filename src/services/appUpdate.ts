import { supabase } from '@/lib/supabase'
import { isNativePlatform } from '@/lib/platform'

export interface AppUpdateRow {
  id: string
  version: string
  bundle_url: string
  notes: string | null
  is_required: boolean
}

const VERSION_KEY = 'atapcare.bundle.version'

const toParts = (v: string) => String(v).trim().replace(/^v/i, '').split('.').map((n) => Number(n) || 0)

/** true kalau remote lebih baru dari local. Mendukung integer ("1") dan semver ("1.0.1"). */
export function isNewerVersion(remote: string, local: string): boolean {
  const r = toParts(remote)
  const l = toParts(local)
  const len = Math.max(r.length, l.length)
  for (let i = 0; i < len; i++) {
    const a = r[i] ?? 0
    const b = l[i] ?? 0
    if (a > b) return true
    if (a < b) return false
  }
  return false
}

export function getLocalBundleVersion(): string {
  return localStorage.getItem(VERSION_KEY) || '0'
}

export function setLocalBundleVersion(version: string) {
  localStorage.setItem(VERSION_KEY, String(version))
}

/** Ambil update terbaru untuk platform native. Null = tidak ada update / bukan native. */
export async function checkAppUpdate(): Promise<AppUpdateRow | null> {
  if (!isNativePlatform()) return null
  const { data, error } = await supabase
    .from('app_updates')
    .select('id, version, bundle_url, notes, is_required')
    .order('created_at', { ascending: false })
    .limit(10)
  if (error || !data?.length) return null
  const rows = (data as AppUpdateRow[]).filter((r) => r.bundle_url && r.version != null)
  if (!rows.length) return null
  // Pilih versi tertinggi (aman walau urutan created_at tidak sama dengan versi).
  const latest = rows.reduce((best, r) => (isNewerVersion(String(r.version), String(best.version)) ? r : best))
  if (!isNewerVersion(String(latest.version), getLocalBundleVersion())) return null
  return { ...latest, version: String(latest.version), is_required: latest.is_required !== false }
}
