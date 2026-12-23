import Link from "next/link";
import { Assistant } from "@/components/assistant";
import { allowance, itemsOf, usedThisMonth, type Chat } from "@/lib/assistant/chat";
import { assistantReady } from "@/lib/assistant/model";
import { versionOf } from "@/lib/assistant/prompt";
import { requireBusiness } from "@/lib/auth";
import { one, q } from "@/lib/db";
import { isUuid } from "@/lib/form";

export default async function AssistantPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<{ chat?: string }> }) {
  const [{ slug }, { chat: asked }] = await Promise.all([params, searchParams]);
  const { user, biz, role } = await requireBusiness(slug);
  const owner = role === "owner";
  const at = `/desk/${slug}/assistant`;
  const [chat, past, used, docs] = await Promise.all([
    isUuid(asked) ? one<Chat>("select * from chats where id = $1 and business_id = $2 and user_id = $3 and kind = 'desk'", [asked, biz.id, user.id]) : undefined,
    q<{ id: string; title: string }>("select id, title from chats where business_id = $1 and user_id = $2 and kind = 'desk' order by updated_at desc limit 12", [biz.id, user.id]),
    usedThisMonth(biz.id),
    one<{ n: number }>("select count(*)::int as n from documents where business_id = $1", [biz.id]),
  ]);
  const ready = assistantReady();
  const ideas = owner
    ? ["What does tomorrow look like?", "How was this month compared with last month?", "Draft replies to reviews I haven't answered", "Who is due back but hasn't booked?"]
    : ["What does tomorrow look like?", "Which requests are waiting for an answer?", "Who has a free hour this week?"];
  return (
    <div className="assistant">
      <div>
        {ready ? (
          <Assistant slug={slug} start={chat ? await itemsOf(chat) : []} chatId={chat?.id} ideas={ideas}
            closed={chat && chat.version !== versionOf("desk") ? "The assistant has been updated since this chat, so it can't be continued." : undefined} />
        ) : (
          <div className="empty"><h2>The assistant isn't switched on yet</h2><p>{user.role === "admin" ? "Set ANTHROPIC_API_KEY on the server and restart it. Businesses can add their documents in the meantime." : "We're still setting it up. You can add your documents in the meantime, and it'll use them from the first day."}</p></div>
        )}
      </div>
      <aside>
        {chat && <p><Link className="btn btn-quiet" href={at}>New chat</Link></p>}
        {owner && <section><h2>Your documents</h2><p>{docs!.n ? `It can search ${docs!.n === 1 ? "one document" : `${docs!.n} documents`}.` : "Add your policies, price notes and common questions, and it can answer from them."}</p><p><Link href={`${at}/documents`}>{docs!.n ? "Manage documents" : "Add a document"}</Link></p></section>}
        {past.length > 0 && <section><h2>Earlier chats</h2><ul className="chat-past">{past.map((c) => <li key={c.id}><Link href={`${at}?chat=${c.id}`} aria-current={c.id === chat?.id ? "page" : undefined}>{c.title}</Link></li>)}</ul></section>}
        <p className="soft small">{Math.min(used, allowance(biz, "desk"))} of {allowance(biz, "desk")} questions used this month. It's an AI and can be wrong, so check anything important in the diary. It can't see customers' phone numbers, emails or notes in the diary.</p>
      </aside>
    </div>
  );
}
