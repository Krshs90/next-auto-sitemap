export function generateStaticParams(){ return [{slug:'hello-world'},{slug:'second-post'}] }
export async function generateMetadata({params}:{params:Promise<{slug:string}>}){ const {slug}=await params; return { title: `Post ${slug}`, description: `All about ${slug}.` } }
export default async function P({params}:{params:Promise<{slug:string}>}){ const {slug}=await params; return <p>{slug}</p> }
