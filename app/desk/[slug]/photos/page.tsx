import { coverPhoto, deletePhoto } from "@/app/actions/desk";
import { PhotoUpload } from "@/components/desk-forms";
import { ActButton } from "@/components/ui";
import { requireBusiness } from "@/lib/auth";
import { photosOf } from "@/lib/data";
import { getT } from "@/lib/i18n/server";

export default async function Photos({ params }: { params: Promise<{ slug: string }> }) {
  const t = await getT();
  const { slug } = await params;
  const { biz } = await requireBusiness(slug, "owner");
  const photos = await photosOf(biz.id);
  return (
    <section>
      <p>{t("Show the room, the chairs and your work. The first photo is your cover in search. Get a customer's yes before you post a picture of them.")}</p>
      {photos.length < 8 ? <PhotoUpload slug={slug} room={8 - photos.length} /> : <p>{t("That's all eight. Delete one to add another.")}</p>}
      <ul className="photo-desk">{photos.map((p, i) => (
        <li key={p.id}><img src={`/api/photo/${p.id}`} width={p.width} height={p.height} alt={t("Photo {n}", { n: i + 1 })} loading="lazy" />
          <div className="row">{i === 0 ? <b>{t("Cover")}</b> : <ActButton act={coverPhoto.bind(null, slug, p.id)} label={t("Make cover")} />}<ActButton act={deletePhoto.bind(null, slug, p.id)} label={t("Delete")} sure={t("Delete this photo?")} /></div></li>
      ))}</ul>
    </section>
  );
}
