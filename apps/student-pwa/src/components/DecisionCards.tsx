import type { Choice } from "@kbnp/schemas";

interface LegalCalloutProps {
  visible: boolean;
}

export function LegalCallout({ visible }: LegalCalloutProps) {
  if (!visible) return null;
  return (
    <div
      role="alert"
      style={{
        background: "#fdecea",
        border: "2px solid #c0392b",
        borderRadius: 8,
        padding: "1rem",
        margin: "0.5rem 0",
        fontWeight: "bold",
      }}
    >
      ⚖️ НИКОГА не препращай, не споделяй и не публикувай интимни или унизителни
      изображения. Това е престъпление. Докладвай на 116 111 или 124 123.
    </div>
  );
}

interface DecisionCardsProps {
  choices: Choice[];
  selectedIndex: number | null;
  onSelect: (index: number) => void;
}

export function DecisionCards({ choices, selectedIndex, onSelect }: DecisionCardsProps) {
  return (
    <div role="group" aria-label="Избери действие">
      {choices.map((c, i) => (
        <div key={c.id}>
          <button
            type="button"
            onClick={() => onSelect(i)}
            aria-pressed={selectedIndex === i}
            style={{
              display: "block",
              width: "100%",
              padding: "1rem",
              margin: "0.5rem 0",
              fontSize: "1rem",
              border: selectedIndex === i ? "3px solid #1a1a2e" : "2px solid #999",
              borderRadius: 8,
              background: selectedIndex === i ? "#e8e8f0" : "#fff",
              cursor: "pointer",
              textAlign: "left",
            }}
          >
            {c.label}
          </button>
          <LegalCallout visible={selectedIndex === i && c.fiveRTag === "record" && c.legalNoForwardWarning === true} />
        </div>
      ))}
    </div>
  );
}
