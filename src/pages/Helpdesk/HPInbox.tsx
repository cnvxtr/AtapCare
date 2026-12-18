import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { toast } from 'sonner'
import { useNavigate, useLocation } from 'react-router-dom'
import { useTickets, type Ticket, type Priority, type TicketStatus } from '../../context/TicketContext'
import { Plus, Filter, X, Search, Send, AlertTriangle, CheckCircle2, Table, LayoutGrid, User, Headset, MapPin, Info, FileText, Clock, CalendarClock, Pause } from 'lucide-react'
import { Badge, STATUS_COLORS } from '../../components/Badge'
import TicketDrawer, { TicketTimeline, TicketDescription, AssignmentCard, TicketCatalogCards, parseDescription } from '../../components/TicketDrawer'
import SchedulePicker from '../../components/SchedulePicker'
import { waMeLink } from '../../services/wa'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/ui/select'
import { Combobox } from '../../components/ui/combobox'
import MultiSelectFilter, { toggleFilter } from '../../components/MultiSelectFilter'
import FieldError from '../../components/FieldError'
import ReviewConfirm, { type ReviewRow } from '../../components/ReviewConfirm'
import CameraFileUpload from '../../components/CameraFileUpload'
import { PhoneInput } from '../../components/ui/input'
import { getCustomers, getSites, getUnits, problemCategoriesApi, type Customer, type SiteRow, type UnitRow, type CatalogItem } from '../../services/master-data'
import { setTicketCatalog } from '../../services/ticketService'
import { notifyTicketCode } from '../../services/notifications'
import { getPendingAlarm } from '../../lib/pendingAlarm'

import { SEGMENTS } from '../../lib/constants'
import { useIsMobile } from '../../lib/platform'

const LAINNYA = '__lainnya__'

const KANBAN_COLUMNS = SEGMENTS.filter(s => s.key !== 'semua')

const inputCls = 'input disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed'
const readOnlyInputCls = 'input read-only:bg-muted read-only:text-muted-foreground read-only:cursor-not-allowed'

