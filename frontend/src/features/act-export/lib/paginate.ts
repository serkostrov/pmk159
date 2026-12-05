import { renderAsync } from 'docx-preview';

/**
 * docx-preview не разбивает документ на страницы: всё, что не вошло на лист, тянет страницу
 * вниз, а при печати браузер режет её без полей. Здесь мы сами раскладываем абзацы по листам A4
 * с полями документа, примерно как Word и Pages:
 * - абзац не рвётся между страницами, переносится целиком;
 * - подпись под строкой («(фамилия, инициалы, подпись)», мелкий шрифт) не начинает лист —
 *   переносится вместе со своей строкой;
 * - заголовок пункта с двоеточием не остаётся последним на листе;
 * - на последний лист не уходят одна-две строки: с ними переносится предыдущий блок;
 * - пустые абзацы в начале и в конце листа убираются.
 */

const RENDER_OPTIONS = {
  inWrapper: true,
  ignoreWidth: false,
  ignoreHeight: false,
  breakPages: true,
  experimental: true,
} as const;

const text = (el: Element | null | undefined) =>
  (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const isEmpty = (el: Element) => el.tagName === 'P' && !text(el);
/** Подписи под строками в АОСР набраны мелким шрифтом (7 pt) и не всегда начинаются со скобки. */
const CAPTION_MAX_PX = 11;
const isCaption = (el: Element | null | undefined): boolean => {
  if (!el || !text(el)) return false;
  if (text(el).startsWith('(')) return true;
  const spans = [...el.querySelectorAll('span')].filter((span) => text(span));
  return (
    spans.length > 0 &&
    spans.every((span) => Number.parseFloat(getComputedStyle(span).fontSize) <= CAPTION_MAX_PX)
  );
};

/** Меньше стольких строк с текстом на последний лист не переносим — забираем ещё блок. */
const MIN_TAIL = 3;

const firstContent = (list: Element[], from: number) => {
  let i = from;
  while (i < list.length && isEmpty(list[i])) i++;
  return i < list.length ? i : -1;
};
const prevContent = (list: Element[], before: number) => {
  let i = before - 1;
  while (i >= 0 && isEmpty(list[i])) i--;
  return i;
};

/** Начало строки с её подписью: если с `from` начинается подпись, отступаем к её строке. */
function lineStart(list: Element[], from: number): number {
  let cut = from;
  for (let first = firstContent(list, cut); first > 0 && isCaption(list[first]); ) {
    const line = prevContent(list, first);
    if (line < 0) break;
    cut = line;
    first = line;
  }
  return cut;
}

const contentCount = (list: Element[], from: number) =>
  list.slice(from).filter((el) => !isEmpty(el)).length;

function trimEmpty(article: Element) {
  while (article.firstElementChild && isEmpty(article.firstElementChild))
    article.firstElementChild.remove();
  while (article.lastElementChild && isEmpty(article.lastElementChild))
    article.lastElementChild.remove();
}

/** Разложить страницы docx-preview внутри `root` (должен быть в документе — нужны размеры). */
export function paginate(root: HTMLElement) {
  for (const page of [...root.querySelectorAll<HTMLElement>('section.docx')]) {
    let section: HTMLElement = page;
    for (let guard = 0; guard < 200; guard++) {
      const article = section.querySelector<HTMLElement>(':scope > article');
      if (!article) break;
      trimEmpty(article);
      const css = getComputedStyle(section);
      // Высота листа — min-height из docx (29.7 см), минус верхнее и нижнее поле
      const limit =
        Number.parseFloat(css.minHeight) -
        Number.parseFloat(css.paddingTop) -
        Number.parseFloat(css.paddingBottom);
      if (!(limit > 0)) break;
      const children = [...article.children];
      const top = article.offsetTop;
      const overflow = children.findIndex(
        (child) =>
          (child as HTMLElement).offsetTop - top + (child as HTMLElement).offsetHeight > limit + 1,
      );
      if (overflow === -1) break;
      let cut = overflow;
      // Подпись в скобках не начинает лист: переносим вместе со строкой, к которой она относится
      cut = lineStart(children, cut);
      // Заголовок пункта («3. При выполнении работ применены:») не остаётся последним на листе
      for (
        let prev = prevContent(children, cut);
        prev > 0 && text(children[prev]).endsWith(':');
      ) {
        cut = lineStart(children, prev);
        prev = prevContent(children, cut);
      }
      // Хвост из одной-двух строк в конце документа — переносим вместе с предыдущим блоком
      if (contentCount(children, cut) < MIN_TAIL) {
        const prev = prevContent(children, cut);
        if (prev > 0) cut = lineStart(children, prev);
      }
      // Группа длиннее листа — режем по первому не влезшему абзацу, иначе зациклимся
      if (cut === 0) cut = Math.max(overflow, 1);
      if (cut >= children.length) break;

      const next = section.cloneNode(false) as HTMLElement;
      const nextArticle = article.cloneNode(false) as HTMLElement;
      nextArticle.append(...children.slice(cut));
      next.append(nextArticle);
      section.after(next);
      trimEmpty(article);
      section = next;
    }
  }
}

/** Отрисовать docx и разложить по страницам; узлы возвращаются для вставки куда нужно. */
export async function renderPaged(blob: Blob): Promise<Node[]> {
  const stage = document.createElement('div');
  stage.setAttribute('aria-hidden', 'true');
  stage.style.cssText = 'position:absolute;left:-100000px;top:0;visibility:hidden;';
  document.body.append(stage);
  try {
    await renderAsync(blob, stage, stage, RENDER_OPTIONS);
    paginate(stage);
    return [...stage.childNodes];
  } finally {
    stage.remove();
  }
}

/** Стили печати: страницы уже размечены в см с полями документа, поля листа — нулевые. */
const PRINT_CSS = `
@page { size: A4; margin: 0; }
html, body { margin: 0; background: #fff; }
.docx-wrapper { background: none !important; padding: 0 !important; display: block !important; }
.docx-wrapper > section.docx {
  box-shadow: none !important; margin: 0 !important; min-height: 0 !important;
  break-after: page; break-inside: avoid;
}
.docx-wrapper > section.docx:last-of-type { break-after: auto; }
`;

/**
 * Печать готовых страниц через скрытый iframe. Promise завершается, когда диалог печати
 * закрыт (или через минуту, если браузер не сообщил об этом).
 */
export function printPages(html: string, title: string): Promise<void> {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    const safeTitle = title.replace(/</g, '&lt;');
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>${PRINT_CSS}</style></head><body>${html}</body></html>`;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      frame.remove();
      resolve();
    };
    frame.onload = () => {
      const win = frame.contentWindow;
      if (!win) return finish();
      win.addEventListener('afterprint', () => setTimeout(finish, 0));
      win.focus();
      win.print();
      // Safari не всегда шлёт afterprint; Chrome держит print() до закрытия диалога
      setTimeout(finish, 60_000);
    };
    document.body.append(frame);
  });
}

/** Несколько актов одним заданием печати: каждый с новой страницы. */
export async function printDocxBlobs(blobs: Blob[], title: string): Promise<void> {
  const holder = document.createElement('div');
  for (const blob of blobs) holder.append(...(await renderPaged(blob)));
  // Стили docx-preview у всех актов одинаковые — оставляем один набор
  const seen = new Set<string>();
  for (const style of [...holder.querySelectorAll('style')]) {
    const css = style.textContent ?? '';
    if (seen.has(css)) style.remove();
    else seen.add(css);
  }
  await printPages(holder.innerHTML, title);
}
