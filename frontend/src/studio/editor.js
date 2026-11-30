import { requestAI } from "./api";
import { bindCompletion } from "./completion";
import { docHtml, esc, callAI, toHTML } from "./model";
import { listenOnce, toast, voiceApply } from "./voice";
const $ = (s, r = document) => r.querySelector(s);
export function bindEditor({
  m,
  fmt,
  save,
  onEdit,
  filter,
  bucket,
  onContext,
  onBucket,
}) {
  let lastRange = null;
  function applyFilter(root) {
    if (!window.CSS || !CSS.highlights || typeof Highlight === "undefined")
      return;
    CSS.highlights.delete("flt");
    if (!filter) return;
    const rs = [],
      q = filter.toLowerCase(),
      w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      const t = n.data.toLowerCase();
      let k = t.indexOf(q);
      while (k >= 0) {
        const r = document.createRange();
        r.setStart(n, k);
        r.setEnd(n, k + q.length);
        rs.push(r);
        k = t.indexOf(q, k + q.length);
      }
    }
    if (rs.length) {
      CSS.highlights.set("flt", new Highlight(...rs));
      rs[0].startContainer.parentElement.scrollIntoView({ block: "center" });
    } else toast("No matches for “" + filter + "”");
  }
  const rebuild = () => docHtml(m, fmt);
  const paper = $("#paper");
  document.execCommand("defaultParagraphSeparator", false, "div");
  const wc = () => {
    const t = paper.innerText.trim();
    $("#wc").textContent =
      (t ? t.split(/\s+/).length : 0) + " words · " + t.length + " characters";
  };
  const saveDoc = () => {
    m.docs[fmt] = paper.innerHTML;
    save();
    wc();
    onEdit();
  };
  const restore = () => {
    paper.focus();
    if (lastRange) {
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(lastRange);
    }
  };
  const ex = (c, a) => {
    restore();
    document.execCommand(c, false, a);
    saveDoc();
  };
  wc();
  applyFilter(paper);
  paper.oninput = saveDoc;
  const cleanupCompletion = bindCompletion(paper, m, fmt, saveDoc);
  document.querySelectorAll(".tb[data-cmd]").forEach((b) => {
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => ex(b.dataset.cmd, b.dataset.arg);
  });
  $("#blk").onchange = (e) => ex("formatBlock", "<" + e.target.value + ">");
  $("#fnt").onchange = (e) => ex("fontName", e.target.value);
  $("#siz").onchange = (e) => {
    restore();
    document.execCommand("styleWithCSS", false, false);
    document.execCommand("fontSize", false, "7");
    document.execCommand("styleWithCSS", false, true);
    paper.querySelectorAll('font[size="7"]').forEach((f) => {
      const sp = document.createElement("span");
      sp.style.fontSize = e.target.value + "px";
      sp.innerHTML = f.innerHTML;
      f.replaceWith(sp);
    });
    saveDoc();
  };
  $("#tcol").oninput = (e) => {
    document.execCommand("styleWithCSS", false, true);
    ex("foreColor", e.target.value);
  };
  $("#hcol").oninput = (e) => {
    document.execCommand("styleWithCSS", false, true);
    ex("hiliteColor", e.target.value);
  };
  ["lnk", "tbl", "img", "fnd", "dict", "aibtn", "regen"].forEach(
    (id) => ($("#" + id).onmousedown = (e) => e.preventDefault()),
  );
  $("#lnk").onclick = () => {
    const u = prompt("Link address (https://…):");
    if (u) ex("createLink", u);
  };
  $("#tbl").onclick = () => {
    const v = (prompt("Table size (rows x columns):", "2x3") || "").match(
      /(\d+)\s*[x×]\s*(\d+)/i,
    );
    if (!v) return;
    ex(
      "insertHTML",
      "<table>" +
        ("<tr>" + "<td><br></td>".repeat(+v[2]) + "</tr>").repeat(+v[1]) +
        "</table><div><br></div>",
    );
  };
  $("#img").onclick = () => $("#imgf").click();
  $("#imgf").onchange = (e) => {
    const fl = e.target.files[0];
    if (!fl) return;
    const r = new FileReader();
    r.onload = () => ex("insertImage", r.result);
    r.readAsDataURL(fl);
  };
  $("#fnd").onclick = () => {
    document.querySelectorAll(".sugg").forEach((x) => x.remove());
    const d = document.createElement("div");
    d.className = "sugg";
    d.style.right = "40px";
    d.style.top = "150px";
    d.innerHTML = `<div class="row"><b>Find &amp; replace</b><span class="sp"></span><button class="ghost" id="x">✕</button></div><input id="fa" placeholder="Find"><input id="fb" placeholder="Replace with"><div class="row"><span class="muted small" id="fr"></span><span class="sp"></span><button class="pri" id="fgo">Replace all</button></div>`;
    document.body.append(d);
    $("#x", d).onclick = () => d.remove();
    $("#fgo", d).onclick = () => {
      const a = $("#fa", d).value;
      if (!a) return;
      const re = new RegExp(a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"),
        w = document.createTreeWalker(paper, NodeFilter.SHOW_TEXT);
      let n,
        c = 0;
      while ((n = w.nextNode())) {
        n.data = n.data.replace(re, () => {
          c++;
          return $("#fb", d).value;
        });
      }
      saveDoc();
      $("#fr", d).textContent = c + " replaced";
    };
  };
  $("#zm").onchange = (e) => {
    paper.style.zoom = e.target.value + "%";
  };
  $("#regen").onclick = async () => {
    if (
      !confirm(
        "Generate this document from narration using 1 AI action? The existing draft will be kept in version history.",
      )
    )
      return;
    const button = $("#regen");
    button.disabled = true;
    const original = paper.innerHTML;
    try {
      const result = await requestAI(
        "generate",
        "",
        { narration: m.turns, type: m.type },
        { format: fmt, language: m.language || "English" },
      );
      if (!paper.isConnected) return;
      if (paper.innerHTML !== original)
        return toast(
          "Draft changed while generating. Retry to keep your latest edits safe.",
        );
      m.versions.push({ at: Date.now(), docs: { ...m.docs }, kind: "backup" });
      paper.innerHTML = toHTML(result.blocks);
      saveDoc();
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  };
  const insertAt = (t) => {
    restore();
    document.execCommand("insertText", false, t);
    saveDoc();
  };
  document
    .querySelectorAll("[data-use]")
    .forEach((p) => (p.onclick = () => insertAt(bucket[+p.dataset.use].t)));
  const dc = $("#dict");
  dc.onclick = () => listenOnce(dc, (t) => insertAt(t + " "));
  paper.onkeyup = (e) => {
    if (e.key === "Enter") {
      const s = getSelection(),
        b = topBlock(s.anchorNode, paper),
        p = b && b.previousElementSibling;
      if (p && b.className === p.className) {
        if (/slug/.test(b.className)) b.className = "ln act";
        else if (/char/.test(b.className)) b.className = "ln dlg";
      }
    }
  };
  /* AI float */
  const kill = () =>
    document.querySelectorAll(".float").forEach((x) => x.remove());
  const aiFloat = (force) => {
    kill();
    const s = getSelection();
    if (
      !s.rangeCount ||
      !paper.contains(s.getRangeAt(0).commonAncestorContainer)
    )
      return;
    let range = s.getRangeAt(0).cloneRange();
    const blockEl = topBlock(range.startContainer, paper);
    if (range.collapsed) {
      if (!force || !blockEl) return;
      range = document.createRange();
      range.selectNodeContents(blockEl);
    }
    const txt = range.toString().trim();
    if (!txt) return;
    const r = range.getBoundingClientRect(),
      fe = document.createElement("div");
    fe.className = "float";
    fe.style.left = Math.max(8, r.left) + "px";
    fe.style.top = Math.max(8, r.top - 46) + "px";
    fe.innerHTML = [
      ["✦ Improve", "improve"],
      ["Shorten", "shorten"],
      ["Fix", "fix"],
      ["Alternatives", "recommend"],
      ["Speak edit", "voice"],
      ["Ask chat", "chat"],
    ]
      .map(([a, b]) => `<button data-a="${b}">${a}</button>`)
      .join("");
    document.body.append(fe);
    fe.onmousedown = (e) => e.preventDefault();
    const apply = (o) => {
      if (o === "__del__") {
        if (blockEl && blockEl !== paper) blockEl.remove();
        else range.deleteContents();
      } else {
        range.deleteContents();
        range.insertNode(document.createTextNode(o));
      }
      saveDoc();
    };
    fe.querySelectorAll("button").forEach(
      (b) =>
        (b.onclick = async () => {
          const a = b.dataset.a;
          if (a === "chat") {
            kill();
            onContext(txt);
            return;
          }
          if (a === "voice") {
            listenOnce(b, (instruction) => {
              kill();
              void suggest(
                r,
                "Voice edit — “" + instruction + "”",
                txt,
                async () => [await voiceApply(instruction, txt)],
                apply,
              );
            });
            return;
          }
          kill();
          void suggest(
            r,
            a,
            txt,
            () =>
              callAI(a, txt, {
                narration: m.turns,
                draft: paper.textContent,
              }),
            apply,
          );
        }),
    );
  };
  function selectionChanged() {
    const selection = getSelection();
    if (
      selection.rangeCount &&
      paper.contains(selection.getRangeAt(0).commonAncestorContainer)
    ) {
      lastRange = selection.getRangeAt(0).cloneRange();
    }
    aiFloat(false);
  }
  document.addEventListener("selectionchange", selectionChanged);
  $("#aibtn").onclick = () => {
    restore();
    aiFloat(true);
  };
  function topBlock(node, root) {
    if (!node || !root.contains(node)) return null;
    while (node !== root && node.parentNode !== root) node = node.parentNode;
    return node;
  }
  async function suggest(r, a, orig, loadOptions, apply) {
    document.querySelectorAll(".sugg").forEach((x) => x.remove());
    const d = document.createElement("div");
    d.className = "sugg editor-suggestions";
    d.style.setProperty("--selection-left", r.left + "px");
    d.style.setProperty("--selection-bottom", r.bottom + 10 + "px");
    d.innerHTML = `<div class="row"><b>${esc(a[0].toUpperCase() + a.slice(1))}</b><span class="sp"></span><button class="ghost" id="x">✕</button></div>
  <div class="muted small suggestion-original">Original: “${esc(orig)}”</div>
  <div class="suggestion-results" role="region" aria-label="Suggestions" tabindex="0" aria-busy="true">
    <span class="suggestion-status" role="status">Loading suggestions…</span>
    <div class="suggestion-skeleton" aria-hidden="true"><i></i><i></i></div>
    <div class="suggestion-skeleton" aria-hidden="true"><i></i><i></i></div>
  </div>`;
    document.body.append(d);
    $("#x", d).onclick = () => d.remove();
    const results = $(".suggestion-results", d);
    let opts;
    try {
      opts = await loadOptions();
    } catch (error) {
      if (!d.isConnected) return;
      results.setAttribute("aria-busy", "false");
      results.innerHTML = `<div class="editor-request-error"><p role="alert"></p>
        <button type="button" class="ghost retry-action" title="Retry suggestions" aria-label="Retry suggestions">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12a9 9 0 1 1 2.6 6.4M3 5v7h7"/></svg>
        </button></div>`;
      $("p", results).textContent = error.message;
      $("button", results).onclick = () =>
        void suggest(r, a, orig, loadOptions, apply);
      return;
    }
    if (!d.isConnected) return;
    results.setAttribute("aria-busy", "false");
    results.innerHTML = opts?.length
      ? opts
          .map(
            (o, k) =>
              `<div class="opt" data-o="${k}">${o === "__del__" ? "⌫ Delete this line" : esc(o)}<div class="row" style="margin-top:6px"><span class="badge">Click to apply</span><span class="sp"></span>${o === "__del__" ? "" : `<button class="ghost small" data-b="${k}">+ Bucket</button>`}</div></div>`,
          )
          .join("")
      : '<p class="muted small" role="status">No suggestions returned.</p>';
    d.querySelectorAll("[data-b]").forEach(
      (b) =>
        (b.onclick = (e) => {
          e.stopPropagation();
          onBucket({ a, t: opts[+b.dataset.b] });
          d.remove();
          toast("Saved to bucket");
        }),
    );
    d.querySelectorAll(".opt").forEach(
      (o) =>
        (o.onclick = () => {
          apply(opts[+o.dataset.o]);
          d.remove();
          toast("Applied");
        }),
    );
  }
  return () => {
    cleanupCompletion();
    document.removeEventListener("selectionchange", selectionChanged);
    document.querySelectorAll(".float,.sugg").forEach((node) => node.remove());
  };
}
