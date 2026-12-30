// Set from package.json at build time · shown in settings so you can tell which build you're on
declare const __APP_VERSION__: string

// A sound that becomes part of the code
declare module '*.mp3?inline' {
  const url: string
  export default url
}
