import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge as ColorBadge } from '@/components/Badge'
import { Skeleton } from '@/components/ui/skeleton'

export type ReportCell = string | number | null | undefined

interface ReportTableProps {
  /** Baris sudah dalam bentuk matriks kolom; urutan mengikuti `indexes`. */
  rows: ReportCell[][]
  headers: string[]
  indexes: number[]
  priorityCols?: number[]
  statusCols?: number[]
  internalRows?: Set<number>
  onRowClick?: (rowIndex: number) => void
  loading?: boolean
  emptyText?: string
  /** Tabel tanpa lebar minimum (untuk dataset kecil seperti KPI). */
  fluid?: boolean
}

const PAGE_SIZE = 20

export default function ReportTable({
  rows,
  headers,
  indexes,
  priorityCols = [],
  statusCols = [],
  internalRows = new Set<number>(),
  onRowClick,
  loading,
  emptyText = 'Tidak ada data untuk filter ini.',
  fluid,
}: ReportTableProps) {
  const [page, setPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const current = Math.min(page, totalPages)
  const pageRows = useMemo(
    () => rows.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE),
    [rows, current],
  )

  if (loading) {
    return (
      <div className="space-y-2 py-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Skeleton key={i} className="h-8 w-full" />
        ))}
      </div>
    )
  }

  return (
    <>
      <div className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="overflow-x-auto">
          <div className={fluid ? 'w-full' : 'min-w-[900px]'}>
            <Table>
              <TableHeader>
                <TableRow>
                  {['No', ...headers].map((h) => (
                    <TableHead
                      key={h}
                      className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground px-1.5 py-1.5 whitespace-nowrap"
                    >
                      {h}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody className="divide-y divide-border">
                {pageRows.map((r, i) => (
                  <TableRow
                    key={i}
                    className={`hover:bg-muted ${onRowClick ? 'cursor-pointer' : ''} ${internalRows.has((current - 1) * PAGE_SIZE + i) ? 'text-yellow-700' : ''}`}
                    onClick={onRowClick ? () => onRowClick((current - 1) * PAGE_SIZE + i) : undefined}
                  >
                    <TableCell className="text-[10px] px-1.5 py-1.5 w-8 text-center">
                      {(current - 1) * PAGE_SIZE + i + 1}
                    </TableCell>
                    {indexes.map((idx, j) => (
                      <TableCell key={j} className="text-[10px] px-1.5 py-1.5">
                        {priorityCols.includes(j) ? (
                          <ColorBadge type="priority" value={String(r[idx] ?? '-')} />
                        ) : statusCols.includes(j) ? (
                          <ColorBadge type="status" value={String(r[idx] ?? '-')} />
                        ) : (
                          String(r[idx] ?? '-')
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
                {rows.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={indexes.length + 1} className="text-xs px-1.5 py-8 text-center text-muted-foreground">
                      {emptyText}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
      {rows.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 mt-3">
          <Button variant="outline" size="sm" onClick={() => setPage(Math.max(1, current - 1))} disabled={current <= 1} aria-label="Sebelumnya">
            <ChevronLeft className="h-3.5 w-3.5" />
          </Button>
          <span className="text-xs text-muted-foreground">{current} / {totalPages}</span>
          <Button variant="outline" size="sm" onClick={() => setPage(Math.min(totalPages, current + 1))} disabled={current >= totalPages} aria-label="Berikutnya">
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </>
  )
}
