export const metadata = { title: { default: 'Acme', template: '%s | Acme' }, description: 'Acme makes rockets & more.' }
export default function L({ children }: { children: React.ReactNode }) { return <html><body>{children}</body></html> }
