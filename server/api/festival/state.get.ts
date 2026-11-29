import { filterFestivalPayloadByScope, isDemoSession } from '../../utils/demo-scope'
import { isDbConnectionError, readFallbackDb } from '../../utils/fallback-store'
import { loadFestivalData } from '../../utils/schema'
import { clearSessionCookie, EMPTY_SESSION, getSessionCookie } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const session = getSessionCookie(event)
  const isDemo = isDemoSession(session)

  try {
    const rawData = await loadFestivalData(isDemo)
    const data = filterFestivalPayloadByScope(rawData, isDemo)
    let activeSession = session
    if (
      session.role === 'peserta'
      && session.participantId
      && !data.participants.some(p => p.id === session.participantId)
    ) {
      clearSessionCookie(event)
      activeSession = { ...EMPTY_SESSION }
    }

    return {
      ok: true as const,
      storage: 'tidb' as const,
      mode: isDemo ? ('demo' as const) : ('live' as const),
      version: 1 as const,
      ...data,
      session: activeSession,
    }
  } catch (error) {
    if (isDbConnectionError(error)) {
      const fb = readFallbackDb()
      const scoped = filterFestivalPayloadByScope(
        {
          branches: fb.branches,
          competitions: fb.competitions,
          participants: fb.participants,
          registrations: fb.registrations,
          winners: fb.winners,
          notifications: fb.notifications,
          announcements: fb.announcements,
          settings: isDemo
            ? (fb.settingsDemo ?? { certificateClaimEnabled: false })
            : (fb.settings ?? { certificateClaimEnabled: false }),
        },
        isDemo,
      )
      let activeSession = session
      if (
        session.role === 'peserta'
        && session.participantId
        && !scoped.participants.some(p => p.id === session.participantId)
      ) {
        clearSessionCookie(event)
        activeSession = { ...EMPTY_SESSION }
      }
      return {
        ok: true as const,
        storage: 'fallback' as const,
        mode: isDemo ? ('demo' as const) : ('live' as const),
        version: 1 as const,
        ...scoped,
        session: activeSession,
      }
    }
    throw error
  }
})
