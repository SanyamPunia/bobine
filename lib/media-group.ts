type Groups = Map<string, Set<HTMLMediaElement>>

/**
 * One registry per page, kept on globalThis under a registered symbol. A page
 * can load the core twice (the custom elements bundle inlines it, and a React
 * app imports it again), and both copies must see the same groups.
 */
const KEY = Symbol.for("bobine.groups")

function groups(): Groups {
  const scope = globalThis as typeof globalThis & { [KEY]?: Groups }
  scope[KEY] ??= new Map()
  return scope[KEY]
}

/**
 * Adds `media` to the named group. When one member starts playing, every
 * other member pauses, so only one plays at a time. Returns a function that
 * removes it again.
 */
export function joinGroup(name: string, media: HTMLMediaElement): () => void {
  const all = groups()
  let members = all.get(name)
  if (!members) {
    members = new Set()
    all.set(name, members)
  }
  members.add(media)

  const onPlay = () => {
    for (const other of all.get(name) ?? []) {
      if (other !== media && !other.paused) other.pause()
    }
  }
  media.addEventListener("play", onPlay)

  return () => {
    media.removeEventListener("play", onPlay)
    const current = all.get(name)
    current?.delete(media)
    if (current?.size === 0) all.delete(name)
  }
}
