import { cn } from "@/lib/utils"
import { CONTENT_WIDTH } from "@/lib/constants"
import { DocsPager } from "@/components/site/docs-pager"
import { PageRail } from "@/components/site/page-rail"

/**
 * One docs page's column: "On this page", the content, then the pager. A page
 * whose sections are not worth a contents list passes `rail={false}`.
 */
export function DocsMain({ current, rail = true, children }: { current: string; rail?: boolean; children: React.ReactNode }) {
  return (
    <>
      {rail && <PageRail />}
      <main id="content" className={cn("mx-auto flex w-full flex-col gap-20 px-5 pt-10 pb-24 md:pt-16", CONTENT_WIDTH)}>
        {children}
        <DocsPager current={current} />
      </main>
    </>
  )
}
