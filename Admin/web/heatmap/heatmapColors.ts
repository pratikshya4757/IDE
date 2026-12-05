/**
 * ADMIN PORTAL · The colour scale shared by every heatmap
 * (MatrixHeatmap for one coding answer, AttemptHeatmap for a whole test),
 * so all heatmaps read the same way: light orange = little, dark red = most.
 */
/** Light orange for the lowest values to dark red for the highest. */
export const SCALE = ['#f9b995', '#f48a5c', '#ec5627', '#d61f13', '#97081a', '#470310']

/** Colour for a share (0–1) of the highest value, blended between the scale's steps. */
export function colorFor(share: number): string {
  const position = Math.min(Math.max(share, 0), 1) * (SCALE.length - 1)
  const index = Math.min(Math.floor(position), SCALE.length - 2)
  const mix = position - index
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16)
  const blend = [1, 3, 5].map((at) =>
    Math.round(channel(SCALE[index]!, at) * (1 - mix) + channel(SCALE[index + 1]!, at) * mix),
  )
  return `rgb(${blend.join(', ')})`
}
