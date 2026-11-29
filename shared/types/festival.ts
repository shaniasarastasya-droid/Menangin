export type Role = 'peserta' | 'panitia'
export type Category = 'Seni' | 'Olahraga Individu' | 'Olahraga Tim' | 'Akademik'
export type Division = 'Umum' | 'Putra' | 'Putri' | 'Tim'
export type Accent = 'red' | 'yellow' | 'blue' | 'green' | 'pink'
export type PaymentStatus =
  | 'Belum Bayar'
  | 'Menunggu Verifikasi'
  | 'Terverifikasi'
  | 'Lunas'
  | 'Perlu Diperbaiki'
  | 'Ditolak'
export type NotificationType =
  | 'Pelunasan Pembayaran'
  | 'Stand By Pembagian Trophy'
  | 'Revisi Berkas'
  | 'Pengumuman'
export type ProofSource = 'camera' | 'upload'

export const MAX_QUOTA = 15 as const
export const DEMO_PASSWORD = 'demo1234'

export interface TeamRosterRule {
  competitionId: string
  starters: number
  requiredReserves: number
  optionalReserves: number
  minPlayers: number
  maxPlayers: number
  requiredGender: 'Putra' | 'Putri' | null
  starterPositions: string[]
  summary: string
}

export const TEAM_ROSTER_RULES: Record<string, TeamRosterRule> = {
  'c-volley-putra': {
    competitionId: 'c-volley-putra',
    starters: 6,
    requiredReserves: 2,
    optionalReserves: 1,
    minPlayers: 8,
    maxPlayers: 9,
    requiredGender: 'Putra',
    starterPositions: ['Kapten / Setter', 'Outside Hitter', 'Opposite Hitter', 'Middle Blocker 1', 'Middle Blocker 2', 'Libero'],
    summary: '6 pemain inti + 2 cadangan wajib (+ 1 cadangan opsional) · total 8–9 pemain',
  },
  'c-volley-putri': {
    competitionId: 'c-volley-putri',
    starters: 6,
    requiredReserves: 2,
    optionalReserves: 1,
    minPlayers: 8,
    maxPlayers: 9,
    requiredGender: 'Putri',
    starterPositions: ['Kapten / Setter', 'Outside Hitter', 'Opposite Hitter', 'Middle Blocker 1', 'Middle Blocker 2', 'Libero'],
    summary: '6 pemain inti + 2 cadangan wajib (+ 1 cadangan opsional) · total 8–9 pemain',
  },
  'c-basket-putra': {
    competitionId: 'c-basket-putra',
    starters: 5,
    requiredReserves: 2,
    optionalReserves: 1,
    minPlayers: 7,
    maxPlayers: 8,
    requiredGender: 'Putra',
    starterPositions: ['Kapten / Point Guard', 'Shooting Guard', 'Small Forward', 'Power Forward', 'Center'],
    summary: '5 pemain inti + 2 cadangan wajib (+ 1 cadangan opsional) · total 7–8 pemain',
  },
  'c-mini-soccer-putra': {
    competitionId: 'c-mini-soccer-putra',
    starters: 7,
    requiredReserves: 2,
    optionalReserves: 1,
    minPlayers: 9,
    maxPlayers: 10,
    requiredGender: 'Putra',
    starterPositions: ['Kapten / Gelandang Tengah', 'Kiper', 'Bek Tengah', 'Bek Sayap Kiri', 'Bek Sayap Kanan', 'Penyerang Sayap', 'Penyerang'],
    summary: '7 pemain inti (1 kiper + 6 lapangan) + 2 cadangan wajib (+ 1 cadangan opsional) · total 9–10 pemain',
  },
}

export const DEFAULT_TEAM_ROSTER_RULE: TeamRosterRule = {
  competitionId: 'default',
  starters: 5,
  requiredReserves: 2,
  optionalReserves: 1,
  minPlayers: 7,
  maxPlayers: 8,
  requiredGender: null,
  starterPositions: ['Kapten', 'Pemain Inti 2', 'Pemain Inti 3', 'Pemain Inti 4', 'Pemain Inti 5'],
  summary: '5 pemain inti + 2 cadangan wajib (+ 1 cadangan opsional) · total 7–8 pemain',
}

