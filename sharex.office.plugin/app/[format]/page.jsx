import Office from '../office';

const formats = ['docx', 'xlsx', 'pptx', 'vsdx'];

export const dynamicParams = false;

export function generateStaticParams() {
  return formats.map(format => ({ format }));
}

export default async function EditorPage({ params }) {
  const { format } = await params;
  return <Office initialFormat={format} />;
}
