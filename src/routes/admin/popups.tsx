import { useMutation, usePaginatedQuery, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { useEffect, useRef, useState } from "react"
import { useNavigate, useParams } from "react-router"
import { api } from "../../../convex/_generated/api"
import type { Doc, Id } from "../../../convex/_generated/dataModel"
import { ask } from "../../components/ask.tsx"
import {
  PromotionActive,
  PromotionFormActions,
  PromotionList,
  PromotionRow,
} from "../../components/promotion-admin.tsx"
import {
  Button,
  Field,
  Heading,
  Input,
  Loading,
  NotFound,
  Select,
  Textarea,
} from "../../components/ui.tsx"
import { shrinkImage } from "../../image.ts"
import { errorText } from "../../lib.ts"
import {
  ColorChoice,
  effectiveColors,
  POPUP_DEFAULTS,
  PopupPreview,
  readabilityWarnings,
  type PopupColors,
} from "./popup-colors.tsx"

const path = "/admin/popups"
const layoutLabels: Record<Doc<"popups">["layout"], string> = {
  left: "Image on the left",
  right: "Image on the right",
  top: "Image on top",
  none: "No image",
}

type Popup = NonNullable<FunctionReturnType<typeof api.promotions.getPopup>>

export default function Popups() {
  const { results, status, loadMore } = usePaginatedQuery(
    api.promotions.listPopups,
    {},
    { initialNumItems: 20 },
  )
  return (
    <PromotionList
      title="Popups"
      path={path}
      createLabel="New popup"
      empty="No popups yet."
      status={status}
      loadMore={() => loadMore(20)}
    >
      {results.map((popup) => (
        <PromotionRow
          key={popup._id}
          to={`${path}/${popup._id}`}
          title={popup.title}
          description={layoutLabels[popup.layout]}
          color="#050505"
          active={popup.active}
        />
      ))}
    </PromotionList>
  )
}

export function EditPopup() {
  const { id } = useParams()
  const existing = id && id !== "new"
  const popup = useQuery(api.promotions.getPopup, existing ? { id } : "skip")
  if (existing && popup === undefined) return <Loading />
  if (existing && popup === null) return <NotFound what="popup" />
  return <PopupForm key={id} popup={popup ?? null} />
}

function PopupForm({ popup }: { popup: Popup | null }) {
  const navigate = useNavigate()
  const save = useMutation(api.promotions.savePopup)
  const remove = useMutation(api.promotions.removePopup)
  const upload = useMutation(api.promotions.uploadPopupImage)
  const [fields, setFields] = useState({
    title: popup?.title ?? "",
    text: popup?.text ?? "",
    layout: popup?.layout ?? "none",
    captureEmail: popup?.captureEmail ?? false,
    active: popup?.active ?? false,
  })
  // "" = the default look. Saved colours that equal the default show as default too.
  const [colors, setColors] = useState<PopupColors>({
    backgroundColor:
      popup && popup.backgroundColor !== POPUP_DEFAULTS.backgroundColor
        ? popup.backgroundColor
        : "",
    textColor: popup && popup.textColor !== POPUP_DEFAULTS.textColor ? popup.textColor : "",
    titleColor: popup?.titleColor ?? "",
    buttonColor: popup?.buttonColor ?? "",
    buttonTextColor: popup?.buttonTextColor ?? "",
  })
  const setColor = (key: keyof PopupColors) => (value: string) =>
    setColors((current) => ({ ...current, [key]: value }))
  const shown = effectiveColors(colors)
  const warnings = readabilityWarnings(colors)
  const [showButton, setShowButton] = useState(!!popup?.button)
  const [button, setButton] = useState(popup?.button ?? { text: "", color: "#f4efe6", link: "" })
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const uploaded = useRef<{ file: File; id: Id<"_storage"> } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const imageUrl = preview ?? (removeImage ? null : popup?.imageUrl)
  const update = (patch: Partial<typeof fields>) =>
    setFields((current) => ({ ...current, ...patch }))

  useEffect(() => {
    if (!file) {
      setPreview(null)
      return
    }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  async function submit(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      navigate(path)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  async function savePopup() {
    let image: Id<"_storage"> | null | undefined = removeImage ? null : undefined
    if (file && fields.layout !== "none") {
      if (uploaded.current?.file !== file) {
        const small = await shrinkImage(file, 1600)
        const response = await fetch(await upload(), {
          method: "POST",
          headers: { "Content-Type": small.type },
          body: small,
        })
        if (!response.ok) throw new Error("Image upload failed")
        const { storageId } = (await response.json()) as { storageId: Id<"_storage"> }
        uploaded.current = { file, id: storageId }
      }
      image = uploaded.current.id
    }
    await save({
      ...fields,
      backgroundColor: colors.backgroundColor || POPUP_DEFAULTS.backgroundColor,
      textColor: colors.textColor || POPUP_DEFAULTS.textColor,
      titleColor: colors.titleColor || undefined,
      buttonColor: colors.buttonColor || undefined,
      buttonTextColor: colors.buttonTextColor || undefined,
      id: popup?._id,
      image,
      button: showButton ? button : undefined,
    })
  }

  return (
    <div className="grid items-start gap-10 xl:grid-cols-[minmax(0,1fr)_26rem]">
      <form
        className="max-w-4xl space-y-6"
        onSubmit={(event) => {
          event.preventDefault()
          void submit(savePopup)
        }}
      >
        <div className="space-y-2">
          <Heading className="text-4xl md:text-5xl">{popup ? "Edit popup" : "New popup"}</Heading>
          <p className="text-sm text-muted">
            Work down the page. The preview shows the popup as visitors will see it and updates as
            you type.
          </p>
        </div>
        <Field label="Title">
          <Input
            value={fields.title}
            onChange={(event) => update({ title: event.target.value })}
            required
          />
        </Field>
        <Field label="Text">
          <Textarea
            value={fields.text}
            onChange={(event) => update({ text: event.target.value })}
          />
        </Field>
        <Field label="Image layout">
          <Select
            value={fields.layout}
            onChange={(event) => update({ layout: event.target.value as Doc<"popups">["layout"] })}
          >
            {Object.entries(layoutLabels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        {fields.layout !== "none" && (
          <div className="space-y-3">
            <Field label="Popup image">
              <Input
                type="file"
                accept="image/*"
                required={!file && (!popup?.imageUrl || removeImage)}
                onChange={(event) => {
                  const selected = event.target.files?.[0]
                  if (selected) {
                    setFile(selected)
                    setRemoveImage(false)
                  }
                }}
              />
            </Field>
            {imageUrl && (
              <div className="flex flex-wrap items-start gap-3">
                <img
                  src={imageUrl}
                  alt="Popup image preview"
                  className="max-h-36 max-w-56 rounded-media object-contain"
                />
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setFile(null)
                    setRemoveImage(true)
                    update({ layout: "none" })
                  }}
                >
                  Remove image
                </Button>
              </div>
            )}
          </div>
        )}
        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <label className="flex items-center gap-3 text-paper">
            <input
              type="checkbox"
              checked={fields.captureEmail}
              className="size-4 accent-paper"
              onChange={(event) => update({ captureEmail: event.target.checked })}
            />
            Capture email addresses
          </label>
          <label className="flex items-center gap-3 text-paper">
            <input
              type="checkbox"
              checked={showButton}
              className="size-4 accent-paper"
              onChange={(event) => setShowButton(event.target.checked)}
            />
            Show a button
          </label>
        </div>
        {showButton && (
          <div className="space-y-5 rounded-xl border border-line p-4">
            <Field label="Button text">
              <Input
                required
                value={button.text}
                onChange={(event) => setButton({ ...button, text: event.target.value })}
              />
            </Field>
            <Field label="Button link">
              <Input
                required
                value={button.link}
                onChange={(event) => setButton({ ...button, link: event.target.value })}
                placeholder="/dinners or https://example.com"
              />
            </Field>
          </div>
        )}
        <section className="space-y-4 border-t border-line pt-6">
          <div>
            <h2 className="text-xl font-semibold text-paper">Colours</h2>
            <p className="mt-1 text-sm text-muted">
              Leave any of these on the default to keep the standard Scenes &amp; Supper look.
              Choosing a colour changes it straight away in the preview.
            </p>
          </div>
          <ColorChoice
            label="Background"
            hint="The colour behind everything in the popup."
            value={colors.backgroundColor}
            defaultLabel="site black"
            swatchFallback={POPUP_DEFAULTS.backgroundColor}
            onChange={setColor("backgroundColor")}
          />
          <ColorChoice
            label="Title"
            hint="The big heading at the top."
            value={colors.titleColor}
            defaultLabel="same as the body text"
            swatchFallback={shown.textColor}
            warning={warnings.titleColor}
            onChange={setColor("titleColor")}
          />
          <ColorChoice
            label="Body text"
            hint="The paragraph under the title, and the email box if you collect emails."
            value={colors.textColor}
            defaultLabel="cream"
            swatchFallback={POPUP_DEFAULTS.textColor}
            warning={warnings.textColor}
            onChange={setColor("textColor")}
          />
          <ColorChoice
            label="Button"
            hint="Tints the 3D chrome of the popup's button and sign-up button. The chrome keeps its shine, so the colour comes out a little lighter or darker than the swatch."
            value={colors.buttonColor}
            defaultLabel="plain chrome"
            swatchFallback="#8a8f99"
            onChange={setColor("buttonColor")}
          />
          <ColorChoice
            label="Button text"
            hint="The words on the button and the sign-up button."
            value={colors.buttonTextColor}
            defaultLabel="cream"
            swatchFallback={POPUP_DEFAULTS.buttonTextColor}
            warning={warnings.buttonTextColor}
            onChange={setColor("buttonTextColor")}
          />
          {!showButton &&
            !fields.captureEmail &&
            (colors.buttonColor || colors.buttonTextColor) && (
              <p className="text-sm text-muted">
                This popup has no button yet. Turn on &ldquo;Show a button&rdquo; or &ldquo;Capture
                email addresses&rdquo; above to see the button colours.
              </p>
            )}
        </section>
        <PromotionActive checked={fields.active} onChange={(active) => update({ active })} />
        <PromotionFormActions
          path={path}
          busy={busy}
          error={error}
          remove={
            popup
              ? async () => {
                  if (await ask("Delete this popup?")) void submit(() => remove({ id: popup._id }))
                }
              : undefined
          }
        />
      </form>
      <aside aria-label="Popup preview" className="space-y-3 xl:sticky xl:top-22">
        <div>
          <p className="font-semibold text-paper">Preview</p>
          <p className="text-sm text-muted">Shown smaller here. Visitors see it full size.</p>
        </div>
        <PopupPreview
          popup={{
            title: fields.title || "Your title",
            text: fields.text,
            layout: fields.layout,
            imageUrl: fields.layout !== "none" ? imageUrl : null,
            captureEmail: fields.captureEmail,
            button: showButton ? { ...button, text: button.text || "Button" } : undefined,
            ...shown,
          }}
        />
      </aside>
    </div>
  )
}
