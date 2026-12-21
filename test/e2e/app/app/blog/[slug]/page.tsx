export function generateStaticParams(){ return [{slug:'hello-world'},{slug:'second-post'}] }
export default async function P({params}:{params:Promise<{slug:string}>}){ const {slug}=await params; return <p>{slug}</p> }
