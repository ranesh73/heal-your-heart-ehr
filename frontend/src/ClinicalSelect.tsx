import React, { useState, useRef, useEffect, useMemo } from "react";
import { ChevronDown, Check } from "lucide-react";

export interface ClinicalSelectOption {
  value: string;
  label: string;
}

export interface ClinicalSelectProps {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (value: any) => void;
  options?: (ClinicalSelectOption | string)[];
  children?: React.ReactNode;
  placeholder?: string;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  name?: string;
  id?: string;
  "aria-label"?: string;
  menuWidthClass?: string;
}

export function ClinicalSelect({
  value,
  defaultValue,
  onChange,
  options,
  children,
  placeholder = "Select...",
  className = "",
  style,
  disabled = false,
  name,
  id,
  "aria-label": ariaLabel,
  menuWidthClass = "w-full min-w-[180px]",
}: ClinicalSelectProps) {
  const [open, setOpen] = useState(false);
  const [internalValue, setInternalValue] = useState<string>(
    String(value ?? defaultValue ?? "")
  );
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync value if controlled
  const currentValue = value !== undefined ? String(value) : internalValue;

  // Extract options from either `options` prop or child `<option>` elements
  const normalizedOptions: ClinicalSelectOption[] = useMemo(() => {
    if (options && options.length > 0) {
      return options.map((opt) =>
        typeof opt === "string" ? { value: opt, label: opt } : opt
      );
    }
    const extracted: ClinicalSelectOption[] = [];
    React.Children.forEach(children, (child) => {
      if (React.isValidElement<any>(child)) {
        const props = child.props as Record<string, any>;
        if (child.type === "option" || (props && typeof props === "object" && "value" in props)) {
          const val = String(props.value ?? props.children ?? "");
          const lbl = String(props.children ?? val);
          extracted.push({ value: val, label: lbl });
        }
      }
    });
    return extracted;
  }, [options, children]);

  const selectedOption = normalizedOptions.find((opt) => opt.value === currentValue);
  const displayLabel = selectedOption
    ? selectedOption.label
    : currentValue || placeholder;

  // Click outside to close
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [open]);

  // Keyboard navigation
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (!open) return;
      if (e.key === "Escape") {
        setOpen(false);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        const curIdx = normalizedOptions.findIndex((o) => o.value === currentValue);
        const next = normalizedOptions[curIdx + 1] || normalizedOptions[0];
        if (next) selectValue(next.value);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        const curIdx = normalizedOptions.findIndex((o) => o.value === currentValue);
        const prev = normalizedOptions[curIdx - 1] || normalizedOptions[normalizedOptions.length - 1];
        if (prev) selectValue(prev.value);
      } else if (e.key === "Enter") {
        e.preventDefault();
        setOpen(false);
      }
    }
    if (open) {
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, normalizedOptions, currentValue]);

  const selectValue = (val: string) => {
    setInternalValue(val);
    if (onChange) {
      // Create a compatible synthetic event object so both `e.target.value` and direct value works
      const syntheticEvent = {
        target: { value: val, name: name || id || "" },
        currentTarget: { value: val, name: name || id || "" },
        preventDefault: () => { },
        stopPropagation: () => { },
      };
      try {
        onChange(syntheticEvent as any);
      } catch {
        onChange(val as any);
      }
    }
    setOpen(false);
  };

  return (
    <div
      ref={containerRef}
      style={style}
      className={`relative inline-block select-none ${className}`}
    >
      {/* Trigger Button */}
      <button
        type="button"
        id={id}
        name={name}
        disabled={disabled}
        aria-label={ariaLabel}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full h-8 px-2.5 bg-white border rounded-[4px] text-[12px] text-slate-800 flex items-center justify-between gap-1.5 transition-colors focus:outline-none focus:ring-2 focus:ring-[#0B6E75]/20 cursor-pointer ${open
            ? "border-[#0B6E75] ring-2 ring-[#0B6E75]/20 shadow-xs"
            : "border-[#cbd5e1] hover:border-slate-400"
          } ${disabled ? "opacity-50 cursor-not-allowed bg-slate-50" : ""}`}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="truncate text-left font-normal text-slate-800">
          {displayLabel}
        </span>
        <ChevronDown
          size={13}
          className={`shrink-0 text-slate-400 transition-transform duration-150 ease-out ${open ? "rotate-180 text-[#0B6E75]" : "rotate-0"
            }`}
        />
      </button>

      {/* Animated Dropdown Menu with Subtle Fade & Micro-scale */}
      {open && (
        <div
          role="listbox"
          className={`ehr-dropdown-fade absolute left-0 top-full mt-1 ${menuWidthClass} max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-lg shadow-xl z-50 py-1 text-[12px] divide-y divide-slate-50`}
        >
          {normalizedOptions.map((opt) => {
            const isSelected = opt.value === currentValue;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => selectValue(opt.value)}
                className={`w-full px-3 py-1.5 text-left flex items-center justify-between transition-colors duration-75 cursor-pointer ${isSelected
                    ? "bg-[#EFF8F7] text-[#0B6E75] font-semibold"
                    : "text-slate-700 hover:bg-[#F8FAFC] hover:text-slate-900"
                  }`}
              >
                <span className="truncate pr-2">{opt.label}</span>
                {isSelected && (
                  <Check size={13} className="text-[#0B6E75] shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
