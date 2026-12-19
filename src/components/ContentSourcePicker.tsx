import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { PILLAR_META, type ContentItem } from '../types/creator';

interface ContentSourcePickerProps {
  id?: string;
  items: ContentItem[];
  value: string;
  onChange: (nextId: string) => void;
  placeholder?: string;
}

export function ContentSourcePicker({
  id,
  items,
  value,
  onChange,
  placeholder = 'Pilih draft konten sumber...',
}: ContentSourcePickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const selectedItem = useMemo(
    () => items.find((c) => c.id === value) || null,
    [items, value]
  );

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((c) =>
      `${c.title} ${c.format} ${c.targetAccount} ${PILLAR_META[c.pillar].shortLabel}`
        .toLowerCase()
        .includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 20);
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full min-w-0">
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`w-full px-3 py-2.5 bg-[#FBF9F5] border text-left flex items-center justify-between gap-2 transition-colors cursor-pointer min-w-0 ${
          open ? 'border-[#1E3A8A]' : 'border-stone-300 hover:border-stone-400'
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-xs sm:text-sm text-stone-900">
          {selectedItem ? (
            <>
              <span className="font-mono text-[11px] text-[#1E3A8A] mr-1.5">
                [{selectedItem.format}]
              </span>
              <span>{selectedItem.title}</span>
              <span className="text-stone-500 text-[11px] ml-1.5">
                ({selectedItem.targetAccount})
              </span>
            </>
          ) : (
            <span className="text-stone-500">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 text-stone-500 shrink-0 transition-transform ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 right-0 mt-1 z-40 w-full max-w-full bg-white border border-stone-300 shadow-lg overflow-hidden"
        >
          {items.length > 6 && (
            <div className="p-2 border-b border-stone-200 bg-[#FBF9F5]">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Cari judul, format, atau akun..."
                  className="w-full pl-8 pr-2.5 py-1.5 bg-white border border-stone-200 text-xs text-stone-900 focus:outline-none focus:border-[#1E3A8A]"
                />
              </div>
            </div>
          )}

          <div className="max-h-64 overflow-y-auto divide-y divide-stone-100">
            {filteredItems.length === 0 ? (
              <p className="px-3 py-4 text-xs text-stone-500 text-center">
                Tidak ada draft yang cocok.
              </p>
            ) : (
              filteredItems.map((c) => {
                const isSelected = c.id === value;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(c.id);
                      setOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 text-left flex items-start justify-between gap-2 transition-colors cursor-pointer min-w-0 ${
                      isSelected
                        ? 'bg-[#1E3A8A]/8 text-stone-900'
                        : 'bg-white text-stone-800 hover:bg-[#F4F0E8]/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-medium leading-snug break-words">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        <span className="font-mono text-[#1E3A8A]">{c.format}</span>
                        {' · '}
                        <span>{c.targetAccount}</span>
                        {' · '}
                        <span>{PILLAR_META[c.pillar].shortLabel}</span>
                      </p>
                    </div>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 text-[#1E3A8A] shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
