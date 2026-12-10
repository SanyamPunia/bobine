import Link from "next/link"

import { cn } from "@/lib/utils"
import { inlineTokens } from "@/lib/changelog"

const code = "rounded-md bg-fill px-1 py-0.5 font-mono text-code text-text-primary"

/**
 * Short code stays on one line, so `react-dom` never splits at its hyphen.
 * Code longer than a phone line can hold wraps instead of overflowing.
 */
const SHORT_CODE = 28

const link =
  "rounded-sm text-text-primary underline decoration-text-muted underline-offset-4 transition-[text-decoration-color] duration-150 hover:decoration-text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"

/* CHANGELOG.md links to the live site, which is this site */
const SITE = "https://bobine.fyi"

/* one line of CHANGELOG.md, with its inline code and links */
export function ChangelogText({ text }: { text: string }) {
  return inlineTokens(text).map((token, i) => {
    if (token.type === "code") {
      return (
        <code key={i} className={cn(code, token.value.length > SHORT_CODE ? "break-words" : "whitespace-nowrap")}>
          {token.value}
        </code>
      )
    }
    if (token.type === "link") {
      return token.href.startsWith(SITE) || token.href.startsWith("/") ? (
        <Link key={i} href={token.href.slice(token.href.startsWith(SITE) ? SITE.length : 0) || "/"} className={link}>
          {token.value}
        </Link>
      ) : (
        <a key={i} href={token.href} target="_blank" rel="noreferrer" className={link}>
          {token.value}
        </a>
      )
    }
    return token.value
  })
}
