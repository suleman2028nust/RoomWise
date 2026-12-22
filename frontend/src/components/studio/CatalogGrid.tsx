'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import { Maximize2, Plus, X } from 'lucide-react';
import { formatLength } from '@/lib/units';
import { useRoomStore } from '@/store/roomStore';
import type { CatalogItem } from '@/types/roomwise';

function ProductImage({ item }: { item: CatalogItem }) {
  return (
    <Image src={`/catalog/${item.id}.webp`} alt={item.name} width={480} height={320} unoptimized
      className="block w-full h-auto object-contain motion-safe:transition-transform motion-safe:group-hover:scale-105" />
  );
}

export default function CatalogGrid({ items }: { items: CatalogItem[] }) {
  const currency = useRoomStore(s => s.preferences.currency ?? s.settings.defaultCurrency ?? 'USD');
  const units = useRoomStore(s => s.settings.units);
  const furniture = useRoomStore(s => s.furniture);
  const preview = useRoomStore(s => s.isPreviewing);
  const place = useRoomStore(s => s.addFurnitureFromCatalog);
  const [product, setProduct] = useState<CatalogItem | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const price = (item: CatalogItem) => item.price == null ? 'Price unavailable'
    : `${currency} ${item.price.toLocaleString('en-US')}`;

  if (!items.length) return <p className="py-8 text-center text-sm text-[#615B51]">No matches. Try another name or category.</p>;
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3" aria-label="Furniture designs">
        {items.map(item => {
          const count = furniture.filter(f => f.catalogItemId === item.id).length;
          return (
            <article key={item.id} aria-label={item.name}
              className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-white border border-[#161513]/10 hover:border-[#B5744C] transition-colors">
              <button type="button" aria-label={`Preview ${item.name}`} aria-haspopup="dialog"
                onClick={() => {setProduct(item); dialog.current?.showModal();}}
                className="group relative block w-full overflow-hidden bg-[#F6F3ED] cursor-zoom-in focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#B5744C]">
                <ProductImage item={item} />
                <Maximize2 className="absolute right-2.5 top-2.5 size-3.5 text-[#615B51] group-hover:text-[#161513]" />
                {count > 0 && <span className="absolute left-2 bottom-2 rounded-md bg-white/95 px-1.5 py-0.5 text-[10px] font-medium text-[#515A32]">
                  {count} in room
                </span>}
              </button>
              <div className="flex flex-1 flex-col p-3 gap-2">
                <h4 className="m-0 text-[13px] leading-snug font-semibold">{item.name}</h4>
                <div className="mt-auto flex items-center justify-between gap-1">
                  <span className="text-xs font-medium tabular-nums text-[#585F35]">{price(item)}</span>
                  <button type="button" aria-label="Place in Room" title={`Place ${item.name} in room`}
                    disabled={preview} onClick={() => place(item.id)}
                    className="grid size-8 shrink-0 place-items-center rounded-full text-white bg-[#201E1B] hover:bg-[#A76139] focus-visible:ring-2 focus-visible:ring-[#B5744C] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">
                    <Plus className="size-4" />
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <dialog ref={dialog} aria-labelledby="catalog-product-name" onClose={() => setProduct(null)}
        className="m-auto w-[min(92vw,480px)] max-h-[90dvh] rounded-2xl shadow-2xl bg-white text-[#161513] backdrop:bg-black/45">
        {product && (
          <>
            <div className="relative bg-[#F6F3ED]">
              <ProductImage item={product} />
              <button type="button" aria-label="Close preview" onClick={() => dialog.current?.close()}
                className="absolute right-3 top-3 p-2 rounded-full bg-white shadow-sm cursor-pointer"><X className="size-4" /></button>
            </div>
            <div className="p-5 space-y-4">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <h3 id="catalog-product-name" className="m-0 font-display text-xl font-medium">{product.name}</h3>
                <span className="font-semibold tabular-nums text-[#585F35]">{price(product)}</span>
              </div>
              <dl className="grid grid-cols-3 gap-3">
                {(['width','depth','height'] as const).map(key => (
                  <div key={key}>
                    <dt className="text-xs capitalize text-[#615B51]">{key}</dt>
                    <dd className="m-0 text-sm font-medium">{formatLength(product.dimensions[key], units, 2, true)}</dd>
                  </div>
                ))}
              </dl>
              <button type="button" disabled={preview} onClick={() => {place(product.id); dialog.current?.close();}}
                className="w-full flex justify-center items-center gap-2 bg-[#201E1B] hover:bg-[#A76139] text-white text-sm font-medium rounded-xl p-3 cursor-pointer disabled:opacity-60">
                {!preview && <Plus className="size-4" />}
                {preview ? 'Finish the design preview to place furniture' : 'Place in Room'}
              </button>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
