import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import { withTransaction } from '../../../utils/db'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../../utils/fallback-store'
import { ensureDatabaseReady } from '../../../utils/schema'
import { getSessionCookie } from '../../../utils/session'

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const session = getSessionCookie(event)
  if (!id) {
    return { ok: false, message: 'ID pendaftaran tidak valid.' }
  }

  try {
    await ensureDatabaseReady()
    return await withTransaction(async (conn) => {
      const [regRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, participant_id FROM registrations WHERE id = ? LIMIT 1',
        [id],
      )
      if (regRows.length === 0) {
        return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
      }
      const ownerId = String(regRows[0]?.participant_id || '')
      const canDelete = session.role === 'panitia' || (session.role === 'peserta' && session.participantId === ownerId)
      if (!canDelete) {
        return { ok: false, message: 'Tidak memiliki izin untuk menghapus pendaftaran ini.' }
      }

      await conn.execute('DELETE FROM winners WHERE registration_id = ?', [id])
      await conn.execute('DELETE FROM documents WHERE registration_id = ?', [id])
      await conn.execute('DELETE FROM team_members WHERE registration_id = ?', [id])
      const [res] = await conn.execute<ResultSetHeader>('DELETE FROM registrations WHERE id = ?', [id])
      if (res.affectedRows === 0) {
        return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
      }
      return { ok: true, message: 'Pendaftaran lomba berhasil dihapus dan slot kuota dikembalikan.' }
    })
  } catch (error) {
    if (!isDbConnectionError(error)) throw error
    const fb = readFallbackDb()
    const reg = fb.registrations.find(r => r.id === id)
    if (!reg) {
      return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
    }
    const canDelete = session.role === 'panitia' || (session.role === 'peserta' && session.participantId === reg.participantId)
    if (!canDelete) {
      return { ok: false, message: 'Tidak memiliki izin untuk menghapus pendaftaran ini.' }
    }
    fb.registrations = fb.registrations.filter(r => r.id !== id)
    fb.winners = fb.winners.filter(w => w.registrationId !== id)
    writeFallbackDb(fb)
    return { ok: true, message: 'Pendaftaran lomba berhasil dihapus dan slot kuota dikembalikan.' }
  }
})
