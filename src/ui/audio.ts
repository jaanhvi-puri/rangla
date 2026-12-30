import { Music } from './music'
import { Sfx, type SoundDetail, type SoundName } from './sfx'
import { prefs } from './storage'

// The music and the jingles are made in code with the Web Audio API. Only the cards are recordings, small and free to use (card-sounds.ts)

class AudioEngine {
  private ctx: AudioContext | null = null
  private sfx: GainNode | null = null
  private music: GainNode | null = null
  private band: Music | null = null
  private voice: Sfx | null = null
  private playing = false

  // Browsers only allow sound after the player has tapped something
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      this.ctx = new Ctx()
      this.sfx = this.ctx.createGain()
      this.music = this.ctx.createGain()
      this.sfx.connect(this.ctx.destination)
      this.music.connect(this.ctx.destination)
      this.band = new Music(this.ctx, this.music)
      this.voice = new Sfx(this.ctx, this.sfx)
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume()
    this.apply()
  }

  // Re-reads the settings · called whenever they change
  apply(): void {
    if (!this.ctx || !this.sfx || !this.music) return
    const s = prefs.settings
    this.sfx.gain.value = s.sound ? s.soundVolume * 1.4 : 0
    this.music.gain.value = s.music ? s.musicVolume * 0.55 : 0

    if (s.music && !this.playing) {
      this.band?.start('cafe')
      this.playing = true
    } else if (!s.music && this.playing) {
      this.band?.stop()
      this.playing = false
    }
  }

  // What the card or the moment sounds like is in sfx.ts
  play(name: SoundName, detail?: SoundDetail): void {
    if (this.ctx && prefs.settings.sound) this.voice?.play(name, detail)
  }
}

export const audio = new AudioEngine()
