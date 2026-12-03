export const isValidEstimatedTime = (value) =>
  !!value && Number.isFinite(Number(value)) && Number(value) > 0
