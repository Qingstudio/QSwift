/** 将例句中的目标词用 HTML 标记高亮（供 rich-text；样式见 .ex-word-hl） */
export function formatExampleEnHtml(headword: string, sentence: string): string {
  const en = sentence.trim();
  const word = headword.trim();
  if (!en || !word) {
    return escapeHtml(en);
  }

  const re = new RegExp(`\\b(${escapeRegExp(word)})\\b`, "gi");
  let last = 0;
  let out = "";
  let m: RegExpExecArray | null;

  while ((m = re.exec(en)) !== null) {
    const start = m.index;
    const hit = m[1] ?? m[0];
    out += escapeHtml(en.slice(last, start));
    out += `<span class="ex-word-hl">${escapeHtml(hit)}</span>`;
    last = start + hit.length;
    if (hit.length === 0) {
      break;
    }
  }
  out += escapeHtml(en.slice(last));
  return out;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}