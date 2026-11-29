import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import {
  getCompetitionGender,
  getTeamRosterRule,
  type Announcement,
  type Competition,
  type FestivalBranch,
  type NotificationItem,
  type ParticipantProfile,
  type Registration,
  type WinnerRecord,
} from '#shared/types/festival'
import {
  BRANCH_DATA,
  PUTRA_TEAM_NAMES,
  PUTRI_TEAM_NAMES,
  SEED_PARTICIPANTS,
  buildSeedMembers,
  createInitialSeedData,
  hashPassword,
  type SeedUser,
} from './seed-data'
import {
  REAL_COMMITTEE_DISPLAY_NAME,
  REAL_COMMITTEE_EMAIL,
  REAL_COMMITTEE_PASSWORD,
  REAL_COMMITTEE_USER_ID,
} from './demo-scope'

export interface FallbackDbData {
  branches: FestivalBranch[]
  competitions: Competition[]
  participants: ParticipantProfile[]
  users: SeedUser[]
  registrations: Registration[]
  winners: WinnerRecord[]
  notifications: NotificationItem[]
  announcements: Announcement[]
  settings: { certificateClaimEnabled: boolean }
  settingsDemo?: { certificateClaimEnabled: boolean }
}

const FALLBACK_PATH = resolve(process.cwd(), '.data', 'festival-fallback.json')

let memoryStore: FallbackDbData | null = null
let lastMtimeMs = 0

