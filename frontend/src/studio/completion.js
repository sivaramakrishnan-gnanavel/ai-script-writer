import { toHTML } from "./model";
import { requestAI } from "./api";

export function bindCompletion(paper, movie, format, save) {
  let menu,
    anchor,
    options,
    index,
    generation = 0;
  const events = new AbortController();
  const listen = (element, event, handler, capture = false) =>
    element.addEventListener(event, handler, {
      signal: events.signal,
      capture,
    });
  function hide() {
    generation++;
    menu?.remove();
    menu = null;
    options = null;
  }
  function sameCaret() {
    const selection = document.getSelection();
    return (
      selection?.isCollapsed &&
      selection.anchorNode === anchor?.startContainer &&
      selection.anchorOffset === anchor.startOffset
    );
  }
  function accept() {
    if (!sameCaret()) return hide();
    const choice = options[index];
    const empty = !paper.textContent.trim();
    hide();
    // Native insertion preserves the editor's undo history and fires its input handler.
    const html = empty
      ? toHTML(choice)
      : choice
          .map((line) => line.text)
          .join("\n")
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll(">", "&gt;")
          .replaceAll("\n", "<br>");
    if (document.execCommand("insertHTML", false, html)) save();
  }
  function paint() {
    menu.querySelector(".completion-text").textContent = options[index]
      .map((line) => line.text)
      .join("\n");
    menu.querySelector(".completion-next").textContent =
      "Next · " + (index + 1) + "/" + options.length;
  }
  function cycle() {
    index = (index + 1) % options.length;
    paint();
  }
  async function show() {
    hide();
    const selection = document.getSelection();
    if (
      !selection?.rangeCount ||
      !selection.isCollapsed ||
      !paper.contains(selection.anchorNode)
    )
      return;
    anchor = selection.getRangeAt(0).cloneRange();
    const prefix = anchor.cloneRange();
    prefix.selectNodeContents(paper);
    prefix.setEnd(anchor.startContainer, anchor.startOffset);
    if (!movie.turns.some((turn) => turn.text.trim())) return;
    const request = generation;
    let received;
    try {
      received = (
        await requestAI(
          "complete",
          prefix.toString(),
          { narration: movie.turns, type: movie.type },
          { format, language: movie.language || "English" },
        )
      ).options;
    } catch (error) {
      if (
        request !== generation ||
        events.signal.aborted ||
        !paper.isConnected ||
        !sameCaret()
      )
        return;
      menu = document.createElement("aside");
      menu.className = "writing-completion";
      menu.innerHTML = `<div class="editor-request-error"><p role="alert"></p>
        <button type="button" class="ghost retry-action" aria-label="Retry completion" title="Retry completion">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7"/></svg>
        </button></div>`;
      menu.querySelector("p").textContent = error.message;
      menu.querySelector("button").onclick = show;
      menu.onmousedown = (e) => e.preventDefault();
      document.body.append(menu);
      positionMenu();
      return;
    }
    if (
      request !== generation ||
      events.signal.aborted ||
      !paper.isConnected ||
      !sameCaret()
    )
      return;
    options = received;
    if (!options.length) return;
    index = 0;
    menu = document.createElement("aside");
    menu.className = "writing-completion";
    menu.setAttribute("aria-label", "Writing suggestion");
    menu.innerHTML =
      '<div class="completion-text" aria-live="polite"></div><div class="completion-actions"><button type="button">Accept · Tab</button><button type="button" class="completion-next" title="Next suggestion (Alt + Down)"></button><button type="button" aria-label="Dismiss suggestion">Esc</button></div>';
    const [acceptButton, nextButton, closeButton] =
      menu.querySelectorAll("button");
    acceptButton.onclick = accept;
    nextButton.onclick = cycle;
    closeButton.onclick = hide;
    nextButton.hidden = options.length < 2;
    menu.onmousedown = (e) => e.preventDefault();
    document.body.append(menu);
    paint();
    positionMenu();
  }
  function positionMenu() {
    const rect = anchor.getBoundingClientRect(),
      bounds = paper.getBoundingClientRect();
    const style = getComputedStyle(paper);
    const left = rect.height
      ? rect.left
      : bounds.left + parseFloat(style.paddingLeft);
    const bottom = rect.height
      ? rect.bottom
      : bounds.top + parseFloat(style.paddingTop);
    menu.style.left =
      Math.max(8, Math.min(left, innerWidth - menu.offsetWidth - 8)) + "px";
    menu.style.top =
      Math.max(8, Math.min(bottom + 4, innerHeight - menu.offsetHeight - 8)) +
      "px";
  }
  listen(paper, "click", show);
  listen(paper, "keydown", (e) => {
    if (e.isComposing) return;
    if (e.altKey && e.key === "ArrowDown" && !menu) {
      e.preventDefault();
      show();
      return;
    }
    if (!menu) return;
    if (e.key === "Escape") {
      e.preventDefault();
      hide();
    } else if (e.altKey && e.key === "ArrowDown") {
      e.preventDefault();
      if (options) cycle();
      else show();
    } else if (
      options &&
      e.key === "Tab" &&
      !e.shiftKey &&
      !e.ctrlKey &&
      !e.altKey &&
      !e.metaKey
    ) {
      e.preventDefault();
      accept();
    }
  });
  listen(document, "selectionchange", () => {
    if (menu && !sameCaret()) hide();
  });
  listen(document, "pointerdown", (e) => {
    if (menu && !menu.contains(e.target)) hide();
  });
  listen(paper, "input", hide);
  listen(window, "resize", hide);
  listen(
    document,
    "scroll",
    (e) => {
      if (!menu?.contains(e.target)) hide();
    },
    true,
  );
  return () => {
    events.abort();
    hide();
  };
}
