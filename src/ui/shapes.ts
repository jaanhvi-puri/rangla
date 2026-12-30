import type { Colour } from '../engine/cards'
import { signSVG } from './card-art'

// The four signs · Surya (sun), Kamal (lotus), Pahad (hills) and Chand (moon). They take their colour from the text round them

export type ShapeName = 'surya' | 'kamal' | 'pahad' | 'chand'

export const SHAPE: Record<Colour, ShapeName> = {
  marigold: 'surya',
  rani: 'kamal',
  teal: 'pahad',
  indigo: 'chand',
}

export const SHAPE_NAME: Record<ShapeName, string> = { surya: 'Surya', kamal: 'Kamal', pahad: 'Pahad', chand: 'Chand' }

export const colourShapeSVG = (colour: Colour): string => signSVG(colour)
