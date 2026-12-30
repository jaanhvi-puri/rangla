import { prefs } from './storage'

// Small helpers so screens can be written as HTML templates

export function el<T extends HTMLElement = HTMLElement>(html: string): T {
  const template = document.createElement('template')
  template.innerHTML = html.trim()
  // What's inside a template belongs to a document that is never shown, and an animation started there never runs. So it moves over to this one first
  return document.adoptNode(template.content.firstElementChild as T)
}

export function esc(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}

export function $(root: ParentNode, selector: string): HTMLElement {
  return root.querySelector(selector) as HTMLElement
}

// Animations are off when the player turns them off in Settings, or asks the device for less motion
export const reducedMotion = (): boolean =>
  !prefs.settings.animations || window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Where cards in the air live · inside the table, so a sheet like the colour picker is always drawn over them
export function aboveTable(): HTMLElement {
  return document.querySelector<HTMLElement>('.table') ?? document.body
}
