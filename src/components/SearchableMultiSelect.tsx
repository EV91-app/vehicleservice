import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, X } from 'lucide-react';

interface SearchableMultiSelectProps {
  label: string;
  required?: boolean;
  placeholder: string;
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  onAddNewOption: (value: string) => void;
  addNewLabel?: string;
}

export const SearchableMultiSelect: React.FC<SearchableMultiSelectProps> = ({
  label,
  required = false,
  placeholder,
  options,
  selected,
  onChange,
  onAddNewOption,
  addNewLabel = '+ Add custom item',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? options.filter((opt) => opt.toLowerCase().includes(q)) : options;
  }, [options, query]);

  const toggleOption = (opt: string) => {
    if (selected.includes(opt)) {
      onChange(selected.filter((item) => item !== opt));
    } else {
      onChange([...selected, opt]);
    }
  };

  const handleAddCustom = () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    onAddNewOption(trimmed);
    if (!selected.includes(trimmed)) {
      onChange([...selected, trimmed]);
    }
    setQuery('');
  };

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div
        onClick={() => setOpen(true)}
        className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 flex flex-wrap items-center gap-1.5 cursor-text focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-500/20"
      >
        {selected.map((item) => (
          <span
            key={item}
            className="inline-flex items-center gap-1 rounded-lg bg-orange-50 border border-orange-200 px-2.5 py-1 text-xs font-medium text-orange-800"
          >
            {item}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleOption(item);
              }}
              className="hover:text-orange-950 cursor-pointer"
              aria-label={`Remove ${item}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </span>
        ))}
        <input
          type="text"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              if (query.trim()) {
                handleAddCustom();
              }
            }
          }}
          placeholder={selected.length === 0 ? placeholder : 'Type to filter or add...'}
          className="flex-1 min-w-[160px] bg-transparent text-sm text-slate-800 placeholder-slate-400 outline-none"
        />
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((prev) => !prev);
          }}
          className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          aria-label={`Toggle ${label} options`}
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-xl max-h-64 overflow-y-auto">
          {query.trim() && !options.some((opt) => opt.toLowerCase() === query.trim().toLowerCase()) && (
            <button
              type="button"
              onClick={handleAddCustom}
              className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm font-medium text-orange-700 bg-orange-50/70 hover:bg-orange-100 border-b border-orange-100 cursor-pointer"
            >
              <span>
                {addNewLabel}: <strong>&quot;{query.trim()}&quot;</strong>
              </span>
              <Plus className="w-4 h-4 shrink-0" />
            </button>
          )}
          {filteredOptions.length === 0 ? (
            <div className="px-3.5 py-4 text-sm text-slate-500 text-center">
              No matching options found. Type above and press Enter to add.
            </div>
          ) : (
            filteredOptions.map((opt) => {
              const isSelected = selected.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleOption(opt)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm transition cursor-pointer ${
                    isSelected ? 'bg-orange-50 text-orange-900 font-medium' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <span>{opt}</span>
                  {isSelected && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
