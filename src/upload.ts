import { useMutation } from "convex/react"
import { api } from "../convex/_generated/api"
import type { Id } from "../convex/_generated/dataModel"
import { shrinkImage } from "./image.ts"

export type Uploaded = { id?: Id<"_storage">; url: string | null }

// Shrinks a photo and uploads it to Convex storage (admins only).
export function useUploadImage() {
  const uploadUrl = useMutation(api.titles.uploadUrl)
  return async (original: File, maxSide = 1600): Promise<Uploaded> => {
    const file = await shrinkImage(original, maxSide)
    const res = await fetch(await uploadUrl(), {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    })
    if (!res.ok) throw new Error("Upload failed")
    const { storageId } = (await res.json()) as { storageId: Id<"_storage"> }
    return { id: storageId, url: URL.createObjectURL(file) }
  }
}
