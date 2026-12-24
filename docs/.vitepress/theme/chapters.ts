import { useData } from 'vitepress'

export interface Chapter { text: string; link: string }

const flatten = (items: any[]): Chapter[] =>
  items.flatMap((item) => [...(item.link ? [item] : []), ...flatten(item.items ?? [])])

/** Reads page lists from the sidebar, so counts and names never go stale. */
export function useChapters() {
  const { theme } = useData()

  /** Every page of a guide except its front page. Some sidebars list a page twice; keep the first. */
  const pagesOf = (section: string) => {
    const pages = flatten(theme.value.sidebar[section] ?? [])
    return pages.filter(
      ({ link }, i) => link.startsWith(section) && link !== section && pages.findIndex((p) => p.link === link) === i
    )
  }

  /** Part review pages get revision reminders but are not counted as chapters. */
  const chaptersOf = (section: string) => pagesOf(section).filter((page) => !page.link.endsWith('-review'))

  const titleOf = (link: string) =>
    pagesOf(link.slice(0, link.indexOf('/', 1) + 1)).find((page) => page.link === link)?.text ?? ''

  return { pagesOf, chaptersOf, titleOf }
}
