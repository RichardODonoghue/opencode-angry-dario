import { Plugin } from "@opencode/plugin/tui"
import { usePlugin } from "@opencode/plugin/tui"
import { NativeImage, type ImageRenderable } from "@opentui/core"
import { createEffect, createMemo, createSignal, For, Show } from "solid-js"
import { appendFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { fileURLToPath } from "node:url"
import { ALL_CELLS, frameCell } from "./sprites.ts"
import { lineFor, moodColor } from "./mood.ts"

// Sprite display size in terminal cells (roughly the sprite's aspect at a
// 2:1 cell ratio). Smaller = less sidebar space.
const SPRITE_W = 14
const SPRITE_H = 9

const SHEET_PATH = fileURLToPath(new URL("../assets/dario-spritesheet-2x.webp", import.meta.url))
// 2x sheet: cell crop is exactly 310x396 = the placement pixel size.
const CELL_W = 384
const CELL_H = 416
const CROP_X = 36
const CROP_Y = 10
const CROP_W = 310
const CROP_H = 396

// Pre-extracted frame images (one per atlas cell), flattened onto the
// sidebar colour. Uploaded once; showing one afterwards costs only a
// tiny placement command.
const [frameImages, setFrameImages] = createSignal<Record<string, NativeImage>>({})
let ownedImages: NativeImage[] = []
// Hot reload runs the new setup BEFORE the old instance's cleanup. Without
// this generation counter the old cleanup would dispose the new images and
// clear the signal, leaving the pet invisible.
let loadGeneration = 0

async function loadFrameImages(bg: unknown): Promise<void> {
  const gen = ++loadGeneration
  const local: NativeImage[] = []
  try {
    const [r, g, b] = parseThemeColor(bg)
    // Flatten canvas must be SHEET-SIZED (3072x3744 for the 2x sheet):
    // compositing the sheet onto a frame-sized tile truncated it, and
    // every extract outside the top-left cell then failed.
    const px = new Uint8Array(3072 * 3744 * 4)
    for (let i = 0; i < px.length; i += 4) {
      px[i] = r
      px[i + 1] = g
      px[i + 2] = b
      px[i + 3] = 255
    }
    const bgImg = NativeImage.fromRgba(px, 3072, 3744)
    local.push(bgImg)
    const sheet = await NativeImage.load(SHEET_PATH)
    local.push(sheet)
    const flat = bgImg.composite(sheet)
    local.push(flat)
    const frames: Record<string, NativeImage> = {}
    for (const [row, col] of ALL_CELLS) {
      const img = flat.extract({
        left: col * CELL_W + CROP_X,
        top: row * CELL_H + CROP_Y,
        width: CROP_W,
        height: CROP_H,
      })
      frames[`${row},${col}`] = img
      local.push(img)
    }
    if (gen !== loadGeneration) {
      // superseded by a newer load; drop ours
      for (const img of local) {
        try {
          img.dispose()
        } catch {}
      }
      return
    }
    ownedImages = local
    setFrameImages(frames)
  } catch (e) {
    try {
      appendFileSync(
        `${tmpdir()}/dario-error.txt`,
        `${new Date().toISOString()} ${e instanceof Error ? `${e.name}: ${e.message}\n${e.stack}` : String(e)}\n`,
      )
    } catch {}
    setFrameImages({})
  }
}

const STATE_KEY = "opencode-dario-pet.state"
const SETTINGS_KEY = "opencode-dario-pet.settings"

// Animation clock: a plain local signal, NOT storage. Value is wall-clock
// based (Date.now()/intervalMs), so when the event loop is starved under
// load the frame skips ahead to the current phase instead of falling
// behind and bursting stale frames.
const [tickSig, setTickSig] = createSignal(0)

function parseThemeColor(value: unknown): [number, number, number] {
  if (typeof value === "string" && value.startsWith("#")) {
    const hex = value.slice(1)
    if (hex.length === 6)
      return [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)]
    if (hex.length === 3)
      return [0, 1, 2].map((i) => parseInt(hex[i]! + hex[i]!, 16)) as [number, number, number]
  }
  const c = value as { r?: number; g?: number; b?: number } | undefined
  if (c && typeof c.r === "number")
    return [
      Math.round(c.r * (c.r <= 1 ? 255 : 1)),
      Math.round(c.g! * (c.g! <= 1 ? 255 : 1)),
      Math.round(c.b! * (c.b! <= 1 ? 255 : 1)),
    ]
  return [30, 30, 33]
}

interface State {
  say: string
  sayUntil: number
}

interface Settings {
  enabled: boolean
}

const initialState = (): State => ({ say: "", sayUntil: 0 })

function useState() {
  return usePlugin().storage.memory<State>(STATE_KEY, { initial: initialState() })[0]
}

function useSettings() {
  return usePlugin().storage.store<Settings>(SETTINGS_KEY, { initial: { enabled: true } })[0]
}

