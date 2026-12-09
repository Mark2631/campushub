import { redirect } from 'next/navigation';

type Props = { params: Promise<{ id: string }> };

export default async function RequestConversationRedirect({ params }: Props) {
  await params;
  redirect('/request');
}
