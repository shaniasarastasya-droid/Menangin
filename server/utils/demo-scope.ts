import type {
  Announcement,
  Competition,
  FestivalBranch,
  NotificationItem,
  ParticipantProfile,
  Registration,
  Session,
  WinnerRecord,
} from '#shared/types/festival'

export const DEMO_EMAILS = new Set(['peserta@menangin.id', 'panitia@menangin.id'])
export const REAL_COMMITTEE_USER_ID = 'u-panitia-real'
export const REAL_COMMITTEE_EMAIL = 'miripkelpshake@gmail.com'
export const REAL_COMMITTEE_PASSWORD = 'iyamirip'
export const REAL_COMMITTEE_DISPLAY_NAME = 'Panitia Menangin!'

export function isDemoSession(session: Session | null | undefined): boolean {
  const email = String(session?.email || '').trim().toLowerCase()
  return email.length > 0 && DEMO_EMAILS.has(email)
}

export function isDemoParticipantId(id: string): boolean {
  return /^p-0\d{2}$/.test(id)
}

export function isDemoRegistrationId(id: string, participantId?: string): boolean {
  if (id.startsWith('r-seed-') || id.startsWith('r-demo-')) return true
  if (participantId && isDemoParticipantId(participantId)) return true
  return false
}

export function isDemoAnnouncementId(id: string): boolean {
  return /^a-0\d{2}$/.test(id) || id.startsWith('a-demo-')
}

export function isDemoNotificationId(id: string, participantId?: string): boolean {
  if (/^n-0\d{2}$/.test(id) || id.startsWith('n-demo-')) return true
  if (participantId && participantId !== 'all' && isDemoParticipantId(participantId)) return true
  return false
}

export interface ScopedFestivalData {
  branches: FestivalBranch[]
  competitions: Competition[]
  participants: ParticipantProfile[]
  registrations: Registration[]
  winners: WinnerRecord[]
  notifications: NotificationItem[]
  announcements: Announcement[]
  settings: { certificateClaimEnabled: boolean }
}

/**
 * Isolates demo accounts (peserta@menangin.id, panitia@menangin.id) from real/non-demo accounts.
 * - Demo sessions see only seeded/demo data.
 * - Non-demo sessions (real committee miripkelpshake@gmail.com and all real registered participants)
 *   start completely clean from zero and see only real non-demo data.
 */
export function filterFestivalPayloadByScope(
  data: ScopedFestivalData,
  isDemo: boolean,
): ScopedFestivalData {
  const participants = data.participants.filter(p =>
    isDemo ? isDemoParticipantId(p.id) : !isDemoParticipantId(p.id),
  )

  const registrations = data.registrations.filter(r =>
    isDemo
      ? isDemoRegistrationId(r.id, r.participantId)
      : !isDemoRegistrationId(r.id, r.participantId),
  )
  const visibleRegIds = new Set(registrations.map(r => r.id))

  const winners = data.winners.filter(w => visibleRegIds.has(w.registrationId))

  const announcements = data.announcements.filter(a =>
    isDemo ? isDemoAnnouncementId(a.id) : !isDemoAnnouncementId(a.id),
  )

  const notifications = data.notifications.filter(n =>
    isDemo
      ? isDemoNotificationId(n.id, n.participantId)
      : !isDemoNotificationId(n.id, n.participantId),
  )

  return {
    branches: data.branches,
    competitions: data.competitions,
    participants,
    registrations,
    winners,
    notifications,
    announcements,
    settings: data.settings,
  }
}
