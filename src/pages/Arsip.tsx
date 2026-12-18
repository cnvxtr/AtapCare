import { useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'
import { Download, FileSpreadsheet, FileText, Folder, Loader2, Search } from 'lucide-react'
import { useTickets, type Ticket } from '@/context/TicketContext'
import {
  exportStyledPdf,
  exportStyledXlsx,
  getTicketReport,
  todayStamp,
  TICKET_EXPORT_INDEXES,
  TICKET_REPORT_HEADERS,
  TICKET_REPORT_TABLE_HEADERS,
  TICKET_REPORT_TABLE_INDEXES,
  type TicketReportRow,
} from '@/services'
import { useIsMobile } from '@/lib/platform'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { selectTriggerFilter, selectTriggerFilterSm } from '@/components/ui/select'
import CascadeFilter from '@/components/CascadeFilter'
import DateRangePicker from '@/components/DateRangePicker'
import MultiSelectFilter from '@/components/MultiSelectFilter'
import ReportTable from '@/components/ReportTable'
import TicketDrawer, {
  AssignmentCard,
  TicketDescription,
  TicketTimeline,
  parseDescription,
  type DrawerTab,
} from '@/components/TicketDrawer'

const MONTHS = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const PRIORITY_OPTIONS = ['Critical', 'Medium', 'Low'].map((p) => ({ value: p, label: p }))

/** Kolom tabel Laporan tanpa kolom Status (arsip selalu tiket tutup). */
const STATUS_COL = TICKET_REPORT_TABLE_HEADERS.indexOf('Status')
const TABLE_HEADERS = TICKET_REPORT_TABLE_HEADERS.filter((_, i) => i !== STATUS_COL)
const TABLE_INDEXES = TICKET_REPORT_TABLE_INDEXES.filter((_, i) => i !== STATUS_COL)
const PRIORITY_COL = TABLE_HEADERS.indexOf('Prioritas')

/** Posisi properti `priority` dan `status` di dalam TicketReportRow (urutan sama dengan Laporan). */
const PRIORITY_PROP = 8
const STATUS_PROP = 9

const shortDate = (iso?: string) =>
  iso
    ? new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso))
    : '—'

/** Batas tanggal `closed_at` untuk satu bulan. */
function monthRange(year: number, month: number) {
  const mm = String(month + 1).padStart(2, '0')
  const lastDay = new Date(year, month + 1, 0).getDate()
  return { closedFrom: `${year}-${mm}-01`, closedTo: `${year}-${mm}-${String(lastDay).padStart(2, '0')}` }
}

/** Tiket selesai dikelompokkan per bulan (kunci `YYYY-MM`), terbaru di depan. */
function groupClosed(tickets: Ticket[]) {
  const map = new Map<string, Ticket[]>()
  for (const t of tickets) {
    if (t.status !== 'CLOSED' || !t.closedAt) continue
    const d = new Date(t.closedAt)
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    const list = map.get(key)
    if (list) list.push(t)
    else map.set(key, [t])
  }
  for (const list of map.values()) list.sort((a, b) => +new Date(b.closedAt!) - +new Date(a.closedAt!))
  return map
}

if (import.meta.env.DEV) {
  const fake = (status: Ticket['status'], closedAt?: string) => ({ status, closedAt }) as Ticket
  const g = groupClosed([
    fake('CLOSED', '2026-11-15T10:00:00'),
    fake('CLOSED', '2026-01-02T10:00:00'),
    fake('VOID', '2026-11-01T10:00:00'),
    fake('CLOSED'),
  ])
  console.assert(
    g.size === 2 && g.get('2026-11')?.length === 1 && g.get('2026-01')?.length === 1,
    'arsip: pengelompokan tiket CLOSED per bulan salah',
  )
  console.assert(
    monthRange(2026, 1).closedFrom === '2026-02-01' && monthRange(2024, 1).closedTo === '2024-02-29',
    'arsip: rentang tanggal bulan salah',
  )
  console.assert(
    TABLE_HEADERS.length === 9 && PRIORITY_COL === 6 && !TABLE_HEADERS.includes('Status'),
    'arsip: kolom tabel (tanpa Status) salah',
  )
}

