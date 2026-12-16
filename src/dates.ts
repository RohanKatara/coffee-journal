import { differenceInCalendarDays, format, isValid, parseISO } from 'date-fns'

export const today = () => format(new Date(), 'yyyy-MM-dd')
export const dateKey = (date: string) => /^\d{4}-\d{2}-\d{2}$/.test(date) && isValid(parseISO(date))
export const instant = (value: string) => parseISO(value)
export const roastAge = (roast?: string | null, day = today()) =>
  roast && dateKey(roast) && dateKey(day) ? Math.max(0, differenceInCalendarDays(parseISO(day), parseISO(roast))) : null
