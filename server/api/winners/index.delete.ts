import type { RowDataPacket } from 'mysql2/promise'
import { withTransaction } from '../../utils/db'
import { isDemoRegistrationId, isDemoSession } from '../../utils/demo-scope'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../utils/fallback-store'
import { ensureDatabaseReady } from '../../utils/schema'
import { getSessionCookie } from '../../utils/session'

interface DeleteWinnerBody {
  competitionId?: string
  rank?: 1 | 2 | 3
  resetBranch?: boolean
  resetAll?: boolean
}

export default defineEventHandler(async (event) => {
  const session = getSessionCookie(event)
  const isDemo = isDemoSession(session)
  const body = await readBody<DeleteWinnerBody>(event)
  const competitionId = String(body?.competitionId || '').trim()
  const rank = Number(body?.rank)
  const resetBranch = Boolean(body?.resetBranch)
  const resetAll = Boolean(body?.resetAll)

  if (!resetAll && !resetBranch && (!competitionId || ![1, 2, 3].includes(rank))) {
    return { ok: false, message: 'Data pemenang tidak valid.' }
  }
  if (resetBranch && !competitionId) {
    return { ok: false, message: 'Cabang lomba tidak valid.' }
  }

  try {
    await ensureDatabaseReady()
    return await withTransaction(async (conn) => {
      if (resetAll) {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT w.competition_id, w.winner_rank, w.registration_id, r.participant_id
           FROM winners w
           LEFT JOIN registrations r ON r.id = w.registration_id`,
        )
        const matching = rows.filter(row => {
          const demoRow = isDemoRegistrationId(String(row.registration_id), String(row.participant_id || ''))
          return isDemo ? demoRow : !demoRow
        })
        for (const row of matching) {
          await conn.execute('UPDATE registrations SET winner_rank = NULL WHERE id = ?', [String(row.registration_id)])
          await conn.execute('DELETE FROM winners WHERE competition_id = ? AND winner_rank = ?', [
            String(row.competition_id),
            Number(row.winner_rank),
          ])
        }
        return { ok: true, message: `Semua data pemenang (${matching.length} juara) berhasil direset.` }
      }

      if (resetBranch) {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT w.winner_rank, w.registration_id, r.participant_id
           FROM winners w
           LEFT JOIN registrations r ON r.id = w.registration_id
           WHERE w.competition_id = ?`,
          [competitionId],
        )
        const matching = rows.filter(row => {
          const demoRow = isDemoRegistrationId(String(row.registration_id), String(row.participant_id || ''))
          return isDemo ? demoRow : !demoRow
        })
        for (const row of matching) {
          await conn.execute('UPDATE registrations SET winner_rank = NULL WHERE id = ?', [String(row.registration_id)])
          await conn.execute('DELETE FROM winners WHERE competition_id = ? AND winner_rank = ?', [
            competitionId,
            Number(row.winner_rank),
          ])
        }
        return { ok: true, message: `Seluruh pemenang cabang ini (${matching.length} juara) berhasil direset.` }
      }

      const [rows] = await conn.execute<RowDataPacket[]>(
        'SELECT registration_id FROM winners WHERE competition_id = ? AND winner_rank = ? LIMIT 1',
        [competitionId, rank],
      )
      if (rows.length > 0) {
        await conn.execute('UPDATE registrations SET winner_rank = NULL WHERE id = ?', [String(rows[0]!.registration_id)])
        await conn.execute('DELETE FROM winners WHERE competition_id = ? AND winner_rank = ?', [competitionId, rank])
      }
      return { ok: true, message: `Juara ${rank} berhasil dihapus.` }
    })
  } catch (error) {
    if (!isDbConnectionError(error)) throw error
    const fb = readFallbackDb()
    const regMap = new Map(fb.registrations.map(r => [r.id, r]))

    if (resetAll) {
      let removed = 0
      fb.winners = fb.winners.filter(w => {
        const reg = regMap.get(w.registrationId)
        const demoRow = isDemoRegistrationId(w.registrationId, reg?.participantId)
        if (isDemo ? demoRow : !demoRow) {
          if (reg) reg.winnerRank = null
          removed++
          return false
        }
        return true
      })
      writeFallbackDb(fb)
      return { ok: true, message: `Semua data pemenang (${removed} juara) berhasil direset.` }
    }

    if (resetBranch) {
      let removed = 0
      fb.winners = fb.winners.filter(w => {
        if (w.competitionId !== competitionId) return true
        const reg = regMap.get(w.registrationId)
        const demoRow = isDemoRegistrationId(w.registrationId, reg?.participantId)
        if (isDemo ? demoRow : !demoRow) {
          if (reg) reg.winnerRank = null
          removed++
          return false
        }
        return true
      })
      writeFallbackDb(fb)
      return { ok: true, message: `Seluruh pemenang cabang ini (${removed} juara) berhasil direset.` }
    }

    const winner = fb.winners.find(w => w.competitionId === competitionId && w.rank === rank)
    if (winner) {
      const reg = regMap.get(winner.registrationId)
      if (reg) reg.winnerRank = null
      fb.winners = fb.winners.filter(w => w !== winner)
      writeFallbackDb(fb)
    }
    return { ok: true, message: `Juara ${rank} berhasil dihapus.` }
  }
})
