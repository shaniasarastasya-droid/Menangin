<template>
  <Teleport to="body">
    <div v-if="open" class="fixed inset-0 z-[80] flex items-center justify-center p-3 sm:p-4" role="dialog" aria-modal="true" aria-label="Form pendaftaran">
      <div class="absolute inset-0 bg-ink/55" @click="$emit('close')" />
      <div class="pop-in relative z-10 flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden border-[3px] border-ink bg-paper ink-shadow-lg">
        <div class="flex shrink-0 items-start justify-between gap-4 border-b-[3px] border-ink bg-kuning px-5 py-3.5">
          <div>
            <p class="text-[10px] font-black uppercase tracking-[0.25em] text-ink/70">Pendaftaran Lomba</p>
            <h2 class="poster-title mt-0.5 text-2xl sm:text-3xl">Pilih cabangmu</h2>
            <p class="mt-0.5 text-xs text-ink/75 sm:text-sm">Kuota maksimal 15 per lomba. Cabang penuh tidak bisa dipilih.</p>
          </div>
          <button type="button" class="pressable border-2 border-ink bg-paper px-3 py-1 text-sm font-black" @click="$emit('close')">Tutup</button>
        </div>

        <div class="overflow-y-auto p-4 sm:p-5">
          <div v-if="!hasProfilePhoto" class="mb-4 flex flex-wrap items-center justify-between gap-3 border-2 border-ink bg-kuning/25 px-3.5 py-2.5 text-xs">
            <p class="font-semibold text-ink">
              <strong>Info Pas Foto:</strong> Kamu tetap bisa mendaftar cabang sekarang tanpa pas foto. Pas foto pemilik akun &amp; pemain tim <strong>wajib dilengkapi sebelum pelunasan</strong>.
            </p>
            <button type="button" class="shrink-0 border-2 border-ink bg-paper px-2.5 py-1 text-[10px] font-black uppercase text-ink hover:bg-kuning/50" @click="goToProfile">
              Ke Profilku
            </button>
          </div>

          <div class="grid items-start gap-4 lg:grid-cols-[0.92fr_1.08fr]">
            <div class="space-y-3.5">
              <label class="block">
                <span class="mb-1 block text-xs font-black uppercase tracking-wider">Cabang Lomba</span>
                <select v-model="selectedId" class="w-full border-[3px] border-ink bg-paper px-3 py-2.5 text-sm font-semibold outline-none focus:bg-kuning/20">
                  <option v-for="comp in competitions" :key="comp.id" :value="comp.id" :disabled="comp.full || comp.registered">
                    {{ comp.name }} — {{ formatDate(comp.branch.date) }} {{ comp.full ? '(PENUH)' : comp.registered ? '(SUDAH DAFTAR)' : `(${comp.remaining} slot)` }}
                  </option>
                </select>
              </label>

              <div v-if="selected" class="ink-shadow-sm border-[3px] border-ink bg-paper-deep p-4">
                <div class="flex items-start justify-between gap-3">
                  <div>
                    <div class="poster-title text-2xl">{{ selected.name }}</div>
                    <div class="text-sm font-semibold text-muted">{{ selected.category }} · {{ selected.division }}</div>
                  </div>
                  <span class="border-2 border-ink px-2 py-1 text-[10px] font-black uppercase" :class="accentBg(selected.branch.accent)">
                    {{ selected.type === 'team' ? 'Tim' : 'Solo' }}
                  </span>
                </div>
                <dl class="mt-3.5 grid grid-cols-2 gap-3 text-sm">
                  <div><dt class="text-[10px] font-black uppercase tracking-wider text-muted">Tanggal</dt><dd class="font-bold">{{ formatDate(selected.branch.date) }}</dd></div>
                  <div><dt class="text-[10px] font-black uppercase tracking-wider text-muted">Waktu</dt><dd class="font-bold">{{ selected.branch.startTime }}–{{ selected.branch.endTime }}</dd></div>
                  <div><dt class="text-[10px] font-black uppercase tracking-wider text-muted">Biaya</dt><dd class="font-bold text-merah">{{ rupiah(selected.fee) }}</dd></div>
                  <div><dt class="text-[10px] font-black uppercase tracking-wider text-muted">Kuota</dt><dd class="font-bold">{{ selected.filled }}/{{ selected.maxQuota }} <span class="font-normal text-muted">({{ selected.remaining }} sisa)</span></dd></div>
                </dl>
                <p class="mt-3 text-xs leading-relaxed text-muted">{{ selected.branch.description }}</p>
                <div v-if="selected.type === 'team' && rosterRule" class="mt-2.5 border-2 border-ink bg-kuning/30 px-2.5 py-2 text-[11px] font-bold text-ink">
                  <span class="font-black uppercase text-merah">Aturan Pemain:</span> {{ rosterRule.summary }}
                </div>
                <div v-if="genderMismatch" class="mt-2.5 border-2 border-merah bg-merah/10 px-2.5 py-2 text-[11px] font-semibold text-merah">
                  Perhatian: Cabang ini khusus kategori <strong>{{ selectedGender }}</strong>, sedangkan profilmu saat ini tercatat <strong>{{ participant?.jenisKelamin }}</strong>.
                </div>
                <div class="mt-3 h-3 overflow-hidden border-2 border-ink bg-paper">
                  <div class="h-full bg-merah" :style="{ width: `${Math.min(100, (selected.filled / selected.maxQuota) * 100)}%` }" />
                </div>
              </div>

              <div v-if="selected?.type === 'team'" class="border-[3px] border-ink bg-paper p-3.5">
                <label class="block">
                  <span class="mb-1 block text-xs font-black uppercase tracking-wider">Nama Tim</span>
                  <input v-model="teamName" type="text" class="w-full border-2 border-ink px-3 py-2 text-sm font-semibold outline-none focus:bg-kuning/20" placeholder="Contoh: Garuda Muda">
                </label>
              </div>
            </div>

            <div class="space-y-3.5">
              <div v-if="selected?.type === 'team' && rosterRule" class="border-[3px] border-ink bg-paper p-3.5">
                <div class="mb-2.5 flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 class="text-sm font-black uppercase tracking-wider">Roster Pemain Tim ({{ selected.name }})</h3>
                    <p class="text-[11px] leading-snug text-muted">
                      <strong>{{ rosterRule.starters }} Inti</strong> + <strong>{{ rosterRule.requiredReserves }} Cadangan Wajib</strong> + <strong>{{ rosterRule.optionalReserves }} Opsional</strong> ({{ rosterRule.minPlayers }}–{{ rosterRule.maxPlayers }} pemain). Pas foto bisa diunggah sekarang atau menyusul sebelum bayar.
                    </p>
                  </div>
                  <span class="shrink-0 border-2 border-ink bg-kuning px-2 py-0.5 text-[10px] font-black uppercase text-ink">
                    {{ filledMemberCount }}/{{ rosterRule.maxPlayers }} terisi (min {{ rosterRule.minPlayers }})
                  </span>
                </div>

                <div class="max-h-[21rem] space-y-2.5 overflow-y-auto pr-1">
                  <div
                    v-for="member in members"
                    :key="member.id"
                    class="border-2 p-2.5"
                    :class="member.optional ? 'border-dashed border-ink/40 bg-paper' : member.slotType === 'cadangan' ? 'border-ink/40 bg-kuning/10' : 'border-ink/25 bg-paper-deep'"
                  >
                    <div class="mb-2 flex flex-wrap items-center gap-1.5">
                      <span class="text-[11px] font-black uppercase text-ink">{{ member.slotLabel }}</span>
                      <span
                        class="px-1.5 py-0.5 text-[9px] font-black uppercase"
                        :class="member.slotType === 'inti' ? 'bg-biru text-paper' : member.optional ? 'border border-ink/40 bg-paper text-muted' : 'border border-ink bg-kuning text-ink'"
                      >
                        {{ member.slotType === 'inti' ? 'Inti · Wajib' : member.optional ? 'Cadangan · Opsional' : 'Cadangan · Wajib' }}
                      </span>
                      <span
                        class="border px-1.5 py-0.5 text-[9px] font-black uppercase"
                        :class="member.pasFoto ? 'border-ink bg-hijau text-paper' : 'border-ink/30 bg-paper text-muted'"
                      >
                        {{ member.pasFoto ? '✓ Foto Siap' : 'Foto Menyusul' }}
                      </span>
                    </div>

                    <div class="flex flex-col gap-2.5 sm:flex-row">
                      <div class="flex shrink-0 flex-row items-center gap-2 sm:w-[4.5rem] sm:flex-col">
                        <div class="aspect-[3/4] w-14 overflow-hidden border-2 border-ink bg-paper sm:w-[4.5rem]">
                          <img
                            v-if="member.pasFoto"
                            :src="member.pasFoto"
                            :alt="`Pas foto ${member.slotLabel}`"
                            class="h-full w-full object-cover"
                          >
                          <div v-else class="flex h-full w-full flex-col items-center justify-center p-1 text-center text-[8px] font-black uppercase leading-tight text-muted">
                            <span>Pas Foto</span>
                            <span class="text-merah">3×4</span>
                          </div>
                        </div>
                        <label class="pressable inline-flex cursor-pointer items-center justify-center border-2 border-ink bg-kuning px-2 py-1 text-center text-[10px] font-black uppercase leading-tight text-ink hover:bg-kuning/80 sm:w-full">
                          <span>{{ member.pasFoto ? 'Ganti' : 'Unggah' }}</span>
                          <input type="file" accept="image/*" class="hidden" @change="onMemberPhotoSelected(member, $event)">
                        </label>
                      </div>

                      <div class="grid min-w-0 flex-1 gap-1.5 sm:grid-cols-2">
                        <input v-model="member.namaLengkap" type="text" :placeholder="member.optional ? 'Nama lengkap (opsional)' : 'Nama lengkap'" class="border border-ink/40 bg-paper px-2 py-1.5 text-sm outline-none focus:border-ink">
                        <input v-model="member.posisi" type="text" placeholder="Posisi/peran" class="border border-ink/40 bg-paper px-2 py-1.5 text-sm outline-none focus:border-ink">
                        <input v-model="member.asalSekolah" type="text" placeholder="Asal sekolah/instansi" class="border border-ink/40 bg-paper px-2 py-1.5 text-sm outline-none focus:border-ink sm:col-span-2">
                        <input v-model="member.noWhatsapp" type="text" placeholder="No. WhatsApp" class="border border-ink/40 bg-paper px-2 py-1.5 text-sm outline-none focus:border-ink sm:col-span-2">
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div v-else class="border-[3px] border-ink bg-paper-deep p-4 text-sm">
                <h3 class="text-sm font-black uppercase tracking-wider">Pendaftaran Individu</h3>
                <p class="mt-2 text-xs text-muted">Data diri diambil dari profil peserta. Pas foto boleh dilengkapi di Profilku sebelum melakukan pelunasan.</p>
                <div class="mt-3 flex items-start gap-3">
                  <div class="aspect-[3/4] w-16 shrink-0 overflow-hidden border-2 border-ink bg-paper">
                    <img
                      v-if="participant?.pasFoto"
                      :src="participant.pasFoto"
                      :alt="`Pas foto ${participant.namaLengkap}`"
                      class="h-full w-full object-cover"
                    >
                    <div v-else class="flex h-full w-full items-center justify-center p-1 text-center text-[9px] font-black uppercase text-muted">
                      3×4
                    </div>
                  </div>
                  <div class="space-y-1 text-sm">
                    <div><span class="text-muted">Nama:</span> <strong>{{ participant?.namaLengkap }}</strong></div>
                    <div><span class="text-muted">Sekolah/Instansi:</span> {{ participant?.asalSekolah }}</div>
                    <div><span class="text-muted">Kontak:</span> {{ participant?.noWhatsapp }}</div>
                  </div>
                </div>
              </div>

              <p v-if="error" class="border-2 border-merah bg-merah/10 px-3 py-2 text-sm font-semibold text-merah">{{ error }}</p>

              <button
                type="button"
                class="pressable ink-shadow-lg w-full border-[3px] border-ink bg-merah px-4 py-3 text-sm font-black uppercase text-paper disabled:cursor-not-allowed disabled:opacity-40"
                :disabled="!selected || selected.full || selected.registered"
                @click="submit"
              >
                {{ selected?.registered ? 'Sudah Terdaftar' : selected?.full ? `Kuota Penuh (${selected.maxQuota}/${selected.maxQuota})` : 'Daftar Sekarang' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  getCompetitionGender,
  getTeamRosterRule,
  type ParticipantProfile,
  type TeamMember,
} from '#shared/types/festival'
import { readAndCompressPasFoto } from '~/utils/photo'

interface RosterSlot extends TeamMember {
  slotType: 'inti' | 'cadangan'
  optional: boolean
  slotLabel: string
}

const props = defineProps<{ open: boolean; participant: ParticipantProfile | null }>()
const emit = defineEmits<{ close: []; registered: [id: string] }>()

const store = useFestivalStore()
const selectedId = ref('')
const teamName = ref('')
const members = ref<RosterSlot[]>([])
const error = ref('')

const hasProfilePhoto = computed(() => Boolean(props.participant?.pasFoto))

const competitions = computed(() => store.state.value.competitions.map(competition => {
  const branch = store.getBranch(competition.branchId)!
  const filled = store.filledSlots(competition.id)
  const remaining = store.remainingSlots(competition.id)
  const full = remaining === 0
  const registered = props.participant ? store.isRegistered(props.participant.id, competition.id) : false
  const type: 'solo' | 'team' = competition.division === 'Tim' ? 'team' : 'solo'
  return { ...competition, branch, filled, remaining, full, registered, type, dateLabel: formatDate(branch.date) }
}))

const selected = computed(() => competitions.value.find(competition => competition.id === selectedId.value))
const rosterRule = computed(() => selected.value?.type === 'team' ? getTeamRosterRule(selected.value.id) : null)
const selectedGender = computed(() => selected.value ? getCompetitionGender(selected.value) : null)
const genderMismatch = computed(() =>
  Boolean(selectedGender.value && props.participant?.jenisKelamin && selectedGender.value !== props.participant.jenisKelamin),
)

const filledMemberCount = computed(() =>
  members.value.filter(m =>
    m.namaLengkap.trim() && m.asalSekolah.trim() && m.noWhatsapp.trim() && m.posisi.trim(),
  ).length,
)

function seedMembers() {
  const base = props.participant
  const comp = selected.value
  const rule = comp ? getTeamRosterRule(comp.id) : getTeamRosterRule('default')
  const slots: RosterSlot[] = []

  for (let i = 0; i < rule.starters; i++) {
    const pos = rule.starterPositions[i] ?? `Pemain Inti ${i + 1}`
    slots.push({
      id: `tm-inti-${i + 1}`,
      slotType: 'inti',
      optional: false,
      slotLabel: i === 0 ? 'Pemain Inti 1 (Kapten)' : `Pemain Inti ${i + 1}`,
      namaLengkap: i === 0 ? base?.namaLengkap ?? '' : '',
      asalSekolah: i === 0 ? base?.asalSekolah ?? '' : '',
      noWhatsapp: i === 0 ? base?.noWhatsapp ?? '' : '',
      posisi: pos,
      pasFoto: i === 0 ? base?.pasFoto ?? '' : '',
    })
  }

  for (let r = 0; r < rule.requiredReserves; r++) {
    slots.push({
      id: `tm-cad-${r + 1}`,
      slotType: 'cadangan',
      optional: false,
      slotLabel: `Cadangan ${r + 1}`,
      namaLengkap: '',
      asalSekolah: '',
      noWhatsapp: '',
      posisi: `Cadangan ${r + 1}`,
      pasFoto: '',
    })
  }

  for (let o = 0; o < rule.optionalReserves; o++) {
    const idx = rule.requiredReserves + o + 1
    slots.push({
      id: `tm-cad-opt-${idx}`,
      slotType: 'cadangan',
      optional: true,
      slotLabel: `Cadangan ${idx} (Opsional)`,
      namaLengkap: '',
      asalSekolah: '',
      noWhatsapp: '',
      posisi: `Cadangan ${idx}`,
      pasFoto: '',
    })
  }

  members.value = slots
  teamName.value = ''
  error.value = ''
}

function goToProfile() {
  emit('close')
  if (import.meta.client) {
    document.getElementById('profil')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
}

watch(() => props.open, (open) => {
  if (open) {
    const first = competitions.value.find(competition => !competition.full && !competition.registered) ?? competitions.value[0]
    selectedId.value = first?.id ?? ''
    seedMembers()
  }
})

watch(selectedId, () => {
  error.value = ''
  if (selected.value?.type === 'team') seedMembers()
})

async function onMemberPhotoSelected(member: RosterSlot, event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const result = await readAndCompressPasFoto(file)
  if (!result.ok) {
    error.value = result.message
    store.toast(result.message, 'error')
    return
  }
  member.pasFoto = result.dataUrl
  error.value = ''
}

async function submit() {
  error.value = ''
  const comp = selected.value
  if (!props.participant || !comp) return
  if (comp.registered) { error.value = 'Kamu sudah terdaftar di cabang ini.'; return }
  if (comp.full) { error.value = 'Kuota cabang ini sudah penuh (15/15).'; return }

  const cleanMembers: TeamMember[] = []

  if (comp.type === 'team') {
    const rule = getTeamRosterRule(comp.id)
    if (!teamName.value.trim()) { error.value = 'Nama tim wajib diisi.'; return }

    for (const slot of members.value) {
      const namaLengkap = slot.namaLengkap.trim()
      const asalSekolah = slot.asalSekolah.trim()
      const noWhatsapp = slot.noWhatsapp.trim()
      const posisi = slot.posisi.trim()
      const pasFoto = (slot.pasFoto ?? '').trim()

      const hasAnyPersonalInput = Boolean(namaLengkap || asalSekolah || noWhatsapp || pasFoto)

      if (slot.optional && !hasAnyPersonalInput) {
        continue
      }

      if (!namaLengkap || !asalSekolah || !noWhatsapp || !posisi) {
        error.value = `Data diri ${slot.slotLabel} belum lengkap (nama, posisi, asal sekolah, dan no. WhatsApp wajib diisi).`
        return
      }

      cleanMembers.push({
        id: slot.id,
        namaLengkap,
        asalSekolah,
        noWhatsapp,
        posisi,
        pasFoto,
      })
    }

    if (cleanMembers.length < rule.minPlayers || cleanMembers.length > rule.maxPlayers) {
      error.value = `Jumlah pemain ${comp.name} harus ${rule.minPlayers}–${rule.maxPlayers} orang (${rule.starters} inti + ${rule.requiredReserves} cadangan wajib, maks. ${rule.requiredReserves + rule.optionalReserves} cadangan).`
      return
    }
  }

  const result = await store.register({
    participantId: props.participant.id,
    competitionId: comp.id,
    type: comp.type,
    teamName: teamName.value,
    members: cleanMembers,
  })
  if (!result.ok) { error.value = result.message; return }
  store.toast(result.message, 'success')
  emit('registered', result.registrationId ?? '')
  emit('close')
}
</script>
