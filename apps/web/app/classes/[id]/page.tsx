import ClassWorkspace from './ClassWorkspace';
import '../classes.css';

export default async function ClassPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ClassWorkspace classId={id} />;
}
