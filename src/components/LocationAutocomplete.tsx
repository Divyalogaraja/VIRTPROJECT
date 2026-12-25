import { Building2, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';

export interface LocationSuggestion {
  label: string;
  sublabel: string;
  type: 'city' | 'district' | 'state' | 'property';
  query: string;
  propertyCount: number;
}

interface LocationAutocompleteProps {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  onSelect?: (suggestion: LocationSuggestion) => void;
  placeholder?: string;
  className?: string;
  inputClassName?: string;
}

export function LocationAutocomplete({
  id,
  value,
  onChange,
  onSelect,
  placeholder = 'Search any city, district, state, or pincode...',
  className = '',
  inputClassName = '',
}: LocationAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(() => {
      setLoading(true);
      api
        .get('/hotels/locations', { params: { q: value.trim() } })
        .then((res) => {
          setSuggestions(res.data.suggestions || []);
          setActiveIndex(-1);
        })
        .catch(() => setSuggestions([]))
        .finally(() => setLoading(false));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [value, open]);

  const pick = (s: LocationSuggestion) => {
    onChange(s.query);
    setOpen(false);
    setActiveIndex(-1);
    onSelect?.(s);
  };

  return (
    <div ref={wrapperRef} className={`relative ${className}`}>
      <MapPin className="w-4 h-4 text-[#6E6156] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        autoComplete="off"
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (!open || suggestions.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIndex((idx) => (idx + 1) % suggestions.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIndex((idx) => (idx - 1 + suggestions.length) % suggestions.length);
          } else if (e.key === 'Enter' && activeIndex >= 0) {
            e.preventDefault();
            pick(suggestions[activeIndex]);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        className={`w-full pl-9 pr-8 rounded-lg border border-[#E6DECE] bg-[#FAF8F3] text-sm text-[#3A2B24] focus:bg-[#FFFFFF] focus:border-[#C6A15B] ${inputClassName}`}
      />
      {value && (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setOpen(true);
          }}
          aria-label="Clear destination"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E6156] hover:text-[#3A2B24] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1.5 bg-[#FFFFFF] border border-[#E6DECE] rounded-xl shadow-xl z-50 overflow-hidden max-h-72 overflow-y-auto"
        >
          {loading ? (
            <div className="px-4 py-3 text-xs text-[#6E6156]">Searching locations...</div>
          ) : suggestions.length === 0 ? (
            <div className="px-4 py-3 text-xs text-[#6E6156]">
              No saved suggestions for &ldquo;{value.trim()}&rdquo;. Press search to check availability directly.
            </div>
          ) : (
            <ul className="divide-y divide-[#E6DECE]">
              {suggestions.map((s, idx) => (
                <li key={`${s.type}-${s.label}-${s.sublabel}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={idx === activeIndex}
                    onClick={() => pick(s)}
                    className={`w-full px-4 py-2.5 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      idx === activeIndex ? 'bg-[#F1EBDD]' : 'hover:bg-[#FAF8F3]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {s.type === 'property' ? (
                        <Building2 className="w-4 h-4 text-[#8F6D2B] shrink-0" />
                      ) : (
                        <MapPin className="w-4 h-4 text-[#747B55] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#3A2B24] truncate">{s.label}</div>
                        <div className="text-xs text-[#6E6156] truncate">{s.sublabel}</div>
                      </div>
                    </div>
                    <span className="text-[11px] text-[#6E6156] capitalize whitespace-nowrap shrink-0">
                      {s.type}
                      {s.type !== 'property' ? ` · ${s.propertyCount}` : ''}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