export default function Arsip() {
  const { tickets } = useTickets()
  const isMobile = useIsMobile()
  const [year, setYear] = useState<number | null>(null)
  const [month, setMonth] = useState<number | null>(null)
  const [search, setSearch] = useState('')
  const [from, setFrom] = useState<string | undefined>(undefined)
  const [to, setTo] = useState<string | undefined>(undefined)
  const [cascade, setCascade] = useState<{ company?: string; site?: string; unit?: string }>({})
  const [priority, setPriority] = useState<string[]>([])
  const [rows, setRows] = useState<TicketReportRow[]>([])
  const [loading, setLoading] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [selectedCode, setSelectedCode] = useState<string | null>(null)
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('detail')

  const grouped = useMemo(() => groupClosed(tickets), [tickets])

  const years = useMemo(() => {
    const totals = new Map<number, { count: number; last: string }>()
    for (const [key, list] of grouped) {
      const y = Number(key.slice(0, 4))
      const prev = totals.get(y)
      const last = list[0].closedAt!
      totals.set(y, {
        count: (prev?.count ?? 0) + list.length,
        last: prev && prev.last > last ? prev.last : last,
      })
    }
    const current = new Date().getFullYear()
    if (!totals.has(current)) totals.set(current, { count: 0, last: '' })
    return [...totals.entries()].sort((a, b) => b[0] - a[0])
  }, [grouped])

  useEffect(() => {
    if (year === null || month === null) return
    const bounds = monthRange(year, month)
    let alive = true
    getTicketReport({ closedFrom: from ?? bounds.closedFrom, closedTo: to ?? bounds.closedTo, status: ['CLOSED'] })
      .then((data) => { if (alive) setRows(data) })
      .catch(() => { if (alive) { setRows([]); toast.error('Gagal memuat arsip bulan ini.') } })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [year, month, from, to])

  const period = year !== null && month !== null ? monthRange(year, month) : null

  const cascadeOptions = useMemo(() => {
    const map = new Map<string, Map<string, Set<string>>>()
    for (const r of rows) {
      if (!r.company || r.company === '—') continue
      const siteMap = map.get(r.company) ?? new Map()
      const site = r.site || '—'
      const unitSet = siteMap.get(site) ?? new Set()
      if (r.unit && r.unit !== '—') unitSet.add(r.unit)
      siteMap.set(site, unitSet)
      map.set(r.company, siteMap)
    }
    const options: Array<{ company: string; sites: Array<{ site: string; units: string[] }> }> = []
    for (const [company, siteMap] of map) {
      const sites: Array<{ site: string; units: string[] }> = []
      for (const [site, unitSet] of siteMap) {
        if (site !== '—') sites.push({ site, units: [...unitSet].sort() })
      }
      if (sites.length) options.push({ company, sites: sites.sort((a, b) => a.site.localeCompare(b.site)) })
    }
    return options.sort((a, b) => a.company.localeCompare(b.company))
  }, [rows])

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return rows.filter((r) =>
      (!cascade.company || cascade.company === r.company) &&
      (!cascade.site || cascade.site === r.site) &&
      (!cascade.unit || cascade.unit === r.unit) &&
      (!priority.length || priority.includes(r.priority)) &&
      (!q || Object.values(r).some((c) => String(c ?? '').toLowerCase().includes(q))),
    )
  }, [rows, search, cascade, priority])

  const live = selectedCode ? tickets.find((t) => t.code === selectedCode) : undefined
  const selectedRow = selectedCode ? rows.find((r) => r.code === selectedCode) : undefined

  const doExport = (format: 'xlsx' | 'pdf') => {
    if (year === null || month === null || !visible.length) return
    const label = `${MONTHS[month]} ${year}`
    const values = visible.map((r) => Object.values(r))
    const exportRows = values.map((r, i) => [i + 1, ...TICKET_EXPORT_INDEXES.map((idx) => r[idx])])
    setExporting(true)
    const exporter = format === 'pdf' ? exportStyledPdf : exportStyledXlsx
    exporter({
      rows: exportRows,
      headers: ['No', ...TICKET_REPORT_HEADERS],
      sheetName: `Arsip ${label}`,
      baseName: `arsip-tiket-${year}-${String(month + 1).padStart(2, '0')}-${todayStamp()}`,
      bandTitle: `Arsip Tiket Selesai — ${label}`,
      filterBox: [
        'Status: Selesai (CLOSED)',
        from && to ? `Periode selesai: ${shortDate(from)} – ${shortDate(to)}` : `Periode selesai: Semua (${label})`,
        cascade.company ? `Perusahaan: ${cascade.company}` : null,
        cascade.site ? `Site: ${cascade.site}` : null,
        cascade.unit ? `Unit: ${cascade.unit}` : null,
        priority.length ? `Prioritas: ${priority.join(', ')}` : null,
      ].filter(Boolean).join('\n'),
      priorityCols: [TICKET_EXPORT_INDEXES.indexOf(PRIORITY_PROP) + 2],
      statusCols: [TICKET_EXPORT_INDEXES.indexOf(STATUS_PROP) + 2],
    })
      .then(() => toast.success(`${format.toUpperCase()} arsip ${label} berhasil diunduh (${exportRows.length} baris)`))
      .catch(() => toast.error(`Gagal membuat file ${format.toUpperCase()}.`))
      .finally(() => { setExporting(false); setExportOpen(false) })
  }

  const resetFilters = () => {
    setSearch(''); setCascade({}); setPriority([]); setExportOpen(false)
  }

  const openMonth = (y: number, m: number) => {
    setYear(y); setMonth(m); setRows([]); setLoading(true); resetFilters()
    setFrom(undefined); setTo(undefined)
  }

  const changeRange = (f?: string, t?: string) => {
    setLoading(true)
    setFrom(f)
    setTo(t)
  }



  const nextSelection = (value: string, current: string[]) =>
    value === 'all' ? [] : current.includes(value) ? current.filter((v) => v !== value) : [...current, value]
  const selectedRecord = (arr: string[]) => ({ all: arr.length === 0, ...Object.fromEntries(arr.map((v) => [v, true])) })

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <button onClick={() => { setYear(null); setMonth(null); setRows([]); resetFilters(); setFrom(undefined); setTo(undefined) }} className={year === null ? 'font-semibold text-foreground' : 'hover:text-foreground'}>
          Arsip
        </button>
        {year !== null && <><span>/</span><button onClick={() => { setMonth(null); setRows([]); resetFilters(); setFrom(undefined); setTo(undefined) }} className={month === null ? 'font-semibold text-foreground' : 'hover:text-foreground'}>{year}</button></>}
        {month !== null && <><span>/</span><span className="font-semibold text-foreground">{MONTHS[month]}</span></>}
      </div>

      {year === null && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
          {years.map(([y, info]) => (
            <button
              key={y}
              onClick={() => setYear(y)}
              className="text-left rounded-xl border border-border bg-card p-3 sm:p-4 hover:border-foreground transition-colors"
            >
              <div className="flex items-center gap-2 font-bold text-sm">
                <Folder className="h-4 w-4 shrink-0" /> {y}
              </div>
              <p className="mt-1 text-[11px] sm:text-xs text-muted-foreground">{info.count} tiket selesai</p>
              {info.count > 0 && (
                <p className="text-[10px] text-muted-foreground">Terakhir: {shortDate(info.last)}</p>
              )}
            </button>
          ))}
        </div>
      )}

      {year !== null && month === null && (
        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {MONTHS.map((name, i) => {
            const count = grouped.get(`${year}-${String(i + 1).padStart(2, '0')}`)?.length ?? 0
            return (
              <button
                key={name}
                onClick={() => openMonth(year, i)}
                className="rounded-xl border border-border bg-card p-3 text-left transition-colors hover:border-foreground"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold">
                  <Folder className="h-3.5 w-3.5" /> {name}
                </div>
                <p className="mt-1 text-[10px] text-muted-foreground">{count} tiket</p>
              </button>
            )
          })}
        </div>
      )}

      {year !== null && month !== null && period && (
        <>
          <Card>
            <CardContent className="px-2.5 py-3">
              <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2">
                <div className="relative flex-1 min-w-[7rem] md:grow md:min-w-0">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Cari"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="h-8 w-full min-w-0 rounded-lg border border-border bg-card pl-8 pr-2 text-[13px] text-foreground placeholder:text-muted-foreground outline-none transition-colors focus:ring-2 focus:ring-foreground/20"
                  />
                </div>
                <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                  <label className="hidden md:inline text-xs text-muted-foreground whitespace-nowrap truncate">Periode</label>
                  <DateRangePicker
                    key={`${year}-${month}`}
                    from={from}
                    to={to}
                    min={period.closedFrom}
                    max={period.closedTo}
                    onChange={changeRange}
                  />
                </div>
                <div className="w-full md:w-auto flex flex-wrap gap-x-1.5 gap-y-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-none">
                      <label className="text-xs text-muted-foreground whitespace-nowrap truncate hidden md:inline">{isMobile ? 'Filter' : 'Lokasi'}</label>
                      <CascadeFilter
                        label="Lokasi"
                        options={cascadeOptions}
                        value={cascade}
                        onChange={setCascade}
                        className={`${selectTriggerFilter} w-full md:w-auto max-md:min-w-[140px]`}
                      />
                    </div>
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 md:flex-none">
                      <label className="text-xs text-muted-foreground whitespace-nowrap truncate hidden md:inline">Prioritas</label>
                      <MultiSelectFilter
                        label={isMobile ? 'Prioritas' : 'Semua'}
                        options={PRIORITY_OPTIONS}
                        selected={selectedRecord(priority)}
                        onToggle={(v) => setPriority(nextSelection(v, priority))}
                        className={`${selectTriggerFilterSm} w-full md:w-auto max-md:min-w-[90px]`}
                      />
                    </div>
                  </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Badge className="bg-foreground text-primary-foreground rounded">{visible.length} tiket</Badge>
                </div>
                <div className="relative">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExportOpen((o) => !o)}
                    disabled={visible.length === 0 || exporting}
                    className="rounded"
                    aria-label="Unduh arsip"
                  >
                    {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                  </Button>
                  {exportOpen && (
                    <>
                      <div className="fixed inset-0 z-10" onClick={() => setExportOpen(false)} />
                      <div className="absolute right-0 mt-1 z-20 flex flex-col gap-0 rounded border border-border bg-card p-0 shadow-md min-w-[110px] overflow-hidden">
                        <button
                          type="button"
                          disabled={exporting}
                          onClick={() => doExport('xlsx')}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-none bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 disabled:opacity-50 w-full"
                        >
                          <FileSpreadsheet className="h-3.5 w-3.5" /> XLSX
                        </button>
                        <button
                          type="button"
                          disabled={exporting}
                          onClick={() => doExport('pdf')}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-none bg-red-600 text-white text-xs font-medium hover:bg-red-700 disabled:opacity-50 w-full"
                        >
                          <FileText className="h-3.5 w-3.5" /> PDF
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <ReportTable
                key={`${year}-${month}-${from}-${to}-${search}-${cascade.company ?? ''}-${cascade.site ?? ''}-${cascade.unit ?? ''}-${priority.join()}`}
                rows={visible.map((r) => Object.values(r))}
                headers={TABLE_HEADERS}
                indexes={TABLE_INDEXES}
                priorityCols={[PRIORITY_COL]}
                loading={loading}
                onRowClick={(i) => { setSelectedCode(visible[i].code); setDrawerTab('detail') }}
                emptyText={search.trim() || cascade.company || cascade.site || cascade.unit || priority.length
                  ? 'Tidak ditemukan hasil untuk filter ini.'
                  : 'Tidak ada tiket selesai di bulan ini.'}
              />
            </CardContent>
          </Card>
        </>
      )}

      {selectedCode && (
        <TicketDrawer
          onClose={() => setSelectedCode(null)}
          code={selectedCode}
          ticketId={live?.id}
          status={live?.status || selectedRow?.status || 'CLOSED'}
          priority={live?.priority || selectedRow?.priority}
          createdAt={live?.createdAt || ''}
          complaintAt={parseDescription(live?.description).waktuKeluhan}
          activeTab={drawerTab}
          onTabChange={setDrawerTab}
          activities={live?.activities}
          duplicateCode={live?.duplicateOf ?? undefined}
          footer={<p className="text-center text-xs text-muted-foreground italic">Read Only / Monitoring Mode</p>}
        >
          {drawerTab === 'detail' && (
            <div className="space-y-4">
              <AssignmentCard items={live?.activities ?? []} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-muted/60 p-4 rounded-lg border border-border">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Pelapor</p>
                  <p className="font-medium text-sm">{live?.customer || selectedRow?.customer || '—'}</p>
                </div>
                <div className="bg-muted/60 p-4 rounded-lg border border-border">
                  <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Site / Unit</p>
                  <p className="font-medium text-sm">{live?.site || selectedRow?.site || '—'} - {live?.unit || selectedRow?.unit || '—'}</p>
                </div>
              </div>
              <TicketDescription description={live?.description || ''} />
            </div>
          )}
          {drawerTab === 'timeline' && (
            <TicketTimeline items={live?.activities ?? []} isFinal />
          )}
        </TicketDrawer>
      )}
    </div>
  )
}
