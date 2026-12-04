const MAX_SIDE = 1000
const QUALITY = 0.82
const RESIZABLE = ["image/jpeg", "image/png", "image/webp", "image/avif"]

export async function shrinkImage(file: File, maxSide = MAX_SIDE): Promise<File> {
  if (!RESIZABLE.includes(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const width = Math.round(bitmap.width * scale)
    const height = Math.round(bitmap.height * scale)
    const canvas = new OffscreenCanvas(width, height)
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: QUALITY })
    if (blob.type !== "image/webp" || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" })
  } catch {
    return file
  }
}
