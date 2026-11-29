/**
 * Reads an image File and center-crops/resizes it to a crisp 3:4 pas foto (300x400 JPEG data URL).
 */
export async function readAndCompressPasFoto(file: File): Promise<{ ok: true; dataUrl: string } | { ok: false; message: string }> {
  if (!file.type.startsWith('image/')) {
    return { ok: false, message: 'File harus berupa gambar (JPG, PNG, atau WebP).' }
  }
  if (file.size > 5 * 1024 * 1024) {
    return { ok: false, message: 'Ukuran foto maksimal 5 MB.' }
  }

  return await new Promise((resolve) => {
    const reader = new FileReader()
    reader.onerror = () => resolve({ ok: false, message: 'Gagal membaca file gambar.' })
    reader.onload = () => {
      const src = String(reader.result || '')
      const img = new Image()
      img.onerror = () => resolve({ ok: false, message: 'Format gambar tidak dapat diproses.' })
      img.onload = () => {
        const targetW = 300
        const targetH = 400
        const targetRatio = targetW / targetH
        const srcRatio = img.width / img.height

        let sx = 0
        let sy = 0
        let sw = img.width
        let sh = img.height

        if (srcRatio > targetRatio) {
          sw = img.height * targetRatio
          sx = (img.width - sw) / 2
        } else {
          sh = img.width / targetRatio
          sy = (img.height - sh) / 2
        }

        const canvas = document.createElement('canvas')
        canvas.width = targetW
        canvas.height = targetH
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve({ ok: true, dataUrl: src })
          return
        }
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(0, 0, targetW, targetH)
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH)
        resolve({ ok: true, dataUrl: canvas.toDataURL('image/jpeg', 0.84) })
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}