export function getTeamRosterRule(competitionId: string): TeamRosterRule {
  return TEAM_ROSTER_RULES[competitionId] ?? DEFAULT_TEAM_ROSTER_RULE
}

export function getCompetitionGender(comp: { id: string; division?: Division; name?: string }): 'Putra' | 'Putri' | null {
  if (comp.division === 'Putra') return 'Putra'
  if (comp.division === 'Putri') return 'Putri'
  const lower = `${comp.id} ${comp.name ?? ''}`.toLowerCase()
  if (lower.includes('putra')) return 'Putra'
  if (lower.includes('putri')) return 'Putri'
  return null
}

export function isReserveMember(member: { posisi?: string }, index: number, competitionId: string): boolean {
  if ((member.posisi ?? '').toLowerCase().includes('cadangan')) return true
  const rule = getTeamRosterRule(competitionId)
  return index >= rule.starters
}

export interface FestivalBranch {
  id: string
  name: string
  category: Category
  date: string
  startTime: string
  endTime: string
  description: string
  accent: Accent
}

export interface Competition {
  id: string
  branchId: string
  name: string
  category: Category
  division: Division
  fee: number
  maxQuota: typeof MAX_QUOTA
}

export interface ParticipantProfile {
  id: string
  namaLengkap: string
  asalSekolah: string
  noWhatsapp: string
  email?: string
  jenisKelamin: 'Putra' | 'Putri'
  kategori: 'Siswa' | 'Mahasiswa' | 'Umum'
  pasFoto?: string
}

export type DeliveryStatus = 'sent' | 'ready' | 'missing' | 'failed'

export interface ChannelDeliveryResult {
  status: DeliveryStatus
  target: string
  url: string
  webUrl?: string
  appUrl?: string
  gmailUrl?: string
  senderEmail?: string
  messageText?: string
  detail: string
}

export interface RecipientDeliveryReport {
  participantId: string
  namaLengkap: string
  whatsapp?: ChannelDeliveryResult
  email?: ChannelDeliveryResult
}

export interface TeamMember {
  id: string
  namaLengkap: string
  asalSekolah: string
  noWhatsapp: string
  posisi: string
  pasFoto?: string
}

export interface DocumentProof {
  id: string
  name: string
  dataUrl: string
  capturedAt: string
  source: ProofSource
  sizeBytes: number
}

export interface Registration {
  id: string
  participantId: string
  competitionId: string
  type: 'solo' | 'team'
  teamName: string
  members: TeamMember[]
  paymentStatus: PaymentStatus
  proof: DocumentProof | null
  supportingDocs: DocumentProof[]
  registeredAt: string
  reviewNote: string
  revisionPoints: string[]
  winnerRank: 1 | 2 | 3 | null
}

export interface WinnerRecord {
  competitionId: string
  rank: 1 | 2 | 3
  registrationId: string
  prizeAmount: number
}

export interface NotificationItem {
  id: string
  participantId: string | 'all'
  type: NotificationType
  title: string
  body: string
  competitionId: string
  createdAt: string
  read: boolean
}

export interface Announcement {
  id: string
  title: string
  body: string
  tag: string
  publishedAt: string
}

export interface Session {
  role: Role | null
  email: string
  participantId: string | null
  displayName?: string
}

export interface ToastItem {
  id: number
  message: string
  tone: 'info' | 'success' | 'error'
}

export interface FestivalSettings {
  certificateClaimEnabled: boolean
}

export interface FestivalState {
  version: 1
  branches: FestivalBranch[]
  competitions: Competition[]
  participants: ParticipantProfile[]
  registrations: Registration[]
  winners: WinnerRecord[]
  notifications: NotificationItem[]
  announcements: Announcement[]
  settings: FestivalSettings
  session: Session
  counters: Record<string, number>
}
