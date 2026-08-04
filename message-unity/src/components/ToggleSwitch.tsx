import "./ToggleSwitch.css";

interface ToggleSwitchProps {
  /** Current state. Controlled on purpose: the truth lives on the server, so the
   *  parent can roll the switch back when a write fails. */
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  /** "md" is the full 130×56 switch; "sm" fits a toolbar or chat header. */
  size?: "sm" | "md";
  "aria-label"?: string;
}

export const ToggleSwitch = ({
  checked,
  onChange,
  disabled = false,
  size = "md",
  "aria-label": ariaLabel,
}: ToggleSwitchProps) => {
  const toggle = () => { if (!disabled) onChange(!checked); };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggle();
    }
  };

  return (
    <div
      className={`toggle-container ${checked ? "toggle-on" : "toggle-off"}`}
      data-size={size}
      onClick={toggle}
      role="switch"
      aria-checked={checked}
      aria-disabled={disabled}
      aria-label={ariaLabel}
      tabIndex={disabled ? -1 : 0}
      onKeyDown={handleKeyDown}
    >
      <div className="toggle-track">
        <span className="toggle-text">{checked ? "ON" : "OFF"}</span>
      </div>
      <div className="toggle-handle" />
    </div>
  );
};

export default ToggleSwitch;
