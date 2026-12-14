/**
 * Smart Auction crop configuration.
 * Coordinates are normalized (0..1) against the shared screen frame.
 * Order is fixed: Position, Age, OVR, Auction price.
 * All crops share the same Y and Height to preserve row alignment.
 */
export type AuctionRegion = { x: number; y: number; width: number; height: number }

export const AUCTION_REGIONS: AuctionRegion[] = [
  { x: 0.562, y: 0.305, width: 0.097, height: 0.498 },
  { x: 0.673, y: 0.305, width: 0.024, height: 0.498 },
  { x: 0.782, y: 0.305, width: 0.023, height: 0.498 },
  { x: 0.917, y: 0.305, width: 0.048, height: 0.498 },
]

export const AUCTION_REGION_LABELS = ['Position', 'Age', 'OVR', 'Auction price'] as const

/** Build the exact horizontal image used by both /debug and the live scanner. */
export function composeAuctionFrame(
  source: CanvasImageSource,
  sourceWidth: number,
  sourceHeight: number,
  regions: AuctionRegion[] = AUCTION_REGIONS,
): HTMLCanvasElement {
  if (regions.length !== 4) {
    throw new Error('Smart Auction requires exactly four calibrated crop regions. Open /debug and configure Position, Age, OVR and Auction price.')
  }
  if (!sourceWidth || !sourceHeight) throw new Error('The shared game frame has no readable dimensions.')

  const reference = regions[0]
  const aligned = regions.every(region => Math.abs(region.y - reference.y) < 0.000001 && Math.abs(region.height - reference.height) < 0.000001)
  if (!aligned) throw new Error('Auction crop regions must share the same Y and Height. Recalibrate them in /debug.')

  const crops = regions.map((region, index) => {
    const x = Math.max(0, Math.min(1, region.x))
    const y = Math.max(0, Math.min(1, region.y))
    const width = Math.max(0, Math.min(1 - x, region.width))
    const height = Math.max(0, Math.min(1 - y, region.height))
    const crop = {
      sx: Math.round(x * sourceWidth),
      sy: Math.round(y * sourceHeight),
      sw: Math.max(1, Math.round(width * sourceWidth)),
      sh: Math.max(1, Math.round(height * sourceHeight)),
    }
    if (crop.sw < 2 || crop.sh < 2) throw new Error(`The ${AUCTION_REGION_LABELS[index]} crop is too small. Adjust it in /debug.`)
    return crop
  })

  const outputHeight = crops[0].sh
  const gutter = 8
  const canvas = document.createElement('canvas')
  canvas.width = crops.reduce((sum, crop) => sum + crop.sw, 0) + gutter * 5
  canvas.height = outputHeight + gutter * 2
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Could not prepare the cropped auction image.')

  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  let destinationX = gutter
  crops.forEach(crop => {
    context.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, destinationX, gutter, crop.sw, outputHeight)
    destinationX += crop.sw + gutter
  })
  return canvas
}
