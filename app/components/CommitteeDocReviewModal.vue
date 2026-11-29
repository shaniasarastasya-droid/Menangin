<template>
  <Teleport to="body">
    <div v-if="open && registration" class="fixed inset-0 z-[80] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Review dokumen">
      <div class="absolute inset-0 bg-ink/55" @click="$emit('close')" />
      <div class="pop-in relative z-10 max-h-[92vh] w-full max-w-5xl overflow-y-auto border-[3px] border-ink bg-paper ink-shadow-lg">
        <div class="flex items-start justify-between gap-4 border-b-[3px] border-ink bg-biru px-5 py-4 text-paper">
          <div>
            <p class="text-[10px] font-black uppercase tracking-[0.25em] text-paper/75">Review Bukti Transfer</p>
            <h2 class="poster-title mt-1 text-2xl sm:text-3xl">Verifikasi Pembayaran</h2>
            <p class="mt-1 text-sm text-paper/80">{{ participant?.namaLengkap }} · {{ competition?.name }}</p>
          </div>
          <button type="button" class="pressable border-2 border-paper bg-paper px-3 py-1 text-sm font-black text-ink" @click="$emit('close')">Tutup</button>
        </div>

        <div class="space-y-5 p-5">
          <div class="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
            <div>
              <div class="border-[3px] border-ink bg-paper-deep">
                <div class="border-b-2 border-ink px-3 py-2 text-[11px] font-black uppercase tracking-wider">Bukti Transfer Pendaftaran Lomba</div>
                <div class="flex min-h-[20rem] items-center justify-center bg-ink/5 p-3">
                  <img v-if="registration.proof" :src="registration.proof.dataUrl" :alt="registration.proof.name" class="max-h-[60vh] w-full object-contain border-2 border-ink bg-paper">
                  <div v-else class="border-2 border-dashed border-ink/30 px-6 py-12 text-center text-sm text-muted">Belum ada bukti transfer yang diunggah.</div>
                </div>
              </div>

              <div v-if="registration.supportingDocs.length" class="mt-4 border-[3px] border-ink bg-paper p-3">
                <div class="mb-2 text-[11px] font-black uppercase tracking-wider text-muted">Dokumen Pendukung</div>
                <div class="grid gap-2 sm:grid-cols-2">
                  <img v-for="doc in registration.supportingDocs" :key="doc.id" :src="doc.dataUrl" :alt="doc.name" class="h-32 w-full border-2 border-ink object-cover">
                </div>
              </div>
            </div>

            <div class="space-y-4">
              <div class="ink-shadow-sm border-[3px] border-ink bg-paper p-4 text-sm">
                <div class="mb-3 flex items-start gap-3 border-b-2 border-dashed border-ink/20 pb-3">
                  <div class="aspect-[3/4] w-20 shrink-0 overflow-hidden border-2 border-ink bg-paper-deep">
                    <img
                      v-if="participant?.pasFoto"
                      :src="participant.pasFoto"
                      :alt="`Pas foto ${participant.namaLengkap}`"
                      class="h-full w-full object-cover"
                    >
                    <div v-else class="flex h-full w-full flex-col items-center justify-center p-1 text-center text-[9px] font-black uppercase leading-tight text-muted">
                      <span>Belum Ada</span>
                      <span class="text-merah">Pas Foto</span>
                    </div>
                  </div>
                  <div class="min-w-0 flex-1 space-y-1">
                    <div class="text-[10px] font-black uppercase tracking-wider text-biru">Data Pendaftar / Pemilik Akun</div>
                    <div class="text-base font-black leading-tight text-ink">{{ participant?.namaLengkap ?? 'Peserta' }}</div>
                    <div class="text-xs text-muted">{{ participant?.asalSekolah || '-' }}</div>
                    <div class="flex flex-wrap gap-1 pt-0.5 text-[10px] font-black uppercase">
                      <span v-if="participant?.kategori" class="border border-ink bg-paper-deep px-1.5 py-0.5">{{ participant.kategori }}</span>
                      <span v-if="participant?.jenisKelamin" class="border border-ink bg-kuning/40 px-1.5 py-0.5">{{ participant.jenisKelamin }}</span>
                    </div>
                  </div>
                </div>

                <div class="grid gap-1.5 text-xs sm:text-sm">
                  <div><span class="text-muted">No. WhatsApp:</span> <strong>{{ participant?.noWhatsapp || '-' }}</strong></div>
                  <div v-if="participant?.email"><span class="text-muted">Email:</span> {{ participant.email }}</div>
                  <div><span class="text-muted">Cabang:</span> <strong>{{ competition?.name }}</strong></div>
                  <div v-if="registration.type === 'team'"><span class="text-muted">Nama Tim:</span> <strong class="text-biru">{{ registration.teamName }}</strong> ({{ registration.members.length }} pemain)</div>
                  <div><span class="text-muted">Biaya:</span> <strong class="text-merah">{{ rupiah(competition?.fee ?? 0) }}</strong></div>
                  <div><span class="text-muted">Status saat ini:</span> <span class="inline-block px-2 py-0.5 text-xs font-black" :class="paymentTone(registration.paymentStatus)">{{ registration.paymentStatus }}</span></div>
                  <div v-if="registration.proof"><span class="text-muted">Diambil:</span> {{ formatStamp(registration.proof.capturedAt) }} ({{ registration.proof.source === 'camera' ? 'kamera' : 'unggah' }})</div>
                </div>
              </div>

              <label class="block">
                <span class="mb-1 block text-xs font-black uppercase tracking-wider">Catatan Panitia</span>
                <textarea v-model="note" rows="4" class="w-full border-[3px] border-ink px-3 py-2 text-sm outline-none focus:bg-kuning/10" placeholder="Contoh: Nominal sesuai, nama pengirim jelas. / Foto buram, mohon unggah ulang."></textarea>
              </label>

              <div class="grid gap-2">
                <button type="button" class="pressable ink-shadow border-[3px] border-ink bg-hijau px-4 py-2.5 text-sm font-black uppercase text-paper" @click="setStatus('Lunas')">Terverifikasi / Lunas</button>
                <button type="button" class="pressable border-[3px] border-ink bg-kuning px-4 py-2.5 text-sm font-black uppercase text-ink" @click="setStatus('Perlu Diperbaiki')">Perlu Diperbaiki</button>
                <button type="button" class="pressable border-[3px] border-ink bg-merah px-4 py-2.5 text-sm font-black uppercase text-paper" @click="setStatus('Ditolak')">Tolak Bukti</button>
              </div>
            </div>
          </div>

          <div v-if="registration.type === 'team' || registration.members.length > 0" class="border-[3px] border-ink bg-paper-deep p-4">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink/20 pb-2">
              <div>
                <p class="text-[10px] font-black uppercase tracking-[0.2em] text-biru">Roster Lomba Tim</p>
                <h3 class="poster-title text-2xl">Data Diri Keseluruhan Pemain Tim</h3>
              </div>
              <span class="border-2 border-ink bg-kuning px-2.5 py-1 text-xs font-black uppercase text-ink">
                Tim: {{ registration.teamName || '-' }} · {{ registration.members.length }} Pemain
              </span>
            </div>

            <div v-if="registration.members.length === 0" class="border-2 border-dashed border-ink/25 bg-paper px-4 py-6 text-center text-xs text-muted">
              Belum ada data anggota tim yang tercatat pada pendaftaran ini.
            </div>

            <div v-else class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              <article
                v-for="(member, idx) in registration.members"
                :key="member.id || idx"
                class="flex gap-3 border-2 border-ink bg-paper p-3 text-xs"
              >
                <div class="aspect-[3/4] w-16 shrink-0 overflow-hidden border-2 border-ink bg-paper-deep">
                  <img
                    v-if="member.pasFoto"
                    :src="member.pasFoto"
                    :alt="`Pas foto ${member.namaLengkap}`"
                    class="h-full w-full object-cover"
                  >
                  <div v-else class="flex h-full w-full flex-col items-center justify-center p-1 text-center text-[8px] font-black uppercase leading-tight text-muted">
                    <span>Tanpa</span>
                    <span class="text-merah">Foto</span>
                  </div>
                </div>
                <div class="min-w-0 flex-1 space-y-1">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="bg-ink px-1.5 py-0.5 text-[9px] font-black uppercase text-kuning">#{{ idx + 1 }}</span>
                    <span v-if="member.posisi" class="border border-ink/40 bg-kuning/30 px-1.5 py-0.5 text-[9px] font-black uppercase text-ink">{{ member.posisi }}</span>
                  </div>
                  <div class="truncate text-sm font-black text-ink">{{ member.namaLengkap }}</div>
                  <div class="truncate text-[11px] text-muted">{{ member.asalSekolah || '-' }}</div>
                  <div class="truncate text-[11px] font-semibold text-ink">WA: {{ member.noWhatsapp || '-' }}</div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { PaymentStatus, Registration } from '#shared/types/festival'

const props = defineProps<{ open: boolean; registration: Registration | null }>()
const emit = defineEmits<{ close: [] }>()

const store = useFestivalStore()
const note = ref('')

const participant = computed(() => props.registration ? store.state.value.participants.find(p => p.id === props.registration!.participantId) : null)
const competition = computed(() => props.registration ? store.getCompetition(props.registration.competitionId) : null)

watch(() => props.registration?.id, () => {
  note.value = props.registration?.reviewNote ?? ''
}, { immediate: true })

async function setStatus(status: PaymentStatus) {
  if (!props.registration) return
  const result = await store.reviewProof(props.registration.id, status, note.value)
  store.toast(result.message, result.ok ? 'success' : 'error')
  if (result.ok) emit('close')
}
</script>
