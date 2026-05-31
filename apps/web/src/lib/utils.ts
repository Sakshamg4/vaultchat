import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs))
export const fmtTime = (d: string | Date) => new Date(d).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit', hour12: false })
export const fmtDate = (d: string | Date) => new Date(d).toLocaleDateString('en', { month: 'short', day: 'numeric' })
export const shortId = () => Math.random().toString(36).slice(2, 9)
