export function generateStaticParams(){ return [{slug:['a']},{slug:['a','b']}] }
export default async function P({params}:{params:Promise<{slug:string[]}>}){ const {slug}=await params; return <p>{slug.join('/')}</p> }
