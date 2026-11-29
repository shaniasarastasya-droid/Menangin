import { randomUUID } from 'node:crypto'
import type { RowDataPacket } from 'mysql2/promise'
import { getTeamRosterRule, type Registration, type TeamMember } from '#shared/types/festival'
import { withTransaction } from '../../utils/db'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../utils/fallback-store'
import { ensureDatabaseReady, stampNow } from '../../utils/schema'

interface RegisterBody {
  participantId?: string
  competitionId?: string
  type?: 'solo' | 'team'
  teamName?: string
  members?: TeamMember[]
}

export default defineEventHandler(async (event) => {
  const body = await readBody<RegisterBody>(event)
  const participantId = String(body?.participantId || '').trim()
  const competitionId = String(body?.competitionId || '').trim()
  const type = body?.type === 'team' ? 'team' : 'solo'
  const teamName = String(body?.teamName || '').trim()
  const members = Array.isArray(body?.members) ? body.members : []

  if (!participantId || !competitionId) {
    return { ok: false, message: 'Data peserta atau cabang lomba tidak lengkap.' }
  }
  if (type === 'team') {
    const rule = getTeamRosterRule(competitionId)
    if (!teamName) {
      return { ok: false, message: 'Nama tim wajib diisi.' }
    }
    if (members.length < rule.minPlayers || members.length > rule.maxPlayers) {
      return {
        ok: false,
        message: `Jumlah pemain harus ${rule.minPlayers}–${rule.maxPlayers} orang (${rule.starters} inti + ${rule.requiredReserves} cadangan wajib, maks. ${rule.requiredReserves + rule.optionalReserves} cadangan).`,
      }
    }
    for (const [idx, member] of members.entries()) {
      if (!String(member.namaLengkap || '').trim() || !String(member.asalSekolah || '').trim() || !String(member.noWhatsapp || '').trim() || !String(member.posisi || '').trim()) {
        return { ok: false, message: `Lengkapi data diri Pemain #${idx + 1} (nama, posisi, asal sekolah, dan no. WhatsApp).` }
      }
      if (!String(member.pasFoto || '').trim()) {
        return { ok: false, message: `Wajib mengunggah pas foto untuk Pemain #${idx + 1} (${String(member.namaLengkap).trim()}).` }
      }
    }
  }

  try {
    await ensureDatabaseReady()
    return await withTransaction(async (conn) => {
      const [participantRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, pas_foto FROM participants WHERE id = ? LIMIT 1',
        [participantId],
      )
      if (participantRows.length === 0) return { ok: false, message: 'Profil peserta tidak ditemukan.' }
      if (!String(participantRows[0]?.pas_foto || '').trim()) {
        return { ok: false, message: 'Wajib mengunggah Pas Foto di bagian Profilku terlebih dahulu sebelum mendaftar lomba.' }
      }

      const [compRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name, max_quota FROM competitions WHERE id = ? LIMIT 1',
        [competitionId],
      )
      const comp = compRows[0]
      if (!comp) return { ok: false, message: 'Cabang lomba tidak ditemukan.' }

      const [dupRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM registrations WHERE participant_id = ? AND competition_id = ? LIMIT 1',
        [participantId, competitionId],
      )
      if (dupRows.length > 0) return { ok: false, message: 'Kamu sudah terdaftar di cabang ini.' }

      const [countRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COUNT(*) AS filled FROM registrations WHERE competition_id = ? AND payment_status <> 'Ditolak'`,
        [competitionId],
      )
      const filled = Number(countRows[0]?.filled ?? 0)
      const maxQuota = Number(comp.max_quota ?? 15)
      if (filled >= maxQuota) return { ok: false, message: `Kuota ${String(comp.name)} sudah penuh (${maxQuota}/${maxQuota}).` }

      const regId = `r-${randomUUID().slice(0, 8)}`
      const registeredAt = stampNow()

      await conn.execute(
        `INSERT INTO registrations (id, participant_id, competition_id, type, team_name, payment_status, registered_at, review_note, revision_points, winner_rank)
         VALUES (?, ?, ?, ?, ?, 'Belum Bayar', ?, '', '[]', NULL)`,
        [regId, participantId, competitionId, type, type === 'team' ? teamName : '', registeredAt],
      )

      const savedMembers: TeamMember[] = []
      if (type === 'team') {
        for (const [idx, member] of members.entries()) {
          const clean: TeamMember = {
            id: `m-${randomUUID().slice(0, 8)}`,
            namaLengkap: String(member.namaLengkap || '').trim(),
            asalSekolah: String(member.asalSekolah || '').trim(),
            noWhatsapp: String(member.noWhatsapp || '').trim(),
            posisi: String(member.posisi || '').trim(),
            pasFoto: String(member.pasFoto || '').trim(),
          }
          await conn.execute(
            `INSERT INTO team_members (id, registration_id, nama_lengkap, asal_sekolah, no_whatsapp, posisi, pas_foto, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [clean.id, regId, clean.namaLengkap, clean.asalSekolah, clean.noWhatsapp, clean.posisi, clean.pasFoto || null, idx + 1],
          )
          savedMembers.push(clean)
        }
      }

      const registration: Registration = {
        id: regId,
        participantId,
        competitionId,
        type,
        teamName: type === 'team' ? teamName : '',
        members: savedMembers,
        paymentStatus: 'Belum Bayar',
        proof: null,
        supportingDocs: [],
        registeredAt,
        reviewNote: '',
        revisionPoints: [],
        winnerRank: null,
      }

      return { ok: true, message: `Pendaftaran ${String(comp.name)} berhasil. Lanjutkan pembayaran sekarang!`, registrationId: regId, registration }
    })
  } catch (error) {
    if (!isDbConnectionError(error)) throw error
    const fb = readFallbackDb()
    const participant = fb.participants.find(p => p.id === participantId)
    if (!participant) return { ok: false, message: 'Profil peserta tidak ditemukan.' }
    if (!String(participant.pasFoto || '').trim()) {
      return { ok: false, message: 'Wajib mengunggah Pas Foto di bagian Profilku terlebih dahulu sebelum mendaftar lomba.' }
    }

    const comp = fb.competitions.find(c => c.id === competitionId)
    if (!comp) return { ok: false, message: 'Cabang lomba tidak ditemukan.' }
    if (fb.registrations.some(r => r.participantId === participantId && r.competitionId === competitionId)) {
      return { ok: false, message: 'Kamu sudah terdaftar di cabang ini.' }
    }
    const filled = fb.registrations.filter(r => r.competitionId === competitionId && r.paymentStatus !== 'Ditolak').length
    if (filled >= comp.maxQuota) return { ok: false, message: `Kuota ${comp.name} sudah penuh (${comp.maxQuota}/${comp.maxQuota}).` }

    const regId = `r-${randomUUID().slice(0, 8)}`
    const registration: Registration = {
      id: regId,
      participantId,
      competitionId,
      type,
      teamName: type === 'team' ? teamName : '',
      members: type === 'team'
        ? members.map(m => ({
            id: `m-${randomUUID().slice(0, 8)}`,
            namaLengkap: String(m.namaLengkap || '').trim(),
            asalSekolah: String(m.asalSekolah || '').trim(),
            noWhatsapp: String(m.noWhatsapp || '').trim(),
            posisi: String(m.posisi || '').trim(),
            pasFoto: String(m.pasFoto || '').trim(),
          }))
        : [],
      paymentStatus: 'Belum Bayar',
      proof: null,
      supportingDocs: [],
      registeredAt: stampNow(),
      reviewNote: '',
      revisionPoints: [],
      winnerRank: null,
    }
    fb.registrations.push(registration)
    writeFallbackDb(fb)
    return { ok: true, message: `Pendaftaran ${comp.name} berhasil. Lanjutkan pembayaran sekarang!`, registrationId: regId, registration }
  }
})
