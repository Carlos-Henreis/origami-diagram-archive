"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Share2, X } from "lucide-react";
import type { DiagramSummary } from "../lib/diagrams";

type GalleryItem = {
  slug: string;
  title: string;
  images: string[];
  imageAlts?: Record<string, string>;
  updatedAt: string;
};

const SWIPE_THRESHOLD = 40;

export default function DiagramGallery({ diagrams }: { diagrams: DiagramSummary[] }) {
  const items = useMemo<GalleryItem[]>(() => {
    return diagrams
      .map((diagram) => ({
        slug: diagram.slug,
        title: diagram.title,
        images: diagram.images,
        imageAlts: diagram.imageAlts,
        updatedAt: diagram.updatedAt,
      }))
      .filter((diagram) => diagram.images.length > 0)
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
  }, [diagrams]);

  const [openItemIndex, setOpenItemIndex] = useState<number | null>(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [shareFeedback, setShareFeedback] = useState("");

  const openItem = openItemIndex !== null ? items[openItemIndex] : null;

  const openModal = (index: number) => {
    setOpenItemIndex(index);
    setCurrentImageIndex(0);
    setShareFeedback("");
  };

  const closeModal = useCallback(() => {
    setOpenItemIndex(null);
    setShareFeedback("");
  }, []);

  const goNext = useCallback(() => {
    if (!openItem) return;
    setCurrentImageIndex((prev) => (prev + 1) % openItem.images.length);
  }, [openItem]);

  const goPrevious = useCallback(() => {
    if (!openItem) return;
    setCurrentImageIndex(
      (prev) => (prev - 1 + openItem.images.length) % openItem.images.length
    );
  }, [openItem]);

  const handleShare = async () => {
    if (!openItem || typeof window === "undefined") return;

    const diagramUrl = `${window.location.origin}/diagrams/${openItem.slug}`;
    const text = `Check out this origami diagram: ${openItem.title}`;

    try {
      if (navigator.share) {
        await navigator.share({
          title: openItem.title,
          text,
          url: diagramUrl,
        });
        setShareFeedback("Shared successfully!");
        return;
      }

      await navigator.clipboard.writeText(diagramUrl);
      setShareFeedback("Link copied to clipboard.");
    } catch {
      setShareFeedback("Could not share at this time.");
    }
  };

  useEffect(() => {
    if (!openItem) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") goNext();
      if (event.key === "ArrowLeft") goPrevious();
      if (event.key === "Escape") closeModal();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openItem, goNext, goPrevious, closeModal]);

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {items.map((item, index) => (
          <button
            type="button"
            key={item.slug}
            className="theme-card theme-card-interactive group relative overflow-hidden rounded-2xl border text-left"
            onClick={() => openModal(index)}
          >
            <div className="aspect-[4/3] overflow-hidden">
              <Image
                src={item.images[0]}
                alt={item.imageAlts?.[item.images[0]] || item.title}
                width={1200}
                height={900}
                className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                loading={index < 3 ? "eager" : "lazy"}
              />
            </div>
            <div className="theme-card-overlay pointer-events-none absolute inset-0 opacity-100 transition" />
            <div className="absolute bottom-0 left-0 p-4">
              <p className="theme-image-caption-muted text-sm">{item.images.length} {item.images.length === 1 ? "image" : "images"}</p>
              <h3 className="theme-image-caption text-lg font-semibold">{item.title}</h3>
            </div>
          </button>
        ))}
      </div>

      {openItem && (
        <div
          className="theme-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-2 md:p-4"
          onClick={closeModal}
        >
          <div
            className="theme-modal-panel w-full max-w-5xl rounded-2xl border p-4 md:p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between gap-3">
              <h4 className="text-lg font-semibold text-zinc-100">{openItem.title}</h4>
              <button
                type="button"
                aria-label="Close modal"
                className="theme-secondary-action rounded-full p-2"
                onClick={closeModal}
              >
                <X size={18} />
              </button>
            </div>

            <div
              className="theme-surface relative overflow-hidden rounded-xl"
              onTouchStart={(event) => setTouchStartX(event.changedTouches[0].clientX)}
              onTouchEnd={(event) => {
                if (touchStartX === null) return;
                const touchEndX = event.changedTouches[0].clientX;
                const diff = touchEndX - touchStartX;

                if (Math.abs(diff) > SWIPE_THRESHOLD) {
                  if (diff < 0) goNext();
                  if (diff > 0) goPrevious();
                }

                setTouchStartX(null);
              }}
            >
              <div className="relative aspect-[4/3] md:aspect-[16/10]">
                <Image
                  src={openItem.images[currentImageIndex]}
                  alt={openItem.imageAlts?.[openItem.images[currentImageIndex]] || `${openItem.title} – image ${currentImageIndex + 1}`}
                  fill
                  className="object-contain"
                />
              </div>

              {openItem.images.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-3 [color:white] shadow-lg hover:bg-black/80"
                    onClick={goPrevious}
                  >
                    <ChevronLeft size={22} />
                  </button>

                  <button
                    type="button"
                    aria-label="Next image"
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/65 p-3 [color:white] shadow-lg hover:bg-black/80"
                    onClick={goNext}
                  >
                    <ChevronRight size={22} />
                  </button>
                </>
              )}

              {openItem.images.length > 1 && (
                <div className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-2 rounded-full bg-black/30 px-3 py-2">
                  {openItem.images.map((image, index) => (
                    <span
                      key={image + index}
                      className={`h-2.5 w-2.5 rounded-full ${
                        index === currentImageIndex ? "bg-[white]" : "bg-white/40"
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-zinc-400">
                {currentImageIndex + 1} / {openItem.images.length}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleShare}
                  className="theme-secondary-action inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-medium"
                >
                  <Share2 size={16} />
                  Share
                </button>

                <Link
                  href={`/diagrams/${openItem.slug}`}
                  className="theme-primary-action rounded-md px-4 py-2 text-sm font-medium"
                >
                  Open Diagram Page
                </Link>
              </div>
            </div>

            {shareFeedback && (
              <p className="mt-2 text-sm text-emerald-400">{shareFeedback}</p>
            )}
          </div>
        </div>
      )}
    </>
  );
}