export function readFallbackDb(): FallbackDbData {
  try {
    if (existsSync(FALLBACK_PATH)) {
      const mtimeMs = statSync(FALLBACK_PATH).mtimeMs
      if (memoryStore && mtimeMs === lastMtimeMs) {
        return memoryStore
      }
      const parsed = JSON.parse(readFileSync(FALLBACK_PATH, 'utf8')) as FallbackDbData
      if (Array.isArray(parsed.branches) && Array.isArray(parsed.users)) {
        const emailByParticipant = new Map(
          parsed.users.filter(u => u.participantId).map(u => [u.participantId!, u.email]),
        )
        for (const p of parsed.participants) {
          if (!p.email) {
            const linked = emailByParticipant.get(p.id)
            if (linked) p.email = linked
          }
        }
        for (const w of parsed.winners ?? []) {
          if (typeof w.prizeAmount !== 'number') {
            w.prizeAmount = 0
          }
        }
        for (const r of parsed.registrations ?? []) {
          if (!Array.isArray(r.revisionPoints)) {
            r.revisionPoints = []
          }
        }
        if (!parsed.settings || typeof parsed.settings.certificateClaimEnabled !== 'boolean') {
          parsed.settings = { certificateClaimEnabled: false }
        }
        const ccBranch = parsed.branches.find(b => b.id === 'b-cerdas-cermat')
        if (ccBranch && ccBranch.description.toLowerCase().includes('anggota tim')) {
          ccBranch.description = 'Lomba individu adu cepat dan tepat—satu peserta, satu buzzer, banyak pertanyaan.'
        }

        // Repair existing seeded demo registrations (r-seed-*) for gender matching & official team roster rules
        let mutated = false
        const existingRealCommittee = parsed.users.find(u => u.email.toLowerCase() === REAL_COMMITTEE_EMAIL)
        if (!existingRealCommittee) {
          parsed.users.push({
            id: REAL_COMMITTEE_USER_ID,
            email: REAL_COMMITTEE_EMAIL,
            role: 'panitia',
            participantId: null,
            displayName: REAL_COMMITTEE_DISPLAY_NAME,
            passwordHash: hashPassword(REAL_COMMITTEE_PASSWORD),
          })
          mutated = true
        } else if (existingRealCommittee.role !== 'panitia') {
          existingRealCommittee.role = 'panitia'
          existingRealCommittee.participantId = null
          existingRealCommittee.displayName = REAL_COMMITTEE_DISPLAY_NAME
          existingRealCommittee.passwordHash = hashPassword(REAL_COMMITTEE_PASSWORD)
          mutated = true
        }
        if (!parsed.settingsDemo || typeof parsed.settingsDemo.certificateClaimEnabled !== 'boolean') {
          parsed.settingsDemo = { certificateClaimEnabled: false }
        }
        for (const b of BRANCH_DATA) {
          if (b.category === 'Olahraga Tim') {
            const existingBranch = parsed.branches.find(item => item.id === b.id)
            if (existingBranch && existingBranch.description !== b.description) {
              existingBranch.description = b.description
              mutated = true
            }
          }
        }
        for (const sp of SEED_PARTICIPANTS) {
          if (Number(sp.id.replace('p-', '')) >= 21 && !parsed.participants.some(p => p.id === sp.id)) {
            parsed.participants.push({ ...sp })
            mutated = true
          }
        }
        const participantMap = new Map(parsed.participants.map(p => [p.id, p]))
        const compMap = new Map(parsed.competitions.map(c => [c.id, c]))
        const usedByComp = new Map<string, Set<string>>()
        for (const r of parsed.registrations) {
          const set = usedByComp.get(r.competitionId) ?? new Set<string>()
          set.add(r.participantId)
          usedByComp.set(r.competitionId, set)
        }
        const seedDemoPool = parsed.participants.filter(p => p.id.startsWith('p-') && p.id !== 'p-001')
        const putraPool = seedDemoPool.filter(p => p.jenisKelamin === 'Putra')
        const putriPool = seedDemoPool.filter(p => p.jenisKelamin === 'Putri')
        let teamIdx = 0
        for (const r of parsed.registrations) {
          if (!r.id.startsWith('r-seed-')) continue
          const comp = compMap.get(r.competitionId)
          if (!comp) continue
          const requiredGender = getCompetitionGender(comp)
          let person = participantMap.get(r.participantId)
          if (requiredGender && person && person.jenisKelamin !== requiredGender) {
            const usedSet = usedByComp.get(r.competitionId) ?? new Set<string>()
            const candidates = requiredGender === 'Putra' ? putraPool : putriPool
            const replacement = candidates.find(c => !usedSet.has(c.id))
            if (replacement) {
              usedSet.delete(r.participantId)
              usedSet.add(replacement.id)
              usedByComp.set(r.competitionId, usedSet)
              r.participantId = replacement.id
              person = replacement
              mutated = true
            }
          }
          if (r.type === 'team' && person) {
            const rule = getTeamRosterRule(r.competitionId)
            const hasMixedLegacyMember = r.members.some(m =>
              (requiredGender === 'Putra' && (m.namaLengkap === 'Dewi Anggraini' || m.namaLengkap === 'Gita Safitri'))
              || (requiredGender === 'Putri' && (m.namaLengkap === 'Rizky Ananda' || m.namaLengkap === 'Hanif Maulana')),
            )
            if (r.members.length < rule.minPlayers || r.members.length > rule.maxPlayers || hasMixedLegacyMember) {
              const names = requiredGender === 'Putri' ? PUTRI_TEAM_NAMES : PUTRA_TEAM_NAMES
              r.teamName = `${names[teamIdx % names.length]} ${(teamIdx % 13) + 1}`
              r.members = buildSeedMembers(r.id, person, r.competitionId, teamIdx)
              mutated = true
            }
            teamIdx++
          }
        }
        if (mutated) {
          writeFallbackDb(parsed)
          return parsed
        }
        memoryStore = parsed
        lastMtimeMs = mtimeMs
        return memoryStore
      }
    }
  } catch {
    // Fall through to seed data
  }
  if (memoryStore) return memoryStore
  memoryStore = createInitialSeedData()
  writeFallbackDb(memoryStore)
  return memoryStore
}

export function writeFallbackDb(data: FallbackDbData): void {
  memoryStore = data
  try {
    mkdirSync(dirname(FALLBACK_PATH), { recursive: true })
    writeFileSync(FALLBACK_PATH, JSON.stringify(data, null, 2), 'utf8')
    lastMtimeMs = statSync(FALLBACK_PATH).mtimeMs
  } catch {
    // Keep in memory if filesystem write fails
  }
}

export function isDbConnectionError(error: unknown): boolean {
  const code = (error as { code?: string })?.code
  return (
    code === 'ER_ACCESS_DENIED_ERROR'
    || code === 'ENOTFOUND'
    || code === 'ECONNREFUSED'
    || code === 'ETIMEDOUT'
    || code === 'ECONNRESET'
    || code === 'PROTOCOL_CONNECTION_LOST'
    || (error instanceof Error && error.message.includes('TiDB Cloud belum dikonfigurasi'))
  )
}
