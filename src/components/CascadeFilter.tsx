import { useState } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

export interface CascadeOption {
  company: string
  sites: Array<{ site: string; units: string[] }>
}

export interface CascadeValue {
  company?: string
  site?: string
  unit?: string
}

interface CascadeFilterProps {
  label: string
  options: CascadeOption[]
  value: CascadeValue
  onChange: (value: CascadeValue) => void
  className?: string
}

const Level = 0 as const
type Level = 0 | 1 | 2

const rowClass = (active: boolean) =>
  cn(
    'flex w-full items-center gap-1 rounded-sm px-2 py-1.5 text-sm text-left transition-colors',
    active ? 'bg-foreground text-primary-foreground' : 'hover:bg-foreground hover:text-primary-foreground',
  )

/** Satu dropdown bertingkat: Perusahaan → Site → Unit. */
export default function CascadeFilter({ label, options, value, onChange, className }: CascadeFilterProps) {
  const [open, setOpen] = useState(false)
  const [level, setLevel] = useState<Level>(Level)

  const sites = options.find((o) => o.company === value.company)?.sites ?? []
  const units = sites.find((s) => s.site === value.site)?.units ?? []

  const text = value.unit || value.site || value.company || 'Semua'
  const active = Boolean(value.company || value.site || value.unit)

  const back = () => setLevel((l) => (l === 2 ? 1 : 0))

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) setLevel(value.unit ? 2 : value.site ? 1 : 0)
        setOpen(o)
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={`Filter ${label}`}
          title={[value.company, value.site, value.unit].filter(Boolean).join(' › ') || undefined}
          className={cn(
            'inline-flex items-center justify-between gap-1 truncate',
            className,
            active && 'border-foreground',
          )}
        >
          <span className="truncate">{text}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 opacity-50" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="z-[130] w-[220px] bg-card border-border p-1">
        {level === 0 && (
          <div className="max-h-64 overflow-y-auto">
            <button
              type="button"
              onClick={() => { onChange({}); setOpen(false) }}
              className={rowClass(!value.company)}
            >
              Semua
            </button>
            {options.map((o) => (
              <button
                key={o.company}
                type="button"
                onClick={() => { onChange({ company: o.company }); setLevel(1) }}
                className={rowClass(value.company === o.company)}
              >
                <span className="truncate flex-1">{o.company}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </button>
            ))}
            {options.length === 0 && (
              <p className="px-2 py-3 text-xs text-muted-foreground">Tidak ada perusahaan di bulan ini.</p>
            )}
          </div>
        )}

        {level === 1 && value.company && (
          <div className="max-h-64 overflow-y-auto">
            <button type="button" onClick={back} className={rowClass(false)}>
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-medium">{value.company}</span>
            </button>
            <button
              type="button"
              onClick={() => { onChange({ company: value.company }); setOpen(false) }}
              className={rowClass(!value.site)}
            >
              Semua Site
            </button>
            {sites.map((s) => (
              <button
                key={s.site}
                type="button"
                onClick={() => { onChange({ company: value.company, site: s.site }); setLevel(2) }}
                className={rowClass(value.site === s.site)}
              >
                <span className="truncate flex-1">{s.site}</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-60" />
              </button>
            ))}
            {sites.length === 0 && (
              <p className="px-2 py-3 text-xs text-muted-foreground">Tidak ada site.</p>
            )}
          </div>
        )}

        {level === 2 && value.site && (
          <div className="max-h-64 overflow-y-auto">
            <button type="button" onClick={() => setLevel(1)} className={rowClass(false)}>
              <ChevronLeft className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate font-medium">{value.site}</span>
            </button>
            <button
              type="button"
              onClick={() => { onChange({ company: value.company, site: value.site }); setOpen(false) }}
              className={rowClass(!value.unit)}
            >
              Semua Unit
            </button>
            {units.map((u) => (
              <button
                key={u}
                type="button"
                onClick={() => { onChange({ company: value.company, site: value.site, unit: u }); setOpen(false) }}
                className={rowClass(value.unit === u)}
              >
                <span className="truncate">{u}</span>
              </button>
            ))}
            {units.length === 0 && (
              <p className="px-2 py-3 text-xs text-muted-foreground">Tidak ada unit.</p>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  )
}
