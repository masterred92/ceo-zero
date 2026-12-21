export const TOUR_STEPS = [
  {
    title: "Executive overhead",
    body: "Start at the C-suite ring. These offices concentrate calendars, narrative, and sign-off.",
    focusId: "ceo",
  },
  {
    title: "Board capture traps",
    body: "Capture edges show how agenda control, peer pay, and information filters protect the apex.",
    focusId: "board-capture",
  },
  {
    title: "Severing redundant duties",
    body: "Double-click a duty or press Space to mark it replaced. Capture edges sever and counters move.",
    focusId: "budget-approval",
  },
  {
    title: "Software replacements activating",
    body: "Replacement modules light emerald when a linked duty is automated.",
    focusId: "sw-kpi-router",
  },
  {
    title: "Consumer and shareholder outcomes",
    body: "Freed overhead splits between price relief and free-cash-flow lift under the HUD rule.",
    focusId: "consumer-price-reduction",
  },
];

interface TourOverlayProps {
  step: number;
  onNext: () => void;
  onClose: () => void;
}

export function TourOverlay({ step, onNext, onClose }: TourOverlayProps) {
  const current = TOUR_STEPS[step];
  if (!current) return null;
  return (
    <div className="tour card">
      <h3>
        Guided tour {step + 1} / {TOUR_STEPS.length}
      </h3>
      <strong>{current.title}</strong>
      <p className="small">{current.body}</p>
      <div className="row">
        <button className="primary" onClick={onNext}>
          {step === TOUR_STEPS.length - 1 ? "Finish" : "Next"}
        </button>
        <button className="ghost" onClick={onClose}>
          Close tour
        </button>
      </div>
    </div>
  );
}

export function ShortcutOverlay({ onClose }: { onClose: () => void }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal" onClick={(event) => event.stopPropagation()}>
        <h3>Keyboard shortcuts</h3>
        <ul className="small">
          <li>/ focus search</li>
          <li>Space toggle selected node redundant</li>
          <li>1 / 2 / 3 switch Force, Radial, Layered</li>
          <li>R reset camera</li>
          <li>Esc clear selection and overlays</li>
          <li>? open this overlay</li>
          <li>Shift-click the start node, then Shift-click the destination</li>
          <li>Alt-click a pinned node to unpin it</li>
          <li>Make Redundant on: a click toggles that duty</li>
          <li>Double-click a duty or C-suite node to toggle redundant</li>
        </ul>
        <button className="primary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
