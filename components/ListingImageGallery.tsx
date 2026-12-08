'use client';

import Image from 'next/image';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Expand, X } from 'lucide-react';

type Props = { images: string[]; title: string };

export default function ListingImageGallery({ images, title }: Props) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [zoomOpen, setZoomOpen] = useState(false);
  const [touchStart, setTouchStart] = useState<number | null>(null);

  if (images.length === 0) return null;

  const previous = () => setActiveIndex((current) => (current - 1 + images.length) % images.length);
  const next = () => setActiveIndex((current) => (current + 1) % images.length);
  const handleTouchEnd = (event: React.TouchEvent<HTMLDivElement>) => {
    if (touchStart === null || images.length < 2) return;
    const endX = event.changedTouches[0]?.clientX;
    if (endX === undefined) {
      setTouchStart(null);
      return;
    }
    const distance = endX - touchStart;
    if (distance > 45) previous();
    if (distance < -45) next();
    setTouchStart(null);
  };

  return (
    <>
      <div className="space-y-3">
        <div
          className="group relative aspect-[4/3] overflow-hidden rounded-[24px] border border-slate-200 bg-slate-100 dark:border-white/[0.07] dark:bg-[#0b111b]"
          onTouchStart={(event) => setTouchStart(event.touches[0]?.clientX ?? null)}
          onTouchEnd={handleTouchEnd}
        >
          <Image
            src={images[activeIndex]}
            alt={`${title} — image ${activeIndex + 1} of ${images.length}`}
            fill
            priority
            quality={90}
            sizes="(max-width: 1024px) 100vw, 60vw"
            className="object-contain p-3 sm:p-5"
          />
          <button
            type="button"
            onClick={() => setZoomOpen(true)}
            aria-label="Enlarge product image"
            className="absolute bottom-3 right-3 flex size-10 items-center justify-center rounded-xl border border-white/15 bg-black/55 text-white opacity-100 shadow-lg backdrop-blur-md transition hover:bg-black/75 sm:opacity-0 sm:group-hover:opacity-100"
          >
            <Expand className="size-4" aria-hidden="true" />
          </button>
          {images.length > 1 ? (
            <>
              <button type="button" onClick={previous} aria-label="Previous product image" className="absolute left-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl border border-white/15 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75">
                <ChevronLeft className="size-5" aria-hidden="true" />
              </button>
              <button type="button" onClick={next} aria-label="Next product image" className="absolute right-3 top-1/2 flex size-10 -translate-y-1/2 items-center justify-center rounded-xl border border-white/15 bg-black/55 text-white shadow-lg backdrop-blur-md transition hover:bg-black/75">
                <ChevronRight className="size-5" aria-hidden="true" />
              </button>
              <span className="absolute bottom-3 left-3 rounded-lg border border-white/10 bg-black/55 px-2.5 py-1.5 text-[10px] font-semibold text-white backdrop-blur-md">
                {activeIndex + 1} / {images.length}
              </span>
            </>
          ) : null}
        </div>

        {images.length > 1 ? (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {images.map((url, index) => (
              <button
                key={url}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Show product image ${index + 1}`}
                aria-pressed={activeIndex === index}
                className={`relative size-[68px] shrink-0 overflow-hidden rounded-xl border bg-slate-100 transition sm:size-[76px] dark:bg-[#0b111b] ${
                  activeIndex === index
                    ? 'border-indigo-500 ring-2 ring-indigo-500/20 dark:border-violet-400 dark:ring-violet-400/20'
                    : 'border-slate-200 hover:border-indigo-300 dark:border-white/[0.08] dark:hover:border-violet-400/50'
                }`}
              >
                <Image src={url} alt="" fill sizes="76px" quality={75} className="object-contain p-1.5" />
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {zoomOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Full-size photos of ${title}`}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-3 backdrop-blur-xl sm:p-8"
          onClick={() => setZoomOpen(false)}
        >
          <button type="button" onClick={() => setZoomOpen(false)} aria-label="Close image viewer" className="absolute right-4 top-4 z-10 flex size-11 items-center justify-center rounded-2xl border border-white/15 bg-white/10 text-white">
            <X className="size-5" aria-hidden="true" />
          </button>
          <div className="relative h-[82vh] w-full max-w-6xl" onClick={(event) => event.stopPropagation()}>
            <Image src={images[activeIndex]} alt={title} fill quality={95} sizes="100vw" className="object-contain" />
          </div>
          {images.length > 1 ? (
            <>
              <button type="button" onClick={(event) => { event.stopPropagation(); previous(); }} aria-label="Previous product image" className="absolute left-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-2xl bg-white/10 text-white sm:left-6"><ChevronLeft className="size-6" aria-hidden="true" /></button>
              <button type="button" onClick={(event) => { event.stopPropagation(); next(); }} aria-label="Next product image" className="absolute right-3 top-1/2 flex size-11 -translate-y-1/2 items-center justify-center rounded-2xl bg-white/10 text-white sm:right-6"><ChevronRight className="size-6" aria-hidden="true" /></button>
              <span className="absolute bottom-5 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white">{activeIndex + 1} / {images.length}</span>
            </>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
