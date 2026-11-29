import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { withTransaction } from '../../utils/db'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../utils/fallback-store'
import { ensureDatabaseReady } from '../../utils/schema'
import { clearSessionCookie, getSessionCookie } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const participantId = getRouterParam(event, 'id')
  const session = getSessionCookie(event)

  if (!participantId) {
    return { ok: false, message: 'ID akun peserta tidak valid.' }
  }

  const isPanitia = session.role === 'panitia'
  const isSelf = session.role === 'peserta' && session.participantId === participantId

  if (!isPanitia && !isSelf) {
    return { ok: false, message: 'Tidak memiliki izin untuk menghapus akun ini.' }
  }

  try {
    await ensureDatabaseReady()
    const result = await withTransaction(async (conn) => {
      const [participantRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, nama_lengkap FROM participants WHERE id = ? LIMIT 1',
        [participantId],
      )
      if (participantRows.length === 0) {
        return { ok: false as const, message: 'Akun peserta tidak ditemukan.' }
      }
      const namaLengkap = String(participantRows[0]?.nama_lengkap || 'Peserta')

      const [regRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM registrations WHERE participant_id = ?',
        [participantId],
      )
      const regIds = regRows.map(row => String(row.id))

      for (const regId of regIds) {
        await conn.execute('DELETE FROM winners WHERE registration_id = ?', [regId])
        await conn.execute('DELETE FROM documents WHERE registration_id = ?', [regId])
        await conn.execute('DELETE FROM team_members WHERE registration_id = ?', [regId])
      }

      await conn.execute('DELETE FROM registrations WHERE participant_id = ?', [participantId])
      await conn.execute('DELETE FROM notifications WHERE participant_id = ?', [participantId])
      await conn.execute('DELETE FROM users WHERE participant_id = ?', [participantId])
      const [delRes] = await conn.execute<ResultSetHeader>('DELETE FROM participants WHERE id = ?', [participantId])

      if (delRes.affectedRows === 0) {
        return { ok: false as const, message: 'Akun peserta tidak ditemukan.' }
      }

      return { ok: true as const, namaLengkap }
    })

    if (!result.ok) {
      return result
    }

    if (isSelf) {
      clearSessionCookie(event)
    }

    return {
      ok: true,
      deletedSelf: isSelf,
      message: isSelf
        ? 'Akun dan seluruh data pendaftaranmu telah dihapus permanen.'
        : `Akun ${result.namaLengkap} beserta seluruh data pendaftarannya berhasil dihapus permanen.`,
    }
  } catch (error) {
    if (!isDbConnectionError(error)) throw error

    const fb = readFallbackDb()
    const participant = fb.participants.find(p => p.id === participantId)
    if (!participant) {
      return { ok: false, message: 'Akun peserta tidak ditemukan.' }
    }

    const namaLengkap = participant.namaLengkap
    const regIds = new Set(fb.registrations.filter(r => r.participantId === participantId).map(r => r.id))

    fb.users = fb.users.filter(u => u.participantId !== participantId)
    fb.participants = fb.participants.filter(p => p.id !== participantId)
    fb.registrations = fb.registrations.filter(r => r.participantId !== participantId)
    fb.winners = fb.winners.filter(w => !regIds.has(w.registrationId))
    fb.notifications = fb.notifications.filter(n => n.participantId !== participantId)
    writeFallbackDb(fb)

    if (isSelf) {
      clearSessionCookie(event)
    }

    return {
      ok: true,
      deletedSelf: isSelf,
      message: isSelf
        ? 'Akun dan seluruh data pendaftaranmu telah dihapus permanen.'
        : `Akun ${namaLengkap} beserta seluruh data pendaftarannya berhasil dihapus permanen.`,
    }
  }
})
