import { cookies } from 'next/headers'
export default async function P(){ const c = await cookies(); return <p>{c.size}</p> }
