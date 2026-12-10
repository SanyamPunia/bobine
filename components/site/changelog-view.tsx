"use client"

import * as React from "react"
import { Collapsible } from "@base-ui/react/collapsible"
import { CaretDownIcon } from "@phosphor-icons/react"

import { cn } from "@/lib/utils"
/* true when a hash such as #v0-2-0 or #v0-2-0-fixed points into a release */
const pointsInto = (hash: string, id: string) => hash === id || hash.startsWith(`${id}-`)

/* one group's count, or its title alone when it has nothing to count */
export type ReleaseStat = { count: number | null; label: string }

/**
 * One release as a row in the changelog card. The head keeps its version,
 * intro and counts in place in both states. The whole head is the trigger:
 * the button's `after:` box stretches over it, so the row clicks anywhere
 * while the heading stays a real `h2`. The closed notes stay in
 * the page as `hidden="until-found"`, so find in page still reaches them.
 *
 * A release with no notes beyond its intro renders without a trigger.
 */
export function ChangelogRelease({
  id,
  version,
  badge,
  intro,
  preview,
  summary,
  defaultOpen = false,
  children,
}: {
  id: string
  version: string
  badge: string | null
  intro: React.ReactNode
  /* the first change, on one line while closed, for a release with no intro */
  preview: React.ReactNode
  summary: readonly ReleaseStat[]
  /* the newest release starts open */
  defaultOpen?: boolean
  children?: React.ReactNode
}) {
  const [open, setOpen] = React.useState(defaultOpen)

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
        "relative flex flex-col gap-2 px-5 py-4",
        expandable &&
          "transition-colors duration-150 has-[button:hover]:bg-fill has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-ring has-[button:focus-visible]:ring-inset"
      )}
    >
      {/**
       * The version, then the stats. They share a line where it fits, and the
       * stats drop under the version on a narrow screen. The chevron stays in
       * the top right either way.
       */}
      <div className="flex items-start gap-4">
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <div className="flex items-center gap-2">
            <h2 id={`${id}-title`} className="text-body font-medium text-text-primary tabular-nums">
              <span>{version}</span>
            </h2>
            {badge && <span className="rounded-full bg-fill px-1.5 py-px text-meta text-text-muted">{badge}</span>}
          </div>
          {summary.length > 0 && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-meta text-text-muted">
              {summary.map((stat, i) => (
                <React.Fragment key={stat.label}>
                  {i > 0 && <span aria-hidden="true" className="inline-block size-1 shrink-0 rounded-full bg-stroke-strong" />}
                  <span className="whitespace-nowrap">
                    {stat.count !== null && <span className="font-medium text-text-secondary tabular-nums">{stat.count} </span>}
                    {stat.label}
                  </span>
                </React.Fragment>
              ))}
            </p>
          )}
        </div>
        {expandable && (
          <Collapsible.Trigger
            aria-label={`Release notes for ${version}`}
            className="grid h-6 shrink-0 cursor-pointer place-items-center text-text-muted transition-colors duration-150 outline-none after:absolute after:inset-0 hover:text-text-primary"
          >
            <CaretDownIcon
              aria-hidden="true"
              className={cn("size-4 shrink-0 transition-[rotate] duration-200 ease-media", open && "rotate-180")}
            />
          </Collapsible.Trigger>
        )}
      </div>
      {intro && <p className="text-action text-pretty text-text-secondary">{intro}</p>}

      {/**
       * Last in the head, so nothing above it moves when it goes. The open
       * notes start with the same change in full, in its place.
       */}
      {preview && !open && <p className="line-clamp-1 text-action text-text-secondary">{preview}</p>}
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
