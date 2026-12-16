export const PURCHASE_URL_MAX_LENGTH = 2048
const INVALID_LINK = 'Enter a valid HTTPS product link without login details.'

/** The result is also safe for rendering legacy/cached values without throwing. */
export function purchaseLink(value: unknown): { url: string | null; error: string | null } {
  if (value == null || (typeof value === 'string' && !value.trim())) return { url: null, error: null }
  if (typeof value !== 'string') return { url: null, error: INVALID_LINK }
  const trimmed = value.trim()
  if (trimmed.length > PURCHASE_URL_MAX_LENGTH) return { url: null, error: 'Product links must be 2,048 characters or fewer.' }
  const hasControl = [...trimmed].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  if (!/^https:\/\/[^/?#]/i.test(trimmed) || /[\s\\]/.test(trimmed) || hasControl) return { url: null, error: INVALID_LINK }
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.username || parsed.password) {
      return { url: null, error: INVALID_LINK }
    }
    const url = parsed.href
    return url.length <= PURCHASE_URL_MAX_LENGTH ? { url, error: null } : { url: null, error: INVALID_LINK }
  } catch {
    return { url: null, error: INVALID_LINK }
  }
}

/** Keep unrelated partial edits from erasing a product link. */
export function validateBeanPurchase<T extends { purchase_url?: string | null }>(input: T): T {
  if (!Object.hasOwn(input, 'purchase_url')) return input
  const { url, error } = purchaseLink(input.purchase_url)
  if (error) throw new Error(error)
  return { ...input, purchase_url: url }
}
