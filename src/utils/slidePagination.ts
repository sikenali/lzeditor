import type { BlockKind } from './blockKind'

/**
 * 幻灯片分页（#146）：按标题层级把文档块切成幻灯片。
 *
 * 规则（用户确认）：每个 H1/H2/H3 标题各起一张幻灯片，装该标题与其**直属**内容块
 * （直到下一个 H1/H2/H3 标题）。H4+ 标题与普通块并入当前幻灯片；标题前的正文
 * 自成一张 headingLevel 0 的封面/引言张；整篇无 H1-H3 时退化为单张 headingLevel 0，
 * 内容不丢。内容不重复——每个块恰好归属一张。
 *
 * 纯函数，不碰 DOM/React，方便单测。
 */

export interface SlideBlock {
  /** 该块的渲染 HTML */
  html: string
  /** 块类型 */
  kind: BlockKind
  /** 标题级别：0=非标题；1-6=标题级别 */
  headingLevel: number
  /** 0-based 起始源码行 */
  line: number
}

export interface Slide {
  /** 起始标题级别：0=无标题（封面/引言/无标题文档），1-3=标题级别 */
  headingLevel: number
  /** 起始标题的 HTML（headingLevel 0 时为空串） */
  headingHtml: string
  /** 该张包含的块（含起始标题块自身） */
  blocks: SlideBlock[]
  /** 0-based 起始源码行 */
  line: number
}

/** 按标题层级把块切成幻灯片。 */
export function paginateSlides(blocks: SlideBlock[]): Slide[] {
  const slides: Slide[] = []
  let cur: Slide | null = null

  for (const block of blocks) {
    const isSlideHeading = block.headingLevel >= 1 && block.headingLevel <= 3
    if (isSlideHeading) {
      cur = {
        headingLevel: block.headingLevel,
        headingHtml: block.html,
        blocks: [block],
        line: block.line,
      }
      slides.push(cur)
      continue
    }
    // H4+ / 普通块：并入当前幻灯片；无当前张时先建一张 headingLevel 0 承接
    if (!cur) {
      cur = { headingLevel: 0, headingHtml: '', blocks: [], line: block.line }
      slides.push(cur)
    }
    cur.blocks.push(block)
  }

  return slides
}