export default function HPInbox() {
    const { tickets, updateTicketStatus, getTicketCount, addTicket } = useTickets()
    const isMobile = useIsMobile()
    const [activeSegment, setActiveSegment] = useState('semua')
    const [view, setView] = useState<'list' | 'kanban'>('kanban')
    const [prioritySel, setPrioritySel] = useState<Record<string, boolean>>({ all: true })
    const [searchTerm, setSearchTerm] = useState('')
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null)
    const [activeDrawerTab, setActiveDrawerTab] = useState<'detail' | 'timeline'>('detail')

    const location = useLocation()
    const notifyOpenCode = notifyTicketCode(location.state, location.search)
    const navigate = useNavigate()
    useEffect(() => {
        if (!notifyOpenCode) return
        const t = tickets.find(x => x.code === notifyOpenCode)
        if (!t) return
        setSelectedTicket(t)
        setActiveDrawerTab('detail')
        navigate(location.pathname, { replace: true, state: null })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [notifyOpenCode, tickets])

    const [showVoidModal, setShowVoidModal] = useState(false)
    const [showDuplicateModal, setShowDuplicateModal] = useState(false)
    const [showRemoteModal, setShowRemoteModal] = useState(false)
    const [showValidationModal, setShowValidationModal] = useState(false)
    const [showConfirmPath, setShowConfirmPath] = useState(false)
    const [showEscalateModal, setShowEscalateModal] = useState(false)
    const [showConfirmReopen, setShowConfirmReopen] = useState(false)

    const [voidReason, setVoidReason] = useState('')
    const [duplicateTargetId, setDuplicateTargetId] = useState('')
    const [voidTicketId, setVoidTicketId] = useState<string | null>(null)
    const [remoteMedia, setRemoteMedia] = useState('WA')
    const [remoteNotes, setRemoteNotes] = useState('')
    const [remoteDuration, setRemoteDuration] = useState('')
    const [remoteResult, setRemoteResult] = useState<'success' | 'fail' | ''>('')
    const [remoteCategoryId, setRemoteCategoryId] = useState('')
    const [remoteNote, setRemoteNote] = useState('')
    const [validationAction, setValidationAction] = useState<'close' | 'rework'>('close')
    const [reworkReason, setReworkReason] = useState('')
    const [reworkError, setReworkError] = useState('')
    const [voidError, setVoidError] = useState('')
    const [dupError, setDupError] = useState('')
    const [remoteError, setRemoteError] = useState('')
    const [escCategoryId, setEscCategoryId] = useState('')
    const [escNote, setEscNote] = useState('')
    const [escPriority, setEscPriority] = useState<Priority | ''>('')
    const [escErrors, setEscErrors] = useState<{ category?: string; priority?: string }>({})
    const [review, setReview] = useState<{ title: string; rows: ReviewRow[]; confirmLabel: string; run: () => void } | null>(null)

    const [formData, setFormData] = useState({
        sumberLaporan: 'Internal', reporterName: '', jabatan: '', noWaPelapor: '',
        company: '', site: '', unit: '', picName: '', picWa: '',
        priority: '' as Priority | '', description: '',
        catatanInternal: ''
    })
    const [photos, setPhotos] = useState<File[]>([])
    const addPhotos = (incoming: File[]) => {
        setPhotos(prev => [...prev, ...incoming]);
    }
    const [mdCustomers, setMdCustomers] = useState<Customer[]>([])
    const [mdSites, setMdSites] = useState<SiteRow[]>([])
    const [mdUnits, setMdUnits] = useState<UnitRow[]>([])
    const [mdCategories, setMdCategories] = useState<CatalogItem[]>([])
    const [mdLoading, setMdLoading] = useState(true)

    const [createStep, setCreateStep] = useState<'form' | 'review' | 'remote' | 'path'>('form')
    const [submitting, setSubmitting] = useState(false)
    const [newTicketId, setNewTicketId] = useState<string | null>(null)
    const [complaintDate, setComplaintDate] = useState('')
    const [complaintTime, setComplaintTime] = useState('')
    const [showComplaintPicker, setShowComplaintPicker] = useState(false)
    const [showPendingModal, setShowPendingModal] = useState(false)
    const [pendingReason, setPendingReason] = useState('')
    const [pendingError, setPendingError] = useState('')
    const [formErrors, setFormErrors] = useState<{ reporterName?: string; noWaPelapor?: string; site?: string; unit?: string; description?: string; priority?: string; photos?: string; complaint?: string }>({})
    const [remoteCreateErrors, setRemoteCreateErrors] = useState<{ result?: string; duration?: string }>({})

    useEffect(() => {
        const audio = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-software-interface-start-2574.mp3')
        audio.volume = 0.5
        if (getTicketCount('NEW') > 0) audio.play().catch(() => { })
    }, [tickets, getTicketCount])

    useEffect(() => {
        let alive = true
        Promise.all([getCustomers(), getSites(), getUnits(), problemCategoriesApi.getAll()]).then(([c, s, u, cat]) => {
            if (!alive) return
            setMdCustomers(c)
            setMdSites(s)
            setMdUnits(u)
            setMdCategories(cat)
            setMdLoading(false)
        })
        return () => { alive = false }
    }, [])

    const activeSegmentStatuses = SEGMENTS.find(s => s.key === activeSegment)?.statuses || null
    const isActive = (t: Ticket) => !['VOID', 'DUPLICATE'].includes(t.status)
    const matchesPrioritySearch = (t: Ticket) =>
        (prioritySel['all'] || (t.priority !== undefined && !!prioritySel[t.priority])) &&
        (searchTerm === '' ||
            t.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
            t.customer.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (t.site && t.site.toLowerCase().includes(searchTerm.toLowerCase())) ||
            (t.description && t.description.toLowerCase().includes(searchTerm.toLowerCase())))
    const filteredTickets = tickets
        .filter(t => isActive(t) && (!activeSegmentStatuses || activeSegmentStatuses.includes(t.status)) && matchesPrioritySearch(t))
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    const kanbanTickets = tickets.filter(t => isActive(t) && matchesPrioritySearch(t))
    const liveTicket = selectedTicket ? (tickets.find(t => t.id === selectedTicket.id) ?? selectedTicket) : null
    const pendingAlarmCount = tickets.filter(t => t.status === 'PENDING' && getPendingAlarm(t.updatedAt)).length

    const doAddTicket = async (initialStatus: TicketStatus, extraDetail?: string) => {
        if (submitting) return null
        setSubmitting(true)
        const catatan = [extraDetail, formData.catatanInternal].filter(Boolean).join('\n') || undefined
        const waktuKeluhan = complaintDate && complaintTime ? `Waktu Keluhan: ${complaintDate} ${complaintTime}\n` : ''
        const created = await addTicket({
            reporterName: formData.reporterName, company: mdCustomers.find(c => c.id === formData.company)?.name || 'Internal', site: formData.site, unit: formData.unit,
            priority: (formData.priority || undefined) as Priority | undefined,
            description: `${waktuKeluhan}Jabatan: ${formData.jabatan}\nWA Pelapor: +62${formData.noWaPelapor}\n\n${formData.description}`,
            photoUrl: undefined, initialStatus,
            catatanInternal: catatan,
            photos,
        })
        setSubmitting(false)
        return created
    }

    const validateForm = (): boolean => {
        const errs: { reporterName?: string; noWaPelapor?: string; site?: string; unit?: string; description?: string; photos?: string; complaint?: string } = {}
        if (!formData.reporterName.trim()) errs.reporterName = 'Mohon isi Nama Pelapor'
        if (!/^\d{8,12}$/.test(formData.noWaPelapor)) errs.noWaPelapor = 'No WhatsApp tidak valid.'
        if (!formData.site) errs.site = 'Mohon pilih Site'
        if (!formData.unit) errs.unit = 'Mohon pilih Unit / Perangkat'
        if (!formData.description.trim()) errs.description = 'Mohon isi Deskripsi Kendala'
        if (photos.length === 0) errs.photos = 'Foto & File wajib diunggah.'
        if (!!complaintDate !== !!complaintTime) errs.complaint = 'Lengkapi tanggal & jam keluhan.'
        setFormErrors(errs)
        return Object.keys(errs).length === 0
    }

    const requirePriority = () => {
        if (formData.priority) return true
        setFormErrors(prev => ({ ...prev, priority: 'Pilih prioritas untuk melanjutkan.' }))
        setCreateStep('form')
        return false
    }

    const handleValidateOpen = async () => {
        if (!selectedTicket) return
        const wa = parseDescription(selectedTicket.description).waPelapor
        const waWin = wa ? window.open('', '_blank') : null
        const ok = await updateTicketStatus(selectedTicket.id, 'OPEN', 'Konfirmasi via WA ke pelapor')
        if (!ok) {
            waWin?.close()
            toast.error('Gagal memperbarui status tiket. Tiket tidak divalidasi.')
            return
        }
        if (wa) {
            if (waWin) waWin.location.href = waMeLink(wa, `Halo, Kami Atap Care. Kepada Yth ${selectedTicket.customer}, tiket ${selectedTicket.code} telah kami terima dan sedang diproses.`)
            else window.open(waMeLink(wa, `Halo, Kami Atap Care. Kepada Yth ${selectedTicket.customer}, tiket ${selectedTicket.code} telah kami terima dan sedang diproses.`), '_blank')
        } else {
            toast.info('Nomor WA pelapor tidak tersedia.')
        }
    }

    const handleCloseTicket = async () => {
        if (!liveTicket) return
        const wa = parseDescription(liveTicket.description).waPelapor
        const waWin = wa ? window.open('', '_blank') : null
        const ok = await updateTicketStatus(liveTicket.id, 'CLOSED', 'Tiket divalidasi dan ditutup oleh Helpdesk.')
        if (!ok) {
            waWin?.close()
            toast.error('Gagal menutup tiket.')
            return
        }
        if (wa) {
            const msg = `Halo, Kami Atap Care. Kepada Yth ${liveTicket.customer}, tiket ${liveTicket.code} telah selesai dan kami tutup. Terima kasih atas laporannya.`
            if (waWin) waWin.location.href = waMeLink(wa, msg)
            else window.open(waMeLink(wa, msg), '_blank')
        } else {
            toast.info('Nomor WA pelapor tidak tersedia.')
        }
        setSelectedTicket(null)
    }

    const closeCreateModal = () => {
        setIsModalOpen(false); setCreateStep('form'); setSubmitting(false); setNewTicketId(null)
        setRemoteMedia('WA'); setRemoteNotes(''); setRemoteDuration(''); setRemoteResult('')
        setFormErrors({}); setRemoteCreateErrors({}); setShowComplaintPicker(false)
        setShowPendingModal(false); setPendingReason(''); setPendingError('')
        resetForm()
    }

    const handleSaveNew = async () => {
        if (!validateForm()) return
        if (await doAddTicket('NEW')) closeCreateModal()
    }

    const handlePendingClick = () => {
        if (!validateForm()) return
        setPendingReason(''); setPendingError('')
        setShowPendingModal(true)
    }

    const handleSavePending = async () => {
        if (!pendingReason.trim()) { setPendingError('Mohon isi alasan pending'); return }
        setPendingError('')
        if (await doAddTicket('PENDING', `Alasan Pending: ${pendingReason.trim()}`)) closeCreateModal()
    }

    const handleEskalasiClick = () => {
        if (!validateForm() || !requirePriority()) return
        setCreateStep('review')
    }

    const handleConfirmEskalasi = async () => {
        if (await doAddTicket('UNASSIGNED')) closeCreateModal()
    }

    const handleRemoteClick = () => {
        if (!validateForm()) return
        setRemoteMedia('WA'); setRemoteNotes(''); setRemoteDuration(''); setRemoteResult('')
        setCreateStep('remote')
    }

    const handleNewRemoteSubmit = async () => {
        const errs: { result?: string; duration?: string } = {}
        if (!remoteResult) errs.result = 'Mohon pilih hasil remote'
        if (!remoteDuration || Number(remoteDuration) <= 0) errs.duration = 'Mohon isi durasi (menit)'
        if (Object.keys(errs).length) { setRemoteCreateErrors(errs); return }
        setRemoteCreateErrors({})
        if (remoteResult === 'fail') {
            if (await doAddTicket('UNASSIGNED', `Remote Gagal via ${remoteMedia} (${remoteDuration} menit). Catatan: ${remoteNotes}`)) closeCreateModal()
        } else {
            const created = await doAddTicket('RESOLVED', `Remote Berhasil via ${remoteMedia} (${remoteDuration} menit).`)
            if (created) { setNewTicketId(created.id); setCreateStep('path') }
        }
    }

    const handleNewPathA = async () => {
        if (newTicketId) await updateTicketStatus(newTicketId, 'CLOSED', 'Dikonfirmasi pelanggan langsung. Tiket ditutup.')
        closeCreateModal()
    }

    const handleNewPathB = async () => {
        const t = tickets.find(x => x.id === newTicketId)
        const wa = formData.noWaPelapor
        if (wa) {
            window.open(waMeLink(wa, `Halo, Kami Atap Care. Kepada Yth ${formData.reporterName}, tiket ${t?.code ?? ''} telah selesai dikerjakan. Terima kasih atas laporannya.`), '_blank')
        } else {
            toast.info('Nomor WA pelapor tidak tersedia.')
        }
        if (newTicketId) await updateTicketStatus(newTicketId, 'CLOSED', 'Remote berhasil — kabar selesai dikirim via WA ke pelanggan.')
        closeCreateModal()
    }

    const resetForm = () => {
        setFormData({
            sumberLaporan: 'Internal', reporterName: '', jabatan: '', noWaPelapor: '',
            company: '', site: '', unit: '', picName: '', picWa: '',
            priority: '', description: '',
            catatanInternal: ''
        })
        setPhotos([])
        setComplaintDate('')
        setComplaintTime('')
    }

    const handleCompanyChange = (customerId: string) => {
        const cust = mdCustomers.find(c => c.id === customerId)
        setFormData({
            ...formData,
            company: customerId,
            site: '',
            unit: '',
            picName: cust?.pic_name || '',
            picWa: cust?.pic_phone || ''
        })
    }

    const handleSiteChange = (siteName: string) => {
        setFormData({ ...formData, site: siteName, unit: '' })
    }

    const selectedCompany = mdCustomers.find(c => c.id === formData.company)
    const customerSites = selectedCompany ? mdSites.filter(s => s.customer_id === selectedCompany.id) : []
    const selectedSite = mdSites.find(s => s.name === formData.site)
    const siteUnits = selectedSite ? mdUnits.filter(u => u.site_id === selectedSite.id) : []
    const companyOptions = mdCustomers.map(c => ({ value: c.id, label: c.name }))
    const siteOptions = customerSites.map(s => ({ value: s.name, label: s.name }))
    const unitOptions = siteUnits.map(u => ({ value: u.name, label: u.name }))

    const complaintLabel = complaintDate && complaintTime
        ? `${new Date(`${complaintDate}T00:00:00`).toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })} · ${complaintTime}`
        : ''

    const handleVoid = () => {
        if (!voidReason.trim()) { setVoidError('Mohon isi alasan pembatalan'); return }
        setVoidError('')
        if (voidTicketId) {
            updateTicketStatus(voidTicketId, 'VOID', voidReason)
            setVoidReason(''); setShowVoidModal(false); setVoidTicketId(null); setSelectedTicket(null)
        }
    }

    const handleDuplicate = () => {
        if (!duplicateTargetId) { setDupError('Mohon pilih tiket utama'); return }
        setDupError('')
        if (selectedTicket) {
            const targetTicket = tickets.find(t => t.id === duplicateTargetId)
            updateTicketStatus(selectedTicket.id, 'DUPLICATE', `Duplikat dari tiket ${targetTicket?.code || duplicateTargetId}`, undefined, undefined, undefined, duplicateTargetId)
            setDuplicateTargetId(''); setShowDuplicateModal(false); setSelectedTicket(null)
        }
    }

    const catValue = (id?: string | null) => {
        const c = mdCategories.find(x => x.id === id)
        return c ? (c.name.toLowerCase() === 'lainnya' ? LAINNYA : c.id) : ''
    }
    const categoryNameOf = (value: string) =>
        value === LAINNYA ? 'Lainnya' : mdCategories.find(c => c.id === value)?.name || ''

    const handleRemoteSubmit = () => {
        const missing: string[] = []
        if (!remoteResult) missing.push('hasil remote')
        if (!remoteCategoryId) missing.push('temuan awal')
        else if (remoteCategoryId === LAINNYA && !remoteNote.trim()) missing.push('catatan temuan (Lainnya)')
        if (!remoteDuration || Number(remoteDuration) <= 0) missing.push('durasi (menit)')
        if (!remoteNotes.trim()) missing.push('catatan')
        if (missing.length) { setRemoteError('Mohon diisi dulu: ' + missing.join(', ')); return }
        setRemoteError('')
        setReview({
            title: 'Review Selesaikan Remote',
            confirmLabel: 'Ya, Simpan',
            rows: [
                { label: 'Temuan Awal', value: remoteCategoryId === LAINNYA ? remoteNote.trim() : categoryNameOf(remoteCategoryId) },
                { label: 'Hasil', value: remoteResult === 'fail' ? 'Gagal' : 'Berhasil' },
                { label: 'Durasi (Menit)', value: remoteDuration },
                { label: 'Catatan', value: remoteNotes.trim(), multiline: true },
            ],
            run: () => {
                setTicketCatalog(selectedTicket!.id, categoryNameOf(remoteCategoryId), null, null,
                    remoteCategoryId === LAINNYA ? remoteNote.trim() : null)
                if (remoteResult === 'fail') {
                    updateTicketStatus(selectedTicket!.id, 'UNASSIGNED', `Remote Gagal via ${remoteMedia} (${remoteDuration} menit). Catatan: ${remoteNotes}`)
                    setShowRemoteModal(false); setSelectedTicket(null)
                } else if (selectedTicket!.status === 'WORKING') {
                    updateTicketStatus(selectedTicket!.id, 'CLOSED', `Remote Berhasil via ${remoteMedia}. Durasi: ${remoteDuration} menit. Catatan: ${remoteNotes}`)
                    setShowRemoteModal(false); setSelectedTicket(null)
                } else {
                    updateTicketStatus(selectedTicket!.id, 'RESOLVED', `Remote Berhasil via ${remoteMedia}. Durasi: ${remoteDuration} menit. Catatan: ${remoteNotes}`)
                    setShowConfirmPath(true)
                }
            },
        })
    }

    const handleEscalate = () => {
        const errs: { category?: string; priority?: string } = {}
        if (!escCategoryId) errs.category = 'Pilih temuan awal'
        else if (escCategoryId === LAINNYA && !escNote.trim()) errs.category = 'Isi catatan temuan (Lainnya)'
        if (!escPriority) errs.priority = 'Pilih prioritas'
        if (Object.keys(errs).length) { setEscErrors(errs); return }
        setEscErrors({})
        setReview({
            title: 'Review Eskalasi ke PM',
            confirmLabel: 'Ya, Eskalasi',
            rows: [
                { label: 'Temuan Awal', value: escCategoryId === LAINNYA ? escNote.trim() : categoryNameOf(escCategoryId) },
                { label: 'Prioritas', value: escPriority },
            ],
            run: () => {
                setTicketCatalog(selectedTicket!.id, categoryNameOf(escCategoryId), null, null,
                    escCategoryId === LAINNYA ? escNote.trim() : null)
                updateTicketStatus(selectedTicket!.id, 'UNASSIGNED', 'Eskalasi ke PM', escPriority as Priority)
                setShowEscalateModal(false); setSelectedTicket(null)
            },
        })
    }

    const handleReopen = () => {
        if (!selectedTicket) return
        updateTicketStatus(
            selectedTicket.id,
            'OPEN',
            'Tiket dibuka kembali (reopen) oleh Helpdesk.',
            undefined,
            undefined,
            undefined,
            undefined,
            'Tiket dibuka kembali (reopen)',
        )
        setShowConfirmReopen(false)
    }

    const handleConfirmPathA = () => {
        updateTicketStatus(selectedTicket!.id, 'CLOSED', 'Dikonfirmasi pelanggan langsung. Tiket ditutup.')
        setShowConfirmPath(false); setShowRemoteModal(false); setSelectedTicket(null)
    }

    const handleConfirmPathB = async () => {
        if (!selectedTicket) return
        const wa = parseDescription(selectedTicket.description).waPelapor
        if (wa) {
            window.open(waMeLink(wa, `Halo, Kami Atap Care. Kepada Yth ${selectedTicket.customer}, tiket ${selectedTicket.code} telah selesai dikerjakan. Terima kasih atas laporannya.`), '_blank')
        } else {
            toast.info('Nomor WA pelapor tidak tersedia.')
        }
        await updateTicketStatus(selectedTicket.id, 'CLOSED', 'Remote berhasil — kabar selesai dikirim via WA ke pelanggan.')
        setShowConfirmPath(false); setShowRemoteModal(false); setSelectedTicket(null)
    }

    const handleValidationSubmit = () => {
        if (validationAction === 'rework' && !reworkReason.trim()) {
            setReworkError('Mohon isi alasan rework'); return
        }
        setReworkError('')
        if (validationAction === 'close') {
            updateTicketStatus(selectedTicket!.id, 'CLOSED', 'Tiket divalidasi dan ditutup oleh Helpdesk.')
        } else {
            updateTicketStatus(selectedTicket!.id, 'WORKING', `Rework: ${reworkReason}`)
        }
        setShowValidationModal(false); setSelectedTicket(null)
    }

    const viewToggle = (
        <div className="flex items-center gap-1 p-1 rounded border border-border bg-card shrink-0">
            <button onClick={() => setView('kanban')} className={`px-2.5 py-1.5 rounded text-xs inline-flex items-center gap-1.5 transition ${view === 'kanban' ? 'bg-foreground text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                <LayoutGrid className="h-3.5 w-3.5" /> Kanban
            </button>
            <button onClick={() => setView('list')} className={`px-2.5 py-1.5 rounded text-xs inline-flex items-center gap-1.5 transition ${view === 'list' ? 'bg-foreground text-primary-foreground' : 'text-muted-foreground hover:text-foreground'}`}>
                <Table className="h-3.5 w-3.5" /> Tabel
            </button>
        </div>
    )

    return (
        <div className={`space-y-6 flex flex-col ${view === 'list' ? '' : 'h-[calc(100vh-7rem)]'}`}>
            <div className="flex justify-end">
                <span className="bg-red-600 text-white px-3 py-1.5 rounded-sm text-sm font-medium border border-red-700 flex items-center gap-2">
                    <span className="w-2 h-2 bg-white rounded-full animate-pulse"></span>
                    {getTicketCount('NEW') + getTicketCount('RESOLVED')} Perlu Tindakan
                </span>
            </div>

            <div className="bg-card p-4 rounded-xl border border-border">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-1 items-center gap-2">
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                            <input type="text" placeholder="Cari kode, pelanggan, site, atau deskripsi..." value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} className="w-full pl-10 pr-4 py-2 bg-card border border-border rounded-lg text-sm focus:ring-2 focus:ring-gray-400 outline-none" />
                        </div>
                        <div className="sm:hidden shrink-0">{viewToggle}</div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 flex-1">
                        <div className="hidden sm:flex shrink-0">{viewToggle}</div>
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                            <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
                            <MultiSelectFilter
                                label="Semua"
                                selected={prioritySel}
                                onToggle={v => setPrioritySel(prev => toggleFilter(prev, v, ['Critical', 'Medium', 'Low']))}
                                options={[
                                    { value: 'Critical', label: 'Critical' },
                                    { value: 'Medium', label: 'Medium' },
                                    { value: 'Low', label: 'Low' },
                                ]}
                                className="px-2 h-8 bg-card border border-border rounded text-[13px] text-foreground min-w-0 max-w-full flex-1 gap-1"
                            />
                        </div>
                        <button onClick={() => setIsModalOpen(true)} className="flex items-center justify-center gap-2 px-4 py-2 bg-foreground text-primary-foreground hover:bg-foreground/90 rounded text-sm font-medium">
                            <Plus className="w-4 h-4" /> Buat Tiket Internal
                        </button>
                    </div>
                </div>
            </div>

            {view === 'list' && (
                <div className="bg-card p-4 rounded-xl border border-border">
                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                        {SEGMENTS.map(seg => {
                            const c = seg.statuses ? STATUS_COLORS[seg.statuses[0]] : null
                            return (
                                <button
                                    key={seg.key}
                                    onClick={() => setActiveSegment(seg.key)}
                                    className={`px-3 py-1.5 rounded-[5px] text-sm font-medium inline-flex items-center justify-center gap-1.5 transition whitespace-nowrap ${activeSegment === seg.key ? (c ? '' : 'bg-foreground text-primary-foreground') : 'bg-muted text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                                    style={activeSegment === seg.key && c ? { backgroundColor: c.bg, color: c.text } : undefined}
                                >
                                    {seg.label}
                                    {seg.role && <span className="text-[9px] font-mono uppercase tracking-wider opacity-70">{seg.role}</span>}
                                    {seg.key === 'dijeda' && pendingAlarmCount > 0 && <span className="text-[9px] font-mono bg-amber-100 text-amber-700 px-1 rounded-full">{pendingAlarmCount}</span>}
                                </button>
                            )
                        })}
                    </div>
                </div>
            )}

            {view === 'kanban' ? (
                <div className="rounded-xl border border-border bg-card p-4 flex-1 min-h-0 flex flex-col">
                    <div className={`flex gap-2 flex-1 min-h-0 ${isMobile ? 'overflow-x-auto snap-x snap-mandatory pb-2' : 'overflow-x-auto'}`}>
                        {KANBAN_COLUMNS.map(col => {
                            const items = kanbanTickets.filter(t => col.statuses?.includes(t.status))
                            const c = col.statuses ? STATUS_COLORS[col.statuses[0]] : null
                            return (
                                <div key={col.key} className={`rounded-lg border border-border bg-card/50 flex flex-col ${isMobile ? 'min-w-[28vw] max-w-[30vw] snap-start shrink-0' : 'flex-1 min-w-[110px] max-w-[200px]'}`}>
                                    <div className="relative p-2 border-b border-border">
                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-medium rounded" style={c ? { backgroundColor: c.bg, color: c.text } : undefined}>
                                            {col.label}
                                            {!isMobile && col.role && <span className="text-[9px] font-mono uppercase tracking-wider opacity-70">({col.role})</span>}
                                        </span>
                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-muted-foreground">{items.length}</span>
                                    </div>
                                    <div className="p-1.5 space-y-1.5 min-h-[100px] flex-1 overflow-y-auto  max-h-[390px]">
                                        {items.map(t => {
                                            const isUrgent = t.priority === 'Critical' && !['CLOSED', 'VOID', 'DUPLICATE'].includes(t.status)
                                            return (
                                                <div key={t.id} className={`rounded border hover:shadow-md hover:-translate-y-0.5 transition-all cursor-pointer ${isMobile ? 'p-1.5' : 'p-2'} ${isUrgent ? 'pulse-ring border-red-200' : 'border-border'} ${t.source === 'internal' ? 'border-l-4 border-l-orange-500' : ''} bg-card`} onClick={() => { setSelectedTicket(t); setActiveDrawerTab('detail') }}>
                                                <div className="flex items-center justify-between gap-1 mb-1">
                                                    <span className={`font-mono text-muted-foreground truncate ${isMobile ? 'text-[7px]' : 'text-[8px]'}`}>{t.code}</span>
                                                </div>
                                                <p className={`font-medium truncate ${isMobile ? 'text-[8px]' : 'text-[9px]'}`}>{t.site} - {t.unit}</p>
                                                {t.status === 'PENDING' && getPendingAlarm(t.updatedAt) && (
                                                    <div className={`mt-1 flex items-center gap-1 bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-[3px] font-bold ${isMobile ? 'text-[7px]' : 'text-[8px]'}`}>
                                                        <AlertTriangle className="h-2 w-2" /> Dijeda {getPendingAlarm(t.updatedAt)}
                                                    </div>
                                                )}
                                                {t.pendingRequestedAt && (
                                                    <div className={`mt-1 inline-flex items-center gap-1 bg-sky-100 text-sky-700 px-1.5 py-0.5 rounded-[3px] whitespace-nowrap ${isMobile ? 'text-[7px]' : 'text-[8px]'}`}>
                                                        <Clock className="h-2 w-2" /> Menunggu PM
                                                    </div>
                                                )}
                                                <div className="flex items-center justify-between gap-1 mt-1 pt-1 border-t border-border min-w-0">
                                                    <div className="flex items-center gap-1 min-w-0">
                                                        <User className="h-2 w-2 shrink-0 text-muted-foreground" />
<span className={`text-muted-foreground truncate ${isMobile ? 'text-[7px]' : 'text-[8px]'}`}>{t.customer}</span>
                                                      </div>
                                                    <Badge type="priority" value={t.priority || '-'} small />
                                        </div>
                                            </div>
                                            )
                                        })}
                                        {items.length === 0 && <div className="text-center text-[10px] text-muted-foreground py-8">Kosong</div>}
                                    </div>
                                </div>
                            )
                        })}
                    </div>
                </div>
            ) : (
                <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="overflow-x-auto">
                    <div className="min-w-[840px]">
                        <table className="w-full table-fixed text-left">
                            <thead className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground border-b border-border">
                                <tr>
                                    <th className="px-4 py-3 font-medium text-left w-[170px]">Kode</th><th className="px-4 py-3 font-medium text-left">Pelapor</th><th className="px-4 py-3 font-medium text-left w-[120px]">No. WA</th><th className="px-4 py-3 font-medium text-left w-[14%]">Site</th>
                                    <th className="px-4 py-3 font-medium text-left w-[18%]">Unit</th><th className="px-4 py-3 font-medium text-left w-[85px]">Prioritas</th><th className="px-4 py-3 font-medium text-left w-[120px]">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border">
                                {filteredTickets.length === 0 ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-muted-foreground">Tidak ada tiket yang cocok dengan filter.</td></tr>
                                ) : (
                                    filteredTickets.map(ticket => (
                                                <tr key={ticket.id} className={`hover:bg-muted cursor-pointer ${ticket.source === 'internal' ? 'text-yellow-700' : ''}`} onClick={() => { setSelectedTicket(ticket); setActiveDrawerTab('detail') }}>
                                            <td className="p-4 font-mono text-xs font-medium whitespace-nowrap">{ticket.code}</td>
                                            <td className="p-4 text-xs">{ticket.customer}</td>
                                            <td className="p-4 text-xs font-mono whitespace-nowrap">{parseDescription(ticket.description).waPelapor || '—'}</td>
                                            <td className="p-4 text-xs truncate" title={ticket.site}>{ticket.site || '-'}</td>
                                            <td className="p-4 text-xs truncate" title={ticket.unit}>{ticket.unit || '-'}</td>
                                            <td className="p-4">
                                                <Badge type="priority" value={ticket.priority || '-'} />
                                            </td>
                                            <td className="p-4">
                                                <Badge type="status" value={ticket.status} />
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
            )}

            {liveTicket && (
                <TicketDrawer
                    onClose={() => setSelectedTicket(null)}
                    code={liveTicket.code}
                    ticketId={liveTicket.id}
                    status={liveTicket.status}
                    priority={liveTicket.priority}
                    createdAt={liveTicket.createdAt}
                    complaintAt={parseDescription(liveTicket.description).waktuKeluhan}
                    activeTab={activeDrawerTab}
                    onTabChange={setActiveDrawerTab}
                    activities={liveTicket.activities}
                    duplicateCode={liveTicket.duplicateOf ? (tickets.find(t => t.id === liveTicket.duplicateOf)?.code ?? undefined) : undefined}
                    footer={
                        <>
                            {liveTicket.status === 'NEW' && (
                                <>
                                    <button onClick={handleValidateOpen} className="w-full py-2 bg-foreground text-primary-foreground rounded-[3px] text-sm font-semibold">Validasi & Kirim WA</button>
                                    <div className="grid grid-cols-2 gap-3">
                                        <button onClick={() => { setVoidTicketId(liveTicket.id); setVoidError(''); setShowVoidModal(true); }} className="py-2 bg-transparent text-foreground border border-border rounded-[3px] text-sm font-medium hover:bg-muted transition">Batal</button>
                                        <button onClick={() => { setDupError(''); setShowDuplicateModal(true); }} className="py-2 bg-transparent text-foreground border border-border rounded-[3px] text-sm font-medium hover:bg-muted transition">Gabung</button>
                                    </div>
                                </>
                            )}
                            {liveTicket.status === 'OPEN' && (
                                <>
                                    <button onClick={() => { setEscCategoryId(catValue(liveTicket.categoryId)); setEscNote(liveTicket.categoryNote || ''); setEscPriority(liveTicket.priority || ''); setEscErrors({}); setShowEscalateModal(true) }} className="w-full py-2.5 bg-foreground text-primary-foreground rounded-[3px] font-medium">Eskalasi ke PM</button>
                                    <button onClick={() => { setRemoteCategoryId(catValue(liveTicket.categoryId)); setRemoteNote(liveTicket.categoryNote || ''); setRemoteDuration(''); setRemoteNotes(''); setRemoteResult(''); setRemoteError(''); setShowRemoteModal(true) }} className="w-full flex items-center justify-center gap-2 py-2.5 bg-card text-foreground border border-border rounded-[3px] font-bold hover:bg-muted transition">Selesaikan Remote</button>
                                </>
                            )}
                            {(liveTicket.status === 'WORKING' && liveTicket.reworkFlag) && (
                                <>
                                    <button onClick={() => { setEscCategoryId(catValue(liveTicket.categoryId)); setEscNote(liveTicket.categoryNote || ''); setEscPriority(liveTicket.priority || ''); setEscErrors({}); setShowEscalateModal(true) }} className="w-full py-2.5 bg-foreground text-primary-foreground rounded-[3px] font-medium">Eskalasi ke PM</button>
                                    <button onClick={() => { setRemoteCategoryId(catValue(liveTicket.categoryId)); setRemoteNote(liveTicket.categoryNote || ''); setRemoteDuration(''); setRemoteNotes(''); setRemoteResult(''); setRemoteError(''); setShowRemoteModal(true) }} className="w-full flex items-center justify-center gap-2 py-2.5 bg-card text-foreground border border-border rounded-[3px] font-bold hover:bg-muted transition">Selesaikan Remote</button>
                                </>
                            )}
                            {liveTicket.status === 'RESOLVED' && (
                                <>
                                    <button onClick={handleCloseTicket} className="w-full py-2.5 bg-emerald-600 text-white rounded-[3px] font-bold hover:bg-emerald-700 transition">Validasi & Tutup</button>
                                    <button onClick={() => { setValidationAction('rework'); setReworkReason(''); setReworkError(''); setShowValidationModal(true); }} className="w-full py-2.5 bg-red-600 text-white rounded-[3px] font-medium hover:bg-red-700 transition">Kembalikan / Rework</button>
                                </>
                            )}
                            {liveTicket.status === 'CLOSED' && (
                                liveTicket.closedAt && Date.now() - new Date(liveTicket.closedAt).getTime() <= 7 * 24 * 60 * 60 * 1000 ? (
                                    <button onClick={() => setShowConfirmReopen(true)} className="w-full py-2.5 bg-blue-600 text-white rounded-[3px] font-medium hover:bg-blue-700 transition">Reopen Tiket</button>
                                ) : (
                                    <p className="text-center text-xs text-muted-foreground italic">Tiket ditutup lebih dari 7 hari — tidak dapat di-reopen.</p>
                                )
                            )}
                            {(liveTicket.status === 'WORKING' && !liveTicket.reworkFlag) && (
                                <p className="text-center text-xs text-muted-foreground italic">Tiket tengah dikerjakan teknisi — menunggu penyelesaian.</p>
                            )}
                            {(['UNASSIGNED', 'SCHEDULED', 'EN_ROUTE', 'PENDING', 'VOID', 'DUPLICATE'] as string[]).includes(liveTicket.status) && (
                                <p className="text-center text-xs text-muted-foreground italic">Read Only / Monitoring Mode</p>
                            )}
                        </>
                    }
                >
                    {activeDrawerTab === 'detail' && (
                        <div className="space-y-4">
                            <AssignmentCard items={liveTicket.activities} />
                            <div className="grid grid-cols-2 gap-4">
                                <div className="bg-muted/60 p-4 rounded-lg border border-border">
                                    <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Pelapor</p>
                                    <p className="font-medium text-sm">{liveTicket.customer}</p>
                                </div>
                                <div className="bg-muted/60 p-4 rounded-lg border border-border">
                                    <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Site / Unit</p>
                                    <p className="font-medium text-sm">{liveTicket.site} - {liveTicket.unit}</p>
                                </div>
                            </div>
                            <TicketCatalogCards categoryId={liveTicket.categoryId} rootCauseId={liveTicket.rootCauseId} rootCauseNote={liveTicket.rootCauseNote} categoryNote={liveTicket.categoryNote} />
                            <TicketDescription description={liveTicket.description} />
                            {liveTicket.rejectionReason && (
                                <div className="bg-red-50/60 p-4 rounded-lg border border-red-200">
                                    <p className="text-[10px] font-mono uppercase tracking-widest text-red-600 mb-1">Alasan Penolakan / VOID</p>
                                    <p className="text-sm text-red-800">{liveTicket.rejectionReason}</p>
                                </div>
                            )}
                            {liveTicket.activities.filter(a => a.details?.startsWith('Catatan Internal')).length > 0 && (
                                <div className="bg-amber-50/60 p-4 rounded-lg border border-amber-200">
                                    <p className="text-[10px] font-mono uppercase tracking-widest text-amber-700 mb-2">Catatan Internal</p>
                                    {liveTicket.activities.filter(a => a.details?.startsWith('Catatan Internal')).map((a, i) => (
                                        <p key={i} className="text-sm text-amber-900 mb-1">{a.details}</p>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {activeDrawerTab === 'timeline' && <TicketTimeline items={liveTicket.activities} isFinal={['CLOSED', 'RESOLVED', 'VOID', 'DUPLICATE', 'REJECTED'].includes(liveTicket.status)} />}
                </TicketDrawer>
            )}

            {showVoidModal && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4 text-red-600 flex items-center justify-between gap-2">
                            <span>VOID Tiket (Permanen)</span>
                            <button onClick={() => { setShowVoidModal(false); setVoidError('') }} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </h3>
                        <textarea value={voidReason} onChange={e => { setVoidReason(e.target.value); setVoidError('') }} placeholder="Alasan wajib..." rows={3} className={`w-full px-3 py-2 border ${voidError ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'} rounded`}></textarea>
                        <FieldError msg={voidError} />
                        <div className="flex gap-3 mt-4">
                            <button onClick={() => { setShowVoidModal(false); setVoidError('') }} className="flex-1 py-2 bg-muted rounded">Batal</button>
                            <button onClick={handleVoid} className="flex-1 py-2 bg-red-600 text-white rounded font-bold">Ya, VOID</button>
                        </div>
                    </div>
                </div>
            ), document.body)}
            {showDuplicateModal && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4 text-amber-600 flex items-center justify-between gap-2">
                            <span>Tandai Duplikat</span>
                            <button onClick={() => { setShowDuplicateModal(false); setDupError('') }} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </h3>
                        <Select value={duplicateTargetId} onValueChange={(v) => { setDuplicateTargetId(v); setDupError('') }}>
                            <SelectTrigger className={`w-full px-3 py-2 border ${dupError ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'} rounded`}><SelectValue placeholder="Pilih Tiket Utama..." /></SelectTrigger>
                            <SelectContent className="z-[130] border-border bg-card text-foreground">
                                {tickets.filter(t => t.id !== selectedTicket?.id && !['CLOSED', 'VOID', 'DUPLICATE'].includes(t.status)).map(t => (
                                    <SelectItem key={t.id} value={t.id} className="focus:bg-foreground focus:text-background">{t.code} - {t.customer}</SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <FieldError msg={dupError} />
                        <p className="mt-4 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-300 rounded px-3 py-2">
                            Terdapat tiket duplicate terkait. Pastikan pelanggan telah diinformasikan.
                        </p>
                        <div className="flex gap-3 mt-4">
                            <button onClick={() => { setShowDuplicateModal(false); setDupError('') }} className="flex-1 py-2 bg-muted rounded">Batal</button>
                            <button onClick={handleDuplicate} className="flex-1 py-2 bg-amber-600 text-white rounded font-bold">Tandai</button>
                        </div>
                    </div>
                </div>
            ), document.body)}
            {showEscalateModal && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2"><Send className="w-5 h-5" /> Eskalasi ke PM</span>
                            <button onClick={() => setShowEscalateModal(false)} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-foreground">Temuan Awal</label>
                                <Select value={escCategoryId} onValueChange={(v) => { setEscCategoryId(v); setEscErrors(prev => ({ ...prev, category: undefined })) }}>
                                    <SelectTrigger className={`w-full mt-1 px-3 py-2 border rounded ${escErrors.category ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'}`}>
                                        <SelectValue placeholder="Pilih temuan awal..." />
                                    </SelectTrigger>
                                    <SelectContent className="z-[130] border-border bg-card text-foreground">
                                        {mdCategories.filter(c => c.name.toLowerCase() !== 'lainnya').map(c => (
                                            <SelectItem key={c.id} value={c.id} className="focus:bg-foreground focus:text-background">{c.name}</SelectItem>
                                        ))}
                                        <SelectItem value={LAINNYA} className="focus:bg-foreground focus:text-background">Lainnya</SelectItem>
                                    </SelectContent>
                                </Select>
                                <FieldError msg={escErrors.category} />
                                {escCategoryId === LAINNYA && (
                                    <textarea
                                        value={escNote}
                                        onChange={e => { setEscNote(e.target.value); setEscErrors(prev => ({ ...prev, category: undefined })) }}
                                        rows={2}
                                        placeholder="Tulis temuan awal (tidak masuk katalog)..."
                                        className={`w-full mt-2 px-3 py-2 border rounded resize-none ${escErrors.category ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'}`}
                                    />
                                )}
                            </div>
                            <div>
                                <label className="text-xs font-semibold text-foreground">Prioritas</label>
                                <div className="grid grid-cols-3 gap-3 mt-1">
                                    {(['Critical', 'Medium', 'Low'] as const).map(p => (
                                        <button key={p} onClick={() => { setEscPriority(p); setEscErrors(prev => ({ ...prev, priority: undefined })) }} className={`py-2.5 rounded-[3px] border font-bold transition ${escPriority === p ? (p === 'Critical' ? 'bg-red-600 text-white border-red-600' : p === 'Medium' ? 'bg-amber-500 text-white border-amber-500' : 'bg-blue-600 text-white border-blue-600') : 'bg-card border-border hover:border-foreground/40'}`}>{p}</button>
                                    ))}
                                </div>
                                <FieldError msg={escErrors.priority} />
                            </div>
                            <div className="flex gap-3 pt-2">
                                <button onClick={() => setShowEscalateModal(false)} className="flex-1 py-1.5 text-sm sm:py-2 sm:text-base bg-muted rounded font-medium">Batal</button>
                                <button onClick={handleEscalate} className="flex-1 py-1.5 text-sm sm:py-2 sm:text-base bg-foreground text-primary-foreground rounded font-bold">Eskalasi</button>
                            </div>
                        </div>
                    </div>
                </div>
            ), document.body)}
            {showRemoteModal && !showConfirmPath && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4 flex items-center justify-between gap-2">
                            <span>Selesaikan Remote</span>
                            <button onClick={() => { setShowRemoteModal(false); setRemoteError('') }} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </h3>
                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-semibold text-muted-foreground">Temuan Awal</label>
                                <Select value={remoteCategoryId} onValueChange={setRemoteCategoryId}>
                                    <SelectTrigger className="w-full mt-1 px-3 py-2 border border-border rounded"><SelectValue placeholder="Pilih temuan awal..." /></SelectTrigger>
                                    <SelectContent className="z-[130] border-border bg-card text-foreground">
                                        {mdCategories.filter(c => c.name.toLowerCase() !== 'lainnya').map(c => (
                                            <SelectItem key={c.id} value={c.id} className="focus:bg-foreground focus:text-background">{c.name}</SelectItem>
                                        ))}
                                        <SelectItem value={LAINNYA} className="focus:bg-foreground focus:text-background">Lainnya</SelectItem>
                                    </SelectContent>
                                </Select>
                                {remoteCategoryId === LAINNYA && (
                                    <textarea
                                        value={remoteNote}
                                        onChange={e => setRemoteNote(e.target.value)}
                                        rows={2}
                                        placeholder="Tulis temuan awal (tidak masuk katalog)..."
                                        className="w-full mt-2 px-3 py-2 border border-border rounded resize-none"
                                    />
                                )}
                            </div>
                            <div><label className="text-xs font-semibold text-muted-foreground">Durasi (Menit)</label><input type="number" value={remoteDuration} onChange={e => setRemoteDuration(e.target.value)} className="w-full mt-1 px-3 py-2 border border-border rounded" /></div>
                            <div><label className="text-xs font-semibold text-muted-foreground">Catatan</label><textarea value={remoteNotes} onChange={e => setRemoteNotes(e.target.value)} rows={3} className="w-full mt-1 px-3 py-2 border border-border rounded"></textarea></div>
                            <div><label className="text-xs font-semibold text-muted-foreground">Hasil</label><div className="grid grid-cols-2 gap-2 mt-1"><button onClick={() => { setRemoteResult('success'); setRemoteError('') }} className={`py-2 rounded border text-sm ${remoteResult === 'success' ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-card border-border'}`}>Berhasil</button><button onClick={() => { setRemoteResult('fail'); setRemoteError('') }} className={`py-2 rounded border text-sm ${remoteResult === 'fail' ? 'bg-red-100 text-red-700 border-red-300' : 'bg-card border-border'}`}>Gagal</button></div><FieldError msg={remoteError} /></div>
                            <div className="flex gap-3 pt-2"><button onClick={() => { setShowRemoteModal(false); setRemoteError('') }} className="flex-1 py-2 bg-muted rounded">Batal</button><button onClick={handleRemoteSubmit} className="flex-1 py-2 bg-foreground text-primary-foreground rounded font-bold">Simpan</button></div>
                        </div>
                    </div>
                </div>
            ), document.body)}
            {showConfirmPath && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-2">Remote Berhasil! Pilih Jalur:</h3>
                        <div className="space-y-3 mt-4">
                            <button onClick={handleConfirmPathA} className="w-full p-4 text-left border border-border rounded hover:border-foreground"><p className="font-bold text-foreground">Jalur A: Konfirmasi Langsung</p><p className="text-xs text-muted-foreground">Pelanggan sudah konfirmasi. Langsung tutup.</p></button>
                            <button onClick={handleConfirmPathB} className="w-full p-4 text-left border border-border rounded hover:border-blue-500"><p className="font-bold text-foreground">Jalur B: Kirim WA</p><p className="text-xs text-muted-foreground">Kirim template WA. Auto-close 24 jam.</p></button>
                        </div>
                        <button onClick={() => setShowConfirmPath(false)} className="w-full mt-4 py-2 text-sm text-muted-foreground">Batal</button>
                    </div>
                </div>
            ), document.body)}
            {showValidationModal && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4">Validasi Penyelesaian</h3>
                        <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-2"><button onClick={() => setValidationAction('close')} className={`py-3 rounded border font-medium ${validationAction === 'close' ? 'bg-emerald-100 border-emerald-500 text-emerald-700' : 'bg-card border-border'}`}>Close Ticket</button><button onClick={() => setValidationAction('rework')} className={`py-3 rounded border font-medium ${validationAction === 'rework' ? 'bg-amber-100 border-amber-500 text-amber-700' : 'bg-card border-border'}`}>Return Rework</button></div>
                            {validationAction === 'rework' && <div><label className="text-xs font-semibold text-muted-foreground">Alasan Rework</label><textarea value={reworkReason} onChange={e => { setReworkReason(e.target.value); setReworkError('') }} rows={2} className={`w-full mt-1 px-3 py-2 border ${reworkError ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'} rounded`}></textarea><FieldError msg={reworkError} /></div>}
                            <div className="flex gap-3 pt-2"><button onClick={() => { setShowValidationModal(false); setReworkError('') }} className="flex-1 py-2 bg-muted rounded">Batal</button><button onClick={handleValidationSubmit} className="flex-1 py-2 bg-foreground text-primary-foreground rounded font-bold">Proses</button></div>
                        </div>
                    </div>
                </div>
            ), document.body)}
            {showConfirmReopen && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-3">Reopen Tiket</h3>
                        <p className="text-sm text-muted-foreground mb-6">Apakah Anda yakin ingin membuka kembali tiket ini? Status akan kembali ke <strong>Diproses</strong> (OPEN).</p>
                        <div className="flex gap-3">
                            <button onClick={() => setShowConfirmReopen(false)} className="flex-1 py-2 bg-muted rounded font-medium">Tidak</button>
                            <button onClick={handleReopen} className="flex-1 py-2 bg-blue-600 text-white rounded font-bold">Ya, Reopen</button>
                        </div>
                    </div>
                </div>
            ), document.body)}

            {showComplaintPicker && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[140] flex items-center justify-center p-4 fade-in" onClick={() => setShowComplaintPicker(false)}>
                    <div className="bg-card w-[640px] max-w-full rounded-lg border-2 border-border p-6 max-h-[90vh] overflow-y-auto" onClick={e => e.stopPropagation()}>
                        <div className="flex items-start justify-between gap-4 mb-4">
                            <h3 className="text-lg font-bold"><CalendarClock className="w-5 h-5 inline mr-2" /> Waktu Keluhan</h3>
                            <button onClick={() => setShowComplaintPicker(false)} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </div>
                        <SchedulePicker
                            date={complaintDate}
                            time={complaintTime}
                            onDate={d => { setComplaintDate(d); setFormErrors(prev => ({ ...prev, complaint: undefined })) }}
                            onTime={t => { setComplaintTime(t); setFormErrors(prev => ({ ...prev, complaint: undefined })) }}
                            onConfirm={() => setShowComplaintPicker(false)}
                            allowPast
                        />
                    </div>
                </div>
            ), document.body)}

            {showPendingModal && createPortal((
                <div className="fixed inset-0 bg-black/80 z-[120] flex items-center justify-center p-4 fade-in">
                    <div className="bg-card w-full max-w-md rounded-lg border-2 border-border p-6">
                        <h3 className="text-lg font-bold mb-4 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-2"><Pause className="w-5 h-5" /> Pending (Dijeda)</span>
                            <button onClick={() => { setShowPendingModal(false); setPendingError('') }} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                        </h3>
                        <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Alasan Pending (Wajib)</label>
                        <textarea value={pendingReason} onChange={e => { setPendingReason(e.target.value); setPendingError('') }} rows={3} placeholder="Contoh: menunggu spare part, menunggu konfirmasi pelanggan..." className={`w-full px-3 py-2 border ${pendingError ? 'border-red-500 focus:border-red-500' : 'border-border focus:border-foreground'} rounded resize-none`}></textarea>
                        <FieldError msg={pendingError} />
                        <p className="mt-2 text-xs text-muted-foreground">Tiket akan masuk status Dijeda. PM diberi tahu dan bisa menugaskan teknisi saat siap.</p>
                        <div className="flex gap-3 mt-4">
                            <button onClick={() => { setShowPendingModal(false); setPendingError('') }} className="flex-1 py-2 bg-muted rounded">Batal</button>
                            <button onClick={handleSavePending} disabled={submitting} className="flex-1 py-2 bg-amber-600 text-white rounded font-bold disabled:opacity-50">Simpan Pending</button>
                        </div>
                    </div>
                </div>
            ), document.body)}

            {isModalOpen && createPortal((
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 fade-in" onClick={closeCreateModal}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => e.preventDefault()}>
                    <div className="relative bg-card w-full max-w-2xl rounded-2xl border border-border shadow-2xl flex flex-col max-h-[90vh] overflow-hidden fade-in" onClick={(e) => e.stopPropagation()}>
                        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-foreground/40 to-transparent" />
                        <div className="pointer-events-none absolute -top-20 -right-20 w-56 h-56 rounded-full bg-blue-500/10 blur-3xl" />
                        <div className="relative z-10 px-5 py-4 border-b border-border bg-card/90 backdrop-blur-xl flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-bold text-foreground font-display tracking-tight">Buat Tiket Internal</h3>
                                <p className="text-xs text-muted-foreground mt-0.5">
                                    {createStep === 'form' && 'Lengkapi data keluhan di bawah, lalu pilih tindakan.'}
                                    {createStep === 'review' && 'Koreksi terakhir sebelum data dieskalasi (BR-12J).'}
                                    {createStep === 'remote' && 'Catat detail sesi remote support.'}
                                    {createStep === 'path' && 'Remote berhasil. Pilih jalur konfirmasi.'}
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <button onClick={closeCreateModal} className="p-2 bg-foreground text-background rounded-[3px] hover:opacity-80 transition-opacity"><X className="w-5 h-5" /></button>
                            </div>
                        </div>

                        {createStep === 'form' && (
                            <>
                                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                                    <section className="rounded-xl border border-border bg-muted/40 p-4 space-y-4">
                                        <h4 className="flex items-center gap-2 text-[10px] font-mono font-semibold uppercase tracking-widest text-muted-foreground"><User className="w-3.5 h-3.5" /> Pelapor</h4>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Sumber Laporan</label>
                                                <Select value={formData.sumberLaporan} onValueChange={v => setFormData({ ...formData, sumberLaporan: v })}>
                                                    <SelectTrigger className={inputCls}><SelectValue /></SelectTrigger>
                                                    <SelectContent className="z-[130] border-border bg-card text-foreground">
                                                        {['WhatsApp', 'Telepon', 'Email', 'Monitoring', 'Internal', 'Lainnya'].map(o => <SelectItem key={o} value={o} className="focus:bg-foreground focus:text-background">{o}</SelectItem>)}
                                                    </SelectContent>
                                                </Select>
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Nama Pelapor</label>
                                                <input type="text" value={formData.reporterName} onChange={e => { setFormData({ ...formData, reporterName: e.target.value }); setFormErrors(prev => ({ ...prev, reporterName: undefined })) }} className={`${inputCls} ${formErrors.reporterName ? 'border-red-500' : ''}`} />
                                                <FieldError msg={formErrors.reporterName} />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Jabatan</label>
                                                <input type="text" value={formData.jabatan} onChange={e => setFormData({ ...formData, jabatan: e.target.value })} className={inputCls} />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">No WhatsApp Pelapor</label>
                                            <PhoneInput value={formData.noWaPelapor} onChange={v => { setFormData({ ...formData, noWaPelapor: v }); setFormErrors(prev => ({ ...prev, noWaPelapor: undefined })) }} className={`${inputCls} ${formErrors.noWaPelapor ? 'border-red-500' : ''}`} />
                                            <FieldError msg={formErrors.noWaPelapor} />
                                        </div>
                                    </section>
                                    <section className="rounded-xl border border-border bg-muted/40 p-4 space-y-4">
                                        <h4 className="flex items-center gap-2 text-[10px] font-mono font-semibold uppercase tracking-widest text-muted-foreground"><MapPin className="w-3.5 h-3.5" /> Lokasi Kerja</h4>
                                        {!mdLoading && mdSites.length === 0 && (
                                            <div className="flex items-start gap-2 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                                <span>Belum ada Site terdaftar. Lengkapi Data Induk (Admin) terlebih dahulu.</span>
                                            </div>
                                        )}
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Perusahaan</label>
                                                <Combobox
                                                    options={companyOptions}
                                                    value={formData.company}
                                                    onChange={(v) => { handleCompanyChange(v); setFormErrors(prev => ({ ...prev, site: undefined, unit: undefined })) }}
                                                    placeholder="Pilih Perusahaan..."
                                                    disabled={mdLoading || mdCustomers.length === 0}
                                                    emptyText="Belum ada Perusahaan terdaftar"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Site</label>
                                                <Combobox
                                                    options={siteOptions}
                                                    value={formData.site}
                                                    onChange={(v) => { handleSiteChange(v); setFormErrors(prev => ({ ...prev, site: undefined, unit: undefined })) }}
                                                    placeholder="Pilih Site..."
                                                    disabled={mdLoading || mdSites.length === 0 || !formData.company}
                                                    emptyText="Belum ada Site untuk perusahaan ini"
                                                />
                                                <FieldError msg={formErrors.site} />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Unit / Perangkat</label>
                                                <Combobox
                                                    options={unitOptions}
                                                    value={formData.unit}
                                                    onChange={u => { setFormData({ ...formData, unit: u }); setFormErrors(prev => ({ ...prev, unit: undefined })) }}
                                                    placeholder="Pilih Unit..."
                                                    disabled={!formData.site}
                                                    emptyText="Belum ada unit di site ini"
                                                />
                                                <FieldError msg={formErrors.unit} />
                                            </div>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Nama PIC</label>
                                                <input type="text" value={formData.picName} readOnly placeholder="Terisi otomatis saat Perusahaan dipilih" className={readOnlyInputCls} />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">No WA PIC</label>
                                                <input type="text" value={formData.picWa} readOnly placeholder="Terisi otomatis saat Perusahaan dipilih" className={readOnlyInputCls} />
                                            </div>
                                        </div>
                                        <p className="text-[10px] text-muted-foreground flex items-center gap-1.5">
                                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Auto-fill dari Data Induk Perusahaan yang dipilih
                                        </p>
                                    </section>
                                    <section className="rounded-xl border border-border bg-muted/40 p-4 space-y-4">
                                        <h4 className="flex items-center gap-2 text-[10px] font-mono font-semibold uppercase tracking-widest text-muted-foreground"><FileText className="w-3.5 h-3.5" /> Keluhan</h4>
                                        <div>
                                            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Waktu Keluhan (Opsional)</label>
                                            <button type="button" onClick={() => setShowComplaintPicker(true)} className={`w-full px-3 py-2 border ${formErrors.complaint ? 'border-red-500' : 'border-border focus:border-foreground'} rounded-[3px] text-sm flex items-center justify-between gap-1 outline-none bg-card`}>
                                                <span className={`truncate ${complaintLabel ? 'text-foreground' : 'text-muted-foreground'}`}>
                                                    {complaintLabel || 'Pilih Tanggal & Jam'}
                                                </span>
                                                <CalendarClock className="w-4 h-4 opacity-50 shrink-0" />
                                            </button>
                                            <FieldError msg={formErrors.complaint} />
                                            <p className="text-[10px] text-muted-foreground mt-1">Isi bila tiket dibuat susulan dari waktu keluhan sebenarnya.</p>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Prioritas</label>
                                            <div className="grid grid-cols-3 gap-2">
                                                 {([['Critical', 'bg-red-600 border-red-600', 'bg-red-600'],
                                                     ['Medium', 'bg-amber-500 border-amber-500', 'bg-amber-500'],
                                                     ['Low', 'bg-blue-600 border-blue-600', 'bg-blue-600']] as const).map(([v, active, dot]) => {
                                                    const on = formData.priority === v
                                                    return (
                                                        <button key={v} onClick={() => { setFormData({ ...formData, priority: v }); setFormErrors(prev => ({ ...prev, priority: undefined })) }}
                                                            className={`flex items-center justify-center gap-2 py-2.5 rounded-[3px] border text-sm font-semibold transition ${on ? `text-white shadow-sm ${active}` : 'bg-card border-border text-muted-foreground hover:border-foreground/50 hover:text-foreground'}`}>
                                                            <span className={`w-1.5 h-1.5 rounded-full ${on ? 'bg-white' : dot}`} />
                                                            {v}
                                                        </button>
                                                    )
                                                })}
                                            </div>
                                            {formErrors.priority ? (
                                                <FieldError msg={formErrors.priority} />
                                            ) : (
                                                <p className="text-[10px] text-muted-foreground mt-1">Wajib dipilih jika akan Eskalasi / Remote / Void. Simpan sebagai NEW dapat tanpa prioritas.</p>
                                            )}
                                        </div>
                                        <div>
                                            <CameraFileUpload label="Upload Foto & File (wajib)" onFiles={addPhotos} />
                                            <FieldError msg={formErrors.photos} />
                                            {photos.length > 0 && (
                                                <div className="mt-2.5 flex flex-wrap gap-2">
                                                    {photos.map((p, i) => (
                                                        <span key={i} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-muted border border-border rounded-full text-[10px] font-mono text-muted-foreground">
                                                            {p.type.startsWith('image/') ? '📷' : '📄'} {p.name}
                                                            <button type="button" onClick={() => setPhotos(photos.filter((_, idx) => idx !== i))} className="p-0.5 rounded-full text-red-500 hover:text-red-700 hover:bg-red-500/10"><X className="w-3 h-3" /></button>
                                                        </span>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Deskripsi Kendala</label>
                                            <textarea value={formData.description} onChange={e => { setFormData({ ...formData, description: e.target.value }); setFormErrors(prev => ({ ...prev, description: undefined })) }} maxLength={2000} rows={3} className={`input resize-none ${formErrors.description ? 'border-red-500' : ''}`}></textarea>
                                            <FieldError msg={formErrors.description} />
                                            <p className="mt-1.5 text-right"><span className="inline-flex px-1.5 py-0.5 rounded-md bg-muted text-[10px] font-mono text-muted-foreground">{formData.description.length}/2000</span></p>
                                        </div>
                                        <div>
                                            <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-800 mb-1.5">
                                                <Info className="w-3.5 h-3.5" /> Catatan Internal (Hanya Helpdesk/PM/Admin)
                                            </label>
                                            <textarea value={formData.catatanInternal} onChange={e => setFormData({ ...formData, catatanInternal: e.target.value })} rows={2} className="w-full px-3 py-2.5 bg-card/70 border border-amber-300 rounded-[3px] text-sm text-foreground outline-none transition focus:border-amber-500 focus:ring-2 focus:ring-amber-500/10 resize-none" />
                                        </div>
                                    </section>
                                </div>

                                <div className="px-5 py-4 border-t border-border bg-card/90 backdrop-blur-xl rounded-b-2xl">
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                        <button onClick={handleSaveNew} disabled={submitting} className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-[3px] bg-neutral-600 text-white hover:bg-neutral-700 transition-colors group disabled:opacity-50">
                                            <span className="inline-flex p-2 rounded-full bg-white/20 group-hover:bg-white/30 transition"><CheckCircle2 className="w-4 h-4" /></span>
                                            <span className="text-xs font-bold">Simpan Baru</span>
                                        </button>
                                        <button onClick={handlePendingClick} disabled={submitting} className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-[3px] bg-amber-600 text-white hover:bg-amber-700 transition-colors group disabled:opacity-50">
                                            <span className="inline-flex p-2 rounded-full bg-white/20 group-hover:bg-white/30 transition"><Pause className="w-4 h-4" /></span>
                                            <span className="text-xs font-bold">Pending</span>
                                        </button>
                                        <button onClick={handleEskalasiClick} disabled={submitting} className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-[3px] bg-blue-600 text-white hover:bg-blue-700 transition-colors group disabled:opacity-50">
                                            <span className="inline-flex p-2 rounded-full bg-white/20 group-hover:bg-white/30 transition"><Send className="w-4 h-4" /></span>
                                            <span className="text-xs font-bold">Eskalasi PM</span>
                                        </button>
                                        <button onClick={handleRemoteClick} disabled={submitting} className="flex flex-col items-center justify-center gap-1.5 p-3.5 rounded-[3px] bg-emerald-600 text-white hover:bg-emerald-700 transition-colors group disabled:opacity-50">
                                            <span className="inline-flex p-2 rounded-full bg-white/20 group-hover:bg-white/30 transition"><Headset className="w-4 h-4" /></span>
                                            <span className="text-xs font-bold">Selesaikan Remote</span>
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {createStep === 'review' && (
                            <>
                                <div className="p-5 space-y-3 overflow-y-auto flex-1">
                                    {[
                                        ['Pelapor', formData.reporterName],
                                        ['No WhatsApp', formData.noWaPelapor ? `+62${formData.noWaPelapor}` : '—'],
                                        ['Waktu Keluhan', complaintLabel || '—'],
                                        ['Perusahaan', selectedCompany?.name || formData.company || '—'],
                                        ['Site / Unit', `${formData.site} - ${formData.unit}`],
                                        ['Prioritas', formData.priority],
                                        ['Deskripsi', formData.description],
                                    ].map(([label, value]) => (
                                        <div key={label} className="rounded-xl border border-border bg-muted/40 p-4">
                                            <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">{label}</p>
                                            <p className={`text-sm font-medium ${label === 'Deskripsi' ? 'whitespace-pre-wrap' : ''}`}>{value}</p>
                                        </div>
                                    ))}
                                </div>
                                <div className="px-5 py-4 border-t border-border bg-card/90 backdrop-blur-xl rounded-b-2xl">
                                    <p className="text-[10px] font-mono font-semibold text-muted-foreground uppercase tracking-widest mb-3">Koreksi terakhir sebelum data keluar</p>
                                    <div className="flex gap-3">
                                        <button onClick={() => setCreateStep('form')} className="flex-1 py-2.5 bg-card border border-border rounded-[3px] text-sm font-semibold hover:border-foreground/50 transition-colors">Edit Dulu</button>
                                        <button onClick={handleConfirmEskalasi} disabled={submitting} className="flex-1 py-2.5 bg-blue-600 text-white border border-blue-700 rounded-[3px] text-sm font-semibold hover:bg-blue-700 flex items-center justify-center gap-2 transition-colors disabled:opacity-50">
                                            <Send className="w-4 h-4" /> Ya, Eskalasi
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}

                        {createStep === 'remote' && (
                            <>
                                <div className="p-5 space-y-4 overflow-y-auto flex-1">
                                    <div>
                                        <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Durasi (Menit)</label>
                                        <input type="number" min="1" value={remoteDuration} onChange={e => { setRemoteDuration(e.target.value); setRemoteCreateErrors(prev => ({ ...prev, duration: undefined })) }} className={`${inputCls} ${remoteCreateErrors.duration ? 'border-red-500' : ''}`} />
                                        <FieldError msg={remoteCreateErrors.duration} />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Catatan Remote</label>
                                        <textarea value={remoteNotes} onChange={e => setRemoteNotes(e.target.value)} rows={3} className="input resize-none"></textarea>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Hasil</label>
                                        <div className="grid grid-cols-2 gap-2">
                                            <button onClick={() => { setRemoteResult('success'); setRemoteCreateErrors(prev => ({ ...prev, result: undefined })) }} className={`py-2.5 rounded-[3px] border text-sm font-semibold transition ${remoteResult === 'success' ? 'bg-emerald-100 text-emerald-700 border-emerald-300' : 'bg-card border-border hover:border-emerald-400'}`}>Berhasil</button>
                                            <button onClick={() => { setRemoteResult('fail'); setRemoteCreateErrors(prev => ({ ...prev, result: undefined })) }} className={`py-2.5 rounded-[3px] border text-sm font-semibold transition ${remoteResult === 'fail' ? 'bg-red-100 text-red-700 border-red-300' : 'bg-card border-border hover:border-red-400'}`}>Gagal</button>
                                        </div>
                                        <FieldError msg={remoteCreateErrors.result} />
                                        <p className="text-[10px] text-muted-foreground mt-1.5">Berhasil → tiket RESOLVED lalu pilih jalur. Gagal → tiket ditugaskan ke PM.</p>
                                    </div>
                                </div>
                                <div className="px-5 py-4 border-t border-border bg-card/90 backdrop-blur-xl rounded-b-2xl flex gap-3">
                                    <button onClick={() => setCreateStep('form')} className="flex-1 py-2.5 bg-card border border-border rounded-[3px] text-sm font-semibold hover:border-foreground/50 transition-colors">Batal</button>
                                    <button onClick={handleNewRemoteSubmit} disabled={submitting} className="flex-1 py-2.5 bg-emerald-600 text-white border border-emerald-700 rounded-[3px] text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50">Simpan Remote</button>
                                </div>
                            </>
                        )}

                        {createStep === 'path' && (
                            <>
                                <div className="p-5 space-y-3 overflow-y-auto flex-1">
                                    <button onClick={handleNewPathA} className="w-full p-4 text-left rounded-[3px] border border-emerald-200 bg-card hover:border-emerald-400 hover:bg-emerald-50/40 transition-colors">
                                        <p className="font-bold text-foreground flex items-center gap-2"><CheckCircle2 className="w-4 h-4 text-emerald-600" /> Jalur A: Konfirmasi Langsung</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">Pelanggan sudah konfirmasi. Langsung tutup tiket.</p>
                                    </button>
                                    <button onClick={handleNewPathB} className="w-full p-4 text-left rounded-[3px] border border-blue-200 bg-card hover:border-blue-400 hover:bg-blue-50/40 transition-colors">
                                        <p className="font-bold text-foreground flex items-center gap-2"><Send className="w-4 h-4 text-blue-600" /> Jalur B: Kirim WA</p>
                                        <p className="text-xs text-muted-foreground mt-0.5">Kirim template WA. Auto-close 24 jam jika tidak ada balasan.</p>
                                    </button>
                                </div>
                                <div className="px-5 py-4 border-t border-border bg-card/90 backdrop-blur-xl rounded-b-2xl">
                                    <button onClick={() => setCreateStep('remote')} className="w-full py-2.5 bg-card border border-border rounded-[3px] text-sm font-semibold hover:border-foreground/50 transition-colors">Kembali</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            ), document.body)}

            {review && (
                <ReviewConfirm
                    title={review.title}
                    rows={review.rows}
                    confirmLabel={review.confirmLabel}
                    onConfirm={() => { const r = review; r.run(); setReview(null) }}
                    onClose={() => setReview(null)}
                />
            )}
        </div>
    )
}