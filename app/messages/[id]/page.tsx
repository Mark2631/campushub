import { redirect } from 'next/navigation';

type Props = { params: Promise<{ id: string }> };

export default async function ConversationRedirect({ params }: Props) {
  await params;
  redirect('/orders');
}
