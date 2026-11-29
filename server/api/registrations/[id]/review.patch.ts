import { randomUUID } from 'node:crypto'
import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { NotificationItem, PaymentStatus } from '#shared/types/festival'
import { withTransaction } from '../../../utils/db'
import { isDemoRegistrationId } from '../../../utils/demo-scope'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../../utils/fallback-store'
import { ensureDatabaseReady, stampNow } from '../../../utils/schema'

const VALID_STATUSES: PaymentStatus[] = [
  'Belum Bayar',
  'Menunggu Verifikasi',
  'Terverifikasi',
  'Lunas',
  'Perlu Diperbaiki',
  'Ditolak',
]

interface ReviewBody {
  status?: PaymentStatus
  note?: string
  revisionPoints?: string[]
}

export default defineEventHandler(async (event) => {
  const registrationId = getRouterParam(event, 'id')
  const body = await readBody<ReviewBody>(event)
  const status = body?.status
  const note = String(body?.note || '').trim()
  const rawPoints = Array.isArray(body?.revisionPoints) ? body.revisionPoints : []
  const cleanedPoints = Array.from(
    new Set(rawPoints.map(item => String(item || '').trim()).filter(Boolean)),
  )

  if (!registrationId || !status || !VALID_STATUSES.includes(status)) {
    return { ok: false, message: 'Data verifikasi tidak valid.' }
  }

  const finalPoints = status === 'Lunas' || status === 'Terverifikasi' ? [] : cleanedPoints

  if (status === 'Perlu Diperbaiki' && finalPoints.length === 0 && !note) {
    return { ok: false, message: 'Berikan minimal 1 poin revisi atau catatan perbaikan untuk pendaftar.' }
  }

  const pointsJson = JSON.stringify(finalPoints)
  let createdNotification: NotificationItem | null = null

  function buildRevisionNotification(participantId: string, competitionId: string, competitionName: string): NotificationItem {
    const bulletText = finalPoints.map((pt, idx) => `${idx + 1}. ${pt}`).join(' | ')
    const bodyParts = [
      bulletText ? `Poin revisi: ${bulletText}` : '',
      note ? `Catatan panitia: ${note}` : '',
    ].filter(Boolean)
    const isDemoReg = isDemoRegistrationId(String(registrationId || ''), participantId)
    return {
      id: `${isDemoReg ? 'n-demo-' : 'n-'}${randomUUID().slice(0, 8)}`,
      participantId,
      type: 'Revisi Berkas',
      title: `Perlu Revisi Berkas — ${competitionName}`,
      body: bodyParts.join(' — ') || 'Silakan periksa kembali data dan berkas pendaftaranmu.',
      competitionId,
      createdAt: stampNow(),
      read: false,
    }
  }

  try {
    await ensureDatabaseReady()
    const result = await withTransaction(async (conn) => {
      const [regRows] = await conn.execute<RowDataPacket[]>(
        `SELECT r.id, r.participant_id, r.competition_id, c.name AS competition_name
         FROM registrations r
         LEFT JOIN competitions c ON c.id = r.competition_id
         WHERE r.id = ?
         LIMIT 1`,
        [registrationId],
      )
      if (regRows.length === 0) {
        return { ok: false as const, message: 'Pendaftaran tidak ditemukan.' }
      }

      const [updateRes] = await conn.execute<ResultSetHeader>(
        'UPDATE registrations SET payment_status = ?, review_note = ?, revision_points = ? WHERE id = ?',
        [status, note, pointsJson, registrationId],
      )
      if (updateRes.affectedRows === 0) {
        return { ok: false as const, message: 'Pendaftaran tidak ditemukan.' }
      }

      if (status === 'Perlu Diperbaiki') {
        const participantId = String(regRows[0]?.participant_id || '')
        const competitionId = String(regRows[0]?.competition_id || '')
        const competitionName = String(regRows[0]?.competition_name || competitionId)
        if (participantId) {
          createdNotification = buildRevisionNotification(participantId, competitionId, competitionName)
          await conn.execute(
            `INSERT INTO notifications (id, participant_id, type, title, body, competition_id, created_at, is_read)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0)`,
            [
              createdNotification.id,
              createdNotification.participantId,
              createdNotification.type,
              createdNotification.title,
              createdNotification.body,
              createdNotification.competitionId,
              createdNotification.createdAt,
            ],
          )
        }
      }

      return { ok: true as const }
    })

    if (!result.ok) return result
  } catch (error) {
    if (!isDbConnectionError(error)) throw error
    const fb = readFallbackDb()
    const reg = fb.registrations.find(r => r.id === registrationId)
    if (!reg) return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
    reg.paymentStatus = status
    reg.reviewNote = note
    reg.revisionPoints = finalPoints

    if (status === 'Perlu Diperbaiki') {
      const compName = fb.competitions.find(c => c.id === reg.competitionId)?.name ?? reg.competitionId
      createdNotification = buildRevisionNotification(reg.participantId, reg.competitionId, compName)
      fb.notifications.push(createdNotification)
    }

    writeFallbackDb(fb)
  }

  return {
    ok: true,
    message: status === 'Perlu Diperbaiki'
      ? `Poin revisi (${finalPoints.length || 1} catatan) berhasil dikirim ke pendaftar.`
      : `Status pendaftaran diperbarui menjadi ${status}.`,
    status,
    note,
    revisionPoints: finalPoints,
    ...(createdNotification ? { notification: createdNotification } : {}),
  }
})
