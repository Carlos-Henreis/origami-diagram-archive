import { Metadata } from "next";
import DiagramGallery from "../components/DiagramGallery";
import { getDiagramSummaries } from "../lib/diagrams";

const BASE_URL = "https://origami.cahenre.com.br";


/* ============================= */
/* METADATA */
/* ============================= */

export async function generateMetadata(): Promise<Metadata> {
  const url = `${BASE_URL}/gallery`;

  return {
    title: "Origami Gallery: Photos of Finished Models with Diagrams",
    description: "See photos of finished origami models, from animals to boxes and geometric stars. Open any picture to get its step-by-step diagram and free PDF.",   
    robots: {
      index: true,
      follow: true,
    },
    alternates: {
      canonical: url,
    },
    openGraph: {
      type: "article",
      title: "Origami Gallery: Photos of Finished Models with Diagrams",
      description: "See photos of finished origami models, from animals to boxes and geometric stars. Open any picture to get its step-by-step diagram and free PDF.",
      url,
      images: [{ url: `${BASE_URL}/og-image.png` }],
    },
    twitter: {
      card: "summary_large_image",
      title: "Origami Gallery: Photos of Finished Models with Diagrams",
      description: "See photos of finished origami models, from animals to boxes and geometric stars. Open any picture to get its step-by-step diagram and free PDF.",
      images: [{ url: `${BASE_URL}/og-image.png` }],
    },
  };
}

export default async function GalleryPage() {
  const diagrams = await getDiagramSummaries();

  return (
    <div className="relative isolate min-h-screen text-zinc-100">
      <div className="theme-hero-wash pointer-events-none absolute inset-0" />
      <div className="theme-grid pointer-events-none absolute inset-0" />
      <section className="relative max-w-6xl mx-auto px-6 pt-24 pb-12">
        <h2 className="text-5xl md:text-6xl font-semibold tracking-tight">
            Image Gallery
        </h2>
        <p className="mt-6 text-lg text-zinc-400 max-w-2xl leading-relaxed">
            Explore the latest images from our origami diagram collection. Click on any card to open a modal with a carousel and access the full publication.
        </p>
      </section>

      <section className="relative max-w-6xl mx-auto px-6 pb-24">
        <DiagramGallery diagrams={diagrams} />
      </section>
    </div>
  );
}