import React from 'react';

interface BulkheadMeterProps {
  available: number;
  maxAllowed: number;
  compact?: boolean;
}

export const BulkheadMeter: React.FC<BulkheadMeterProps> = ({
  available,
  maxAllowed,
  compact = false,
}) => {
  const totalSlots = Math.max(1, maxAllowed);
  const usedSlots = Math.max(0, totalSlots - available);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-[11px]">
        <span className="font-medium text-[#52525B]">Bulkhead Permits</span>
        <span className="tabular-nums font-mono text-[#09090B]">
          <span
            className={
              available === 0
                ? 'font-semibold text-rose-600'
                : 'font-semibold text-emerald-700'
            }
          >
            {available}
          </span>
          <span className="text-[#71717A]"> / {maxAllowed} free</span>
        </span>
      </div>
      <div
        className="grid gap-1.5"
        style={{
          gridTemplateColumns: `repeat(${totalSlots}, minmax(0, 1fr))`,
        }}
        title={`${usedSlots} active / ${maxAllowed} max concurrent calls`}
      >
        {Array.from({ length: totalSlots }).map((_, idx) => {
          const isOccupied = idx < usedSlots;
          const isSaturated = available === 0;
          return (
            <div
              key={idx}
              className={`flex items-center justify-center rounded-md border font-mono text-[10px] font-medium transition-all duration-200 ${
                compact ? 'h-5' : 'h-6'
              } ${
                isOccupied
                  ? isSaturated
                    ? 'border-rose-600 bg-rose-600 text-white'
                    : 'border-[#09090B] bg-[#09090B] text-white'
                  : 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
              }`}
            >
              {totalSlots <= 6 && (
                <span>{isOccupied ? (isSaturated ? 'FULL' : 'BUSY') : 'READY'}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
