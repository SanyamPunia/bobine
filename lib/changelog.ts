import { readFileSync } from "node:fs"
import path from "node:path"

/**
 * The changelog page reads CHANGELOG.md, so the release notes have one
 * source. This parser covers the subset that file uses: `#`, `##` and `###`
 * headings, paragraphs, `-` lists with indented continuation lines, and
 * pipe tables. It runs at build time, because it imports `node:fs`.
 */

export type ChangelogBlock =
  { type: "paragraph"; text: string } | { type: "list"; items: string[] } | { type: "table"; head: string[]; rows: string[][] }

export type ChangelogGroup = {
  id: string
  title: string
  blocks: ChangelogBlock[]
}

export type ChangelogVersion = {
  id: string
  version: string

  /* paragraphs between the version heading and its first group */
  intro: string | null
  groups: ChangelogGroup[]
}

export type InlineToken = { type: "text" | "code"; value: string } | { type: "link"; value: string; href: string }

export const changelogSource = readFileSync(path.join(process.cwd(), "CHANGELOG.md"), "utf8")

const slug = (text: string) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")

const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((cell) => cell.trim())

/* one run of lines with no blank line between them */
function parseBlock(lines: string[]): ChangelogBlock {
  if (lines[0].startsWith("|")) {
    const [head, , ...rows] = lines
    return { type: "table", head: cells(head), rows: rows.map(cells) }
  }
  if (lines[0].startsWith("- ")) {
    const items: string[] = []
    for (const line of lines) {
      if (line.startsWith("- ")) items.push(line.slice(2).trim())
      else items[items.length - 1] += ` ${line.trim()}`
    }
    return { type: "list", items }
  }
  return {
    type: "paragraph",
    text: lines.map((line) => line.trim()).join(" "),
  }
}

/* splits a section body into blocks at blank lines */
function parseBlocks(body: string[]): ChangelogBlock[] {
  const blocks: ChangelogBlock[] = []
  let run: string[] = []
  for (const line of [...body, ""]) {
    if (line.trim()) run.push(line)
    else if (run.length) {
      blocks.push(parseBlock(run))
      run = []
    }
  }
  return blocks
}

function parse(source: string) {
  const lines = source.split("\n")
  const title = lines[0].replace(/^#\s+/, "")
  const firstVersion = lines.findIndex((line) => line.startsWith("## "))
  const lede = parseBlocks(lines.slice(1, firstVersion))
    .map((block) => (block.type === "paragraph" ? block.text : ""))
    .join(" ")

  const versions: ChangelogVersion[] = []
  let version: ChangelogVersion | null = null
  let group: ChangelogGroup | null = null
  let body: string[] = []

  const flush = () => {
    if (!version) return
    const blocks = parseBlocks(body)
    if (group) group.blocks = blocks
    else {
      /* the intro renders as the section description, so it must be prose */
      if (blocks.some((block) => block.type !== "paragraph")) {
        throw new Error(`CHANGELOG.md ${version.version}: only paragraphs may come before the first ### heading`)
      }
      version.intro = blocks.map((block) => (block.type === "paragraph" ? block.text : "")).join(" ") || null
    }
    body = []
  }

  for (const line of lines.slice(firstVersion)) {
    if (line.startsWith("## ")) {
      flush()
      const name = line.slice(3).trim()
      version = {
        id: `v${slug(name)}`,
        version: name,
        intro: null,
        groups: [],
      }
      group = null
      versions.push(version)
    } else if (line.startsWith("### ") && version) {
      flush()
      const name = line.slice(4).trim()
      group = { id: `${version.id}-${slug(name)}`, title: name, blocks: [] }
      version.groups.push(group)
    } else body.push(line)
  }
  flush()

  return { title, lede, versions }
}

export const changelog = parse(changelogSource)

/* inline code and links inside one line of changelog text */
export function inlineTokens(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  const pattern = /`([^`]+)`|\[([^\]]+)\]\(([^)]+)\)/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    if (match.index > last) tokens.push({ type: "text", value: text.slice(last, match.index) })
    if (match[1] !== undefined) tokens.push({ type: "code", value: match[1] })
    else tokens.push({ type: "link", value: match[2], href: match[3] })
    last = match.index + match[0].length
  }
  if (last < text.length) tokens.push({ type: "text", value: text.slice(last) })
  return tokens
}

/* text with the markdown marks removed, for metadata and search */
export function plainText(text: string): string {
  return inlineTokens(text)
    .map((token) => token.value)
    .join("")
}
