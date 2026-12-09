import { changelogSource } from "@/lib/changelog"
import { textResponse } from "@/lib/text-response"

/* built once: the content only changes on deploy */
export const dynamic = "force-static"

export function GET() {
  return textResponse(changelogSource, "markdown")
}
