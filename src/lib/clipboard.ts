export const TOAST_EVENT = 'nns-toast'

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: message }))
}

/** Copy text to the clipboard and show a confirmation toast. */
export async function copyText(text: string, label = 'Copied') {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // Fallback for non-secure contexts
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
  const preview = text.length > 60 ? `${text.slice(0, 57)}…` : text
  toast(`${label}: ${preview.replace(/\n/g, ' · ')}`)
}
