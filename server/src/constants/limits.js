// Input limits (SPECIFICATION.md §9, D-22).
export const LIMITS = {
  quantityMax: 1_000_000,
  unitPriceMaxPaise: 1_000_000_000,
  taxRateMaxBps: 10_000,
  stockMax: 1_000_000_000,
  linesMax: 100,
  textMax: 120,
  longTextMax: 1_000,
  rejectionReasonMin: 3,
  rejectionReasonMax: 500,
  passwordMinChars: 12,
  passwordMaxBytes: 72,
};

export const CODE_PATTERN = /^[A-Z0-9-]{2,30}$/;
