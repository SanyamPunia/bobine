import { Fragment } from "react"
import type { Metadata } from "next"

import { ChangelogText } from "@/components/site/changelog-text"
import { ChangelogRelease, type ReleaseStat } from "@/components/site/changelog-view"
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
   * A table reads as one block per row: its name, then each remaining column
   * on its own line under a small label, so no line depends on the width.
   */
  const [, ...columns] = block.head
  return (
    <div className="flex flex-col gap-5">
      {block.rows.map(([name, ...values]) => (
        <div key={name} className="flex flex-col gap-2">
          <span className="text-action font-medium text-text-primary">
            <ChangelogText text={name} />
          </span>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-4 gap-y-1.5">
            {values.map((value, i) => (
              <Fragment key={columns[i]}>
                <dt className="text-meta text-text-muted">{columns[i]}</dt>
                <dd className="text-action text-pretty text-text-secondary">
                  <ChangelogText text={value} />
                </dd>
              </Fragment>
            ))}
          </dl>
        </div>
      ))}
    </div>
  )
}

/* "7 added" for a group that is one list, its title for anything else */
function groupSummary(group: ChangelogGroup): ReleaseStat {
  const [only] = group.blocks
  return group.blocks.length === 1 && only.type === "list"
    ? { count: only.items.length, label: group.title.toLowerCase() }
    : { count: null, label: group.title }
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
    <DocsMain current="/docs/changelog" rail={false}>
      <header className="flex flex-col gap-3">
        <h1 className="text-title font-medium tracking-tight text-text-primary">{changelog.title}</h1>
        <p className="text-body text-pretty text-text-secondary">
          <ChangelogText text={changelog.lede} />
        </p>
      </header>

      <div className="flex flex-col divide-y divide-stroke-soft overflow-hidden rounded-2xl bg-surface shadow-frame">
        {changelog.versions.map((release, index) => {
          const preview = release.intro ? null : firstChange(release)
          return (
            <ChangelogRelease
              key={release.id}
              id={release.id}
              version={release.version}
              badge={badgeFor(release.version)}
              intro={release.intro && <ChangelogText text={release.intro} />}
              preview={preview && <ChangelogText text={preview} />}
              summary={release.groups.map(groupSummary)}
              defaultOpen={index === 0}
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
