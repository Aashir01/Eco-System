import { coverPhoto, deletePhoto } from "@/app/actions/desk";
import { PhotoUpload } from "@/components/desk-forms";
import { ActButton } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { photosOf } from "@/lib/data";

export default async function Photos({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const photos = await photosOf(biz.id);
  return (
    <section>
      <p>Show the room, the chairs and your work. The first photo is your cover in search. Get a customer's yes before you post a picture of them.</p>
      {photos.length < 8 ? <PhotoUpload slug={slug} room={8 - photos.length} /> : <p>That's all eight. Delete one to add another.</p>}
      <ul className="photo-desk">{photos.map((p, i) => (
        <li key={p.id}><img src={`/api/photo/${p.id}`} width={p.width} height={p.height} alt={`Photo ${i + 1}`} loading="lazy" />
          <div className="row">{i === 0 ? <b>Cover</b> : <ActButton act={coverPhoto.bind(null, slug, p.id)} label="Make cover" />}<ActButton act={deletePhoto.bind(null, slug, p.id)} label="Delete" sure="Delete this photo?" /></div></li>
      ))}</ul>
    </section>
  );
}
