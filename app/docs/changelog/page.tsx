import { Fragment } from "react"
import type { Metadata } from "next"
import { ArrowRightIcon } from "@phosphor-icons/react/dist/ssr"

import { ChangelogText } from "@/components/site/changelog-text"
import { ChangelogRelease } from "@/components/site/changelog-view"
import { DocsMain } from "@/components/site/docs-main"
import { changelog, plainText, type ChangelogBlock, type ChangelogGroup, type ChangelogVersion } from "@/lib/changelog"
import { pageMetadata } from "@/lib/metadata"
import bobinePackage from "@/packages/bobine/package.json"

export const metadata: Metadata = pageMetadata({
  title: changelog.title,
  description: plainText(changelog.lede),
  path: "/docs/changelog",
  markdown: "/docs/changelog.md",
})

function Block({ block }: { block: ChangelogBlock }) {
  if (block.type === "paragraph") {
    return (
      <p className="text-action text-pretty text-text-secondary">
        <ChangelogText text={block.text} />
      </p>
    )
  }

  if (block.type === "list") {
    return (
      <ul className="flex flex-col gap-3">
        {block.items.map((item) => (
          <li key={item} className="flex gap-3 text-action text-pretty text-text-secondary">
            <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-text-muted" />
            <span className="min-w-0">
              <ChangelogText text={item} />
            </span>
          </li>
        ))}
      </ul>
    )
  }

  /**
   * A table reads as one row per change: its name, then the remaining
   * columns left to right with an arrow between them. The column names stay
   * for screen readers.
   */
  const [, ...columns] = block.head
  return (
    <div className="flex flex-col gap-5">
      {block.rows.map(([name, ...values]) => (
        <div key={name} className="flex flex-col gap-1.5">
          <span className="text-action font-medium text-text-primary">
            <ChangelogText text={name} />
          </span>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-action text-pretty text-text-secondary">
            {values.map((value, i) => (
              <Fragment key={columns[i]}>
                {i > 0 && <ArrowRightIcon aria-hidden="true" className="size-3.5 shrink-0 text-text-muted" />}
                <span className="min-w-0">
                  <span className="sr-only">{`${columns[i]}: `}</span>
                  <ChangelogText text={value} />
                </span>
              </Fragment>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}

/* "7 added" for a group that is one list, its title for anything else */
function groupSummary(group: ChangelogGroup): string {
  const [only] = group.blocks
  return group.blocks.length === 1 && only.type === "list" ? `${only.items.length} ${group.title.toLowerCase()}` : group.title
}

const parts = (version: string) => version.split(".").map(Number)

/* the published version is Latest, anything above it is not out yet */
function badgeFor(version: string): string | null {
  const [a, b] = [parts(version), parts(bobinePackage.version)]
  const diff = a.map((n, i) => n - (b[i] ?? 0)).find((n) => n !== 0) ?? 0
  if (diff === 0) return "Latest"
  return diff > 0 ? "Unreleased" : null
}

/* the first change in the notes, for a release with no intro */
function firstChange(release: ChangelogVersion): string | null {
  for (const group of release.groups) {
    for (const block of group.blocks) {
      if (block.type === "list") return block.items[0]
      if (block.type === "paragraph") return block.text
    }
  }
  return null
}

export default function Page() {
  return (
    <DocsMain current="/docs/changelog">
      <header className="flex flex-col gap-3">
        <h1 className="text-title font-medium tracking-tight text-text-primary">{changelog.title}</h1>
        <p className="text-body text-pretty text-text-secondary">
          <ChangelogText text={changelog.lede} />
        </p>
      </header>

      <div className="flex flex-col divide-y divide-stroke-soft overflow-hidden rounded-2xl bg-surface shadow-frame">
        {changelog.versions.map((release) => {
          const preview = release.intro ?? firstChange(release)
          return (
            <ChangelogRelease
              key={release.id}
              id={release.id}
              version={release.version}
              badge={badgeFor(release.version)}
              preview={preview && <ChangelogText text={preview} />}
              previewIsIntro={release.intro !== null}
              summary={release.groups.map(groupSummary)}
            >
              {release.groups.length > 0 && (
                <div className="flex flex-col gap-8 px-5 pt-2 pb-6">
                  {release.groups.map((group) => (
                    <div key={group.id} id={group.id} className="flex scroll-mt-24 flex-col gap-4">
                      <h3 className="text-meta text-text-muted">{group.title}</h3>
                      {group.blocks.map((block, i) => (
                        <Block key={i} block={block} />
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </ChangelogRelease>
          )
        })}
      </div>
    </DocsMain>
  )
}
