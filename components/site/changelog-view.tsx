"use client"

import * as React from "react"
import { Collapsible } from "@base-ui/react/collapsible"
import { CaretDownIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
import { MorphLabel } from "@/components/site/morph-label"
/* true when a hash such as #v0-2-0 or #v0-2-0-fixed points into a release */
const pointsInto = (hash: string, id: string) => hash === id || hash.startsWith(`${id}-`)

/**
 * One release as a row in the changelog card. The whole head is the trigger:
 * the button's `after:` box stretches over it, so the row clicks anywhere
 * while the heading stays a real `h2` for the rail. The closed notes stay in
 * the page as `hidden="until-found"`, so find in page still reaches them.
 *
 * A release with no notes beyond its intro renders without a trigger.
 */
export function ChangelogRelease({
  id,
  version,
  badge,
  preview,
  previewIsIntro,
  summary,
  children,
}: {
  id: string
  version: string
  badge: string | null
  /* the intro, or the first change when the release has no intro */
  preview: React.ReactNode
  previewIsIntro: boolean
  summary: readonly string[]
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(false)

  /* a link to the release, from search or a copied anchor, opens it */
  React.useEffect(() => {
    const sync = () => {
      if (pointsInto(window.location.hash.slice(1), id)) setOpen(true)
    }
    sync()
    window.addEventListener("hashchange", sync)
    return () => window.removeEventListener("hashchange", sync)
  }, [id])

  const expandable = Boolean(children)

  const head = (
    <div
      className={cn(
        "relative flex flex-col gap-1.5 px-5 py-4",
        expandable &&
          "transition-colors duration-150 has-[button:hover]:bg-fill has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring has-[button:focus-visible]:ring-inset"
      )}
    >
      <div className="flex items-center gap-2">
        <h2 id={`${id}-title`} className="text-body font-medium text-text-primary tabular-nums">
          <span>{version}</span>
        </h2>
        {badge && <span className="rounded-full bg-fill px-1.5 py-px text-meta text-text-muted">{badge}</span>}
        {expandable && (
          <Collapsible.Trigger className="ml-auto flex cursor-pointer items-center gap-1.5 text-meta text-text-muted transition-colors duration-150 outline-none after:absolute after:inset-0 hover:text-text-primary">
            <MorphLabel text={open ? "Hide" : "Show"} />
            <span className="sr-only">{` details for ${version}`}</span>
            <CaretDownIcon
              aria-hidden="true"
              className={cn("size-3.5 shrink-0 transition-[rotate] duration-200 ease-media", open && "rotate-180")}
            />
          </Collapsible.Trigger>
        )}
      </div>
      {/* a preview taken from the notes would repeat them once they open */}
      {(previewIsIntro || !open) && (
        <p className={cn("text-action text-pretty text-text-secondary", !previewIsIntro && "line-clamp-1")}>{preview}</p>
      )}
      {summary.length > 0 && (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-meta text-text-muted">
          {summary.map((item, i) => (
            <React.Fragment key={item}>
              {i > 0 && <span aria-hidden="true" className="inline-block size-1 shrink-0 rounded-full bg-stroke-strong" />}
              <span>{item}</span>
            </React.Fragment>
          ))}
        </p>
      )}
    </div>
  )

  return (
    <section id={id} aria-labelledby={`${id}-title`} className="scroll-mt-24">
      {expandable ? (
        <Collapsible.Root open={open} onOpenChange={setOpen}>
          {head}
          <Collapsible.Panel
            hiddenUntilFound
            className="h-(--collapsible-panel-height) overflow-hidden transition-[height,opacity] duration-200 ease-media data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0 motion-reduce:transition-none"
          >
            {children}
          </Collapsible.Panel>
        </Collapsible.Root>
      ) : (
        head
      )}
    </section>
  )
}
