import { ArrowRight } from "lucide-react";

export const stages = [
  ["narration", "Narration"],
  ["writer", "Ideation & Writer"],
  ["review", "Review"],
  ["reports", "Generate Report"],
];
export function navigate(id = "", stage = "upload") {
  location.hash = id ? `/${id}/${stage}` : "/";
}

export function Navigation({
  movie,
  index,
  nextLabel,
  onNext,
  nextIcon,
  disabled,
  onStage,
  hasNarration = movie.turns.some((t) => t.text.trim()),
}) {
  return (
    <div className="top">
      <div className="in">
        <div>
          <button
            className="ghost"
            onClick={() =>
              index < 0
                ? navigate()
                : navigate(
                    movie.id,
                    index === 0 ? "upload" : stages[index - 1][0],
                  )
            }
          >
            <ArrowRight className="ic flip" />{" "}
            {index < 0
              ? "My movies"
              : index === 0
                ? "Upload"
                : stages[index - 1][1]}
          </button>
        </div>
        <div className="steps">
          <button
            className={"step " + (index === -1 ? "on" : "")}
            onClick={() => navigate(movie.id, "upload")}
          >
            Upload
          </button>
          {stages.map(([key, label], i) => (
            <button
              key={key}
              className={
                "step " + (i === index ? "on" : i < movie.step ? "done" : "")
              }
              disabled={(index === -1 && disabled) || (i > 0 && !hasNarration)}
              onClick={() => (onStage ? onStage(key) : navigate(movie.id, key))}
            >
              <i>{i !== index && i < movie.step ? "✓" : i + 1}</i>
              {label}
            </button>
          ))}
        </div>
        <div className="r">
          <button className="ghost" disabled={disabled} onClick={onNext}>
            {nextIcon}
            {nextLabel} {!nextIcon && <ArrowRight className="ic" />}
          </button>
        </div>
      </div>
    </div>
  );
}
export function Formats({ items, selected, onChange }) {
  return (
    <div className="fmt">
      {items.map((item, i) => (
        <button
          key={item}
          className={"fmtbtn p" + i + (selected === item ? " on" : "")}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
