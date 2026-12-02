import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, X } from 'lucide-react';
import { VehicleMaster } from '../data/seedData';

interface VehicleNumberSelectProps {
  value: string;
  onChange: (next: string) => void;
  vehicles: VehicleMaster[];
  selectedCity: string;
  required?: boolean;
  placeholder?: string;
}

const CITY_TO_STATE_KEY: Record<string, string> = {
  bangalore: 'karnataka',
  chennai: 'tamil nadu',
  hyderabad: 'telangana',
};

function matchesCityState(vehicleState: string, selectedCity: string): boolean {
  const expected = CITY_TO_STATE_KEY[selectedCity.trim().toLowerCase()];
  if (!expected) return false;
  return vehicleState.trim().toLowerCase() === expected;
}

function renderHighlightedVehicle(vehicleNumber: string, query: string) {
  if (!query) return <span>{vehicleNumber}</span>;

  // Prefer highlighting suffix match when query matches the end
  if (vehicleNumber.endsWith(query)) {
    const prefixLen = vehicleNumber.length - query.length;
    return (
      <span>
        {vehicleNumber.slice(0, prefixLen)}
        <span className="text-orange-600 underline decoration-orange-300 underline-offset-2">
          {vehicleNumber.slice(prefixLen)}
        </span>
      </span>
    );
  }

  const idx = vehicleNumber.indexOf(query);
  if (idx === -1) return <span>{vehicleNumber}</span>;

  return (
    <span>
      {vehicleNumber.slice(0, idx)}
      <span className="text-orange-600 underline decoration-orange-300 underline-offset-2">
        {vehicleNumber.slice(idx, idx + query.length)}
      </span>
      {vehicleNumber.slice(idx + query.length)}
    </span>
  );
}

export const VehicleNumberSelect: React.FC<VehicleNumberSelectProps> = ({
  value,
  onChange,
  vehicles,
  selectedCity,
  required = true,
  placeholder = 'Enter last 4 digits or vehicle no.',
}) => {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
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

  const normalizedQuery = value.toUpperCase().replace(/\s+/g, '');

  const filteredVehicles = useMemo(() => {
    const q = normalizedQuery;
    const list = q
      ? vehicles.filter((v) => v.vehicleNumber.includes(q))
      : [...vehicles];

    list.sort((a, b) => {
      if (q) {
        const aExact = a.vehicleNumber === q ? 0 : 1;
        const bExact = b.vehicleNumber === q ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;

        const aEnds = a.vehicleNumber.endsWith(q) ? 0 : 1;
        const bEnds = b.vehicleNumber.endsWith(q) ? 0 : 1;
        if (aEnds !== bEnds) return aEnds - bEnds;
      }

      const aCity = matchesCityState(a.state, selectedCity) ? 0 : 1;
      const bCity = matchesCityState(b.state, selectedCity) ? 0 : 1;
      if (aCity !== bCity) return aCity - bCity;

      return a.vehicleNumber.localeCompare(b.vehicleNumber);
    });

    return list;
  }, [vehicles, normalizedQuery, selectedCity]);

  const visibleVehicles = useMemo(() => filteredVehicles.slice(0, 100), [filteredVehicles]);

  useEffect(() => {
    setActiveIndex(0);
  }, [normalizedQuery, selectedCity]);

  const selectVehicle = (vehicleNumber: string) => {
    onChange(vehicleNumber);
    setOpen(false);
  };

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-sm font-semibold text-slate-700 mb-1.5">
        3. Vehicle Number {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative">
        <input
          type="text"
          required={required}
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value.toUpperCase());
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setOpen(true);
              setActiveIndex((prev) =>
                visibleVehicles.length === 0 ? 0 : (prev + 1) % visibleVehicles.length
              );
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setOpen(true);
              setActiveIndex((prev) =>
                visibleVehicles.length === 0
                  ? 0
                  : (prev - 1 + visibleVehicles.length) % visibleVehicles.length
              );
            } else if (e.key === 'Enter' && open && visibleVehicles.length > 0) {
              const target = visibleVehicles[activeIndex];
              if (target && target.vehicleNumber !== normalizedQuery) {
                e.preventDefault();
                selectVehicle(target.vehicleNumber);
              } else {
                setOpen(false);
              }
            } else if (e.key === 'Escape') {
              setOpen(false);
            }
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 pr-14 text-sm uppercase outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
        />
        <div className="absolute inset-y-0 right-1.5 flex items-center gap-0.5">
          {value && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setOpen(true);
              }}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              aria-label="Clear vehicle number"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
            aria-label="Toggle vehicle number dropdown"
          >
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute z-30 mt-1.5 w-full rounded-xl border border-slate-200 bg-white shadow-xl max-h-64 overflow-y-auto">
          {visibleVehicles.length === 0 ? (
            <div className="px-3.5 py-3 text-xs text-slate-500 text-center">
              No matching vehicle found in sheet. You can submit{' '}
              <strong className="text-slate-700">{normalizedQuery}</strong> as typed.
            </div>
          ) : (
            <>
              {filteredVehicles.length > 100 && (
                <div className="px-3.5 py-1.5 text-[11px] font-medium text-slate-500 bg-slate-50 border-b border-slate-100">
                  Showing top 100 of {filteredVehicles.length} vehicles — type last 4 characters to narrow
                </div>
              )}
              {visibleVehicles.map((v, idx) => {
                const isSelected = v.vehicleNumber === normalizedQuery;
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={v.vehicleNumber}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => selectVehicle(v.vehicleNumber)}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 text-left text-sm transition cursor-pointer ${
                      isSelected
                        ? 'bg-orange-50 text-orange-900 font-semibold'
                        : isActive
                        ? 'bg-slate-100 text-slate-900 font-medium'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span className="font-mono font-semibold">
                      {renderHighlightedVehicle(v.vehicleNumber, normalizedQuery)}
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      {v.state && (
                        <span className="text-[11px] text-slate-400 font-normal">{v.state}</span>
                      )}
                      {isSelected && <Check className="w-4 h-4 text-orange-600 shrink-0" />}
                    </span>
                  </button>
                );
              })}
            </>
          )}
        </div>
      )}
    </div>
  );
};
