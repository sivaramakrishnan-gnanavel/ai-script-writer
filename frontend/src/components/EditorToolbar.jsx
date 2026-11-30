import { Dropdown } from "../components/Dropdown";
import {
  Undo,
  Redo,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  List,
  ListOrdered,
  IndentDecrease,
  IndentIncrease,
  Link,
  Table,
  Image,
  Minus,
  Eraser,
  Search,
  Mic,
  Sparkles,
  RefreshCw,
  MessageSquareText,
} from "lucide-react";

const groups = [
  [
    ["undo", Undo],
    ["redo", Redo],
  ],
  [
    ["bold", Bold],
    ["italic", Italic],
    ["underline", Underline],
    ["strikeThrough", Strikethrough],
  ],
  [
    ["justifyLeft", AlignLeft],
    ["justifyCenter", AlignCenter],
    ["justifyRight", AlignRight],
    ["justifyFull", AlignJustify],
  ],
  [
    ["insertUnorderedList", List],
    ["insertOrderedList", ListOrdered],
    ["outdent", IndentDecrease],
    ["indent", IndentIncrease],
  ],
];
function commands(i) {
  return groups[i].map(([name, Icon]) => (
    <button className="tb" data-cmd={name} title={name} key={name}>
      <Icon className="ic" />
    </button>
  ));
}
function choices(id, title, values, initial) {
  return (
    <Dropdown aria-label={title} id={id} title={title} defaultValue={initial}>
      {values.map((v) => (
        <option key={v}>{v}</option>
      ))}
    </Dropdown>
  );
}
export function EditorToolbar({ onChat }) {
  return (
    <div className="wtools" id="wtools">
      {commands(0)}
      <span className="sep" />
      <Dropdown aria-label="Paragraph style" id="blk" title="Style">
        {["Normal", "Heading 1", "Heading 2", "Heading 3", "Quote"].map(
          (n, i) => (
            <option value={["div", "h1", "h2", "h3", "blockquote"][i]} key={n}>
              {n}
            </option>
          ),
        )}
      </Dropdown>
      {choices(
        "fnt",
        "Font",
        [
          "Georgia",
          "Courier New",
          "Times New Roman",
          "Arial",
          "Helvetica",
          "Verdana",
          "Palatino",
          "Menlo",
        ],
        "Georgia",
      )}
      {choices("siz", "Size", [10, 12, 14, 16, 18, 20, 24, 28, 36], 16)}
      <span className="sep" />
      {commands(1)}
      <input type="color" id="tcol" defaultValue="#1d1d22" title="Text color" />
      <input type="color" id="hcol" defaultValue="#ffee58" title="Highlight" />
      <span className="sep" />
      {commands(2)}
      <span className="sep" />
      {commands(3)}
      <span className="sep" />
      {[
        [Link, "lnk", "Link"],
        [Table, "tbl", "Table"],
        [Image, "img", "Image"],
        [Minus, null, "Divider", "insertHorizontalRule"],
        [Eraser, null, "Clear formatting", "removeFormat"],
        [Search, "fnd", "Find & replace"],
      ].map(([Icon, id, title, cmd]) => (
        <button key={title} className="tb" id={id} data-cmd={cmd} title={title}>
          <Icon className="ic" />
        </button>
      ))}
      <input type="file" id="imgf" accept="image/*" hidden />
      <span className="sp" />
      {[
        [Mic, "dict", "Dictate"],
        [Sparkles, "aibtn", "AI"],
        [RefreshCw, "regen", ""],
        [MessageSquareText, "chtog", "Draft assistant"],
      ].map(([Icon, id, label]) => (
        <button
          key={id}
          className={"tb " + (label ? "wide" : "")}
          id={id}
          title={label || "Rebuild from narration"}
          onClick={id === "chtog" ? onChat : undefined}
        >
          <Icon className="ic" />
          {label}
        </button>
      ))}
    </div>
  );
}
