import { useState } from 'react';
import { X } from 'lucide-react';

interface SizeGuideModalProps {
  open: boolean;
  defaultCategory?: string;
  onClose: () => void;
}

const TEE_CHART = [
  { size: 'XS', chest: '42', length: '27', shoulder: '20.5', sleeve: '8.5' },
  { size: 'S', chest: '44', length: '28', shoulder: '21.5', sleeve: '9.0' },
  { size: 'M', chest: '46', length: '29', shoulder: '22.5', sleeve: '9.5' },
  { size: 'L', chest: '48', length: '30', shoulder: '23.5', sleeve: '10.0' },
  { size: 'XL', chest: '50', length: '31', shoulder: '24.5', sleeve: '10.5' },
  { size: 'XXL', chest: '52', length: '32', shoulder: '25.5', sleeve: '11.0' },
];

const HOODIE_CHART = [
  { size: 'XS', chest: '44', length: '26.5', shoulder: '21.5', sleeve: '22.5' },
  { size: 'S', chest: '46', length: '27.5', shoulder: '22.5', sleeve: '23.0' },
  { size: 'M', chest: '48', length: '28.5', shoulder: '23.5', sleeve: '23.5' },
  { size: 'L', chest: '50', length: '29.5', shoulder: '24.5', sleeve: '24.0' },
  { size: 'XL', chest: '52', length: '30.5', shoulder: '25.5', sleeve: '24.5' },
  { size: 'XXL', chest: '54', length: '31.5', shoulder: '26.5', sleeve: '25.0' },
];

function convertUnit(inches: string, unit: 'in' | 'cm') {
  if (unit === 'in') return inches;
  return (parseFloat(inches) * 2.54).toFixed(1);
}

export function SizeGuideContent({
  defaultCategory = 'Oversized T-Shirts',
}: {
  defaultCategory?: string;
}) {
  const [tab, setTab] = useState<'tees' | 'hoodies'>(
    defaultCategory.toLowerCase().includes('hoodie') ? 'hoodies' : 'tees',
  );
  const [unit, setUnit] = useState<'in' | 'cm'>('in');
  const rows = tab === 'hoodies' ? HOODIE_CHART : TEE_CHART;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DDD7CB] pb-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('tees')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'tees'
                ? 'bg-[#111111] text-[#F4F1EA]'
                : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
            }`}
          >
            Oversized & Printed Tees
          </button>
          <button
            type="button"
            onClick={() => setTab('hoodies')}
            className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'hoodies'
                ? 'bg-[#111111] text-[#F4F1EA]'
                : 'bg-[#EAE5DB] text-[#222222] hover:bg-[#DDD7CB]'
            }`}
          >
            Heavyweight Hoodies
          </button>
        </div>

        <div className="flex items-center gap-1 border border-[#DDD7CB] p-0.5">
          <button
            type="button"
            onClick={() => setUnit('in')}
            className={`px-3 py-1 text-xs font-medium transition-colors ${
              unit === 'in' ? 'bg-[#111111] text-[#F4F1EA]' : 'text-[#555555]'
            }`}
          >
            Inches
          </button>
          <button
            type="button"
            onClick={() => setUnit('cm')}
            className={`px-3 py-1 text-xs font-medium transition-colors ${
              unit === 'cm' ? 'bg-[#111111] text-[#F4F1EA]' : 'text-[#555555]'
            }`}
          >
            CM
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left border-collapse tabular-nums">
          <thead>
            <tr className="border-b border-[#111111] text-xs text-[#555555]">
              <th className="py-3 pr-4 font-semibold text-[#111111]">Size</th>
              <th className="py-3 px-4 font-semibold">Chest ({unit})</th>
              <th className="py-3 px-4 font-semibold">Length ({unit})</th>
              <th className="py-3 px-4 font-semibold">Shoulder ({unit})</th>
              <th className="py-3 pl-4 font-semibold">Sleeve ({unit})</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.size} className="border-b border-[#DDD7CB]">
                <td className="py-3 pr-4 font-semibold text-[#111111]">{row.size}</td>
                <td className="py-3 px-4 text-[#222222]">{convertUnit(row.chest, unit)}</td>
                <td className="py-3 px-4 text-[#222222]">{convertUnit(row.length, unit)}</td>
                <td className="py-3 px-4 text-[#222222]">{convertUnit(row.shoulder, unit)}</td>
                <td className="py-3 pl-4 text-[#222222]">{convertUnit(row.sleeve, unit)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 text-xs text-[#555555] pt-2 leading-relaxed">
        <div>
          <p className="font-semibold text-[#111111] mb-1">Fit note</p>
          <p>
            AVEZQARIO garments are cut with an intentional boxy drape and dropped shoulders. Take your
            regular size for the editorial oversized look, or size down once for a closer fit.
          </p>
        </div>
        <div>
          <p className="font-semibold text-[#111111] mb-1">How to measure</p>
          <p>
            Lay your favorite garment flat. Measure chest width pit-to-pit and double it. Tolerance of
            ±0.5 in is standard for garment-washed cotton.
          </p>
        </div>
      </div>
    </div>
  );
}

export function SizeGuideModal({ open, defaultCategory, onClose }: SizeGuideModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="size-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl bg-[#F4F1EA] border border-[#DDD7CB] p-6 md:p-8 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <p className="text-xs text-[#777777] mb-1">Fit reference</p>
            <h2 id="size-guide-title" className="text-2xl font-semibold text-[#111111]">
              Garment Size Guide
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close size guide"
            className="w-9 h-9 flex items-center justify-center text-[#111111] hover:bg-[#EAE5DB] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <SizeGuideContent defaultCategory={defaultCategory} />
      </div>
    </div>
  );
}