function Sprite(props: { tick: number }) {
  const ctx = usePlugin()
  const sidebarBg = ctx.theme.background.raised.base
  // Ping-pong placements (double buffering), driven imperatively:
  // two overlapping <image> elements; the hidden one takes the next
  // frame, is shown, and only then is the old one hidden. Verified in the
  // renderer output: per swap it emits transmit-new, put-new, delete-old
  // IN THAT ORDER, so the area is never uncovered. JSX-bound image props
  // did not reach the renderer on update, hence direct setters.
  const imgs: (ImageRenderable | undefined)[] = []
  let active = 0
  let pendingHide = -1
  let lastKey = ""
  createEffect(() => {
    const tick = props.tick
    const [row, col] = frameCell({ tick })
    const key = `${row},${col}`
    const next = frameImages()[key]
    if (!next || key === lastKey) return
    lastKey = key
    const a = imgs[active]
    const other = 1 - active
    const b = imgs[other]
    if (!a || !b) return
    try {
      if (!a.source) {
        a.source = next
        return
      }
      // Hide the previous slot only now that the new frame has been
      // shown for a full tick — at larger sizes the swap's delete could
      // otherwise land in the same flush as the new put and briefly
      // uncover the area. (This makes alternate frames present a tick
      // late — slow-looking — but it is the flicker-free configuration.)
      if (pendingHide >= 0 && imgs[pendingHide]) imgs[pendingHide]!.visible = false
      b.source = next
      b.visible = true
      pendingHide = active
      active = other
    } catch (e) {
      console.error("[dario-pet] frame swap failed", e)
    }
  })
  // Keyed on the box size: if the size ever changes, the image elements
  // are destroyed and recreated (a native placement caches its cell
  // coverage, so resizing in place wouldn't take effect). The ref also
  // sets the layout size imperatively for the same reason.
  return (
    <box flexDirection="column" backgroundColor={sidebarBg}>
      <Show when={Object.keys(frameImages()).length > 0}>
        <Show when={`${SPRITE_W}x${SPRITE_H}`} keyed>
          <box flexDirection="column" position="relative" width={SPRITE_W} height={SPRITE_H}>
              <For each={[0, 1]}>
                {(i) => (
                  <image
                    ref={(r: ImageRenderable) => {
                      imgs[i] = r
                      r.width = SPRITE_W
                      r.height = SPRITE_H
                    }}
                    visible={i === 0}
                    fit="fit"
                    protocol="kitty"
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: SPRITE_W,
                      height: SPRITE_H,
                    }}
                  />
                )}
              </For>
          </box>
        </Show>
      </Show>
    </box>
  )
}

export function Pet() {
  const state = useState()
  const settings = useSettings()
  const line = createMemo(() =>
    tickSig() < state.sayUntil && state.say
      ? state.say
      : lineFor(tickSig()),
  )
  return (
    <Show when={settings.enabled}>
      <box flexDirection="column" alignItems="flex-end" paddingTop={1} paddingRight={1}>
        <text fg={moodColor()}>{line()}</text>
        <Sprite tick={tickSig()} />
        <box flexDirection="row">
          <text fg={moodColor()}>DARIO</text>
          <text fg="#7a7f8a"> · mad</text>
        </box>
      </box>
    </Show>
  )
}

export default Plugin.define({
  id: "opencode-dario-pet",
  setup(context) {
    const intervalMs = typeof context.options.intervalMs === "number" ? context.options.intervalMs : 120
    const [, updateState] = context.storage.memory<State>(STATE_KEY, { initial: initialState() })
    const [, updateSettings] = context.storage.store<Settings>(SETTINGS_KEY, {
      initial: { enabled: context.options.enabled !== false },
    })

    void loadFrameImages(context.theme.background.raised.base)
    const gen = loadGeneration

    const nowTick = () => Math.floor(Date.now() / intervalMs)
    setTickSig(nowTick())
    const timer = setInterval(() => {
      const t = nowTick()
      if (t !== tickSig()) setTickSig(t)
    }, intervalMs)

    context.keymap.layer(() => ({
      mode: "global",
      priority: 10,
      commands: [
        {
          id: "opencode-dario-pet.toggle",
          title: "Dario Pet: Toggle Dario",
          group: "Dario Pet",
          palette: true,
          slash: { name: "dario" },
          run: async () => {
            let next = true
            await updateSettings((draft) => {
              draft.enabled = !draft.enabled
              next = draft.enabled
            })
            context.ui.toast.show({ message: `Dario ${next ? "is watching you" : "has been sent away"}` })
          },
        },
        {
          id: "opencode-dario-pet.poke",
          title: "Dario Pet: Poke Dario",
          group: "Dario Pet",
          palette: true,
          slash: { name: "dario-poke" },
          run: async () => {
            const t = nowTick()
            let said = ""
            await updateState((draft) => {
              said = lineFor(t + 3)
              draft.say = said
              draft.sayUntil = t + 42
            })
            context.ui.toast.show({ title: "Dario says", message: said, variant: "info" })
          },
        },
      ],
    }))

    // prepend (not append): the built-in footer claim renders the project
    // directory, so first-in-footer puts Dario above it instead of below.
    const unsay = context.ui.slot({ prepend: "sidebar.footer", render: () => <Pet /> })

    return () => {
      clearInterval(timer)
      unsay()
      // Only tear down if a newer instance hasn't taken over (see
      // loadGeneration).
      if (gen === loadGeneration) {
        for (const img of ownedImages) {
          try {
            img.dispose()
          } catch {}
        }
        ownedImages = []
        setFrameImages({})
      }
    }
  },
})
