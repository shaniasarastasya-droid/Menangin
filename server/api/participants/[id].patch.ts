import type { ResultSetHeader, RowDataPacket } from 'mysql2/promise'
import type { ParticipantProfile, Session } from '#shared/types/festival'
import { withTransaction } from '../../utils/db'
import { isDbConnectionError, readFallbackDb, writeFallbackDb } from '../../utils/fallback-store'
import { ensureDatabaseReady } from '../../utils/schema'
import { getSessionCookie, setSessionCookie } from '../../utils/session'

type UpdateProfileBody = Omit<ParticipantProfile, 'id'>

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id')
  const session = getSessionCookie(event)
  const body = await readBody<Partial<UpdateProfileBody>>(event)

  if (!id) {
    return { ok: false, message: 'ID peserta tidak valid.' }
  }
  if (session.role !== 'panitia' && session.participantId !== id) {
    return { ok: false, message: 'Tidak memiliki izin untuk mengubah profil peserta ini.' }
  }

  const namaLengkap = String(body?.namaLengkap || '').trim()
  const asalSekolah = String(body?.asalSekolah || '').trim()
  const noWhatsapp = String(body?.noWhatsapp || '').trim()
  const email = body?.email !== undefined ? String(body.email).trim().toLowerCase() : undefined
  const pasFoto = body?.pasFoto !== undefined ? String(body.pasFoto).trim() : undefined
  const jenisKelamin = body?.jenisKelamin === 'Putra' ? 'Putra' : 'Putri'
  const kategori = body?.kategori === 'Mahasiswa' || body?.kategori === 'Umum' ? body.kategori : 'Siswa'

  if (!namaLengkap || !asalSekolah || !noWhatsapp) {
    return { ok: false, message: 'Lengkapi semua field data diri.' }
  }
  if (email !== undefined && email !== '' && !EMAIL_RE.test(email)) {
    return { ok: false, message: 'Format email tidak valid.' }
  }

  let updatedSession: Session | undefined

  try {
    await ensureDatabaseReady()
    const result = await withTransaction(async (conn) => {
      const [existingParticipant] = await conn.execute<RowDataPacket[]>(
        'SELECT id, email FROM participants WHERE id = ? LIMIT 1',
        [id],
      )
      if (existingParticipant.length === 0) {
        return { ok: false as const, message: 'Profil peserta tidak ditemukan.' }
      }

      const finalEmail = email && email.length > 0 ? email : String(existingParticipant[0]?.email || '')

      if (finalEmail) {
        const [dupEmail] = await conn.execute<RowDataPacket[]>(
          'SELECT id FROM users WHERE LOWER(email) = ? AND (participant_id IS NULL OR participant_id <> ?) LIMIT 1',
          [finalEmail, id],
        )
        if (dupEmail.length > 0) {
          return { ok: false as const, message: 'Email tersebut sudah digunakan oleh akun lain.' }
        }
      }

      const [updateRes] = await conn.execute<ResultSetHeader>(
        `UPDATE participants
         SET nama_lengkap = ?, asal_sekolah = ?, no_whatsapp = ?, email = ?, pas_foto = ?, jenis_kelamin = ?, kategori = ?
         WHERE id = ?`,
        [namaLengkap, asalSekolah, noWhatsapp, finalEmail, pasFoto || null, jenisKelamin, kategori, id],
      )
      if (updateRes.affectedRows === 0) {
        return { ok: false as const, message: 'Profil peserta tidak ditemukan.' }
      }

      if (finalEmail) {
        await conn.execute(
          'UPDATE users SET display_name = ?, email = ? WHERE participant_id = ?',
          [namaLengkap, finalEmail, id],
        )
      } else {
        await conn.execute(
          'UPDATE users SET display_name = ? WHERE participant_id = ?',
          [namaLengkap, id],
        )
      }

      const updated: ParticipantProfile = {
        id,
        namaLengkap,
        asalSekolah,
        noWhatsapp,
        email: finalEmail,
        pasFoto: pasFoto || '',
        jenisKelamin,
        kategori,
      }

      return { ok: true as const, participant: updated }
    })

    if (!result.ok) {
      return result
    }

    if (session.participantId === id) {
      updatedSession = {
        ...session,
        displayName: result.participant.namaLengkap,
        email: result.participant.email || session.email,
      }
      setSessionCookie(event, updatedSession)
    }

    return {
      ok: true,
      message: pasFoto
        ? 'Seluruh data diri & pas foto berhasil disimpan ke database.'
        : 'Data diri berhasil disimpan. Jangan lupa unggah pas foto sebelum pelunasan.',
      participant: result.participant,
      ...(updatedSession ? { session: updatedSession } : {}),
    }
  } catch (error) {
    if (!isDbConnectionError(error)) throw error

    const fb = readFallbackDb()
    const target = fb.participants.find(p => p.id === id)
    if (!target) {
      return { ok: false, message: 'Profil peserta tidak ditemukan.' }
    }

    const finalEmail = email && email.length > 0 ? email : (target.email || '')
    if (finalEmail) {
      const duplicate = fb.users.some(
        u => u.email.toLowerCase() === finalEmail && u.participantId !== id,
      )
      if (duplicate) {
        return { ok: false, message: 'Email tersebut sudah digunakan oleh akun lain.' }
      }
    }

    const updated: ParticipantProfile = {
      id,
      namaLengkap,
      asalSekolah,
      noWhatsapp,
      email: finalEmail,
      pasFoto: pasFoto || '',
      jenisKelamin,
      kategori,
    }
    Object.assign(target, updated)

    const user = fb.users.find(u => u.participantId === id)
    if (user) {
      user.displayName = namaLengkap
      if (finalEmail) user.email = finalEmail
    }
    writeFallbackDb(fb)

    if (session.participantId === id) {
      updatedSession = {
        ...session,
        displayName: updated.namaLengkap,
        email: updated.email || session.email,
      }
      setSessionCookie(event, updatedSession)
    }

    return {
      ok: true,
      message: pasFoto
        ? 'Seluruh data diri & pas foto berhasil disimpan.'
        : 'Data diri berhasil disimpan. Jangan lupa unggah pas foto sebelum pelunasan.',
      participant: updated,
      ...(updatedSession ? { session: updatedSession } : {}),
    }
  }
})
