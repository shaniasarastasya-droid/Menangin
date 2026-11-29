import { randomUUID } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { getTeamRosterRule, type TeamMember } from '#shared/types/festival'
import { withTransaction } from '../../../utils/db'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../../utils/fallback-store'
import { ensureDatabaseReady } from '../../../utils/schema'
import { getSessionCookie } from '../../../utils/session'

interface UpdateMembersBody {
  members?: TeamMember[]
}

export default defineEventHandler(async (event) => {
  const registrationId = getRouterParam(event, 'id')
  const session = getSessionCookie(event)
  const body = await readBody<UpdateMembersBody>(event)
  const rawMembers = Array.isArray(body?.members) ? body.members : []

  if (!registrationId) {
    return { ok: false, message: 'ID pendaftaran tidak valid.' }
  }

  const cleanMembers: TeamMember[] = rawMembers.map(member => ({
    id: String(member.id || `m-${randomUUID().slice(0, 8)}`).trim(),
    namaLengkap: String(member.namaLengkap || '').trim(),
    asalSekolah: String(member.asalSekolah || '').trim(),
    noWhatsapp: String(member.noWhatsapp || '').trim(),
    posisi: String(member.posisi || '').trim(),
    pasFoto: String(member.pasFoto || '').trim(),
  }))

  for (const [idx, member] of cleanMembers.entries()) {
    if (!member.namaLengkap || !member.asalSekolah || !member.noWhatsapp || !member.posisi) {
      return { ok: false, message: `Lengkapi data diri Pemain #${idx + 1} (nama, posisi, asal sekolah, dan no. WhatsApp).` }
    }
  }

  try {
    await ensureDatabaseReady()
    return await withTransaction(async (conn) => {
      const [regRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, participant_id, competition_id, type FROM registrations WHERE id = ? LIMIT 1',
        [registrationId],
      )
      if (regRows.length === 0) {
        return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
      }
      const ownerId = String(regRows[0]?.participant_id || '')
      const canEdit = session.role === 'panitia' || (session.role === 'peserta' && session.participantId === ownerId)
      if (!canEdit) {
        return { ok: false, message: 'Tidak memiliki izin untuk mengubah data pemain tim ini.' }
      }
      if (String(regRows[0]?.type) !== 'team') {
        return { ok: false, message: 'Pendaftaran ini bukan cabang lomba tim.' }
      }

      const compId = String(regRows[0]?.competition_id || '')
      const rule = getTeamRosterRule(compId)
      if (cleanMembers.length < rule.minPlayers || cleanMembers.length > rule.maxPlayers) {
        return {
          ok: false,
          message: `Jumlah pemain harus ${rule.minPlayers}–${rule.maxPlayers} orang (${rule.starters} inti + ${rule.requiredReserves} cadangan wajib, maks. ${rule.requiredReserves + rule.optionalReserves} cadangan).`,
        }
      }

      await conn.execute('DELETE FROM team_members WHERE registration_id = ?', [registrationId])
      for (const [idx, m] of cleanMembers.entries()) {
        await conn.execute(
          `INSERT INTO team_members (id, registration_id, nama_lengkap, asal_sekolah, no_whatsapp, posisi, pas_foto, sort_order)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [m.id, registrationId, m.namaLengkap, m.asalSekolah, m.noWhatsapp, m.posisi, m.pasFoto || null, idx + 1],
        )
      }

      return { ok: true, message: 'Data & pas foto pemain tim berhasil diperbarui.', members: cleanMembers }
    })
  } catch (error) {
    if (!isDbConnectionError(error)) throw error
    const fb = readFallbackDb()
    const reg = fb.registrations.find(r => r.id === registrationId)
    if (!reg) return { ok: false, message: 'Pendaftaran tidak ditemukan.' }
    const canEdit = session.role === 'panitia' || (session.role === 'peserta' && session.participantId === reg.participantId)
    if (!canEdit) return { ok: false, message: 'Tidak memiliki izin untuk mengubah data pemain tim ini.' }
    if (reg.type !== 'team') return { ok: false, message: 'Pendaftaran ini bukan cabang lomba tim.' }

    const rule = getTeamRosterRule(reg.competitionId)
    if (cleanMembers.length < rule.minPlayers || cleanMembers.length > rule.maxPlayers) {
      return {
        ok: false,
        message: `Jumlah pemain harus ${rule.minPlayers}–${rule.maxPlayers} orang (${rule.starters} inti + ${rule.requiredReserves} cadangan wajib, maks. ${rule.requiredReserves + rule.optionalReserves} cadangan).`,
      }
    }

    reg.members = cleanMembers
    writeFallbackDb(fb)
    return { ok: true, message: 'Data & pas foto pemain tim berhasil diperbarui.', members: cleanMembers }
  }
})
